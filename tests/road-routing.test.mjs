import test from 'node:test';import assert from 'node:assert/strict';import {roadRoute} from '../worker/src/road-routing.js';
const env={DELIVERY_ROUTING_PROVIDER:'osrm-public-staging'},pickup={lat:-27.7577,lng:29.9318},destination={lat:-27.75,lng:29.94};
function database(){let cache;return {query:async(sql,params)=>{if(sql.startsWith('SELECT'))return {rows:cache?[cache]:[]};if(sql.startsWith('UPDATE'))return {rows:[{provider:'osrm-public-staging'}]};cache={distance_m:params[1],observed_at:params[2]};return {rows:[]};}};}
test('road route uses a pinned HTTPS provider, bounded snap distance and cached measured metres',async t=>{
 let requests=0;t.mock.method(globalThis,'fetch',async(url,options)=>{requests++;assert(url.startsWith('https://routing.openstreetmap.de/routed-car/route/v1/driving/'));assert.equal(options.redirect,'manual');assert.equal(options.headers['user-agent'],'KasiiFoodHubPrivateStaging/1.0');return Response.json({code:'Ok',routes:[{distance:1358.1}],waypoints:[{distance:9},{distance:41}]});});
 const db=database(),first=await roadRoute(env,db,pickup,destination);assert.equal(first.distanceMeters,1359);assert.equal(first.provider,'osrm-public-staging');assert.deepEqual(await roadRoute(env,db,pickup,destination),first);assert.equal(requests,1);
});
test('routing failures never substitute a straight line or trust off-road coordinates',async t=>{
 for(const result of [()=>{throw Error('UNIT unavailable');},()=>Response.json({code:'NoRoute'}),()=>Response.json({code:'Ok',routes:[{distance:1400}],waypoints:[{distance:900},{distance:0}]}),()=>Response.json({code:'Ok',routes:[{distance:1}],waypoints:[{distance:0},{distance:0}]})]){t.mock.method(globalThis,'fetch',async()=>result());await assert.rejects(roadRoute(env,database(),pickup,destination),/unavailable|reliable road route/);t.mock.restoreAll();}
 await assert.rejects(roadRoute({},database(),pickup,destination),/not configured/);
 await assert.rejects(roadRoute(env,{query:async sql=>({rows:[]})},pickup,destination),/busy/);
});
