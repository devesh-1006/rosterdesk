import {chromium} from 'playwright-core';
import {existsSync} from 'node:fs';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
const candidates=[process.env.BROWSER_PATH,'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'];
const executablePath=candidates.find(p=>p && existsSync(p));
if (!executablePath) throw new Error('Set BROWSER_PATH to a Chromium browser executable.');
await mkdir('artifacts',{recursive:true});
const base=process.env.BASE_URL||'http://127.0.0.1:4174';
const server=process.env.BASE_URL?null:spawn(process.execPath,['scripts/serve.js'],{env:{...process.env,PORT:'4174',ROSTER_DB:':memory:'},stdio:'ignore'});
for (let i=0;i<50;i++) {
  try {if ((await fetch(base)).ok) break;} catch {}
  await new Promise(resolve=>setTimeout(resolve,200));
}
const browser=await chromium.launch({executablePath,headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900}});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
  await page.goto(base);
  await page.getByText('Database connected').waitFor({timeout:20000});
  await page.getByRole('heading',{name:'Roster overview'}).waitFor();
  await page.screenshot({path:'artifacts/overview.png'});
  await page.locator('[data-act="generate"]').click();
  await page.locator('#modal-form button[type="submit"]').click();
  await page.locator('[data-act="duty"]').first().click();
  await page.getByRole('heading',{name:'Review duty'}).waitFor();
  await page.locator('#dialog [data-act="close"]').first().click();
  await page.locator('a[href="#/calendar"]').click();
  await page.locator('[data-change="filter-type"]').selectOption('pod');
  await page.getByRole('heading',{name:'Monthly schedule'}).waitFor();
  await page.locator('[data-act="absence"]').click();
  await page.locator('#modal-form select[name="employeeId"]').selectOption('e0');
  await page.locator('#modal-form input[name="from"]').fill('2027-01-06');
  await page.locator('#modal-form input[name="to"]').fill('2027-01-06');
  await page.locator('#modal-form button[type="submit"]').click();
  await page.getByRole('heading',{name:'Coverage monitor'}).waitFor();
  await page.getByText('Aster & Oak · Customer Support needs 1 staff; 0 scheduled.').waitFor();
  await page.locator('[data-act="issue"]').first().click();
  await page.getByRole('heading',{name:'Conflict details'}).waitFor();
  await page.locator('#dialog [data-act="close"]').first().click();
  await page.locator('[data-act="repair"]').click();
  await page.getByRole('heading',{name:'Review repair plan'}).waitFor();
  await page.locator('#modal-form button[type="submit"]').click();
  await page.locator('a[href="#/team"]').click();
  await page.locator('[data-act="tab"][data-value="assignments"]').click();
  for (const processId of ['cs','acc']) {
    await page.locator('[data-act="add-item"][data-value="assignments"]').click();
    await page.locator('#modal-form select[name="employeeId"]').selectOption('e30');
    await page.locator('#modal-form select[name="brandId"]').selectOption('b0');
    await page.locator('#modal-form select[name="processId"]').selectOption(processId);
    await page.locator('#modal-form select[name="priority"]').selectOption('backup');
    await page.locator('#modal-form button[type="submit"]').click();
  }
  await page.locator('a[href="#/coverage"]').click();
  await page.locator('[data-act="repair"]').click();
  await page.locator('#modal-form button[type="submit"]').click();
  await page.getByText('All mandatory checks passed for this month.').waitFor();
  await page.locator('a.nav-link[href="#/overview"]').click();
  await page.locator('[data-act="publish"]').click();
  await page.locator('#modal-form button[type="submit"]').click();
  await page.getByText('Published for this month').waitFor();
  await page.locator('a[href="#/rules"]').click();
  await page.locator('[data-act="tab"][data-value="holidays"]').click();
  await page.getByRole('heading',{name:'Holidays',exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  console.log('Browser checks passed: overview, filters, absence, conflict, backup, repair, publication and rules.');
} catch (error) {
  await page.screenshot({path:'artifacts/browser-failure.png'});
  console.error('Browser errors:',errors);throw error;
} finally {await browser.close();server?.kill();}
