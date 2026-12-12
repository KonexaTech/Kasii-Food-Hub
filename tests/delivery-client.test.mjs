import test from 'node:test';import assert from 'node:assert/strict';import {deliveryRequest,privateAccessReady} from '../worker/src/delivery-client.js';
test('Cloudflare-compatible delivery transport never follows redirects carrying source or Access credentials',async t=>{
 const calls=[];t.mock.method(globalThis,'fetch',async(url,options)=>{calls.push({url,options});return Response.json({error:'redirected'},{status:302,headers:{location:'https://untrusted.invalid/collect'}});});
 const result=await deliveryRequest({DELIVERY_SERVICE_URL:'https://delivery.example.test',DELIVERY_INTAKE_SECRET:'SYNTHETIC-only-integration-secret-over-32-bytes',DELIVERY_CF_ACCESS_CLIENT_ID:'SYNTHETIC-client-id',DELIVERY_CF_ACCESS_CLIENT_SECRET:'SYNTHETIC-client-secret'},'/v1/delivery/jobs','konexa-delivery-v1',{version:1,source_order_id:'synthetic-order'});
 assert.equal(result.status,302);assert.equal(calls.length,1);assert.equal(calls[0].url,'https://delivery.example.test/v1/delivery/jobs');assert.equal(calls[0].options.redirect,'manual');assert.equal(calls[0].options.headers['CF-Access-Client-Secret'],'SYNTHETIC-client-secret');
});

test('private delivery access fails closed before expiry and without either secret',()=>{
 const now=Date.now(),env={DELIVERY_SERVICE_URL:'https://konexa-delivery-private-staging.pages.dev',DELIVERY_CF_ACCESS_CLIENT_ID:'SYNTHETIC-client-id',DELIVERY_CF_ACCESS_CLIENT_SECRET:'SYNTHETIC-client-secret',DELIVERY_ACCESS_EXPIRES_AT:new Date(now+60000).toISOString()};
 assert.equal(privateAccessReady(env,now),true);
 for(const patch of [{DELIVERY_CF_ACCESS_CLIENT_ID:''},{DELIVERY_CF_ACCESS_CLIENT_SECRET:''},{DELIVERY_ACCESS_EXPIRES_AT:'invalid'},{DELIVERY_ACCESS_EXPIRES_AT:new Date(now-1).toISOString()}])assert.equal(privateAccessReady({...env,...patch},now),false);
});

test('canonical private origin cannot bypass Access expiry with a trailing slash or alternate URL spelling',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json({});});
 const base={DELIVERY_INTAKE_SECRET:'SYNTHETIC-only-integration-secret-over-32-bytes',DELIVERY_CF_ACCESS_CLIENT_ID:'SYNTHETIC-client-id',DELIVERY_CF_ACCESS_CLIENT_SECRET:'SYNTHETIC-client-secret',DELIVERY_ACCESS_EXPIRES_AT:new Date(Date.now()-60000).toISOString()};
 for(const url of ['https://konexa-delivery-private-staging.pages.dev/','https://KONEXA-DELIVERY-PRIVATE-STAGING.pages.dev:443/']){
  assert.equal(privateAccessReady({...base,DELIVERY_SERVICE_URL:url}),false);
  await assert.rejects(deliveryRequest({...base,DELIVERY_SERVICE_URL:url},'/v1/delivery/jobs','konexa-delivery-v1',{}));
 }
 for(const url of ['http://delivery.example.test','https://user:password@delivery.example.test','https://delivery.example.test/unexpected','https://delivery.example.test/?token=example'])assert.equal(privateAccessReady({...base,DELIVERY_SERVICE_URL:url}),false);
 assert.equal(calls,0,'invalid configuration must not send credentials');
});
