// Authorized private staging only. Credentials and browser state remain outside the repository.
import {chromium} from '@playwright/test';
import {readFile,writeFile,mkdir,chmod} from 'node:fs/promises';
import assert from 'node:assert/strict';
const [tokenFile,stateDir,evidenceFile]=process.argv.slice(2);
if(!tokenFile||!stateDir||!evidenceFile)throw Error('Usage: tokenFile privateStateDirectory evidenceFile');
const base='https://kasii-food-hub-neon-staging.pages.dev';
const token=JSON.parse(await readFile(tokenFile,'utf8')).result;
await mkdir(stateDir,{recursive:true,mode:0o700});await chmod(stateDir,0o700);
const stateFile=stateDir+'/hosted-checkout.json',cookiesFile=stateDir+'/browser-state.json';
let saved;try{saved=JSON.parse(await readFile(stateFile,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;saved={requestId:crypto.randomUUID()};await writeFile(stateFile,JSON.stringify(saved),{mode:0o600});}
const proxy=process.env.HTTPS_PROXY||process.env.https_proxy;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox'],...(proxy?{proxy:{server:proxy}}:{})});
const checks=[];let context,page;
const record=(name,detail={})=>checks.push({name,status:'PASS',...detail});
const headers=route=>({...route.request().headers(),'CF-Access-Client-Id':token.client_id,'CF-Access-Client-Secret':token.client_secret});
const route=async c=>c.route(base+'/**',r=>r.continue({headers:headers(r)}));
try{
 let storageState;try{storageState=JSON.parse(await readFile(cookiesFile,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
 context=await browser.newContext({storageState,viewport:{width:390,height:844}});await route(context);
 page=await context.newPage();
 page.on("pageerror",error=>console.log("PAGE ERROR",error.message));
 page.on("requestfailed",request=>console.log("FAILED REQUEST",new URL(request.url()).origin+new URL(request.url()).pathname,request.failure()?.errorText));
 const healthResponse=await page.goto(base+'/qa-health');assert.equal(healthResponse.status(),200);
 const health=JSON.parse(await page.locator('body').innerText());assert.equal(health.status,'connected-source-matched');assert.equal(health.sourceCommit,health.apiSourceCommit);record('Hosted website and API source match',{sourceCommit:health.sourceCommit});
 await page.goto(base+'/');await page.waitForFunction(()=>typeof document.querySelector('#signup')?.onclick==='function');await page.getByRole('button',{name:'Continue as a guest',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#identity')?.textContent.includes('Guest'));
 record('Guest session issued through the hosted customer UI');
 await context.storageState({path:cookiesFile});await chmod(cookiesFile,0o600);
 const call=(path,method='GET',body)=>page.evaluate(async({path,method,body})=>{const r=await fetch(path,{method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json()};},{path,method,body});
 const shops=await call('/api/shops');assert.equal(shops.status,200);assert(shops.data.shops.some(s=>s.id==='9b327415-cc91-46ed-83b6-9f0ba1f3f815'));record('Approved synthetic restaurant discoverable');
 const menu=await call('/api/shops/9b327415-cc91-46ed-83b6-9f0ba1f3f815/menu');assert.equal(menu.status,200);assert(menu.data.items.some(m=>m.id==='45b70acf-093d-43d9-921b-bbb900fc08ca'));record('Hosted synthetic menu available');
 if(!saved.quoteId){
  const q=await call('/api/quotes','POST',{shopId:'9b327415-cc91-46ed-83b6-9f0ba1f3f815',fulfillmentType:'pickup',items:[{itemId:'45b70acf-093d-43d9-921b-bbb900fc08ca',quantity:1,options:['extra-pap']}]});
  assert.equal(q.status,201,JSON.stringify(q));assert.equal(q.data.quote.snapshot.totalCents,7500);assert.equal(q.data.quote.snapshot.weightGrams,1050);saved.quoteId=q.data.quote.id;await writeFile(stateFile,JSON.stringify(saved),{mode:0o600});
 }
 record('Authoritative quote includes customization price and packed weight');
 const details={requestId:saved.requestId,quoteId:saved.quoteId,customerName:'HOSTED SYNTHETIC ACCEPTANCE',customerPhone:'SYNTHETIC TEST ONLY',area:'Newcastle',deliveryAddress:''};
 const placed=await call('/api/checkout','POST',{...details,totalCents:1,test_order:false});assert([200,201].includes(placed.status),JSON.stringify(placed));assert.equal(placed.data.order.total_cents,7500);saved.orderId=placed.data.order.id;await writeFile(stateFile,JSON.stringify(saved),{mode:0o600});record('Hosted guest checkout persists server-controlled total',{orderId:saved.orderId});
 const replay=await call('/api/checkout','POST',details);assert.equal(replay.status,200);assert.equal(replay.data.order.id,saved.orderId);record('Lost-acknowledgement replay returns the original order');
 assert.equal((await call('/api/checkout','POST',{...details,customerName:'CHANGED SYNTHETIC'})).status,409);record('Changed replay rejected');
 const tracking=await call('/api/orders/'+saved.orderId);assert.equal(tracking.status,200);assert.equal(tracking.data.order.status,'pending');record('Hosted order tracking reports actual pending state');
 assert.equal((await call('/api/orders/'+saved.orderId+'/collection-code','POST',{})).status,409);record('Collection code refused before restaurant readiness');
 assert.equal((await call('/api/admin/financial-report')).status,401);record('Guest cannot access administrator financial report');
 const other=await browser.newContext();await route(other);const p2=await other.newPage();await p2.goto(base+'/qa-health');
 const isolation=await p2.evaluate(async id=>{await fetch('/api/guest-session',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});return (await fetch('/api/orders/'+id)).status;},saved.orderId);assert.equal(isolation,404);await other.close();record('Second guest cannot read the first guest order');
 for(const [name,expected]of [['Kasii-Food-Hub-private-staging-1001.apk','9a96385e055b499c2d96c80cb138fa2c04e2eb6f7cbeb8e989839256398a5431'],['Konexa-Delivery-Beta.apk','6c93f0114214ae8ffbce508e6dae5a54d94a4152bcbf8eb73f696b8992e31696']]){
  const artifact=await page.evaluate(async name=>{const r=await fetch('/downloads/'+name);const b=await r.arrayBuffer();return {status:r.status,sha256:[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('')};},name);assert.equal(artifact.status,200);assert.equal(artifact.sha256,expected);record('Protected signed APK download integrity: '+name,{sha256:artifact.sha256});
 }
 await page.screenshot({path:stateDir+'/hosted-customer-mobile.png',fullPage:true});
 await writeFile(evidenceFile,JSON.stringify({at:new Date().toISOString(),scope:'Hosted guest HTTP acceptance in standard Chromium; owner/driver login and physical delivery not tested',sourceCommit:health.sourceCommit,checks},null,2));
 console.log(JSON.stringify({passed:checks.length,evidenceFile,orderId:saved.orderId}));
}catch(e){if(page){console.log('UI DIAGNOSTIC',await page.locator('#result').innerText().catch(()=>''),await page.locator('#identity').innerText().catch(()=>''));await page.screenshot({path:stateDir+'/hosted-failure.png',fullPage:true});}await writeFile(evidenceFile,JSON.stringify({at:new Date().toISOString(),checks,failure:e.message},null,2));throw e;}
finally{if(context){await context.storageState({path:cookiesFile});await chmod(cookiesFile,0o600);}await browser.close();}
