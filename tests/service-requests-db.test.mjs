import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {serviceRequests,validateServiceRequest,serviceTransition} from '../worker/src/service-requests.js';
const shop='10000000-0000-4000-8000-000000000001';
const requestId='20000000-0000-4000-8000-000000000001';
test('booking validation and quotation expiry reject invalid data',()=>{
  const now=Date.now(),data={requestId,shopId:shop,kind:'catering',customerName:'Test Customer',customerPhone:'synthetic',eventAt:new Date(now+86400000).toISOString(),guests:20,requirements:'Synthetic test only'};
  assert.equal(validateServiceRequest(data,now),true);
  for(const change of [{eventAt:new Date(now-1).toISOString()},{guests:0},{requirements:''},{kind:'admin'},{shopId:null}])assert.equal(validateServiceRequest({...data,...change},now),false);
  assert.equal(serviceTransition({status:'quoted',quoted_cents:1000,event_at:data.eventAt,quote_expires_at:new Date(now-1).toISOString()},{status:'accepted'},false,now),false);
  assert.equal(serviceTransition({status:'requested'},{status:'confirmed'},true,now),false);
});
test('catering quote and booking persist with participant RLS, idempotency, state guards and genuine commission filtering',async()=>{
  const db=new PGlite();
  try{
    for(const file of ['001_kota_connect.sql','002_order_status_events.sql','003_commission_ledger.sql','003_order_idempotency.sql','004_commission_integrity.sql','005_order_status_transitions.sql','006_admin_authorization.sql','007_fresh_shop_applications_notifications.sql','008_disable_launch_commission.sql','008_kfh_row_level_security.sql'])await db.exec(await readFile(new URL('../neon/migrations/'+file,import.meta.url),'utf8'));
    await db.exec('CREATE ROLE kfh_worker NOSUPERUSER NOBYPASSRLS; GRANT USAGE ON SCHEMA public TO kfh_worker; GRANT SELECT,INSERT,UPDATE ON ALL TABLES IN SCHEMA public TO kfh_worker;');
    await db.exec(await readFile(new URL('../neon/migrations/014_controlled_beta_catalogue.sql',import.meta.url),'utf8'));
    await db.query("INSERT INTO kfh_shops(id,owner_subject,name,area,approved) VALUES($1,'owner','Synthetic restaurant','Newcastle',true)",[shop]);
    const call=async(subject,method,body,id='')=>{
      await db.exec('SET ROLE kfh_worker');
      await db.query("SELECT set_config('app.current_subject',$1,false)",[subject]);
      const client={query:async(...args)=>{const result=await db.query(...args);return {...result,rowCount:result.affectedRows??result.rows.length};}};
      const response=await serviceRequests(new Request('https://kasii.test/api/service-requests'+(id?'/'+id:''),{method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined}),{},async(_,callback)=>callback(client),subject);
      await db.exec('RESET ROLE');return {status:response.status,data:await response.json()};
    };
    const now=Date.now(),body={requestId,shopId:shop,kind:'catering',customerName:'Test Customer',customerPhone:'synthetic',eventAt:new Date(now+86400000).toISOString(),guests:20,requirements:'Synthetic test only'};
    const created=await call('guest:customer','POST',body);assert.equal(created.status,201);
    const id=created.data.request.id;
    assert.equal((await call('guest:customer','POST',body)).status,200);
    assert.equal((await call('guest:customer','POST',{...body,guests:21})).status,409);
    assert.equal((await call('outsider','GET')).data.requests.length,0);
    assert.equal((await call('outsider','PATCH',{status:'cancelled'},id)).status,404);
    assert.equal((await call('guest:customer','PATCH',{status:'quoted',quotedCents:1},id)).status,409);
    const quoted=await call('owner','PATCH',{status:'quoted',quotedCents:150000,expiresAt:new Date(now+3600000).toISOString(),note:'Synthetic quotation'},id);
    assert.equal(quoted.status,200);assert.equal(quoted.data.request.quoted_cents,150000);
    assert.equal((await call('owner','PATCH',{status:'accepted'},id)).status,409);
    assert.equal((await call('guest:customer','PATCH',{status:'accepted'},id)).status,200);
    assert.equal((await call('owner','PATCH',{status:'confirmed'},id)).status,200);
    assert.equal((await call('guest:customer','PATCH',{status:'cancelled'},id)).status,409);
    const booking=await call('guest:customer','POST',{...body,requestId:crypto.randomUUID(),kind:'booking'});assert.equal(booking.status,201);
    assert.equal((await call('owner','GET')).data.requests.length,2);
    // Direct SQL under a restricted runtime cannot insert another customer's request.
    await db.exec("SET ROLE kfh_worker; SELECT set_config('app.current_subject','outsider',false)");
    await assert.rejects(db.query("INSERT INTO kfh_service_requests(request_id,customer_subject,shop_id,kind,customer_name,customer_phone,event_at,guests,requirements) VALUES($1,'guest:customer',$2,'booking','Test','test',now()+interval '1 day',1,'test')",[crypto.randomUUID(),shop]),/row-level security/);
    await db.exec('RESET ROLE');
    for(const [number,test,verified,eligible] of [['genuine',false,true,true],['synthetic',true,true,true],['unverified',false,false,true],['ineligible',false,true,false]])await db.query("INSERT INTO kfh_orders(order_number,shop_id,customer_subject,customer_name,customer_phone,area,fulfillment_type,status,subtotal_cents,total_cents,test_order,completion_verified,commission_eligible) VALUES($1,$2,'customer','Test','test','Newcastle','pickup','completed',100,100,$3,$4,$5)",[number,shop,test,verified,eligible]);
    const report=(await db.query('SELECT * FROM kfh_beta_commission_report')).rows[0];
    assert.equal(report.completed_eligible_orders,1);assert.equal(Number(report.commission_cents),300);
  }finally{await db.close();}
});
