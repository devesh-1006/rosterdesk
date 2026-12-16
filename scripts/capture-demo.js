import {chromium} from 'playwright-core';
import {existsSync} from 'node:fs';
import {mkdir,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {scenes} from './demo-scenes.js';
const path=[process.env.BROWSER_PATH,'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p=>p&&existsSync(p));
if (!path) throw new Error('Set BROWSER_PATH to a Chromium browser executable.');
await mkdir('artifacts/demo',{recursive:true});
const server=spawn(process.execPath,['scripts/serve.js'],{env:{...process.env,PORT:'4175',ROSTER_DB:':memory:'},stdio:'ignore'});
let browser;
try {
  for (let i=0;i<50;i++) {
    try {if ((await fetch('http://127.0.0.1:4175')).ok) break;} catch {}
    await new Promise(r=>setTimeout(r,200));
  }
  browser=await chromium.launch({executablePath:path,headless:true});
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const click=selector=>page.locator(selector).first().click();
  const submit=()=>click('#modal-form button[type="submit"]');
  const nav=pageName=>click('a.nav-link[href="#/'+pageName+'"]');
  const shot=async n=>{
    const style=await page.addStyleTag({content:'dialog::backdrop{backdrop-filter:none!important;background:rgba(20,40,60,.35)!important}'});
    await page.evaluate(({scene,n,total})=>{
      const overlay=document.createElement('div');overlay.id='video-caption';
      overlay.style.cssText='position:fixed;z-index:2147483647;bottom:0;left:0;right:0;height:105px;background:#172b40;color:white;border-top:4px solid #16a4a3;display:flex;align-items:center;gap:22px;padding:15px 38px;font-family:Segoe UI,Arial,sans-serif;box-shadow:0 -3px 12px #172b4030';
      const number=document.createElement('div');number.style.cssText='color:#a6e2df;font-size:14px;font-weight:700;letter-spacing:1px;min-width:125px';number.textContent='WALKTHROUGH '+String(n+1).padStart(2,'0')+' / '+total;
      const copy=document.createElement('div'),title=document.createElement('div'),caption=document.createElement('div');
      title.style.cssText='font-size:25px;font-weight:700;line-height:1.25';title.textContent=scene.title;
      caption.style.cssText='font-size:17px;color:#d7e5eb;margin-top:3px';caption.textContent=scene.caption;
      copy.append(title,caption);overlay.append(number,copy);document.body.append(overlay);
    },{scene:scenes[n],n,total:scenes.length});
    await page.screenshot({path:'artifacts/demo/'+String(n).padStart(2,'0')+'.png'});
    await page.evaluate(()=>document.querySelector('#video-caption')?.remove());
    await style.evaluate(el=>el.remove());
  };
  await page.goto('http://127.0.0.1:4175');
  await page.getByText('Database connected').waitFor();
  await shot(0);
  await click('[data-act="generate"]');await shot(1);await submit();
  await nav('calendar');await page.locator('[data-change="filter-type"]').selectOption('brand');
  await page.locator('[data-change="filter-id"]').selectOption('b24');await shot(2);
  await nav('rules');await click('[data-act="edit-item"][data-value="rules"]');await shot(3);
  await click('#dialog [data-act="close"]');
  await nav('team');await click('[data-act="tab"][data-value="assignments"]');await shot(4);
  await nav('calendar');await click('[data-act="absence"]');
  await page.locator('#modal-form select[name="employeeId"]').selectOption('e0');
  await page.locator('#modal-form input[name="from"]').fill('2027-01-06');
  await page.locator('#modal-form input[name="to"]').fill('2027-01-06');await shot(5);await submit();
  await page.getByRole('heading',{name:'Coverage monitor'}).waitFor();await shot(6);
  await nav('team');await click('[data-act="tab"][data-value="assignments"]');
  for (const processId of ['cs','acc']) {
    await click('[data-act="add-item"][data-value="assignments"]');
    await page.locator('#modal-form select[name="employeeId"]').selectOption('e30');
    await page.locator('#modal-form select[name="brandId"]').selectOption('b0');
    await page.locator('#modal-form select[name="processId"]').selectOption(processId);
    await page.locator('#modal-form select[name="priority"]').selectOption('backup');
    if (processId==='cs') await shot(7);
    await submit();
  }
  await nav('coverage');await click('[data-act="repair"]');await shot(8);await submit();
  await nav('overview');await click('[data-act="publish"]');await submit();await shot(9);
  await writeFile('artifacts/demo/scenes.json',JSON.stringify(scenes,null,2));
  console.log('Captured '+scenes.length+' walkthrough scenes.');
} finally {await browser?.close();server.kill();}
