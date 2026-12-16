const names = ['Aanya Rao','Kabir Shah','Meera Nair','Arjun Menon','Diya Kapoor','Rohan Iyer','Sana Khan','Vihaan Das','Ishita Sen','Aditya Roy','Nisha Patel','Dev Mehta','Tara Sethi','Neel Joshi','Anika Bose','Rehan Ali','Pooja Kulkarni','Vikram Jain','Kavya Reddy','Sameer Gill','Riya Bhat','Aarav Gupta','Maya Naik','Rahul Sood','Anvi Desai','Farhan Mir','Leena Thomas','Ishan Chawla','Zoya Sheikh','Dhruv Anand','Sara Mathew','Manav Malhotra','Naina Verma','Omar Siddiqui','Priya Dutta','Adil Fernandes'];
const brandNames = ['Aster & Oak','Bloomwell','Cedar House','Drift Supply','Everkind','Field Theory','Grove Goods','Halo Home','Indigo Lane','Juniper Co.','Kora Living','Lumen Skin','Morrow Studio','Nectar Works','Oriel Health','Pine & Palm','Quartz Active','Ripple Ritual','Solace Wear','Terra Table','Umber Goods','Vale Supply','Willow Thread','Zenith Care','Atlas Market','Beacon Beauty','Cove Commerce','Dune Essentials','Ember Outfitters','Fable Direct'];
const colors = ['#087f83','#6477c6','#a36b35','#9666b7','#3976a2','#bd6377'];
export const weekdays = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
export const allDays = [0,1,2,3,4,5,6];
export function makeSeed() {
  const pods = ['Northstar','Harbor','Summit','Orchard','Atlas','Beacon'].map((name,i)=>({id:'pod'+i,name,leadId:'e'+(i*4)}));
  const processes = [
    {id:'cs',name:'Customer Support',short:'CS'},
    {id:'acc',name:'Abandoned Cart Conversions',short:'ACC'},
    {id:'ndr',name:'Non-Delivery Reports',short:'NDR'}
  ];
  const brands = brandNames.map((name,i)=>({id:'b'+i,name,podId:'pod'+(i<24?Math.floor(i/4):i-24),color:colors[i<24?Math.floor(i/4):i-24],days:i<24?[0,1,2,3,4,5]:[...allDays],holidaysOpen:i>=27}));
  const employees = names.map((name,i)=>({id:'e'+i,name,podId:'pod'+(i<24?Math.floor(i/4):Math.floor((i-24)/2)),weeklyOff:i<24?6:(i%2===0?6:(i>=33?-1:0)),preferredOff:i>=33&&i%2===1?1:-1,preferredBrandId:'' ,days:[...allDays]}));
  const rules = [];
  const assignments = [];
  for (let i=0;i<brands.length;i++) {
    const ps = i<24 && i%2===0 ? processes.slice(0,2) : processes;
    for (const p of ps) {
      const dayMinimum = i>=24 && i<26 && p.id==='cs' ? {'2':2} : {};
      rules.push({id:'r'+i+'-'+p.id,brandId:'b'+i,processId:p.id,days:[...allDays],holidays:'inherit',minimum:1,dayMinimum});
      if (i<24) assignments.push({id:'a'+i+'-'+p.id,employeeId:'e'+i,brandId:'b'+i,processId:p.id,priority:'primary'});
      else {
        const e = 24+(i-24)*2;
        assignments.push({id:'a'+i+'-'+p.id+'a',employeeId:'e'+e,brandId:'b'+i,processId:p.id,priority:p.id==='ndr'?'backup':'primary'});
        assignments.push({id:'a'+i+'-'+p.id+'b',employeeId:'e'+(e+1),brandId:'b'+i,processId:p.id,priority:p.id==='ndr'?'primary':'backup'});
      }
    }
  }
  // Cross-trained staff can cover another multi-resource brand when needed.
  for (let i=0;i<6;i++) for (const p of processes) {
    assignments.push({id:'cross'+i+'-'+p.id,employeeId:'e'+(25+i*2),brandId:'b'+(24+(i+1)%6),processId:p.id,priority:'backup'});
  }
  return {version:1,pods,processes,brands,employees,rules,assignments,
    holidays:[{id:'h1',date:'2027-01-01',name:'New Year’s Day'},{id:'h2',date:'2027-01-26',name:'Republic Day'},{id:'h3',date:'2027-03-26',name:'Public holiday'}],
    absences:[{id:'l1',employeeId:'e29',from:'2027-01-12',to:'2027-01-13',type:'leave',status:'approved'}],
    rosters:{}};
}
