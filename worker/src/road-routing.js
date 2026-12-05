import {CheckoutError,gpsDistanceMeters} from './fulfillment.js';
const provider='osrm-public-staging';
export async function roadRoute(env,db,pickup,destination){
 if(env.DELIVERY_ROUTING_PROVIDER!==provider)throw new CheckoutError('Road routing is not configured');
 const straight=gpsDistanceMeters(pickup,destination);
 const coords=[pickup.lng,pickup.lat,destination.lng,destination.lat].map(x=>x.toFixed(5));
 const routeKey=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(coords.join(','))))].map(x=>x.toString(16).padStart(2,'0')).join('');
 const cached=(await db.query("SELECT distance_m,observed_at FROM kfh_road_route_cache WHERE customer_subject=NULLIF(current_setting('app.current_subject',true),'') AND route_key=$1 AND observed_at>now()-interval '15 minutes'",[routeKey])).rows[0];
 if(cached)return {distanceMeters:cached.distance_m,provider,observedAt:new Date(cached.observed_at).toISOString()};
 // One request/second across this QA database, including upstream failures.
 const lease=(await db.query("UPDATE kfh_route_provider_state SET last_request_at=clock_timestamp() WHERE provider=$1 AND last_request_at<clock_timestamp()-interval '1 second' RETURNING provider",[provider])).rows.length;
 if(!lease)throw new CheckoutError('Road quotation is busy; retry shortly');
 let data,upstreamStatus=null;const started=Date.now();try{
  const response=await fetch('https://routing.openstreetmap.de/routed-car/route/v1/driving/'+coords[0]+','+coords[1]+';'+coords[2]+','+coords[3]+'?overview=false&alternatives=false&steps=false',{headers:{accept:'application/json','user-agent':'KasiiFoodHubPrivateStaging/1.0'},redirect:'manual',signal:AbortSignal.timeout(15000)});
  upstreamStatus=response.status;
  if(!response.ok){await response.body?.cancel();throw Error('Routing unavailable');}
  const reader=response.body.getReader();let size=0,parts=[];try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>16384)throw Error('Invalid route response');parts.push(value);}}finally{await reader.cancel().catch(()=>{});}
  const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}data=JSON.parse(new TextDecoder().decode(bytes));
 }catch(error){console.warn('road-routing-unavailable',{upstreamStatus,elapsedMs:Date.now()-started,kind:['TimeoutError','AbortError','TypeError','SyntaxError'].includes(error?.name)?error.name:'upstream_response'});throw new CheckoutError('Road routing is temporarily unavailable; no estimated fee was substituted');}
 const distance=data?.routes?.[0]?.distance,snaps=data?.waypoints;
 if(data?.code!=='Ok'||!Number.isFinite(distance)||distance<1||distance>100000||!Array.isArray(snaps)||snaps.length!==2||snaps.some(x=>!Number.isFinite(x.distance)||x.distance<0||x.distance>150)||distance+snaps.reduce((n,x)=>n+2*x.distance,0)<straight)
  throw new CheckoutError('A reliable road route could not be found; check both GPS locations');
 const distanceMeters=Math.ceil(distance),observedAt=new Date().toISOString();
 await db.query("INSERT INTO kfh_road_route_cache(customer_subject,route_key,distance_m,observed_at) VALUES(NULLIF(current_setting('app.current_subject',true),''),$1,$2,$3) ON CONFLICT(customer_subject,route_key) DO UPDATE SET distance_m=EXCLUDED.distance_m,observed_at=EXCLUDED.observed_at",[routeKey,distanceMeters,observedAt]);
 return {distanceMeters,provider,observedAt};
}
