import {chromium} from '@playwright/test';import {readFile,writeFile} from 'node:fs/promises';import {createHash,createHmac} from 'node:crypto';import assert from 'node:assert/strict';
const [tokenFile,credentialsFile,evidenceFile]=process.argv.slice(2);
const t=JSON.parse(await readFile(tokenFile,'utf8')).result,c=JSON.parse(await readFile(credentialsFile,'utf8'));
const base='https://konexa-delivery-private-staging.pages.dev';const proxy=process.env.HTTPS_PROXY||process.env.https_proxy;
const b=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox'],...(proxy?{proxy:{server:proxy}}:{})});const checks=[];
try{
 const context=await b.newContext();await context.route(base+'/**',r=>r.continue({headers:{...r.request().headers(),'CF-Access-Client-Id':t.client_id,'CF-Access-Client-Secret':t.client_secret}}));
 const page=await context.newPage();
 const r=await page.goto(base+'/v1/delivery/jobs');const first={status:r.status(),body:await page.locator('body').innerText()};console.log('SOURCE ROUTE',first);assert(![302,403].includes(first.status));assert(first.body.trim().startsWith('{'));checks.push({name:'Approved token reaches only source API application',status:'PASS'});
 for(const [path,domain,extra]of [['/v1/delivery/jobs','konexa-delivery-v1',{}],['/v1/delivery/source-verification','konexa-delivery-proof-v1',{purpose:'collection'}],['/v1/delivery/source-tracking','konexa-delivery-tracking-v1',{}]]){
  const body=JSON.stringify({version:1,source_order_id:'00000000-0000-4000-8000-000000000099',...extra}),timestamp=String(Math.floor(Date.now()/1000));const signature='v1='+createHmac('sha256',c.hmacText).update([domain,'POST',path,'kasii',timestamp,createHash('sha256').update(body).digest('hex')].join('\n')).digest('hex');
  const response=await page.evaluate(async({path,body,timestamp,signature})=>{const r=await fetch(path,{method:'POST',headers:{'content-type':'application/json','x-konexa-source':'kasii','x-konexa-timestamp':timestamp,'x-konexa-signature':signature},body});return {status:r.status,data:await r.json()};},{path,body,timestamp,signature});console.log(path,response);
  assert([404,409].includes(response.status),JSON.stringify(response));checks.push({name:'Authenticated source lookup refuses nonexistent synthetic order: '+path,status:'PASS',httpStatus:response.status,response:response.data});
 }
 const missing=await page.evaluate(async()=>{const r=await fetch('/v1/delivery/jobs',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});return {status:r.status,data:await r.json()};});assert.equal(missing.status,401);checks.push({name:'Access token does not bypass source HMAC authentication',status:'PASS'});
 const root=await page.goto(base+'/');assert(page.url()!==base+'/'||root.status()===403);checks.push({name:'Test service token cannot open Konexa dashboard',status:'PASS'});
 await writeFile(evidenceFile,JSON.stringify({at:new Date().toISOString(),scope:'Hosted source transport and denial checks only; no delivery job created',checks},null,2));console.log({passed:checks.length});
}catch(e){await writeFile(evidenceFile,JSON.stringify({at:new Date().toISOString(),checks,failure:e.message},null,2));throw e;}finally{await b.close();}
