// Opt-in server-code/real-Neon component checks. Does not test hosted HTTP, Access or Neon Auth login.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {randomBytes,randomUUID} from 'node:crypto';
import {Pool,neonConfig} from '@neondatabase/serverless';
import WebSocket from 'ws';
import {HttpsProxyAgent} from 'https-proxy-agent';
import {neonApi} from '../../worker/src/neon-api.js';
import {issueGuestSession} from '../../worker/src/guest-session.js';
import {orderSubject} from '../../worker/src/order-identity.js';
import {assertNeonConnectionTarget} from '../../worker/src/neon-host.js';
const [databaseFile,stateFile,evidenceFile]=process.argv.slice(2);
if(!databaseFile||!stateFile||!evidenceFile)throw Error('Provide private database, private resumable state and evidence file paths');
const {connectionString}=JSON.parse(await readFile(databaseFile,'utf8'));
assertNeonConnectionTarget(connectionString,'ep-calm-sea-bdye9zrl.c-8.us-east-2.aws.neon.tech','kfh_worker');
const proxy=process.env.HTTPS_PROXY||process.env.https_proxy;
const agent=proxy?new HttpsProxyAgent(proxy):undefined;
neonConfig.webSocketConstructor=class extends WebSocket{constructor(address,protocols,options){super(address,protocols,{...options,...(agent?{agent}:{})});}};
const pool=new Pool({connectionString,max:1,connectionTimeoutMillis:15000});
let phase='database_health',state;
const checks=[];
const pass=name=>checks.push({name,status:'PASS'});
const env={NEON_AUTH_URL:'https://ep-calm-sea-bdye9zrl.neonauth.c-8.us-east-2.aws.neon.tech/neondb/auth',DELIVERY_DISPATCH_ENABLED:'false'};
const save=()=>writeFile(stateFile,JSON.stringify(state,null,2)+'\n',{mode:0o600});
try{
 const identity=(await pool.query('SELECT current_user AS role,current_database() AS database,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user')).rows[0];
 assert.equal(identity.role,'kfh_worker');assert.equal(identity.database,'neondb');assert.equal(identity.rolsuper,false);assert.equal(identity.rolbypassrls,false);pass('restricted QA database role');
 try{state=JSON.parse(await readFile(stateFile,'utf8'));}catch{
  const secret=randomBytes(48).toString('hex');const session=await issueGuestSession({GUEST_SESSION_SECRET:secret});
  state={secret,cookie:session.cookie.split(';')[0],subject:session.subject,requestId:randomUUID(),cateringId:randomUUID(),bookingId:randomUUID(),eventAt:new Date(Date.now()+3*86400000).toISOString()};await save();
 }
 env.GUEST_SESSION_SECRET=state.secret;
 const call=async(path,method='GET',body,cookie=state.cookie)=>{
  const request=new Request('https://kasii-food-hub-neon-staging.pages.dev'+path,{method,headers:{cookie,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});
  const response=await neonApi(request,env,async(_,callback)=>{
   const client=await pool.connect();
   try{await client.query("SELECT set_config('app.current_subject',$1,false)",[await orderSubject(request,env)||'']);return await callback(client);}finally{client.release();}
  });
  return {status:response.status,data:await response.json()};
 };
 phase='guest_quotation';
 if(!state.quoteId){
  const quoted=await call('/api/quotes','POST',{shopId:'9b327415-cc91-46ed-83b6-9f0ba1f3f815',fulfillmentType:'pickup',items:[{itemId:'45b70acf-093d-43d9-921b-bbb900fc08ca',quantity:2,options:['extra-pap'],price_cents:1}],totalCents:1});
  assert.equal(quoted.status,201);assert.equal(quoted.data.quote.snapshot.totalCents,15000);assert.equal(quoted.data.quote.snapshot.weightGrams,2100);state.quoteId=quoted.data.quote.id;await save();
 }
 pass('guest server-issued price/customization/weight quote');
 phase='guest_checkout';
 const body={requestId:state.requestId,quoteId:state.quoteId,customerName:'TEST ONLY — Neon component check',customerPhone:'SYNTHETIC ONLY',area:'Newcastle',deliveryAddress:'',totalCents:1,test_order:false};
 const placed=await call('/api/checkout','POST',body);assert([200,201].includes(placed.status));assert.equal(placed.data.order.total_cents,15000);state.orderId=placed.data.order.id;await save();pass('guest pickup checkout');
 const replay=await call('/api/checkout','POST',body);assert.equal(replay.status,200);assert.equal(replay.data.order.id,state.orderId);assert.equal(replay.data.replayed,true);pass('same request returns original order');
 const changed=await call('/api/checkout','POST',{...body,customerName:'TEST ONLY altered retry'});assert.equal(changed.status,409);pass('changed retry rejected');
 phase='guest_isolation';
 const outsider=await issueGuestSession(env);const denied=await call('/api/orders/'+state.orderId,'GET',undefined,outsider.cookie.split(';')[0]);assert.equal(denied.status,404);pass('other guest cannot read order');
 const own=await call('/api/orders/'+state.orderId);assert.equal(own.status,200);pass('own guest tracking is readable');
 phase='catering_booking';
 for(const [kind,requestId]of [['catering',state.cateringId],['booking',state.bookingId]]){
  const result=await call('/api/service-requests','POST',{requestId,shopId:'9b327415-cc91-46ed-83b6-9f0ba1f3f815',kind,customerName:'TEST ONLY — Neon component check',customerPhone:'SYNTHETIC ONLY',eventAt:state.eventAt,guests:10,requirements:'TEST ONLY. No genuine event, payment or fulfilment requested.'});
  assert([200,201].includes(result.status));pass(kind+' request persisted');
 }
 phase='synthetic_provenance';
 const client=await pool.connect();try{
  await client.query("SELECT set_config('app.current_subject',$1,false)",[state.subject]);
  const row=(await client.query('SELECT test_order,status,package_weight_grams FROM kfh_orders WHERE id=$1',[state.orderId])).rows[0];assert.equal(row.test_order,true);assert.equal(row.status,'pending');assert.equal(row.package_weight_grams,2100);pass('synthetic provenance forced and no completion fabricated');
 }finally{client.release();}
 const report={scope:'Real dedicated Neon QA database with local repository server handlers. Hosted HTTP, Cloudflare Access, Neon Auth login and delivery completion NOT_TESTED.',project:'polished-dew-44314985',branch:'br-sweet-voice-bd6rnmjd',recordedAt:new Date().toISOString(),checks,orderId:state.orderId,quoteId:state.quoteId,syntheticRecordsRetained:true};
 await writeFile(evidenceFile,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({scope:'live Neon component checks only',passed:checks.length,evidenceFile,hostedAcceptance:'NOT_TESTED'}));
}catch(error){console.error(JSON.stringify({phase,errorType:error.name,code:error.code||'ASSERTION_OR_TRANSPORT_FAILURE',passedBeforeFailure:checks.length}));process.exitCode=1;}
finally{await pool.end();}
