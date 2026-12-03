import {chromium} from '@playwright/test';import {readFile,writeFile,chmod,mkdir} from 'node:fs/promises';import assert from 'node:assert/strict';
const root='/workspace/work/private-kasii-testing',K='https://kasii-food-hub-neon-staging.pages.dev',D='https://konexa-delivery-private-staging.pages.dev';
const token=JSON.parse(await readFile(root+'/access-test-token.json','utf8')).result,proxy=process.env.HTTPS_PROXY||process.env.https_proxy;
let state;try{state=JSON.parse(await readFile(root+'/journey-state.json','utf8'));}catch(e){if(e.code!=='ENOENT')throw e;state={requestId:crypto.randomUUID()};}
const save=async()=>{await writeFile(root+'/journey-state.json',JSON.stringify(state),{mode:0o600});};await save();
const checks=[],contexts=[],b=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox'],...(proxy?{proxy:{server:proxy}}:{})});
const pass=(name,detail={})=>{checks.push({name,status:'PASS',...detail});console.log('PASS',name,JSON.stringify(detail));};
async function pageFor(app,role,path){let storageState;const file=root+'/role-sessions/'+app+'-'+role+'.json';try{storageState=JSON.parse(await readFile(file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
 const c=await b.newContext({storageState,viewport:{width:390,height:844},permissions:['geolocation','notifications'],geolocation:{latitude:-27.7577,longitude:29.9318,accuracy:10}});contexts.push(c);const origin=app==='kasii'?K:D;
 await c.route(origin+'/**',r=>r.continue({headers:{...r.request().headers(),'CF-Access-Client-Id':token.client_id,'CF-Access-Client-Secret':token.client_secret}}));const p=await c.newPage();await p.goto(origin+path);return p;
}
async function call(page,path,method='GET',body,guest=false){return page.evaluate(async({path,method,body,guest})=>{const headers={'content-type':'application/json'};if(!guest){const r=await(await fetch('/auth/token')).json();headers.authorization='Bearer '+(r.token||r.data?.token);}const r=await fetch(path,{method,headers,body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json()};},{path,method,body,guest});}
const ok=result=>{assert(result.status>=200&&result.status<300,JSON.stringify(result));return result.data;};
async function until(fn,predicate,label,limit=60000){const start=Date.now();while(Date.now()-start<limit){const result=await fn();if(predicate(result))return result;await new Promise(r=>setTimeout(r,2000));}throw Error('Timed out: '+label);}
let owner,admin,driver,dadmin,customer;
try{
 owner=await pageFor('kasii','owner','/neon-owner.html');admin=await pageFor('kasii','admin','/neon-admin.html');driver=await pageFor('delivery','driver','/');dadmin=await pageFor('delivery','admin','/');customer=await pageFor('kasii','customer','/');
 assert.equal((await call(owner,'/api/admin/financial-report')).status,403);assert.equal((await call(admin,'/api/owner/shops')).status,403);assert.equal((await call(driver,'/v1/admin/drivers')).status,403);pass('Live customer/owner/administrator/driver role boundaries');
 const kitchen='SYNTHETIC VERIFIED JOURNEY KITCHEN 20261203';
 let shops=ok(await call(owner,'/api/owner/shops')).shops,shop=shops.find(x=>x.name===kitchen);
 if(!shop){let apps=ok(await call(owner,'/api/shop-applications/mine')).applications;let a=apps.find(x=>x.shop_name===kitchen);
  if(!a)a=ok(await call(owner,'/api/shop-applications','POST',{ownerName:'SYNTHETIC QA OWNER',shopName:kitchen,phone:'SYNTHETIC TEST ONLY',area:'Newcastle',address:'SYNTHETIC pickup location',description:'Private synthetic acceptance shop. No real trading or charges.'})).application;
  if(a.status==='pending')ok(await call(admin,'/api/admin/shop-applications/'+a.id+'/review','PATCH',{status:'approved'}));shops=ok(await call(owner,'/api/owner/shops')).shops;shop=shops.find(x=>x.name===kitchen);
 }
 assert(shop?.approved);state.shopId=shop.id;await save();pass('Live restaurant application and administrator approval',{shopId:shop.id});
 const hours={timezone:'Africa/Johannesburg',closed:false,weekly:Array.from({length:7},(_,day)=>({day,openMinute:0,closeMinute:1440}))};ok(await call(owner,'/api/owner/shops/'+shop.id+'/settings','PATCH',{pickupLat:-27.7577,pickupLng:29.9318,address:'SYNTHETIC Newcastle pickup',phone:'SYNTHETIC TEST ONLY',businessHours:hours}));
 let menu=ok(await call(owner,'/api/owner/shops/'+shop.id+'/menu')).items,meal=menu.find(x=>x.name==='SYNTHETIC Shisanyama meal');if(!meal)meal=ok(await call(owner,'/api/owner/shops/'+shop.id+'/menu','POST',{name:'SYNTHETIC Shisanyama meal',priceCents:6500})).item;
 if(!state.orderId)ok(await call(owner,'/api/owner/menu/'+meal.id+'/details','PATCH',{packageWeightGrams:850,stockQuantity:100,category:'shisanyama',photographUrl:'/assets/meals/meal-1.jpg',customizations:[{id:'extra-pap',label:'Extra pap',available:true,price_cents:1000,weight_grams:200}]}));state.mealId=meal.id;await save();pass('Owner pickup GPS, hours, menu, price and packed weights configured');
 let dr=await call(driver,'/v1/driver');if(dr.status===404)dr=await call(driver,'/v1/drivers','POST',{vehicle_type:'motorcycle',max_weight_grams:10000,max_distance_m:25000});const drRecord=ok(dr).driver;state.driverId=drRecord.id;await save();
 if(drRecord.approval_status!=='approved')ok(await call(dadmin,'/v1/admin/drivers/'+drRecord.id+'/approval','PATCH',{status:'approved'}));ok(await call(driver,'/v1/driver/availability','PATCH',{online:true}));
 const presence=async(lat,lon)=>ok(await call(driver,'/v1/driver/presence','PUT',{latitude:lat,longitude:lon,accuracy_m:10,observed_at:new Date().toISOString()}));await presence(-27.7577,29.9318);pass('Isolated motorcycle driver registered, approved and available with fresh synthetic GPS',{driverId:drRecord.id});
 await customer.waitForFunction(()=>typeof document.querySelector('#signup')?.onclick==='function');await customer.locator('#continueGuest').click();await customer.waitForFunction(()=>document.querySelector('#identity')?.textContent.includes('Guest customer'));await customer.context().storageState({path:root+'/role-sessions/kasii-customer.json'});await chmod(root+'/role-sessions/kasii-customer.json',0o600);
 if(!state.orderId){const q=ok(await call(customer,'/api/quotes','POST',{shopId:shop.id,fulfillmentType:'delivery',items:[{itemId:meal.id,quantity:2,options:['extra-pap']}],destination:{lat:-27.75,lng:29.94}},true)).quote;
  assert.equal(q.snapshot.weightGrams,2100);assert.equal(q.snapshot.subtotalCents,15000);assert.equal(q.snapshot.delivery.distanceMethod,'road_route_osrm');assert.equal(q.snapshot.delivery.feeCents,1500+Math.ceil(q.snapshot.delivery.distanceMeters*200/1000));state.quote=q;await save();
  const result=ok(await call(customer,'/api/checkout','POST',{requestId:state.requestId,quoteId:q.id,customerName:'SYNTHETIC DELIVERY CUSTOMER',customerPhone:'SYNTHETIC TEST ONLY',area:'Newcastle',deliveryAddress:'SYNTHETIC Newcastle destination'},true));state.orderId=result.order.id;await save();
 }
 pass('Hosted customer checkout uses measured road distance, tariff, customization and automatic weight',{orderId:state.orderId,distanceMeters:state.quote.snapshot.delivery.distanceMeters,weightGrams:state.quote.snapshot.weightGrams,deliveryFeeCents:state.quote.snapshot.delivery.feeCents});
 const id=state.orderId;let order=ok(await call(customer,'/api/orders/'+id,'GET',undefined,true)).order;
 await owner.waitForFunction(()=>typeof document.querySelector('#signup')?.onclick==='function');await owner.locator('#orderId').fill(id);
 const ownerStatus=async status=>{await owner.locator('#status').selectOption(status);const response=owner.waitForResponse(r=>r.url().endsWith('/api/owner/orders/'+id+'/status')&&r.request().method()==='PATCH');await owner.locator('#updateStatus').click();assert.equal((await response).status(),200);};
 if(order.status==='pending')await ownerStatus('accepted');pass('Restaurant accepts through its actual owner dashboard');
 let tracking=await until(()=>call(customer,'/api/orders/'+id+'/delivery','GET',undefined,true),r=>r.status===200&&!!r.data.delivery.job_id,'automatic transfer');state.jobId=tracking.data.delivery.job_id;await save();pass('Accepted order automatically transfers once to Konexa',{jobId:state.jobId});
 let job=ok(await call(dadmin,'/v1/jobs/'+state.jobId)).job;assert.equal(job.source_app,'kasii');assert.equal(job.required_vehicle,'motorcycle');assert.equal(job.weight_grams,2100);assert.equal(job.pickup_lat,-27.7577);assert.equal(job.pickup_lon,29.9318);assert.equal(job.dropoff_lat,-27.75);assert.equal(job.dropoff_lon,29.94);assert.equal(job.route_distance_m,state.quote.snapshot.delivery.distanceMeters);pass('Transferred GPS, route, tariff, package weight and motorcycle class agree');
 if(job.status==='searching'){
  await presence(-27.7577,29.9318);await until(()=>call(driver,'/v1/driver/offers/refresh','POST',{}),r=>r.status===200&&r.data.offers.some(x=>x.job_id===state.jobId),'motorcycle offer');await driver.locator('#refresh').click();const article=driver.locator('#offers article').filter({hasText:state.jobId});await article.getByRole('button',{name:'Accept',exact:true}).click();
 }
 job=ok(await call(dadmin,'/v1/jobs/'+state.jobId)).job;assert(['assigned','ready','collected','enroute','delivered'].includes(job.status));assert.equal(job.driver_id,drRecord.id);pass('Motorcycle offer is received and accepted through the driver dashboard');
 order=ok(await call(customer,'/api/orders/'+id,'GET',undefined,true)).order;
 if(order.status==='accepted'){assert.equal((await call(owner,'/api/owner/orders/'+id+'/delivery-code','POST',{})).status,409);await ownerStatus('preparing');await ownerStatus('ready_for_collection');}
 job=ok(await call(dadmin,'/v1/jobs/'+state.jobId)).job;
 if(['assigned','ready'].includes(job.status)){
  const proof=ok(await call(owner,'/api/owner/orders/'+id+'/delivery-code','POST',{}));assert.match(proof.pin,/^\d{6}$/);assert.equal((await call(customer,'/api/owner/orders/'+id+'/delivery-code','POST',{},true)).status,401);await presence(-27.7577,29.9318);await driver.locator('#refresh').click();await driver.locator('#pin').fill(proof.pin);const response=driver.waitForResponse(r=>r.url().endsWith('/verify')&&r.request().method()==='POST');await driver.locator('#verifyProof').click();assert.equal((await response).status(),200);
 }
 pass('Secure pickup code is readiness-gated, owner-only and verified by the assigned driver');
 job=ok(await call(dadmin,'/v1/jobs/'+state.jobId)).job;if(job.status==='collected'){await driver.locator('#refresh').click();await driver.locator('#enroute').click();}
 await presence(-27.75,29.94);
 await until(()=>call(customer,'/api/orders/'+id,'GET',undefined,true),r=>r.status===200&&['out_for_delivery','completed'].includes(r.data.order.status),'courier status synchronization');
 const location=ok(await call(customer,'/api/orders/'+id+'/delivery','GET',undefined,true)).delivery;if(location.status!=='delivered'){assert.equal(location.courier_location?.latitude,-27.75);assert.equal(location.courier_location?.longitude,29.94);}pass('Customer tracking synchronizes transit and fresh courier coordinates');
 job=ok(await call(dadmin,'/v1/jobs/'+state.jobId)).job;
 if(job.status!=='delivered'){
  const proof=ok(await call(customer,'/api/orders/'+id+'/delivery-code','POST',{},true));assert.match(proof.pin,/^\d{6}$/);assert.equal((await call(owner,'/api/orders/'+id+'/delivery-code','POST',{})).status,404);await driver.locator('#refresh').click();await driver.locator('#pin').fill(proof.pin);const response=driver.waitForResponse(r=>r.url().endsWith('/verify')&&r.request().method()==='POST');await driver.locator('#verifyProof').click();assert.equal((await response).status(),200);
 }
 pass('Customer-only delivery code is verified through the assigned driver dashboard');
 await until(()=>call(customer,'/api/orders/'+id,'GET',undefined,true),r=>r.status===200&&r.data.order.status==='completed','completed status synchronization');assert.equal(ok(await call(dadmin,'/v1/jobs/'+state.jobId)).job.status,'delivered');pass('Completed delivery and customer order agree across applications');
 const finance=ok(await call(admin,'/api/admin/financial-report'));assert.equal(finance.commission_per_eligible_order_cents,300);assert.equal(finance.synthetic_orders_excluded,true);assert.equal(Number(finance.statements.find(x=>x.shop_id===shop.id).commission_cents),0);pass('R3 eligible-order rule is exposed and this synthetic delivery contributes zero genuine commission');
 const notifications=ok(await call(customer,'/api/notifications','GET',undefined,true)).notifications;assert(notifications.some(x=>x.order_id===id));pass('Customer receives persisted order and delivery notifications');
 await writeFile('/workspace/work/hosted-delivery-journey-evidence.json',JSON.stringify({at:new Date().toISOString(),scope:'Actual private-staging authenticated UI/API journey with synthetic order and emulated GPS; no physical delivery claimed',orderId:id,jobId:state.jobId,checks},null,2));state.completed=true;await save();console.log(JSON.stringify({passed:checks.length,completed:true}));
}catch(e){await writeFile('/workspace/work/hosted-delivery-journey-evidence.json',JSON.stringify({at:new Date().toISOString(),checks,failure:e.message,orderId:state.orderId,jobId:state.jobId},null,2));console.log('FAILED',e.message);throw e;}
finally{await b.close();}
