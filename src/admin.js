import {weekdays,allDays} from './seed.js';
import {icon} from './icons.js';
import {esc,button,pill,nameOf,options,heading,dateName,initials} from './ui.js';
const labels={employees:'Employees',brands:'Brands',processes:'Processes',pods:'Pods',assignments:'Assignments',rules:'Coverage rules',holidays:'Holidays',absences:'Absences'};
const singular={employees:'employee',brands:'brand',processes:'process',pods:'pod',assignments:'assignment',rules:'coverage rule',holidays:'holiday',absences:'absence'};
export const teamTabs=['employees','brands','processes','pods','assignments'];
export const ruleTabs=['rules','holidays','absences'];
const field=(key,label,type='text',extra={})=>({key,label,type,...extra});
const weekdaysOptions=[{id:-1,name:'Flexible weekly off'},...weekdays.map((name,id)=>({id,name}))];
const preferredOptions=[{id:-1,name:'No preference'},...weekdays.map((name,id)=>({id,name}))];
function fields(kind,data) {
  const ref=(key,label,list,empty=null)=>field(key,label,'select',{items:data[list],empty});
  switch(kind) {
    case 'employees': return [field('name','Full name'),ref('podId','Pod','pods'),field('weeklyOff','Weekly off','numberSelect',{items:weekdaysOptions}),field('preferredOff','Preferred off','numberSelect',{items:preferredOptions}),ref('preferredBrandId','Preferred brand','brands','No preference'),field('days','Available weekdays','days')];
    case 'brands': return [field('name','Brand name'),ref('podId','Pod','pods'),field('color','Brand color','color'),field('days','Operating weekdays','days'),field('holidaysOpen','Open on public holidays','bool')];
    case 'processes': return [field('name','Process name'),field('short','Short code')];
    case 'pods': return [field('name','Pod name'),ref('leadId','Pod lead','employees','No lead assigned')];
    case 'assignments': return [ref('employeeId','Employee','employees'),ref('brandId','Brand','brands'),ref('processId','Process','processes'),field('priority','Assignment type','select',{items:[{id:'primary',name:'Primary'},{id:'backup',name:'Backup'}]})];
    case 'rules': return [ref('brandId','Brand','brands'),ref('processId','Process','processes'),field('days','Process operating weekdays','days'),field('holidays','Public holidays','select',{items:[{id:'inherit',name:'Follow brand calendar'},{id:'open',name:'Open'},{id:'closed',name:'Closed'}]}),field('minimum','Default minimum staff','number'),field('dayMinimum','Weekday overrides (optional)','dayMinimum')];
    case 'holidays': return [field('name','Holiday name'),field('date','Date','date')];
    case 'absences': return [ref('employeeId','Employee','employees'),field('from','From','date'),field('to','Through','date'),field('type','Absence type','select',{items:[{id:'leave',name:'Planned leave'},{id:'comp-off',name:'Comp-off'},{id:'unavailable',name:'Unavailable'}]}),field('status','Approval','select',{items:[{id:'approved',name:'Approved'},{id:'requested',name:'Requested'}]})];
  }
}
export function defaults(kind,data,month) {
  const common={id:'',name:'',days:[...allDays]};
  switch(kind) {
    case 'employees': return {...common,podId:data.pods[0]?.id||'',weeklyOff:-1,preferredOff:-1,preferredBrandId:''};
    case 'brands': return {...common,podId:data.pods[0]?.id||'',color:'#087f83',holidaysOpen:false};
    case 'processes': return {...common,short:''};
    case 'pods': return {...common,leadId:''};
    case 'assignments': return {...common,employeeId:data.employees[0]?.id||'',brandId:data.brands[0]?.id||'',processId:data.processes[0]?.id||'',priority:'primary'};
    case 'rules': return {...common,brandId:data.brands[0]?.id||'',processId:data.processes[0]?.id||'',holidays:'inherit',minimum:1,dayMinimum:{}};
    case 'holidays': return {...common,date:month+'-01'};
    case 'absences': return {...common,employeeId:data.employees[0]?.id||'',from:month+'-01',to:month+'-01',type:'leave',status:'approved'};
  }
}
function formField(f,item) {
  const value=item[f.key];
  const label=esc(f.label);
  if (f.type==='days') return '<div class="form-field"><span>'+label+'</span><div class="check-days">'+weekdays.map((d,i)=>'<label class="day-check"><input type="checkbox" name="'+f.key+'" value="'+i+'"'+(value?.includes(i)?' checked':'')+'>'+d.slice(0,3)+'</label>').join('')+'</div></div>';
  if (f.type==='dayMinimum') return '<div class="form-field"><span>'+label+'</span><div class="day-mins">'+weekdays.map((d,i)=>'<label>'+d.slice(0,3)+'<input type="number" min="0" max="100" name="min'+i+'" placeholder="–" value="'+esc(value?.[i]??'')+'"></label>').join('')+'</div><small class="muted">Leave blank to use the default minimum.</small></div>';
  if (f.type==='bool') return '<label class="day-check"><input type="checkbox" name="'+f.key+'"'+(value?' checked':'')+'>'+label+'</label>';
  const control=f.type==='select'||f.type==='numberSelect' ? '<select name="'+f.key+'"'+(f.empty==null?' required':'')+'>'+options(f.items||[],value,f.empty??null)+'</select>':
    '<input name="'+f.key+'" type="'+f.type+'" value="'+esc(value??'')+'" '+(f.type==='number'?'min="0" max="100" ':f.type==='text'?'maxlength="100" ':'')+'required>';
  return '<label class="form-field"><span>'+label+'</span>'+control+'</label>';
}
export function editForm(kind,data,item) {
  return '<div class="dialog-body">'+fields(kind,data).map(f=>formField(f,item)).join('')+'</div>';
}
export function readForm(kind,data,form,item) {
  const fd=new FormData(form), out={...item};
  for (const f of fields(kind,data)) {
    const v=fd.get(f.key);
    if (f.type==='days') out[f.key]=fd.getAll(f.key).map(Number);
    else if (f.type==='dayMinimum') {
      out[f.key]={};
      for (let i=0;i<7;i++) if (fd.get('min'+i)!=='') out[f.key][i]=Number(fd.get('min'+i));
    } else if (f.type==='bool') out[f.key]=fd.has(f.key);
    else if (f.type==='number'||f.type==='numberSelect') out[f.key]=Number(v);
    else out[f.key]=String(v??'').trim();
  }
  return out;
}
export function validateItem(kind,data,item) {
  if (item.name!==undefined && !item.name && ['employees','brands','processes','pods','holidays'].includes(kind)) return 'Enter a name.';
  if (item.days && !item.days.length) return 'Select at least one weekday.';
  if (kind==='processes' && !item.short) return 'Enter a short code.';
  if (kind==='absences' && item.from>item.to) return 'The end date must be on or after the start date.';
  const duplicate=data[kind].some(x=>x.id!==item.id && (
    kind==='assignments'?x.employeeId===item.employeeId&&x.brandId===item.brandId&&x.processId===item.processId:
    kind==='rules'?x.brandId===item.brandId&&x.processId===item.processId:
    kind==='holidays'?x.date===item.date:false));
  if (duplicate) return 'This combination already exists.';
  if (kind==='pods' && item.leadId && data.employees.find(e=>e.id===item.leadId)?.podId!==item.id) return 'The pod lead must belong to this pod. Create the pod first, then assign its lead.';
  if (kind==='employees' && data.pods.some(p=>p.leadId===item.id && p.id!==item.podId)) return 'Reassign the current pod lead before moving this employee.';
  return '';
}
export function deletionBlock(kind,data,id) {
  if (kind==='employees' && (data.assignments.some(a=>a.employeeId===id)||data.absences.some(a=>a.employeeId===id)||data.pods.some(p=>p.leadId===id))) return 'Remove this employee’s assignments and absences, and reassign any pod lead role first.';
  if (kind==='brands' && (data.assignments.some(a=>a.brandId===id)||data.rules.some(r=>r.brandId===id)||data.employees.some(e=>e.preferredBrandId===id))) return 'Remove related assignments and rules, and clear preferred-brand references first.';
  if (kind==='processes' && (data.assignments.some(a=>a.processId===id)||data.rules.some(r=>r.processId===id))) return 'Remove related assignments and rules first.';
  if (kind==='pods' && (data.employees.some(e=>e.podId===id)||data.brands.some(b=>b.podId===id))) return 'Move the pod’s employees and brands first.';
  return '';
}
function dayText(days) {
  if (days.length===7) return 'Every day';
  if (String(days)==='0,1,2,3,4') return 'Mon–Fri';
  if (String(days)==='0,1,2,3,4,5') return 'Mon–Sat';
  return days.map(i=>weekdays[i]?.slice(0,3)).join(', ');
}
function tableData(kind,d) {
  const n=(list,id)=>esc(nameOf(d[list],id));
  switch(kind) {
    case 'employees': return {head:['Employee','Pod','Weekly off','Availability'],row:e=>['<div class="person"><span class="avatar">'+esc(initials(e.name))+'</span><strong>'+esc(e.name)+'</strong></div>',pill(nameOf(d.pods,e.podId),'teal'),e.weeklyOff===-1?'Flexible':weekdays[e.weeklyOff],esc(dayText(e.days))]};
    case 'brands': return {head:['Brand','Pod','Operating days','Holidays'],row:b=>['<strong>'+esc(b.name)+'</strong>',n('pods',b.podId),esc(dayText(b.days)),pill(b.holidaysOpen?'Open':'Closed',b.holidaysOpen?'teal':'')]};
    case 'processes': return {head:['Process','Code'],row:p=>['<strong>'+esc(p.name)+'</strong>',esc(p.short)]};
    case 'pods': return {head:['Pod','Pod lead','Members'],row:p=>['<strong>'+esc(p.name)+'</strong>',n('employees',p.leadId),d.employees.filter(e=>e.podId===p.id).length]};
    case 'assignments': return {head:['Employee','Brand','Process','Type'],row:a=>[n('employees',a.employeeId),n('brands',a.brandId),n('processes',a.processId),pill(a.priority,a.priority==='primary'?'teal':'')]};
    case 'rules': return {head:['Brand','Process','Operating days','Min. staff'],row:r=>[n('brands',r.brandId),n('processes',r.processId),esc(dayText(r.days)),r.minimum+(Object.keys(r.dayMinimum||{}).length?' + overrides':'')]};
    case 'holidays': return {head:['Holiday','Date'],row:h=>['<strong>'+esc(h.name)+'</strong>',esc(dateName(h.date))]};
    case 'absences': return {head:['Employee','Dates','Type','Status'],row:a=>[n('employees',a.employeeId),esc(dateName(a.from)+' – '+dateName(a.to)),esc(a.type),pill(a.status,a.status==='approved'?'good':'warn')]};
  }
}
export function adminPage(s) {
  const isTeam=s.page==='team', tabs=isTeam?teamTabs:ruleTabs;
  const kind=tabs.includes(s.tab)?s.tab:tabs[0], config=tableData(kind,s.data);
  const search=s.search.toLowerCase();
  const items=s.data[kind].filter(x=>!search || (JSON.stringify(x)+' '+config.row(x).join(' ')).toLowerCase().includes(search));
  const count=Math.max(1,Math.ceil(items.length/25)), p=Math.min(s.listPage,count-1);
  const rows=items.slice(p*25,(p+1)*25).map(x=>'<tr>'+config.row(x).map(v=>'<td>'+v+'</td>').join('')+
    '<td><div class="row-actions">'+button('','edit-item',{icon:'edit',id:x.id,value:kind,title:'Edit '+singular[kind]})+
    button('','delete-item',{icon:'trash',id:x.id,value:kind,title:'Delete '+singular[kind]})+'</div></td></tr>').join('');
  return heading(isTeam?'Resource management':'Scheduling configuration',isTeam?'Team directory':'Rules & holidays',
    isTeam?'Maintain people, brands, pods and process assignments.':'Configure operating calendars, staffing requirements and time off.',
    button('Add '+singular[kind],'add-item',{icon:'plus',class:'primary',value:kind}))+
    '<section class="card section-card"><div class="tabs">'+tabs.map(t=>'<button class="tab '+(t===kind?'active':'')+'" data-act="tab" data-value="'+t+'">'+labels[t]+'</button>').join('')+'</div>'+
    '<div class="toolbar"><div><h2>'+labels[kind]+'</h2><p class="muted">'+items.length+' records</p></div><label class="field-inline">Search <input type="text" data-search value="'+esc(s.search)+'" placeholder="Filter records"></label></div>'+
    '<div class="table-scroll"><table class="data-table"><thead><tr>'+config.head.map(h=>'<th>'+esc(h)+'</th>').join('')+'<th>Actions</th></tr></thead><tbody>'+
    (rows||'<tr><td colspan="'+(config.head.length+1)+'">No matching records.</td></tr>')+'</tbody></table></div>'+
    '<div class="schedule-footer"><span class="muted">Page '+(p+1)+' of '+count+'</span><div class="week-controls">'+
    button('Previous','list-prev',{class:'small',disabled:p===0})+button('Next','list-next',{class:'small',disabled:p===count-1})+'</div></div></section>'+
    '<section class="card section-card"><div class="toolbar"><div><h2>Workspace data</h2><p class="muted">Changes are saved in this browser. Back up or restore the complete workspace.</p></div>'+
    '<div class="inline-actions">'+button('Export backup','backup',{icon:'download',class:'small'})+button('Import','import',{icon:'upload',class:'small'})+
    button('Reset demo','reset',{class:'small danger'})+'</div></div></section>';
}

