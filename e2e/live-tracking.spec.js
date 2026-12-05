import {test,expect} from '@playwright/test';
test('live courier tracking refreshes without hiding the verification code and clears locations on interruption',async({page})=>{
 let unavailable=false;const id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 await page.clock.install();
 await page.route('**/vendor/neon-auth.js',r=>r.fulfill({contentType:'application/javascript',body:"export function createAuthClient(){return {getSession:async()=>({data:{user:{email:'SYNTHETIC buyer'}}})};}"}));
 await page.route('https://unconfigured.invalid/**',r=>{
  const path=new URL(r.request().url()).pathname;
  if(path.endsWith('/token'))return r.fulfill({json:{token:'SYNTHETIC-fixture-token'}});
  if(path.endsWith('/delivery'))return unavailable?r.abort('failed'):r.fulfill({json:{delivery:{status:'enroute',courier_location:{latitude:-27.75,longitude:29.93,accuracy_m:10,observed_at:new Date().toISOString()}}}});
  if(path==='/api/orders/'+id)return r.fulfill({json:{order:{status:'out_for_delivery',fulfillment_type:'delivery'}}});
  return r.fulfill({json:{notifications:[]}});
 });
 await page.goto('/neon-customer.html');await page.locator('#orderId').fill(id);
 await expect(page.locator('#liveTracking')).toContainText('Courier: enroute');await expect(page.locator('#liveTracking a')).toHaveAttribute('href',/google.com\/maps/);
 await page.locator('#result').evaluate(el=>el.textContent='Delivery code remains visible');await page.clock.fastForward(10000);
 await expect(page.locator('#result')).toHaveText('Delivery code remains visible');
 unavailable=true;await page.clock.fastForward(10000);await expect(page.locator('#liveTracking')).toContainText('Retrying when connected');await expect(page.locator('#liveTracking a')).toHaveCount(0);
});
