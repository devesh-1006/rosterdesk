import {makeSeed} from './seed.js';
import {clone,monthDates,monthWeeks,generateRoster,validateRoster,unavailable,csvRoster} from './core.js';
import {icon} from './icons.js';
import {esc,button,pill,byId,nameOf,options,dateName,monthName,download} from './ui.js';
import {pages,shell,overview,calendar,coverage,connectionLabel,connectionNotice} from './views.js';
import {adminPage,teamTabs,ruleTabs,defaults,editForm,readForm,validateItem,deletionBlock} from './admin.js';
const KEY='rosterdesk.workspace.v1', root=document.querySelector('#app'), dialog=document.querySelector('#dialog');
let saved;
try { saved=JSON.parse(localStorage.getItem(KEY)||'null'); } catch { saved=null; }
const validWorkspace=d=>d && d.version===1 && ['employees','brands','processes','pods','assignments','rules','holidays','absences'].every(k=>Array.isArray(d[k])) && d.rosters && typeof d.rosters==='object';
const s={data:validWorkspace(saved?.data)?saved.data:makeSeed(),month:/^\d{4}-\d{2}$/.test(saved?.month||'')?saved.month:'2027-01',
  page:'overview',week:1,listPage:0,filterType:'company',filterId:'',coverDate:'',tab:'employees',search:'',roster:null,validation:null,connection:'connecting'};
