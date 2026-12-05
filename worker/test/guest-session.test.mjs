import test from 'node:test';
import assert from 'node:assert/strict';
import {issueGuestSession,verifiedGuestSubject,guestCustomerRoute} from '../src/guest-session.js';
import {orderSubject} from '../src/order-identity.js';
import {createQaProxy} from '../../staging/qa-proxy.js';
import worker from '../src/index.js';
const env={GUEST_SESSION_SECRET:'synthetic-unit-fixture-secret-32-bytes-long'};
const now=1800000000;
const request=(cookie,path='/api/orders/mine',method='GET',headers={})=>new Request('https://kasii.example'+path,{method,headers:{cookie,...headers}});
test('guest sessions are signed, purpose scoped, expiring and isolated',async()=>{
  const first=await issueGuestSession(env,now),second=await issueGuestSession(env,now);
  assert.notEqual(first.subject,second.subject);
  assert.match(first.cookie,/; Path=\/; Max-Age=604800; HttpOnly; Secure; SameSite=Strict$/);
  const cookie=first.cookie.split(';')[0];
  assert.equal(await verifiedGuestSubject(request(cookie),env,now),first.subject);
  assert.equal(await verifiedGuestSubject(request(cookie),env,now+604800),null);
  assert.equal(await verifiedGuestSubject(request(cookie),env,now-1),null);
  assert.equal(await verifiedGuestSubject(request(cookie+'; '+cookie),env,now),null);
  assert.equal(await verifiedGuestSubject(request(cookie.replace(/.$/,'x')),env,now),null);
  assert.equal(await verifiedGuestSubject(request(cookie),{GUEST_SESSION_SECRET:'other-strong-fixture-secret-value-32-bytes'},now),null);
  await assert.rejects(issueGuestSession({}),/not configured/);
});
test('guest identity cannot enter owner/admin/me routes or downgrade an invalid bearer',async()=>{
  const session=await issueGuestSession(env),cookie=session.cookie.split(';')[0];
  assert.equal(await orderSubject(request(cookie),env),session.subject);
  for(const path of ['/api/admin/orders','/api/owner/orders','/api/me','/api/shop-applications']){
    assert.equal(guestCustomerRoute(request(cookie,path)),false);
    assert.equal(await orderSubject(request(cookie,path),env),null);
  }
  assert.equal(await orderSubject(request(cookie,'/api/orders/mine','GET',{authorization:'Bearer invalid'}),env),null);
});
test('private proxy transports only guest cookie and rejects cross-site mutations',async()=>{
  const siteOrigin='https://kasii.example';
  const proxy=createQaProxy({siteOrigin,apiUrl:'https://api.example',authUrl:'https://auth.example/auth',sourceCommit:'a'.repeat(40)});
  const calls=[];
  const binding={QA_API:{fetch:async(url,options)=>{calls.push(options);return Response.json({guest:true},{status:201,headers:{'set-cookie':'__Host-kfh_guest=fixture; Path=/; HttpOnly; Secure; SameSite=Strict'}});}}};
  const response=await proxy.fetch(request('CF_Authorization=private; neon_session=private; __Host-kfh_guest=fixture','/api/guest-session','POST',{origin:siteOrigin}),binding);
  assert.equal(response.status,201);
  assert.equal(calls[0].headers.get('cookie'),'__Host-kfh_guest=fixture');
  assert.equal(calls[0].headers.get('origin'),siteOrigin);
  assert.match(response.headers.get('set-cookie'),/^__Host-kfh_guest=/);
  const denied=await proxy.fetch(request('','/api/orders','POST',{'sec-fetch-site':'cross-site'}),binding);
  assert.equal(denied.status,403);assert.equal(calls.length,1);
});
test('guest logout expires the HttpOnly cookie and requires an allowed origin',async()=>{
 const origin='https://kasii-food-hub-neon-staging.pages.dev';
 const env={NEON_ONLY_MODE:'true',ALLOWED_ORIGINS:origin};
 const response=await worker.fetch(new Request(origin+'/api/guest-session/logout',{method:'POST',headers:{origin}}),env);
 assert.equal(response.status,200);assert.match(response.headers.get('set-cookie'),/^__Host-kfh_guest=; Path=\/; Max-Age=0; HttpOnly; Secure;/);
 assert.equal((await worker.fetch(new Request(origin+'/api/guest-session/logout',{method:'POST'}),env)).status,403);
});
test('oversized request streams are rejected before authentication or database work',async()=>{
 const request=new Request('https://kasii-food-hub-neon-staging.pages.dev/api/orders',{method:'POST',body:'x'.repeat(65537)});
 const response=await worker.fetch(request,{NEON_ONLY_MODE:'true'});
 assert.equal(response.status,413);
});
