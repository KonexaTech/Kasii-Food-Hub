import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFile,readdir} from 'node:fs/promises';import {createHash,createHmac} from 'node:crypto';
import {cancelDelivery} from '../worker/src/delivery-cancellation.js';
const shop='10000000-0000-4000-8000-000000000001',meal='20000000-0000-4000-8000-000000000001',job='30000000-0000-4000-8000-000000000001';
test('owner cancellation requires remote proof, survives lost acknowledgement, stops dispatch and releases stock once under RLS',async t=>{
 const db=new PGlite();try{
  await db.exec('CREATE ROLE kfh_worker NOSUPERUSER NOBYPASSRLS');for(const f of (await readdir('neon/migrations')).filter(f=>/^\d{3}_.*sql$/.test(f)).sort())await db.exec(await readFile('neon/migrations/'+f,'utf8'));
  await db.exec('GRANT USAGE ON SCHEMA public TO kfh_worker;GRANT SELECT,INSERT,UPDATE ON ALL TABLES IN SCHEMA public TO kfh_worker');
  await db.query("INSERT INTO kfh_shops(id,owner_subject,name,area,approved) VALUES($1,'owner','UNIT TEST','Newcastle',true)",[shop]);
  await db.query("INSERT INTO kfh_menu_items(id,shop_id,name,price_cents,stock_quantity) VALUES($1,$2,'UNIT TEST',6500,3)",[meal,shop]);
  const quote=(await db.query("INSERT INTO kfh_checkout_quotes(customer_subject,shop_id,fulfillment_type,snapshot) VALUES('buyer',$1,'delivery','{}') RETURNING id",[shop])).rows[0].id;
  const id=(await db.query("INSERT INTO kfh_orders(order_number,shop_id,customer_subject,customer_name,customer_phone,area,fulfillment_type,subtotal_cents,total_cents,test_order,checkout_quote_id) VALUES('UNIT CANCEL',$1,'buyer','UNIT TEST','UNIT TEST','Newcastle','delivery',13000,13000,true,$2) RETURNING id",[shop,quote])).rows[0].id;
  await db.query("INSERT INTO kfh_order_items(order_id,menu_item_id,item_name,unit_price_cents,quantity) VALUES($1,$2,'UNIT TEST',6500,2)",[id,meal]);
  await db.query("INSERT INTO kfh_delivery_quotes(order_id,pickup_lat,pickup_lon,dropoff_lat,dropoff_lon,route_distance_m,distance_method,weight_grams,fee_cents,payout_cents,approved_by) VALUES($1,-27.75,29.93,-27.76,29.94,1500,'gps_straight_line_estimate',850,0,0,'test')",[id]);await db.query("UPDATE kfh_orders SET status='accepted' WHERE id=$1",[id]);
  const scoped=subject=>async(_,fn)=>{await db.exec('SET ROLE kfh_worker');await db.query("SELECT set_config('app.current_subject',$1,false)",[subject]);try{return await fn(db);}finally{await db.exec('RESET ROLE');}};
  const secret='UNIT-TEST-ONLY-source-cancellation-key-over-32-bytes',env={DELIVERY_SOURCE_LOOKUP_ENABLED:'true',DELIVERY_INTAKE_SECRET:secret,DELIVERY_SERVICE_URL:'https://konexa-delivery-private-staging.pages.dev',DELIVERY_DISPATCH_ENABLED:'false',DELIVERY_CF_ACCESS_CLIENT_ID:'SYNTHETIC-test-client-id',DELIVERY_CF_ACCESS_CLIENT_SECRET:'SYNTHETIC-test-client-secret',DELIVERY_ACCESS_EXPIRES_AT:new Date(Date.now()+3600000).toISOString()};
  let calls=0;t.mock.method(globalThis,'fetch',async(url,options)=>{calls++;assert.equal(url,env.DELIVERY_SERVICE_URL+'/v1/delivery/jobs');assert.deepEqual(JSON.parse(options.body),{version:1,source_order_id:id,operation:'cancel'});const ts=options.headers['x-konexa-timestamp'];assert.equal(options.headers['x-konexa-signature'],'v1='+createHmac('sha256',secret).update(['konexa-delivery-v1','POST','/v1/delivery/jobs','kasii',ts,createHash('sha256').update(options.body).digest('hex')].join('\n')).digest('hex'));if(calls===1)throw Error('UNIT lost ack after remote cancellation');return Response.json({status:'cancelled',job_id:job});});
  assert.equal((await cancelDelivery(env,scoped('outsider'),id,'outsider')).status,404);assert.equal(calls,0);
  assert.equal((await cancelDelivery(env,scoped('owner'),id,'owner')).status,503);assert.equal((await db.query('SELECT status FROM kfh_orders WHERE id=$1',[id])).rows[0].status,'accepted');
  assert.equal((await cancelDelivery(env,scoped('owner'),id,'owner')).status,200);
  assert.equal((await db.query('SELECT stock_quantity FROM kfh_menu_items WHERE id=$1',[meal])).rows[0].stock_quantity,5);
  assert.equal((await db.query('SELECT state FROM kfh_delivery_queue WHERE order_id=$1',[id])).rows[0].state,'blocked');
  assert.equal((await cancelDelivery(env,scoped('owner'),id,'owner')).status,200);assert.equal(calls,2);assert.equal((await db.query('SELECT stock_quantity FROM kfh_menu_items WHERE id=$1',[meal])).rows[0].stock_quantity,5);
 }finally{await db.close();}
});