let submitHandler=null, toastTimer;
function toast(message) {
  const t=document.querySelector('#toast');t.textContent=message;t.classList.add('show');
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),3000);
}
let syncMeta={revision:0,dirty:false}, token='', serial=0, syncing=false, syncTimer;
try {
  syncMeta=JSON.parse(localStorage.getItem(KEY+'.sync')||'null')||syncMeta;
  token=localStorage.getItem(KEY+'.key')||'';
  if (!/^[a-f0-9]{64}$/.test(token)) {
    token=[...crypto.getRandomValues(new Uint8Array(32))].map(b=>b.toString(16).padStart(2,'0')).join('');
    localStorage.setItem(KEY+'.key',token);
  }
} catch { /* The offline notice explains unavailable storage. */ }
function cache() {
  try { localStorage.setItem(KEY,JSON.stringify({data:s.data,month:s.month})); }
  catch { toast('Browser storage is full or unavailable. Export a backup.'); }
}
function saveMeta() {
  try {localStorage.setItem(KEY+'.sync',JSON.stringify(syncMeta));} catch { /* Cache is best effort. */ }
}
function connection(state) {
  s.connection=state;
  const badge=document.querySelector('#connection-badge'), notice=document.querySelector('#connection-notice');
  if (badge) badge.innerHTML='<span class="dot"></span> '+connectionLabel(state);
  if (notice) notice.innerHTML=connectionNotice(state);
}
function scheduleSync(delay=350) {
  clearTimeout(syncTimer);syncTimer=setTimeout(sync,delay);
}
function persist() {
  cache();syncMeta.dirty=true;serial++;saveMeta();
  if (s.connection==='connected') scheduleSync();
}
async function sync() {
  if (syncing || !syncMeta.dirty || s.connection!=='connected') return;
  syncing=true;
  const snapshot=serial;
  try {
    const response=await fetch('./api/workspace',{method:'PUT',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
      body:JSON.stringify({revision:syncMeta.revision,workspace:{data:s.data,month:s.month}}),signal:AbortSignal.timeout(15000)});
    if (response.status===409) {connection('conflict');return;}
    if (!response.ok) throw new Error('Sync failed');
    syncMeta.revision=(await response.json()).revision;
    syncMeta.dirty=serial!==snapshot;saveMeta();
  } catch {connection('offline');setTimeout(()=>connect(false),15000);}
  finally {syncing=false;if (syncMeta.dirty && s.connection==='connected') scheduleSync();}
}
async function connect(discardLocal=false) {
  try {
    if (!token) throw new Error('No workspace key');
    const response=await fetch('./api/workspace',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)});
    if (response.status===404) {
      syncMeta={revision:0,dirty:true};saveMeta();connection('connected');
      ensureRoster();cache();scheduleSync();return;
    }
    if (!response.ok) throw new Error('Connection failed');
    const result=await response.json();
    if (!validWorkspace(result.workspace?.data)) throw new Error('Invalid database response');
    if (!discardLocal && syncMeta.dirty && syncMeta.revision!==result.revision) {connection('conflict');return;}
    if (discardLocal || !syncMeta.dirty) {
      s.data=result.workspace.data;s.month=result.workspace.month;syncMeta.dirty=false;
      ensureRoster();cache();
    }
    syncMeta.revision=result.revision;saveMeta();connection('connected');
    if (syncMeta.dirty) scheduleSync();
  } catch {connection('offline');setTimeout(()=>connect(false),15000);}
}
function ensureRoster() {
  if (!s.data.rosters[s.month]) s.data.rosters[s.month]=generateRoster(s.data,s.month);
  s.roster=s.data.rosters[s.month];
}
function route() {
  const page=location.hash.replace(/^#\/?/,'');
  const next=pages.some(p=>p.id===page)?page:'overview';
  if (next!==s.page) {
    s.page=next;s.listPage=0;s.search='';
    if (next==='team') s.tab='employees';
    if (next==='rules') s.tab='rules';
  }
  render();
}
function render() {
  ensureRoster();
  s.validation=validateRoster(s.data,s.roster);
  const body=s.page==='overview'?overview(s,s.validation):s.page==='calendar'?calendar(s):
    s.page==='coverage'?coverage(s,s.validation):adminPage(s);
  root.innerHTML=shell(s,body);
  document.title='RosterDesk | '+(pages.find(p=>p.id===s.page)?.label||'Workspace');
}
function navigate(page) {
  if (location.hash==='#/'+page) {route();return;}
  location.hash='/'+page;
}
function markDraft() {
  for (const r of Object.values(s.data.rosters)) r.status='draft';
}
function saveChange(message) {
  ensureRoster();persist();render();if (message) toast(message);
}
function closeDialog() {
  submitHandler=null;
  if (dialog.open) dialog.close();
  dialog.innerHTML='';
}
function modal(title,body,submitLabel='',onSubmit=null,style='primary') {
  if (dialog.open) closeDialog();
  submitHandler=onSubmit;
  dialog.innerHTML='<form id="modal-form"><div class="dialog-head"><h2 id="dialog-title">'+esc(title)+'</h2>'+
    button('','close',{icon:'x',class:'icon-only ghost',title:'Close dialog'})+'</div>'+body+
    '<div class="dialog-body" id="form-error" hidden></div><div class="dialog-actions">'+
    button(onSubmit?'Cancel':'Close','close')+(onSubmit?'<button class="btn '+style+'" type="submit">'+esc(submitLabel)+'</button>':'')+'</div></form>';
  dialog.showModal();
}
function confirmAction(title,message,label,fn,danger=false) {
  modal(title,'<div class="dialog-body"><p class="subtitle">'+esc(message)+'</p></div>',label,()=>{closeDialog();fn();},danger?'danger':'primary');
}
function formError(message) {
  const el=dialog.querySelector('#form-error');
  if (el) {el.hidden=false;el.className='dialog-body notice bad';el.textContent=message;}
}
dialog.addEventListener('submit',e=>{
  e.preventDefault();
  if (submitHandler) {
    try { submitHandler(e.currentTarget.querySelector('form')); }
    catch (err) { formError(err.message||'Could not save this change.'); }
  }
});
dialog.addEventListener('cancel',()=>{submitHandler=null;});
function editItem(kind,id='') {
  const item=clone(byId(s.data[kind],id)||defaults(kind,s.data,s.month));
  if (!item.id) item.id=kind+'-'+(globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2));
  const names={employees:'employee',brands:'brand',processes:'process',pods:'pod',assignments:'assignment',rules:'coverage rule',holidays:'holiday',absences:'absence'};
  modal((id?'Edit ':'Add ')+names[kind],editForm(kind,s.data,item),'Save changes',form=>{
    const next=readForm(kind,s.data,form,item), error=validateItem(kind,s.data,next);
    if (error) {formError(error);return;}
    const at=s.data[kind].findIndex(x=>x.id===item.id);
    if (at<0) s.data[kind].push(next); else s.data[kind][at]=next;
    markDraft();closeDialog();
    if (kind==='absences' && next.status==='approved' && next.from<=s.month+'-31' && next.to>=s.month+'-01') {
      s.coverDate=next.from.startsWith(s.month)?next.from:s.month+'-01';
      saveChange('Absence saved. Coverage revalidated.');navigate('coverage');
    } else saveChange('Changes saved. Roster revalidated.');
  });
}
function deleteItem(kind,id) {
  const block=deletionBlock(kind,s.data,id);
  if (block) {modal('Cannot delete','<div class="dialog-body"><div class="notice warn">'+icon('info',18)+esc(block)+'</div></div>');return;}
  confirmAction('Delete record','This removes the record from the workspace and revalidates existing rosters.','Delete',()=>{
    s.data[kind]=s.data[kind].filter(x=>x.id!==id);markDraft();saveChange('Record deleted.');
  },true);
}
function generate() {
  confirmAction('Generate monthly roster','Generate a fresh roster for '+monthName(s.month)+'? This replaces the current roster and any manual edits for this month.','Generate',()=>{
    s.data.rosters[s.month]=generateRoster(s.data,s.month);saveChange('Monthly roster generated and validated.');
  });
}
function repair() {
  const dates=[...new Set(s.validation.issues.filter(i=>i.severity==='error').map(i=>i.date))];
  if (!dates.length) {toast('There are no conflicts to repair.');return;}
  const next=generateRoster(s.data,s.month,s.roster,dates);
  let changes=0;
  for (const d of dates) for (const e of s.data.employees)
    if (String(next.duties[d]?.[e.id]||[])!==String(s.roster.duties[d]?.[e.id]||[])) changes++;
  const remaining=validateRoster(s.data,next).issues.filter(i=>i.severity==='error').length;
  modal('Review repair plan','<div class="dialog-body"><div class="notice '+(remaining?'warn':'')+'">'+icon(remaining?'alert':'checkCircle',18)+
    esc(remaining?remaining+' issues will remain and need review.':'All mandatory checks will pass after this repair.')+'</div>'+
    '<p class="subtitle">The planner will recheck '+dates.length+' affected day(s) and change '+changes+' employee duty assignment(s). Other days stay unchanged.</p></div>',
    'Apply repair',()=>{s.data.rosters[s.month]=next;closeDialog();saveChange('Repair applied. Coverage revalidated.');});
}
function publish() {
  if (s.validation.issues.some(i=>i.severity==='error')) {toast('Resolve mandatory conflicts before publishing.');return;}
  confirmAction('Publish roster','Mark the validated '+monthName(s.month)+' roster as published in this workspace?','Publish',()=>{
    s.roster.status='published';saveChange('Roster published in this workspace.');
  });
}
function dutyEdit(id,date) {
  const e=byId(s.data.employees,id);
  if (!e || !monthDates(s.month).includes(date)) return;
  const current=s.roster.duties[date]?.[id]?.[0]||'';
  const brandIds=new Set(s.data.assignments.filter(a=>a.employeeId===id).map(a=>a.brandId));
  const brands=s.data.brands.filter(b=>brandIds.has(b.id));
  const reason=unavailable(s.data,e,date,s.roster.restDays);
  const body='<div class="dialog-body"><p class="subtitle">'+esc(e.name+' · '+dateName(date))+'</p>'+
    (reason?'<div class="notice warn">'+icon('info',18)+esc('Availability: '+reason)+'</div>':'')+
    '<label class="form-field"><span>Brand duty</span><select name="brand" data-duty-select>'+options(brands,current,'No duty')+'</select></label>'+
    '<div id="duty-impact" class="notice"></div></div>';
  const proposed=brand=>{
    const r=clone(s.roster);
    r.duties[date]??={};
    if (brand) r.duties[date][id]=[brand]; else delete r.duties[date][id];
    r.status='draft';return r;
  };
  const impact=()=>{
    const select=dialog.querySelector('[data-duty-select]'), el=dialog.querySelector('#duty-impact');
    if (!select||!el) return;
    const issues=validateRoster(s.data,proposed(select.value)).issues.filter(i=>i.date===date);
    el.className='notice '+(issues.length?'warn':'');
    el.innerHTML=icon(issues.length?'alert':'checkCircle',18)+'<span>'+esc(issues.length?
      issues.length+' issue(s) on this day after the change. '+issues.slice(0,2).map(i=>i.message).join(' '):
      'This day passes mandatory checks with this duty.')+'</span>';
  };
  modal('Review duty',body,'Save duty',form=>{
    const next=proposed(new FormData(form).get('brand'));
    s.data.rosters[s.month]=next;closeDialog();saveChange('Duty saved. Roster revalidated.');
  });
  dialog.querySelector('[data-duty-select]').addEventListener('change',impact);impact();
}
function inspectIssue(n) {
  const i=s.validation.issues[Number(n)];if (!i) return;
  let suggestions='';
  if (i.kind==='coverage') {
    const staff=s.data.employees.filter(e=>s.data.assignments.some(a=>a.employeeId===e.id&&a.brandId===i.brandId&&a.processId===i.processId));
    suggestions='<div><h3>Qualified staff</h3><p class="muted">Review availability and other duties before assigning a backup.</p></div>'+
      (staff.length?staff.slice(0,12).map(e=>{
        const why=unavailable(s.data,e,i.date,s.roster.restDays);
        const current=s.roster.duties[i.date]?.[e.id]?.[0];
        return '<div class="check-row"><span style="flex:1">'+esc(e.name)+' · '+esc(why|| (current?nameOf(s.data.brands,current):'No duty'))+'</span>'+
          button('Review','duty',{id:e.id,value:i.date,class:'small'})+'</div>';
      }).join(''):'<p class="muted">No qualified employee is assigned. Add a process assignment in Team directory.</p>');
  } else if (i.employeeId) suggestions=button('Review duty','duty',{id:i.employeeId,value:i.date,icon:'edit'});
  modal('Conflict details','<div class="dialog-body"><div class="notice bad">'+icon('alert',18)+'<span>'+esc(i.message)+'</span></div>'+
    '<p class="muted">'+esc(dateName(i.date))+' · '+(i.severity==='error'?'Mandatory constraint':'Preference advisory')+'</p>'+suggestions+'</div>');
}
function backup() {
  download('rosterdesk-workspace.json',JSON.stringify({data:s.data,month:s.month},null,2),'application/json');
}
function importWorkspace() {
  const input=document.createElement('input');input.type='file';input.accept='application/json,.json';
  input.addEventListener('change',async()=>{
    if (!input.files?.[0]) return;
    try {
      const payload=JSON.parse(await input.files[0].text());
      if (!validWorkspace(payload.data)||!/^\d{4}-\d{2}$/.test(payload.month||'')) throw new Error('This is not a valid RosterDesk backup.');
      confirmAction('Restore workspace','Replace the current browser workspace with this backup?','Restore',()=>{
        s.data=payload.data;s.month=payload.month;s.week=1;s.coverDate='';s.listPage=0;saveChange('Workspace restored.');
      },true);
    } catch (err) {toast(err.message||'Could not read the backup.');}
  },{once:true});
  input.click();
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if (!b || b.disabled) return;
  const act=b.dataset.act,id=b.dataset.id,value=b.dataset.value;
  switch(act) {
    case 'close': closeDialog();break;
    case 'week-prev': s.week=Math.max(0,s.week-1);render();break;
    case 'week-next': s.week=Math.min(monthWeeks(s.month).length-1,s.week+1);render();break;
    case 'list-prev': s.listPage=Math.max(0,s.listPage-1);render();break;
    case 'list-next': s.listPage++;render();break;
    case 'open-calendar': navigate('calendar');break;
    case 'open-coverage': navigate('coverage');break;
    case 'generate': generate();break;
    case 'repair': repair();break;
    case 'publish': publish();break;
    case 'duty': dutyEdit(id,value);break;
    case 'absence': editItem('absences');break;
    case 'issue': inspectIssue(id);break;
    case 'tab': s.tab=value;s.search='';s.listPage=0;render();break;
    case 'add-item': editItem(value);break;
    case 'edit-item': editItem(value,id);break;
    case 'delete-item': deleteItem(value,id);break;
    case 'export': download('rosterdesk-'+s.month+'.csv',csvRoster(s.data,s.roster),'text/csv;charset=utf-8');toast('Roster CSV exported.');break;
    case 'backup': backup();break;
    case 'import': importWorkspace();break;
    case 'reload-db': confirmAction('Load database version','This replaces local edits with the database version. Export a backup first if you need those edits.','Load database',()=>{
      connect(true).then(()=>{s.listPage=0;render();toast('Database workspace loaded.');});
    },true);break;
    case 'reset': confirmAction('Reset demo workspace','This replaces all local data and rosters with the original sample workspace.','Reset demo',()=>{
      s.data=makeSeed();s.month='2027-01';s.week=1;s.listPage=0;s.coverDate='';s.search='';saveChange('Demo workspace restored.');
    },true);break;
  }
});
document.addEventListener('change',e=>{
  const el=e.target, key=el.dataset.change;
  if (!key) return;
  if (key==='month' && /^\d{4}-\d{2}$/.test(el.value)) {
    s.month=el.value;s.week=Math.min(1,monthWeeks(s.month).length-1);s.listPage=0;s.coverDate='';ensureRoster();persist();render();
  } else if (key==='filter-type') {
    s.filterType=el.value;
    const list={pod:s.data.pods,brand:s.data.brands,process:s.data.processes,employee:s.data.employees}[el.value];
    s.filterId=list?.[0]?.id||'';s.listPage=0;render();
  } else if (key==='filter-id') {s.filterId=el.value;s.listPage=0;render();}
  else if (key==='cover-date') {s.coverDate=el.value;render();}
});
document.addEventListener('input',e=>{
  if (!e.target.matches('[data-search]')) return;
  const value=e.target.value, pos=e.target.selectionStart;
  s.search=value;s.listPage=0;render();
  const next=root.querySelector('[data-search]');
  if (next) {next.focus();next.setSelectionRange(pos,pos);}
});
window.addEventListener('hashchange',route);
root.innerHTML='<div class="empty">Loading workspace…</div>';
await connect();
ensureRoster();cache();route();
