import test from 'node:test';import assert from 'node:assert/strict';import {deliveryRequest} from '../worker/src/delivery-client.js';
test('Cloudflare-compatible delivery transport never follows redirects carrying source or Access credentials',async t=>{
 const calls=[];t.mock.method(globalThis,'fetch',async(url,options)=>{calls.push({url,options});return Response.json({error:'redirected'},{status:302,headers:{location:'https://untrusted.invalid/collect'}});});
 const result=await deliveryRequest({DELIVERY_SERVICE_URL:'https://delivery.example.test',DELIVERY_INTAKE_SECRET:'SYNTHETIC-only-integration-secret-over-32-bytes',DELIVERY_CF_ACCESS_CLIENT_ID:'SYNTHETIC-client-id',DELIVERY_CF_ACCESS_CLIENT_SECRET:'SYNTHETIC-client-secret'},'/v1/delivery/jobs','konexa-delivery-v1',{version:1,source_order_id:'synthetic-order'});
 assert.equal(result.status,302);assert.equal(calls.length,1);assert.equal(calls[0].url,'https://delivery.example.test/v1/delivery/jobs');assert.equal(calls[0].options.redirect,'manual');assert.equal(calls[0].options.headers['CF-Access-Client-Secret'],'SYNTHETIC-client-secret');
});
