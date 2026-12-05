import {test,expect,chromium} from '@playwright/test';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {buildQa} from '../scripts/build-qa.mjs';
test('encrypted pending checkout survives a browser process restart and reuses the original request',async()=>{
 const profile=await mkdtemp(join(tmpdir(),'kasii-restart-')),source='a'.repeat(40),outputName='dist-qa-test-'+process.pid+'-900';await buildQa(process.cwd(),source,{outputName});
 const shop='10000000-0000-4000-8000-000000000001',meal='20000000-0000-4000-8000-000000000001',quote='30000000-0000-4000-8000-000000000001',order='40000000-0000-4000-8000-000000000001';const submissions=[];let context;
 async function launch(){context=await chromium.launchPersistentContext(profile,{headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  await context.route('**/vendor/neon-auth.js',r=>r.fulfill({contentType:'application/javascript',body:'export function createAuthClient(){return {getSession:async()=>({data:null})};}'}));
  await context.route('**/qa-health',r=>r.fulfill({json:{status:'connected-source-matched',sourceCommit:source}}));
  await context.route('**/api/**',r=>{const path=new URL(r.request().url()).pathname;
   if(path==='/api/guest-session')return r.fulfill({json:{guest:true}});
   if(path==='/api/shops')return r.fulfill({json:{shops:[{id:shop,name:'SYNTHETIC kitchen',area:'Newcastle'}]}});
   if(path.endsWith('/menu'))return r.fulfill({json:{items:[{id:meal,name:'SYNTHETIC meal',price_cents:6500,package_weight_grams:850,category:'shisanyama',customizations:[]}]}});
   if(path==='/api/quotes')return r.fulfill({status:201,json:{quote:{id:quote,expires_at:new Date(Date.now()+300000).toISOString(),snapshot:{totalCents:6500,weightGrams:850,lines:[{name:'SYNTHETIC meal',quantity:1}],delivery:null}}}});
   if(path==='/api/checkout'){submissions.push(r.request().postDataJSON());return submissions.length===1?r.abort('failed'):r.fulfill({json:{order:{id:order,total_cents:6500,status:'pending'},replayed:true}});}
   return r.fulfill({json:{notifications:[]}});
  });const page=await context.newPage();await page.goto('http://127.0.0.1:4173/'+outputName+'/neon-customer.html');return page;
 }
 try{
  let page=await launch();await page.locator('#continueGuest').click();await page.locator('#loadShops').click();await page.locator('#shop').selectOption(shop);await expect(page.locator('.meal-card h3')).toHaveText('SYNTHETIC meal');await page.getByRole('button',{name:'Add to order',exact:true}).click();await page.locator('#customerName').fill('PRIVATE SYNTHETIC NAME');await page.locator('#customerPhone').fill('PRIVATE SYNTHETIC PHONE');
  await page.getByRole('button',{name:'Review order and quotation'}).click();await page.getByRole('button',{name:'Confirm order · R65.00'}).click();await expect(page.getByRole('button',{name:'Retry previous checkout'})).toBeEnabled();
  const encrypted=await page.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open('kasii-private-checkout',1);r.onsuccess=()=>{const q=r.result.transaction('recovery').objectStore('recovery').get('pending');q.onsuccess=()=>{resolve(JSON.stringify(q.result));r.result.close();};q.onerror=reject;};r.onerror=reject;}));expect(encrypted).not.toContain('PRIVATE SYNTHETIC');
  await context.close();page=await launch();await expect(page.getByRole('button',{name:'Retry previous checkout'})).toBeEnabled();await expect(page.locator('#customerName')).toBeDisabled();await page.getByRole('button',{name:'Retry previous checkout'}).click();await expect(page.locator('#orderId')).toHaveValue(order);expect(submissions).toHaveLength(2);expect(submissions[1]).toEqual(submissions[0]);
 }finally{await context?.close();await rm(profile,{recursive:true,force:true});}
});
