import {test,expect} from '@playwright/test';
test('customer GPS capture uses granted browser location and fills the selected destination',async({page,context})=>{
 await context.grantPermissions(['geolocation']);await context.setGeolocation({latitude:-27.75,longitude:29.94,accuracy:10});
 await page.route('**/vendor/neon-auth.js',r=>r.fulfill({contentType:'application/javascript',body:'export function createAuthClient(){return {getSession:async()=>({data:null})};}'}));
 await page.goto('/neon-customer.html');await page.waitForFunction(()=>typeof document.querySelector('#signup')?.onclick==='function');
 await page.locator('#useDeliveryGps').click();await expect(page.locator('#deliveryLat')).toHaveValue('-27.75');await expect(page.locator('#deliveryLng')).toHaveValue('29.94');await expect(page.locator('#result')).toContainText('Delivery location selected');
});
