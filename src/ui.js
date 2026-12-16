import {icon} from './icons.js';
export const esc = v => String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const attr = (name,value) => ' '+name+'="'+esc(value)+'"';
export const button = (label,act,opts={}) => '<button type="button" class="btn '+(opts.class||'')+'" data-act="'+esc(act)+'"'+
  (opts.id!==undefined?attr('data-id',opts.id):'')+(opts.value!==undefined?attr('data-value',opts.value):'')+
  (opts.disabled?' disabled':'')+(opts.title?attr('title',opts.title):'')+'>'+
  (opts.icon?icon(opts.icon,17):'')+esc(label)+'</button>';
export const pill = (label,kind='') => '<span class="pill '+kind+'">'+esc(label)+'</span>';
export const byId = (list,id) => list.find(x=>x.id===id);
export const nameOf = (list,id) => byId(list,id)?.name || 'Unassigned';
export const initials = name => String(name).split(' ').filter(Boolean).slice(0,2).map(s=>s[0]).join('').toUpperCase();
export const monthName = m => new Date(m+'-01T12:00:00Z').toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
export const dateName = (d,opts={month:'short',day:'numeric',year:'numeric'}) => new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{...opts,timeZone:'UTC'});
export const options = (items,selected,empty=null) => (empty!==null?'<option value="">'+esc(empty)+'</option>':'')+
  items.map(x=>'<option value="'+esc(x.id)+'"'+(String(x.id)===String(selected)?' selected':'')+'>'+esc(x.name)+'</option>').join('');
export const heading = (eyebrow,title,subtitle,actions='') => '<div class="page-heading"><div><div class="eyebrow">'+esc(eyebrow)+'</div><h1>'+esc(title)+'</h1><p class="subtitle">'+esc(subtitle)+'</p></div><div class="heading-actions">'+actions+'</div></div>';
export const monthPicker = month => '<label class="month-picker">'+icon('calendar',17)+'<span class="sr-only">Roster month</span><input type="month" data-change="month" value="'+esc(month)+'" required></label>';
export const download = (name,content,type) => {
  const url=URL.createObjectURL(new Blob([content],{type}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
};
