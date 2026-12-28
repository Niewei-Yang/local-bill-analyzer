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
 const preview = await browser.newPage();
 await preview.goto('http://localhost:5174/');
 await preview.locator('#signIn[open]').waitFor();
 await preview.evaluate(() => {
   const day = '2026-04-02';
   const items = [
     ['expense', 120000], ['income', 1000, '微信', '转账'],
     ['income', 50000, '校内收入'], ['income', 500, '微信', '退款', 1]
   ].map(([direction, amount_cents, platform, category_raw, is_refund]) => ({
     direction, amount_cents, platform, category_raw, is_refund,
     amount: amount_cents / 100, transaction_time: day + ' 12:00:00'
   }));
   api = async path => path.includes(day) ? {items, total: items.length} : {items: [], total: 0};
   const detail = {trend: [{period: day, total: 1185}], school_income_daily: [{day, amount: 500}]};
   renderDailyGrowth(detail, {period:'2026-04'}, {granularity:'month',trend:[{period:'2026-04'}]}, {start:'2026-04-01',end:day});
   document.querySelectorAll('dialog[open]').forEach(d => d.close());
   document.body.append(document.querySelector('#dailyGrowthPanel'));
   document.querySelectorAll('.growth-point')[1].dispatchEvent(new MouseEvent('click'));
 });
 const metrics = preview.locator('#growthDaySummary strong');
 await metrics.first().waitFor();
 const readout = preview.locator('#dailyGrowthPoint');
 const dot = preview.locator('.growth-point').nth(1);
 await dot.hover();
 assert.equal(await readout.textContent(), '当日净支出 ¥1,185.00 · 多花 ¥885.00');
 assert.equal(await dot.locator('title').textContent(), await readout.textContent());
 assert.equal(await readout.locator('.over').count(), 1);
 const dividers = preview.locator('.growth-week-divider');
 assert.deepEqual(await dividers.evaluateAll(lines => lines.map(line =>
   1 + Math.round((line.x1.baseVal.value - 65) * 29 / (900 - 65 - 24)))), [6,13,20,27]);
 assert.deepEqual(await metrics.allTextContents(), ['¥1,185.00','多花 ¥885.00','¥1,200.00','¥510.00']);
 for (const [width, columns] of [[1280,4],[390,2]]) {
   await preview.setViewportSize({width,height:900});
   assert.equal(await metrics.evaluateAll(nodes => new Set(nodes.map(n => n.offsetLeft)).size), columns);
 }
 await preview.evaluate(() => {
   const {detail,period,dashboard,bounds} = state.growthContext;
   renderDailyGrowth(detail,period,dashboard,bounds,true,{trend:[{period:bounds.end,total:-15}]});
 });
 assert.deepEqual(await metrics.allTextContents(), ['-¥15.00','少花 ¥315.00','¥1,200.00','¥510.00']);
 assert.equal(await readout.textContent(), '当日净支出 -¥15.00 · 少花 ¥315.00');
 assert.equal(await readout.locator('.under').count(), 1);
 await preview.evaluate(() => {
   state.monthlyBudget = 0;
   document.querySelector('.growth-point').dispatchEvent(new MouseEvent('click'));
   const {detail,period,dashboard,bounds} = state.growthContext;
   renderDailyGrowth(detail,period,dashboard,bounds,true);
 });
 assert.deepEqual(await metrics.allTextContents(), ['¥0.00','持平','¥0.00','¥0.00']);
 assert.equal(await readout.textContent(), '当日净支出 ¥0.00 · 与计划持平');
 await preview.evaluate(() => {
   const {detail,bounds} = state.growthContext;
   renderDailyGrowth(detail,{period:'2026-03-30'},{granularity:'week'},bounds);
 });
 assert.equal(await dividers.count(), 0);
 await preview.close();
 console.log('Monthly day summary passed');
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
