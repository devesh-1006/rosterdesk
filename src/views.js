import {monthDates,monthWeeks,weekday,unavailable,makeIndex,activeRules} from './core.js';
import {weekdays} from './seed.js';
import {icon} from './icons.js';
import {esc,button,pill,byId,nameOf,initials,monthName,dateName,options,heading,monthPicker} from './ui.js';
export const pages=[
  {id:'overview',label:'Overview',icon:'overview'},
  {id:'calendar',label:'Roster calendar',icon:'calendar'},
  {id:'coverage',label:'Coverage',icon:'shield'},
  {id:'team',label:'Team directory',icon:'people'},
  {id:'rules',label:'Rules & holidays',icon:'sliders'}
];
function nav(page) {
  return '<aside class="sidebar"><a class="brand" href="#/overview"><img class="brand-mark" src="./mark.svg" alt=""><div><div class="brand-name">RosterDesk</div><div class="brand-caption">Operations workspace</div></div></a>'+
    '<nav class="nav-group" aria-label="Workspace"><div class="nav-label">Workspace</div>'+
    pages.map(p=>'<a class="nav-link '+(p.id===page?'active':'')+'" href="#/'+p.id+'"'+(p.id===page?' aria-current="page"':'')+'>'+icon(p.icon,20)+esc(p.label)+'</a>').join('')+
    '</nav><div class="sidebar-bottom"><div class="workspace-card"><div class="workspace-avatar">OM</div><div><strong>Operations manager</strong><small>Local workspace</small></div></div></div></aside>';
}
export function shell(s,body) {
  const page=pages.find(p=>p.id===s.page)||pages[0];
  return '<div class="shell">'+nav(s.page)+'<div class="content"><header class="topbar"><div class="crumb"><span>Workspace</span>'+icon('chevronRight',14)+'<strong>'+esc(page.label)+'</strong></div>'+
    '<div class="top-actions"><span class="local-badge" id="connection-badge"><span class="dot"></span> '+connectionLabel(s.connection)+'</span>'+button('Export CSV','export',{icon:'download',class:'small'})+'</div></header><main class="main"><div id="connection-notice">'+connectionNotice(s.connection)+'</div>'+body+'</main></div></div>';
}
export function connectionLabel(state) {
  return state==='connected'?'Database connected':state==='conflict'?'Sync paused':'Browser cache';
}
export function connectionNotice(state) {
  if (state==='conflict') return '<div class="notice warn sync-notice">'+icon('alert',18)+'<span>This workspace changed elsewhere. Export a backup of your local edits, then load the database version.</span>'+button('Load database','reload-db',{class:'small'})+'</div>';
  if (state==='offline') return '<div class="notice warn sync-notice">'+icon('info',18)+'<span>Database connection is unavailable. Edits are cached in this browser and will sync when the connection returns.</span></div>';
  return '';
}
export function metrics(v) {
  const required=v.coverage.reduce((n,r)=>n+r.required,0);
  const filled=v.coverage.reduce((n,r)=>n+Math.min(r.actual,r.required),0);
  const percent=required?(filled===required?100:Math.min(99.9,Math.round(filled/required*1000)/10)):100;
  return {required,filled,percent,
    errors:v.issues.filter(i=>i.severity==='error').length,warnings:v.issues.filter(i=>i.severity==='warning').length,
    gaps:v.issues.filter(i=>i.kind==='coverage').length,
    availability:v.issues.filter(i=>['availability','rest','qualification','employee','brand'].includes(i.kind)).length,
    overlaps:v.issues.filter(i=>i.kind==='overlap').length};
}
function kpi(label,value,note,ic,color='') {
  return '<div class="kpi"><div class="kpi-top"><span class="kpi-label">'+esc(label)+'</span><span class="metric-icon '+color+'">'+icon(ic,19)+'</span></div><div class="kpi-value">'+esc(value)+'</div><div class="kpi-note">'+esc(note)+'</div></div>';
}
function chart(s) {
  const dates = monthDates(s.month);
  const data = weekdays.map((day,w) => {
    const days = dates.filter(d => weekday(d) === w);
    const average = count => days.reduce((n,date) => n+count(date),0)/days.length;
    return {
      day,
      available: average(date => s.data.employees.filter(e => !unavailable(s.data,e,date,s.roster.restDays)).length),
      scheduled: average(date => Object.values(s.roster.duties[date] || {}).filter(b => b.length).length)
    };
  });
  const max = Math.max(4,Math.ceil(Math.max(...data.flatMap(d=>[d.available,d.scheduled]))/4)*4);
  const series = ['available','scheduled'];
  const description = data.map(d=>d.day+': '+d.available.toFixed(1)+' available, '+d.scheduled.toFixed(1)+' scheduled').join('; ');
  return `<section class="card chart-card">
    <div class="card-head"><div><h2>Staffing distribution</h2><p class="muted">Average headcount by weekday</p></div></div>
    <div class="chart" role="img" aria-label="${esc(description)}">
      <div class="chart-y">${[4,3,2,1,0].map(n=>'<span>'+n*max/4+'</span>').join('')}</div>
      <div class="chart-plot">
        <div class="gridlines"><span></span><span></span><span></span><span></span><span></span></div>
        ${data.map(d=>`<div class="bar-col" title="${esc(d.day)} · ${d.available.toFixed(1)} available · ${d.scheduled.toFixed(1)} scheduled">
          ${series.map(key=>`<div class="bar ${key}" style="height:${100*d[key]/max}%"></div>`).join('')}
          <span class="bar-label">${esc(d.day.slice(0,3))}</span>
        </div>`).join('')}
      </div>
    </div>
    <div class="series-key"><span>Available</span><span>Scheduled</span></div>
  </section>`;
}
function readiness(s,v,m) {
  const ok=!m.errors, published=s.roster.status==='published';
  const row=(label,n)=>'<div class="check-row">'+icon(n?'alert':'checkCircle',17).replace('class="icon"','class="icon '+(n?'failed':'')+'"')+esc(label)+(n?' · '+n:'')+'</div>';
  return '<section class="card readiness"><div class="readiness-title"><h2>Roster readiness</h2>'+pill(published?'Published':ok?'Ready':'Needs review',ok?'good':'warn')+'</div>'+
    '<div class="review-body"><div class="coverage-ring" style="--filled:'+m.percent+'%"><div><strong>'+m.percent+'%</strong>Coverage</div></div><div class="check-list">'+
    row('Coverage requirements',m.gaps)+row('Availability & weekly offs',m.availability)+row('Overlapping duties',m.overlaps)+'</div></div>'+
    (ok?button(published?'Published for this month':'Publish roster','publish',{icon:'check',class:!published?'primary':'',disabled:published}):
      button('Review conflicts','open-coverage',{icon:'alert',class:'primary'}))+'</section>';
}
function weekControls(s) {
  const weeks=monthWeeks(s.month), w=Math.min(s.week,weeks.length-1), ds=weeks[w];
  return '<div class="week-controls">'+button('','week-prev',{icon:'chevronLeft',class:'icon-only',title:'Previous week',disabled:w===0})+
    '<span class="week-label">'+esc(dateName(ds[0],{month:'short',day:'numeric'})+' – '+dateName(ds.at(-1),{day:'numeric'}))+'</span>'+
    button('','week-next',{icon:'chevronRight',class:'icon-only',title:'Next week',disabled:w===weeks.length-1})+'</div>';
}
function matches(s,e,brand) {
  if (s.filterType==='pod') return e.podId===s.filterId;
  if (s.filterType==='employee') return e.id===s.filterId;
  if (s.filterType==='brand') return brand===s.filterId;
  if (s.filterType==='process') return s.data.assignments.some(a=>a.employeeId===e.id && a.brandId===brand && a.processId===s.filterId);
  return true;
}
function schedule(s,preview=false) {
  const weeks=monthWeeks(s.month), dates=weeks[Math.min(s.week,weeks.length-1)];
  let people=s.data.employees.filter(e=>{
    if (preview) return e.podId===s.data.pods[0]?.id;
    if (s.filterType==='pod') return e.podId===s.filterId;
    if (s.filterType==='employee') return e.id===s.filterId;
    if (s.filterType==='brand') return s.data.assignments.some(a=>a.employeeId===e.id && a.brandId===s.filterId);
    if (s.filterType==='process') return s.data.assignments.some(a=>a.employeeId===e.id && a.processId===s.filterId);
    return true;
  });
  const total=people.length, size=preview?6:12, pagesCount=Math.max(1,Math.ceil(total/size)), page=Math.min(s.listPage,pagesCount-1);
  people=people.slice((preview?0:page*size),(preview?size:(page+1)*size));
  const brands=new Map(s.data.brands.map(b=>[b.id,b]));
  const rows=people.map(e=>'<tr><td><div class="person"><span class="avatar">'+esc(initials(e.name))+'</span><div><strong>'+esc(e.name)+'</strong><small>'+esc(nameOf(s.data.pods,e.podId))+' pod</small></div></div></td>'+
    dates.map(d=>{
      const reason=unavailable(s.data,e,d,s.roster.restDays);
      const bId=s.roster.duties[d]?.[e.id]?.[0], b=brands.get(bId);
      const other=!preview && b && !matches(s,e,bId);
      const bad=reason&&b;
      const label=bad?'Conflict':reason || (other?'Other duty':b?.name||'No duty');
      const cls=bad?'problem':reason||!b||other?'off':'';
      const dot=b&&!cls?'<i class="brand-dot" style="background:'+esc(/^#[0-9a-f]{6}$/i.test(b.color)?b.color:'#087f83')+'"></i>':'';
      return '<td><button class="duty '+cls+'" data-act="duty" data-id="'+esc(e.id)+'" data-value="'+d+'" title="'+esc(e.name+' · '+d+' · '+label)+'">'+dot+esc(label)+'</button></td>';
    }).join('')+'</tr>').join('');
  return '<section class="card schedule-card"><div class="schedule-head"><div><h2>'+(preview?'Schedule preview':'Monthly schedule')+'</h2><p class="muted">'+(preview?'First pod · Select a duty to review or edit':'Select a duty to review its impact')+'</p></div>'+weekControls(s)+'</div>'+
    '<div class="table-scroll"><table class="schedule-table"><thead><tr><th scope="col">Employee</th>'+
    dates.map(d=>'<th scope="col"><span class="date-head">'+weekdays[weekday(d)].slice(0,3)+'</span><span class="date-num">'+Number(d.slice(-2))+'</span></th>').join('')+
    '</tr></thead><tbody>'+(rows||'<tr><td colspan="'+(dates.length+1)+'">No matching employees.</td></tr>')+'</tbody></table></div>'+
    '<div class="schedule-footer"><div class="legend"><span><i class="legend-box"></i> Working</span><span><i class="legend-box off"></i> Off / unavailable</span></div>'+
    (preview?button('View full calendar','open-calendar',{class:'small',icon:'calendar'}):
      '<div class="week-controls"><span class="muted">'+(total?Math.min(page*size+1,total):0)+'–'+Math.min((page+1)*size,total)+' of '+total+'</span>'+
      button('','list-prev',{icon:'chevronLeft',class:'icon-only',title:'Previous employees',disabled:page===0})+
      button('','list-next',{icon:'chevronRight',class:'icon-only',title:'Next employees',disabled:page===pagesCount-1})+'</div>')+'</div></section>';
}
export function overview(s,v) {
  const m=metrics(v), actions=monthPicker(s.month)+button('Generate roster','generate',{icon:'refresh',class:'primary'});
  return heading('Workforce planning','Roster overview','Check team capacity and resolve gaps before publishing.',actions)+
    '<div class="kpis">'+kpi('Team members',s.data.employees.length,s.data.pods.length+' operational pods','people','blue')+
    kpi('Brands',s.data.brands.length,s.data.processes.length+' active processes','building','purple')+
    kpi('Coverage',m.percent+'%',m.filled.toLocaleString()+' of '+m.required.toLocaleString()+' required seats','shield')+
    kpi('Open conflicts',m.errors,m.errors?'Review before publishing':'All mandatory checks passed','alert',m.errors?'amber':'')+'</div>'+
    '<div class="dashboard-grid">'+readiness(s,v,m)+chart(s)+'</div>'+schedule(s,true);
}
export function calendar(s) {
  const groups={pod:s.data.pods,brand:s.data.brands,process:s.data.processes,employee:s.data.employees};
  const opts=[['company','Company'],['pod','Pod'],['brand','Brand'],['process','Process'],['employee','Employee']];
  const filters='<section class="card section-card"><div class="toolbar"><div class="filter-row"><label class="field-inline">View <select data-change="filter-type">'+
    opts.map(([id,n])=>'<option value="'+id+'"'+(s.filterType===id?' selected':'')+'>'+n+'</option>').join('')+'</select></label>'+
    (groups[s.filterType]?'<label class="field-inline">Filter <select data-change="filter-id">'+options(groups[s.filterType],s.filterId)+'</select></label>':'')+'</div>'+
    button('Plan absence','absence',{icon:'plus'})+'</div></section>';
  return heading('Monthly planning','Roster calendar',monthName(s.month)+' · '+(s.roster.status==='published'?'Published roster':'Draft roster'),monthPicker(s.month)+button('Generate roster','generate',{icon:'refresh',class:'primary'}))+
    filters+schedule(s);
}
export function coverage(s,v) {
  const m=metrics(v), dates=monthDates(s.month), date=s.coverDate.startsWith(s.month)?s.coverDate:dates[0];
  const index=makeIndex(s.data), active=activeRules(s.data,index,date);
  const rows=v.coverage.filter(r=>r.date===date);
  const issues=[...v.issues].sort((a,b)=>Number(b.severity==='error')-Number(a.severity==='error'));
  const queue='<section class="card section-card"><div class="card-head"><div><h2>Conflict queue</h2><p class="muted">'+m.errors+' mandatory issues · '+m.warnings+' advisories in '+esc(monthName(s.month))+'</p></div></div>'+
    (issues.length?'<div class="issues-list">'+issues.slice(0,15).map(i=>'<div class="issue"><div><strong>'+esc(i.message)+'</strong><small>'+esc(dateName(i.date))+' · '+esc(i.kind)+' · '+esc(i.severity)+'</small></div>'+
      button('Inspect','issue',{id:v.issues.indexOf(i),class:'small'})+'</div>').join('')+(v.issues.length>15?'<p class="muted">Showing the first 15 issues.</p>':'')+'</div>':
      '<div class="empty">All mandatory checks passed for this month.</div>')+'</section>';
  return heading('Validation','Coverage monitor','Inspect required staffing and resolve scheduling conflicts.',monthPicker(s.month)+
    button('Repair gaps','repair',{icon:'refresh',class:'primary',disabled:!m.errors}))+
    '<div class="kpis">'+kpi('Coverage',m.percent+'%','Required seats filled','shield')+kpi('Coverage gaps',m.gaps,'Process-day gaps','alert','amber')+
    kpi('Availability issues',m.availability,'Hard constraint checks','clock','blue')+kpi('Overlap issues',m.overlaps,'Double-booked duties','layers','purple')+'</div>'+queue+
    '<section class="card section-card"><div class="toolbar"><div><h2>Daily coverage</h2><p class="muted">'+active.length+' operating brand processes</p></div>'+
    '<label class="field-inline">Date <select data-change="cover-date">'+dates.map(d=>'<option value="'+d+'"'+(d===date?' selected':'')+'>'+esc(dateName(d))+'</option>').join('')+'</select></label></div>'+
    '<div class="table-scroll"><table class="data-table"><thead><tr><th>Brand</th><th>Process</th><th>Required</th><th>Scheduled</th><th>Status</th></tr></thead><tbody>'+
    (rows.map(r=>'<tr><td><strong>'+esc(nameOf(s.data.brands,r.brandId))+'</strong></td><td>'+esc(nameOf(s.data.processes,r.processId))+'</td><td>'+r.required+'</td><td>'+r.actual+'</td><td>'+pill(r.actual>=r.required?'Covered':'Gap',r.actual>=r.required?'good':'bad')+'</td></tr>').join('')||
      '<tr><td colspan="5">No processes operate on this date.</td></tr>')+'</tbody></table></div></section>';
}


