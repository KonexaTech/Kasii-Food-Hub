import {chromium} from '@playwright/test';import {readFile,writeFile,mkdir,chmod} from 'node:fs/promises';import assert from 'node:assert/strict';
const privateDir='/workspace/work/private-kasii-testing',token=JSON.parse(await readFile(privateDir+'/access-test-token.json','utf8')).result,users=JSON.parse(await readFile(privateDir+'/test-inboxes.json','utf8'));
const proxy=process.env.HTTPS_PROXY||process.env.https_proxy,b=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox'],...(proxy?{proxy:{server:proxy}}:{})});
let activePage;const checks=[];await mkdir(privateDir+'/role-sessions',{recursive:true,mode:0o700});
try{
 for(const [app,role,url]of [['kasii','owner','https://kasii-food-hub-neon-staging.pages.dev/neon-owner.html'],['kasii','admin','https://kasii-food-hub-neon-staging.pages.dev/neon-admin.html'],['delivery','admin','https://konexa-delivery-private-staging.pages.dev/'],['delivery','driver','https://konexa-delivery-private-staging.pages.dev/']]){
  if(app==='delivery'&&!users[role].deliveryPasswordSet)throw Error('Delivery password setup pending for '+role);
  const c=await b.newContext({viewport:{width:390,height:844}});const origin=new URL(url).origin;await c.route(origin+'/**',r=>r.continue({headers:{...r.request().headers(),'CF-Access-Client-Id':token.client_id,'CF-Access-Client-Secret':token.client_secret}}));const page=await c.newPage();activePage=page;page.on("pageerror",e=>console.log("PAGE ERROR",e.message));
  await page.goto(url);await page.waitForFunction(app=>app==='kasii'?typeof document.querySelector('#signup')?.onclick==='function':typeof document.querySelector('#login')?.onsubmit==='function',app);
  if(app==='delivery')await page.locator('#login').evaluate(el=>{const d=el.closest('details');if(d)d.open=true;});
  await page.locator('#email').fill(users[role].email);await page.locator('#password').fill(app==='kasii'?users[role].appPassword:users[role].deliveryPassword);
  await page.locator(app==='kasii'?'#signin button':'#login button:not([type=button])').click();
  if(app==='kasii'){
   await page.waitForTimeout(2000);
   console.log('AUTH DIAGNOSTIC',await page.evaluate(async()=>{const result={};for(const path of ['/auth/get-session','/auth/token']){const r=await fetch(path);const d=await r.json();result[path]={status:r.status,keys:Object.keys(d||{}),tokenPresent:typeof d?.token==='string',userPresent:!!d?.user};if(path==='/auth/token'&&d.token){const payload=JSON.parse(atob(d.token.split('.')[1].replaceAll('-','+').replaceAll('_','/')));const me=await fetch('/api/me',{headers:{authorization:'Bearer '+d.token}});result.tokenClaims={issuer:payload.iss,audience:payload.aud??null,meStatus:me.status};}}return result;}));
   await page.waitForFunction(email=>document.querySelector('#identity')?.textContent===email,users[role].email);
  }
  else await page.waitForFunction(()=>document.querySelector('#notice')?.textContent==='Signed in.'||document.querySelector('#approvalLabel')?.textContent!=='Account required');
  const me=await page.evaluate(async app=>{const t=await(await fetch('/auth/token')).json();const r=await fetch(app==='kasii'?'/api/me':'/v1/me',{headers:{authorization:'Bearer '+(t.token||t.data?.token)}});return {status:r.status,data:await r.json()};},app);
  assert.equal(me.status,200,JSON.stringify(me));assert.equal(app==='kasii'?me.data.admin:me.data.administrator,role==='admin');
  const file=privateDir+'/role-sessions/'+app+'-'+role+'.json';await c.storageState({path:file});await chmod(file,0o600);checks.push({app,role,verifiedSignIn:true,roleCorrect:true});console.log({app,role,verifiedSignIn:true});await c.close();
 }
 await writeFile('/workspace/work/live-role-setup-evidence.json',JSON.stringify({at:new Date().toISOString(),checks},null,2));
}catch(e){if(activePage)console.log('UI diagnostic',await activePage.locator('#result,#notice').allTextContents());throw e;}finally{await b.close();}
