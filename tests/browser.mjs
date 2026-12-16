import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'});
try{
 const page=await browser.newPage();
 page.setDefaultTimeout(30000);
 const errors=[],calls=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{const u=new URL(r.url());if(u.protocol==='https:')calls.push(u.hostname)});
 await page.goto('http://localhost:5174/?demo#records');
 await page.locator('#signIn[open]').waitFor();
 assert.equal(await page.locator('#records').isVisible(),false);
 assert.equal(await page.locator('#recentTable tr').count(),0);
 assert.equal(calls.some(h=>h.includes('apirest')),false);
 assert.equal(await page.locator('#loginForm input').count(),2);
 if(process.env.LEDGER_TEST_PASSWORD){
   await page.fill('#loginForm [name=username]',process.env.LEDGER_TEST_USERNAME);
   await page.fill('#loginForm [name=password]',process.env.LEDGER_TEST_PASSWORD);
   await page.click('#loginForm button');
   await page.waitForFunction(()=>state.dashboard || document.querySelector('#loginError').textContent);
   const problem=await page.locator('#loginError').textContent();
   assert.equal(problem,'');
   const result=await page.evaluate(async()=>{
     const ctx=await ready;
     const copy=await decodeBook(ctx.SQL,await encodeBook(ctx.db.export()));
     if(rows(copy,"SELECT count(*) n FROM transactions")[0].n!==state.dashboard.summary.row_count)throw Error("Round trip failed");
     copy.close();
     return [state.dashboard.summary.row_count,rows(ctx.db,"SELECT count(*) n FROM import_batches")[0].n,
       (await api('/api/dashboard?start=2026-12-14&end=2026-12-14')).summary.net_spend,typeof client.auth.changePassword];
   });
   console.log('Loaded:',result);
   assert.equal(result[3],"function");
   assert.equal(await page.locator('#recentTable tr').count(),Math.min(30,result[0]));
   assert.equal(await page.locator('#recentTable tr').first().locator('td').count(),7);
   await page.click('#book summary');await page.click('#changePass');
   await page.click('#cancelPass');
   await page.click('#book summary');
   await Promise.all([page.waitForNavigation(),page.click('#logout')]);
   await page.locator('#signIn[open]').waitFor();
   assert.equal(await page.locator('#recentTable tr').count(),0);
   assert.equal(calls.every(h=>h.endsWith('.neon.tech')),true);
 }
 assert.deepEqual(errors,[]);
 console.log('Login gate passed');
}finally{await browser.close()}
