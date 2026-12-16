import test from 'node:test';
import assert from 'node:assert/strict';
import {makeSeed} from '../src/seed.js';
import {generateRoster,validateRoster,activeRules,makeIndex,monthDates,monthWeeks,unavailable,clone,csvRoster} from '../src/core.js';
const errors=v=>v.issues.filter(i=>i.severity==='error');
test('seed models dedicated and shared brands and generates a valid month',()=>{
  const d=makeSeed();
  assert.equal(d.employees.length,36);
  assert.equal(d.brands.length,30);
  const dedicated=d.brands.filter(b=>new Set(d.assignments.filter(a=>a.brandId===b.id).map(a=>a.employeeId)).size===1);
  assert.equal(dedicated.length,24);
  for (const month of ['2027-01','2027-02','2027-03']) {
    const r=generateRoster(d,month), v=validateRoster(d,r);
    assert.equal(Object.keys(r.duties).length,monthDates(month).length);
    assert.deepEqual(errors(v),[]);
    for (const duties of Object.values(r.duties)) for (const brands of Object.values(duties)) assert.equal(brands.length,1);
  }
});
test('calendar rules distinguish Sundays, holidays and process overrides',()=>{
  const d=makeSeed(), index=makeIndex(d);
  assert.equal(activeRules(d,index,'2027-01-03').some(r=>r.brandId==='b0'),false);
  assert.equal(activeRules(d,index,'2027-01-03').some(r=>r.brandId==='b27'),true);
  assert.equal(activeRules(d,index,'2027-01-01').some(r=>r.brandId==='b24'),false);
  assert.equal(activeRules(d,index,'2027-01-01').some(r=>r.brandId==='b27'),true);
  assert.equal(activeRules(d,index,'2027-01-06').find(r=>r.brandId==='b24'&&r.processId==='cs').required,2);
  d.rules.find(r=>r.brandId==='b0'&&r.processId==='cs').holidays='open';
  assert.equal(activeRules(d,makeIndex(d),'2027-01-01').some(r=>r.brandId==='b0'&&r.processId==='cs'),true);
});
test('approved absence creates a gap and repair preserves unaffected days',()=>{
  const d=makeSeed(), r=generateRoster(d,'2027-01'), before=clone(r);
  d.absences.push({id:'new',employeeId:'e0',from:'2027-01-06',to:'2027-01-06',type:'leave',status:'approved'});
  const v=validateRoster(d,r);
  assert.ok(errors(v).some(i=>i.kind==='coverage'&&i.brandId==='b0'&&i.date==='2027-01-06'));
  assert.ok(errors(v).some(i=>i.kind==='availability'));
  const fixed=generateRoster(d,'2027-01',r,['2027-01-06']);
  assert.ok(errors(validateRoster(d,fixed)).some(i=>i.kind==='coverage'&&i.brandId==='b0'));
  for (const date of monthDates('2027-01').filter(x=>x!=='2027-01-06')) assert.deepEqual(fixed.duties[date],before.duties[date]);
});
test('qualified backup can repair an absence on a dedicated brand',()=>{
  const d=makeSeed(), r=generateRoster(d,'2027-01');
  for (const a of d.assignments.filter(a=>a.employeeId==='e0'&&a.brandId==='b0')) {
    d.assignments.push({...a,id:'backup-'+a.id,employeeId:'e26',priority:'backup'});
  }
  d.absences.push({id:'new',employeeId:'e0',from:'2027-01-06',to:'2027-01-06',type:'comp-off',status:'approved'});
  const fixed=generateRoster(d,'2027-01',r,['2027-01-06']);
  assert.deepEqual(errors(validateRoster(d,fixed)),[]);
  assert.deepEqual(fixed.duties['2027-01-06'].e26,['b0']);
});
test('overlap, unavailable duty and unmet minimum are detected',()=>{
  const d=makeSeed(),r=generateRoster(d,'2027-01');
  r.duties['2027-01-06'].e0=['b0','b1'];
  r.duties['2027-01-03'].e1=['b1'];
  delete r.duties['2027-01-06'].e24;
  const v=errors(validateRoster(d,r));
  for (const kind of ['overlap','availability','coverage']) assert.ok(v.some(i=>i.kind===kind),kind);
});
test('requested leave is not mandatory and preference violations are advisory',()=>{
  const d=makeSeed(),r=generateRoster(d,'2027-01');
  d.absences.push({id:'req',employeeId:'e0',from:'2027-01-06',to:'2027-01-06',type:'leave',status:'requested'});
  assert.equal(unavailable(d,d.employees[0],'2027-01-06',r.restDays),'');
  const flex=d.employees.find(e=>e.id==='e33');
  flex.preferredOff=2;
  r.restDays.e33=['2027-01-04','2027-01-11','2027-01-18','2027-01-25','2027-01-01'];
  assert.ok(validateRoster(d,r).issues.some(i=>i.kind==='preference'&&i.severity==='warning'));
});
test('weeks and CSV use calendar dates and escape values',()=>{
  const d=makeSeed(),r=generateRoster(d,'2027-01');
  assert.equal(monthWeeks('2027-01').flat().length,31);
  d.employees[0].name='Aanya "A" Rao';
  assert.ok(csvRoster(d,r).includes('"Aanya ""A"" Rao"'));
});
