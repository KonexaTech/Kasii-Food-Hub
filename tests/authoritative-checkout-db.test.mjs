import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {authoritativeCheckout,isBusinessOpen} from '../worker/src/authoritative-checkout.js';
import {ownerSettings,validBusinessHours,validMealDetails} from '../worker/src/owner-settings.js';
const shop='10000000-0000-4000-8000-000000000001',meal='20000000-0000-4000-8000-000000000001';
const hours={timezone:'Africa/Johannesburg',weekly:Array.from({length:7},(_,day)=>({day,openMinute:0,closeMinute:1440}))};
test('restaurant hours use South African time and refuse missing or closed configuration',()=>{
 assert.equal(isBusinessOpen({},new Date()),false);assert.equal(isBusinessOpen({...hours,closed:true}),false);
 assert.equal(isBusinessOpen({timezone:'Africa/Johannesburg',weekly:[{day:5,openMinute:0,closeMinute:120}]},new Date('2026-12-03T23:00:00Z')),true);
 assert.equal(isBusinessOpen({timezone:'Africa/Johannesburg',weekly:[{day:4,openMinute:0,closeMinute:120}]},new Date('2026-12-03T23:00:00Z')),false);
});
test('owner settings reject invalid GPS hours, unsafe photo links and forged customization values',()=>{
 assert.equal(validBusinessHours({...hours,closed:false}),true);
 assert.equal(validBusinessHours({...hours,closed:false,weekly:[{day:1,openMinute:1200,closeMinute:100}]}),false);
 const meal={packageWeightGrams:700,stockQuantity:null,category:'traditional',photographUrl:'https://photos.example/meal.jpg',customizations:[{id:'extra',label:'Extra pap',available:true,price_cents:500,weight_grams:100}]};
 assert.equal(validMealDetails(meal),true);
 for(const changed of [{packageWeightGrams:0},{stockQuantity:-1},{photographUrl:'javascript:alert(1)'},{photographUrl:'https://user:password@photos.example/meal.jpg'},{customizations:[...meal.customizations,...meal.customizations]}])assert.equal(validMealDetails({...meal,...changed}),false);
});
test('checkout persists server prices and weights, protects stock, rejects replays with changed details, and isolates guests',async t=>{
 const db=new PGlite();
 try{
  await db.exec('CREATE ROLE kfh_worker NOSUPERUSER NOBYPASSRLS');
  for(const file of (await readdir(new URL('../neon/migrations/',import.meta.url))).filter(f=>/^\d{3}_.*\.sql$/.test(f)).sort())await db.exec(await readFile(new URL('../neon/migrations/'+file,import.meta.url),'utf8'));
  await db.exec('GRANT USAGE ON SCHEMA public TO kfh_worker; GRANT SELECT,INSERT,UPDATE ON ALL TABLES IN SCHEMA public TO kfh_worker;');
  await db.query("INSERT INTO kfh_shops(id,owner_subject,name,area,approved,pickup_lat,pickup_lng,business_hours) VALUES($1,'owner','TEST restaurant','Newcastle',true,-27.75,29.93,$2)",[shop,JSON.stringify(hours)]);
  await db.query("INSERT INTO kfh_menu_items(id,shop_id,name,price_cents,package_weight_grams,stock_quantity,customizations) VALUES($1,$2,'TEST meal',5000,700,3,$3)",[meal,shop,JSON.stringify([{id:'extra',price_cents:500,weight_grams:100,available:true}])]);
  t.mock.method(globalThis,'fetch',async()=>Response.json({code:'Ok',routes:[{distance:3000}],waypoints:[{distance:0},{distance:0}]}));
  const env={DELIVERY_SERVICE_URL:'https://delivery.example.test',DELIVERY_ROUTING_PROVIDER:'osrm-public-staging',DELIVERY_DISPATCH_ENABLED:'true',DELIVERY_STAGING_TARIFF:await readFile(new URL('../staging/tariff.json',import.meta.url),'utf8')};
  const call=async(subject,path,body,method='POST')=>{
   await db.exec('SET ROLE kfh_worker');await db.query("SELECT set_config('app.current_subject',$1,false)",[subject]);
   try{const handler=path.startsWith('/api/owner/')?ownerSettings:authoritativeCheckout;const response=await handler(new Request('https://kasii.test'+path,{method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined}),env,async(_,callback)=>callback(db),subject);return {status:response.status,data:await response.json()};}finally{await db.exec('RESET ROLE');}
  };
  const quoteBody={shopId:shop,fulfillmentType:'pickup',items:[{itemId:meal,quantity:2,options:['extra'],price_cents:1}],totalCents:1};
  const quote=await call('guest:one','/api/quotes',quoteBody);assert.equal(quote.status,201);
  assert.equal(quote.data.quote.snapshot.totalCents,11000);assert.equal(quote.data.quote.snapshot.weightGrams,1600);
  const details={requestId:crypto.randomUUID(),quoteId:quote.data.quote.id,customerName:'Test Guest',customerPhone:'synthetic',area:'Newcastle',deliveryAddress:''};
  assert.equal((await call('guest:two','/api/checkout',details)).status,409);
  const placed=await call('guest:one','/api/checkout',{...details,totalCents:1,test_order:false});assert.equal(placed.status,201,JSON.stringify(placed));
  assert.equal(placed.data.order.total_cents,11000);
  assert.equal((await db.query('SELECT stock_quantity FROM kfh_menu_items WHERE id=$1',[meal])).rows[0].stock_quantity,1);
  const replay=await call('guest:one','/api/checkout',details);assert.equal(replay.status,200);assert.equal(replay.data.order.id,placed.data.order.id);
  assert.equal((await call('guest:one','/api/checkout',{...details,customerName:'Changed Guest'})).status,409);
  assert.equal((await call('guest:one','/api/checkout',{...details,requestId:crypto.randomUUID()})).status,409);
  assert.equal((await db.query('SELECT test_order,package_weight_grams FROM kfh_orders WHERE id=$1',[placed.data.order.id])).rows[0].test_order,true);
  assert.equal(Number((await db.query('SELECT count(*) AS n FROM kfh_orders')).rows[0].n),1);
  assert.equal((await call('guest:one','/api/quotes',quoteBody)).status,409,'stock cannot be oversold');
  const delivery=await call('guest:one','/api/quotes',{...quoteBody,items:[{itemId:meal,quantity:1}],fulfillmentType:'delivery',destination:{lat:-27.76,lng:29.94}});assert.equal(delivery.status,201);
  assert.equal(delivery.data.quote.snapshot.delivery.vehicle,'motorcycle');
  const deliveredOrder=await call('guest:one','/api/checkout',{...details,requestId:crypto.randomUUID(),quoteId:delivery.data.quote.id,deliveryAddress:'TEST ONLY destination'});assert.equal(deliveredOrder.status,201,JSON.stringify(deliveredOrder));
  const dispatch=(await db.query('SELECT * FROM kfh_delivery_quotes WHERE order_id=$1',[deliveredOrder.data.order.id])).rows[0];
  assert.equal(dispatch.payment_verified,false);assert.equal(dispatch.test_quote,true);assert.equal(dispatch.cash_on_delivery_approved,true);
  await db.exec("SET ROLE kfh_worker; SELECT set_config('app.current_subject','guest:one',false)");
  await db.query("SELECT set_config('app.reserve_quote',$1,false),set_config('app.reserve_order',$2,false)",[delivery.data.quote.id,deliveredOrder.data.order.id]);
  await assert.rejects(db.query('UPDATE kfh_menu_items SET price_cents=1 WHERE id=$1',[meal]),/Only an owned order|row-level security/);
  await db.exec('RESET ROLE');
  assert.equal((await db.query('SELECT price_cents FROM kfh_menu_items WHERE id=$1',[meal])).rows[0].price_cents,5000);
  await db.exec("SET ROLE kfh_worker; SELECT set_config('app.current_subject','owner',false)");
  await db.query("UPDATE kfh_orders SET status='rejected' WHERE id=$1",[placed.data.order.id]);
  assert.equal((await db.query('SELECT stock_quantity FROM kfh_menu_items WHERE id=$1',[meal])).rows[0].stock_quantity,2,'rejection releases only the reserved meal quantity');
  await db.query("UPDATE kfh_orders SET status='rejected' WHERE id=$1",[placed.data.order.id]);
  assert.equal((await db.query('SELECT stock_quantity FROM kfh_menu_items WHERE id=$1',[meal])).rows[0].stock_quantity,2,'replayed rejection cannot double-restock');
  await db.exec('RESET ROLE');
  const mealDetails={packageWeightGrams:900,stockQuantity:12,category:'traditional',photographUrl:'https://photos.example/meal.jpg',customizations:[]};
  assert.equal((await call('outsider','/api/owner/menu/'+meal+'/details',mealDetails,'PATCH')).status,404);
  assert.equal((await call('owner','/api/owner/menu/'+meal+'/details',mealDetails,'PATCH')).status,200);
  assert.equal((await db.query('SELECT package_weight_grams,stock_quantity FROM kfh_menu_items WHERE id=$1',[meal])).rows[0].stock_quantity,12);
  const settings={pickupLat:-27.75,pickupLng:29.93,address:'TEST restaurant pickup',phone:'synthetic',businessHours:{...hours,closed:true}};
  assert.equal((await call('outsider','/api/owner/shops/'+shop+'/settings',settings,'PATCH')).status,404);
  assert.equal((await call('owner','/api/owner/shops/'+shop+'/settings',settings,'PATCH')).status,200);
  assert.equal((await call('guest:one','/api/quotes',quoteBody)).status,409,'owner closure stops ordering');
 }finally{await db.close();}
});
