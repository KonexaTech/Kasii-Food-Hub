import { test,expect } from '@playwright/test';
import { buildQa } from '../scripts/build-qa.mjs';
const source='a'.repeat(40);
let outputName;
test.beforeAll(async({},workerInfo)=>{outputName='dist-qa-test-'+process.pid+'-'+workerInfo.workerIndex;await buildQa(process.cwd(),source,{outputName});});
for(const [name,status,body] of [
 ['unavailable QA backend',503,{status:'blocked',sourceCommit:source}],
 ['wrong deployed source',200,{status:'connected-source-matched',sourceCommit:'b'.repeat(40)}]
])test('isolated QA frontend blocks transactions for '+name,async({page})=>{
 const protectedCalls=[];
 page.on('request',request=>{if(/\/(?:api|auth)\//.test(new URL(request.url()).pathname))protectedCalls.push(request.url());});
 await page.route('**/qa-health',route=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)}));
 await page.goto('/'+outputName+'/neon-customer.html');
 await expect(page.locator('#result')).toContainText('Testing blocked:');
 for(const button of await page.locator('#checkout button').all())await expect(button).toBeDisabled();
 await expect(page.locator('#email')).toBeDisabled();
 expect(protectedCalls).toEqual([]);
});

test('QA controls wait for the customer module to bind before becoming interactive',async({page})=>{
 let release;const ready=new Promise(resolve=>release=resolve);
 await page.route('**/qa-health',route=>route.fulfill({contentType:'application/json',body:JSON.stringify({status:'connected-source-matched',sourceCommit:source})}));
 await page.route('**/marketplace-app.js',async route=>{await ready;await route.fulfill({contentType:'application/javascript',body:"window.dispatchEvent(new Event('kasii:module-ready'));document.querySelector('#continueGuest').onclick=()=>document.querySelector('#identity').textContent='Bound guest action';"});});
 await page.goto('/'+outputName+'/neon-customer.html');
 await expect(page.locator('#continueGuest')).toBeDisabled();
 release();await expect(page.locator('#continueGuest')).toBeEnabled();
 await page.locator('#continueGuest').click();await expect(page.locator('#identity')).toHaveText('Bound guest action');
});
