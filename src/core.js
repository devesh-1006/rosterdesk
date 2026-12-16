const DAY = 86400000;
export const clone = value => JSON.parse(JSON.stringify(value));
export const weekday = date => (new Date(date+'T12:00:00Z').getUTCDay()+6)%7;
export function addDays(date,n) {
  return new Date(Date.parse(date+'T12:00:00Z')+n*DAY).toISOString().slice(0,10);
}
export function monthDates(month) {
  const [y,m] = month.split('-').map(Number);
  const n = new Date(Date.UTC(y,m,0)).getUTCDate();
  return Array.from({length:n},(_,i)=>month+'-'+String(i+1).padStart(2,'0'));
}
export function monthWeeks(month) {
  const weeks=[];
  for (const d of monthDates(month)) {
    if (!weeks.length || weekday(d)===0) weeks.push([]);
    weeks.at(-1).push(d);
  }
  return weeks;
}
export function makeIndex(data) {
  const byId = list => new Map(list.map(x=>[x.id,x]));
  const qualifications = new Map();
  const byBrand = new Map();
  for (const a of data.assignments) {
    if (!qualifications.has(a.employeeId)) qualifications.set(a.employeeId,new Map());
    const b = qualifications.get(a.employeeId);
    if (!b.has(a.brandId)) b.set(a.brandId,new Map());
    const p = b.get(a.brandId);
    if (!p.has(a.processId) || a.priority==='primary') p.set(a.processId,a.priority);
  }
  for (const r of data.rules) {
    if (!byBrand.has(r.brandId)) byBrand.set(r.brandId,[]);
    byBrand.get(r.brandId).push(r);
  }
  return {employees:byId(data.employees),brands:byId(data.brands),processes:byId(data.processes),
    holidays:new Set(data.holidays.map(h=>h.date)),qualifications,byBrand};
}
export function activeRules(data,index,date) {
  const w=weekday(date), holiday=index.holidays.has(date), result=[];
  for (const r of data.rules) {
    const b=index.brands.get(r.brandId);
    if (!b || !index.processes.has(r.processId) || !b.days.includes(w) || !r.days.includes(w)) continue;
    const openHoliday = r.holidays==='inherit' ? b.holidaysOpen : r.holidays==='open';
    if (holiday && !openHoliday) continue;
    result.push({...r,required:Number(r.dayMinimum?.[w] ?? r.minimum)});
  }
  return result;
}
export function unavailable(data,employee,date,restDays={}) {
  if (!employee) return 'Unknown employee';
  const absence=data.absences.find(a=>a.employeeId===employee.id && a.status==='approved' && a.from<=date && a.to>=date);
  if (absence) return absence.type==='comp-off'?'Comp-off':absence.type==='leave'?'Leave':'Unavailable';
  if (!employee.days.includes(weekday(date))) return 'Unavailable';
  if (employee.weeklyOff===weekday(date) || (restDays[employee.id]||[]).includes(date)) return 'Weekly off';
  return '';
}
function eligible(index,employeeId,brandId,processId) {
  return Boolean(index.qualifications.get(employeeId)?.get(brandId)?.has(processId));
}
function planRest(data,month,index) {
  const rest={};
  for (const e of data.employees.filter(e=>e.weeklyOff===-1)) rest[e.id]=[];
  for (const week of monthWeeks(month)) {
    for (const e of data.employees.filter(e=>e.weeklyOff===-1)) {
      const options=week.filter(d=>!unavailable(data,e,d,rest));
      if (!options.length) continue;
      const scored=options.map(d=>{
        let risk=0;
        for (const r of activeRules(data,index,d)) {
          if (!r.required || !eligible(index,e.id,r.brandId,r.processId)) continue;
          const available=data.employees.filter(x=>x.id!==e.id && !unavailable(data,x,d,rest) && eligible(index,x.id,r.brandId,r.processId)).length;
          risk+=available<r.required ? 1000 : 1/(available-r.required+1);
        }
        return {d,score:risk+(weekday(d)===e.preferredOff?0:10)};
      }).sort((a,b)=>a.score-b.score || a.d.localeCompare(b.d));
      rest[e.id].push(scored[0].d);
    }
  }
  return rest;
}
function requirementsByBrand(rules) {
  const groups=new Map();
  for (const r of rules) {
    if (!groups.has(r.brandId)) groups.set(r.brandId,[]);
    groups.get(r.brandId).push(r);
  }
  return groups;
}
function scoreEmployee(index,e,brand,old,workload) {
  const q=index.qualifications.get(e.id)?.get(brand);
  const primary=q ? [...q.values()].filter(v=>v==='primary').length : 0;
  return (old?.[e.id]?.includes(brand)?-20:0) - primary*0.4 +
    (e.preferredBrandId && e.preferredBrandId===brand?-0.3:0) + (workload.get(e.id)||0)*0.015;
}
// Enumerate small, minimal employee sets that meet every process minimum for a brand.
function brandOptions(rules,candidates,index,old,workload) {
  const options=[], limit=Math.min(candidates.length,Math.max(1,rules.reduce((n,r)=>n+r.required,0)),8);
  const visit=(start,chosen,counts)=>{
    if (rules.every((r,i)=>counts[i]>=r.required)) {
      options.push({ids:chosen.map(e=>e.id),score:chosen.reduce((s,e)=>s+scoreEmployee(index,e,rules[0].brandId,old,workload),0)+chosen.length*2});
      return;
    }
    if (chosen.length>=limit || options.length>=150) return;
    for (let i=start;i<candidates.length;i++) {
      const e=candidates[i];
      const next=counts.map((n,j)=>n+(eligible(index,e.id,rules[j].brandId,rules[j].processId)?1:0));
      if (next.every((n,j)=>n===counts[j] || counts[j]>=rules[j].required)) continue;
      visit(i+1,[...chosen,e],next);
      if (options.length>=150) break;
    }
  };
  visit(0,[],rules.map(()=>0));
  return options.sort((a,b)=>a.score-b.score || a.ids.join().localeCompare(b.ids.join()));
}
function scheduleDay(data,index,date,rest,old,workload) {
  const rules=activeRules(data,index,date);
  const available=data.employees.filter(e=>!unavailable(data,e,date,rest));
  const groups=requirementsByBrand(rules.filter(r=>r.required>0));
  const tasks=[...groups.entries()].map(([brand,rs])=>{
    const candidates=available.filter(e=>rs.some(r=>eligible(index,e.id,brand,r.processId)))
      .sort((a,b)=>scoreEmployee(index,a,brand,old,workload)-scoreEmployee(index,b,brand,old,workload));
    return {brand,rs,candidates,options:brandOptions(rs,candidates,index,old,workload)};
  }).sort((a,b)=>a.options.length-b.options.length || a.candidates.length-b.candidates.length);
  let used=new Set(), chosen=new Map(), nodes=0;
  function solve(i) {
    if (i===tasks.length) return true;
    if (++nodes>6000) return false;
    const t=tasks[i];
    for (const opt of t.options) {
      if (opt.ids.some(id=>used.has(id))) continue;
      opt.ids.forEach(id=>{used.add(id);chosen.set(id,t.brand)});
      if (solve(i+1)) return true;
      opt.ids.forEach(id=>{used.delete(id);chosen.delete(id)});
    }
    return false;
  }
  if (!solve(0)) {
    // Best-effort fallback leaves unmet demand visible to validation.
    used=new Set(); chosen=new Map();
    const remaining=rules.filter(r=>r.required>0).map(r=>({...r,count:0}));
    while (true) {
      let best=null;
      for (const e of available.filter(e=>!used.has(e.id))) {
        for (const brand of index.qualifications.get(e.id)?.keys() || []) {
          const hits=remaining.filter(r=>r.brandId===brand && r.count<r.required && eligible(index,e.id,brand,r.processId));
          if (!hits.length) continue;
          const score=hits.length*100-scoreEmployee(index,e,brand,old,workload);
          if (!best || score>best.score) best={e,brand,hits,score};
        }
      }
      if (!best) break;
      used.add(best.e.id); chosen.set(best.e.id,best.brand);
      best.hits.forEach(r=>r.count++);
    }
  }
  const openPairs=new Set(rules.map(r=>r.brandId+'|'+r.processId));
  for (const e of available.filter(e=>!used.has(e.id))) {
    const q=index.qualifications.get(e.id);
    const options=[...(q?.entries()||[])].filter(([b,ps])=>[...ps.keys()].some(p=>openPairs.has(b+'|'+p)))
      .map(([b])=>b).sort((a,b)=>scoreEmployee(index,e,a,old,workload)-scoreEmployee(index,e,b,old,workload));
    if (options.length) chosen.set(e.id,options[0]);
  }
  return Object.fromEntries([...chosen].map(([e,b])=>[e,[b]]));
}
export function generateRoster(data,month,previous=null,onlyDates=null) {
  const index=makeIndex(data);
  const rest=previous && onlyDates ? clone(previous.restDays || {}) : planRest(data,month,index);
  const duties=previous && onlyDates ? clone(previous.duties) : {};
  const workload=new Map();
  for (const date of monthDates(month)) {
    if (!onlyDates || onlyDates.includes(date)) duties[date]=scheduleDay(data,index,date,rest,previous?.duties?.[date],workload);
    for (const id of Object.keys(duties[date]||{})) workload.set(id,(workload.get(id)||0)+1);
  }
  return {month,duties,restDays:rest,status:'draft',generatedAt:new Date().toISOString()};
}
export function validateRoster(data,roster) {
  const index=makeIndex(data), issues=[], coverage=[];
  if (!roster) return {issues,coverage};
  for (const date of monthDates(roster.month)) {
    const active=activeRules(data,index,date);
    const counts=new Map();
    const duties=roster.duties[date]||{};
    for (const [id,brands] of Object.entries(duties)) {
      const e=index.employees.get(id), name=e?.name||id;
      const issue=(kind,message,extra={})=>issues.push({severity:'error',kind,date,employeeId:id,message,...extra});
      if (!e) { issue('employee','Unknown employee '+id); continue; }
      if (!Array.isArray(brands) || brands.length===0) continue;
      if (brands.length>1) { issue('overlap',name+' has overlapping brand duties.'); continue; }
      const b=brands[0], brand=index.brands.get(b);
      if (!brand) { issue('brand',name+' has an unknown brand duty.'); continue; }
      const reason=unavailable(data,e,date,roster.restDays);
      if (reason) { issue('availability',name+' is unavailable ('+reason+').',{brandId:b}); continue; }
      const qualified=active.filter(r=>r.brandId===b && eligible(index,id,b,r.processId));
      if (!qualified.length) { issue('qualification',name+' has no open, qualified process at '+brand.name+'.',{brandId:b}); continue; }
      for (const r of qualified) counts.set(b+'|'+r.processId,(counts.get(b+'|'+r.processId)||0)+1);
    }
    for (const r of active) {
      const actual=counts.get(r.brandId+'|'+r.processId)||0;
      coverage.push({date,brandId:r.brandId,processId:r.processId,required:r.required,actual});
      if (actual<r.required) {
        const b=index.brands.get(r.brandId), p=index.processes.get(r.processId);
        issues.push({severity:'error',kind:'coverage',date,brandId:r.brandId,processId:r.processId,required:r.required,actual,
          message:b.name+' · '+p.name+' needs '+r.required+' staff; '+actual+' scheduled.'});
      }
    }
  }
  for (const e of data.employees.filter(e=>e.weeklyOff===-1)) {
    for (const week of monthWeeks(roster.month)) {
      if (!week.some(d=>unavailable(data,e,d,roster.restDays))) {
        issues.push({severity:'error',kind:'rest',date:week[0],employeeId:e.id,message:e.name+' needs a weekly off in this week.'});
      }
      const preferred=week.find(d=>weekday(d)===e.preferredOff);
      if (preferred && (roster.duties[preferred]?.[e.id]||[]).length && !unavailable(data,e,preferred,roster.restDays)) {
        issues.push({severity:'warning',kind:'preference',date:preferred,employeeId:e.id,message:e.name+' is working on their preferred day off.'});
      }
    }
  }
  return {issues,coverage};
}
export function dutyLabel(data,roster,employee,date) {
  const reason=unavailable(data,employee,date,roster.restDays);
  if (reason) return reason;
  return (roster.duties[date]?.[employee.id]||[]).map(id=>data.brands.find(b=>b.id===id)?.name||id).join(' / ') || 'No duty';
}
export function csvRoster(data,roster) {
  const escape=v=>'"'+String(v??'').replaceAll('"','""')+'"';
  const rows=[['Date','Employee','Pod','Duty / availability','Status']];
  for (const d of monthDates(roster.month)) for (const e of data.employees) {
    rows.push([d,e.name,data.pods.find(p=>p.id===e.podId)?.name,dutyLabel(data,roster,e,d),roster.status]);
  }
  return rows.map(r=>r.map(escape).join(',')).join('\r\n');
}
