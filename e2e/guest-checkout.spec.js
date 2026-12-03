import {test,expect} from '@playwright/test';
import {buildQa} from '../scripts/build-qa.mjs';
const source='a'.repeat(40),shop='10000000-0000-4000-8000-000000000001',meal='20000000-0000-4000-8000-000000000001',quote='30000000-0000-4000-8000-000000000001',order='40000000-0000-4000-8000-000000000001';
let outputName;
test.beforeAll(async({},workerInfo)=>{outputName='dist-qa-test-'+process.pid+'-'+workerInfo.workerIndex;await buildQa(process.cwd(),source,{outputName});});
test('guest reviews a server quotation and recovers a lost checkout acknowledgement after reload',async({page})=>{
 const calls=[];let posted=false;
 await page.route('**/vendor/neon-auth.js',route=>route.fulfill({contentType:'application/javascript',body:'export function createAuthClient(){return {getSession:async()=>({data:null}),token:async()=>({data:null})};}'}));
 await page.route('**/qa-health',route=>route.fulfill({json:{status:'connected-source-matched',sourceCommit:source}}));
 await page.route('**/api/**',async route=>{
  const request=route.request(),path=new URL(request.url()).pathname;
  if(path==='/api/guest-session')return route.fulfill({json:{guest:true}});
  if(path==='/api/shops')return route.fulfill({json:{shops:[{id:shop,name:'TEST ONLY kitchen',area:'Newcastle'}]}});
  if(path==='/api/shops/'+shop+'/menu')return route.fulfill({json:{items:[{id:meal,name:'TEST shisanyama',price_cents:6500,package_weight_grams:800,category:'shisanyama',photograph_url:'/assets/meals/meal-1.jpg',customizations:[{id:'extra-pap',label:'Extra pap',price_cents:1000,weight_grams:200,available:true}]}]}});
  if(path==='/api/notifications')return route.fulfill({json:{notifications:[]}});
  if(path==='/api/quotes'){
   calls.push({path,body:request.postDataJSON()});
   return route.fulfill({status:201,json:{quote:{id:quote,expires_at:new Date(Date.now()+300000).toISOString(),snapshot:{totalCents:15000,weightGrams:2000,lines:[{name:'TEST shisanyama',quantity:2}],delivery:null}}}});
  }
  if(path==='/api/checkout'){
   calls.push({path,body:request.postDataJSON()});
   if(!posted){posted=true;return route.abort('failed');}
   return route.fulfill({json:{order:{id:order,total_cents:15000,status:'pending'},replayed:true}});
  }
  return route.fulfill({status:404,json:{error:'Unexpected fixture route'}});
 });
 await page.goto('/'+outputName+'/neon-customer.html');
 await page.getByRole('button',{name:'Continue as a guest'}).click();await expect(page.locator('#identity')).toContainText('Guest customer');
 await page.locator('#loadShops').click();await page.locator('#shop').selectOption(shop);
 await expect(page.locator('.meal-card h3')).toHaveText('TEST shisanyama');await page.locator('[data-meal-option]').check();await page.locator('#quantity').fill('2');await page.getByRole('button',{name:'Add to order',exact:true}).click();
 await page.locator('#customerName').fill('Synthetic Guest');await page.locator('#customerPhone').fill('TEST ONLY');
 await page.getByRole('button',{name:'Review order and quotation'}).click();
 await expect(page.getByRole('button',{name:'Confirm order · R150.00'})).toBeVisible();
 expect(calls[0].body.items).toEqual([{itemId:meal,quantity:2,options:['extra-pap']}]);
 await page.getByRole('button',{name:'Confirm order · R150.00'}).click();await expect(page.getByRole('button',{name:'Retry previous checkout'})).toBeEnabled();
 await page.reload();await expect(page.getByRole('button',{name:'Retry previous checkout'})).toBeEnabled();
 await expect(page.locator('#customerName')).toBeDisabled();await page.getByRole('button',{name:'Retry previous checkout'}).click();
 await expect(page.locator('#orderId')).toHaveValue(order);await expect(page.locator('#result')).toContainText('replayed');
 const submissions=calls.filter(call=>call.path==='/api/checkout');expect(submissions).toHaveLength(2);expect(submissions[1].body).toEqual(submissions[0].body);
 expect(await page.evaluate(()=>sessionStorage.getItem('kasii.private.checkout.v2'))).toBeNull();
});
