const text=new TextEncoder(),hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const json=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
const base64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes)));
const bytes=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
async function keys(env){
 if(env.COLLECTION_CODES_ENABLED!=='true'||typeof env.GUEST_SESSION_SECRET!=='string'||text.encode(env.GUEST_SESSION_SECRET).length<32)throw Error('Collection verification unavailable');
 return {
  hmac:await crypto.subtle.importKey('raw',text.encode(env.GUEST_SESSION_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']),
  cipher:await crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',text.encode('kasii-collection-encryption-v1\n'+env.GUEST_SESSION_SECRET)),{name:'AES-GCM'},false,['encrypt','decrypt'])
 };
}
const message=(id,pin)=>text.encode(['kasii-collection-proof-v1',id,pin].join('\n'));
function generatePin(){let pin='';while(pin.length<6){const numbers=crypto.getRandomValues(new Uint8Array(12));for(const value of numbers)if(value<250&&pin.length<6)pin+=String(value%10);}return pin;}
export async function collectionCode(request,env,withDb,subject){
 const match=/^\/api\/orders\/([a-f0-9-]{36})\/collection-code$/i.exec(new URL(request.url).pathname);if(!match)return null;
 if(request.method!=='POST')return json({error:'Method not allowed'},405);
 if(!subject)return json({error:'Customer authentication required'},401);
 let material;try{material=await keys(env);}catch{return json({error:'Collection verification unavailable'},503);}
 return withDb(env,async db=>{await db.query('BEGIN');try{
  const order=(await db.query("SELECT id,status,fulfillment_type FROM kfh_orders WHERE id=$1 AND customer_subject=$2",[match[1],subject])).rows[0];
  if(!order){await db.query('ROLLBACK');return json({error:'Order not found'},404);}
  if(order.fulfillment_type!=='pickup'||order.status!=='ready_for_collection'){await db.query('ROLLBACK');return json({error:'Collection code is available when the restaurant marks the order ready'},409);}
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['collection-code:'+order.id]);
  const current=(await db.query('SELECT *,expires_at>now() AS fresh FROM kfh_collection_verifications WHERE order_id=$1 FOR UPDATE',[order.id])).rows[0];
  if(current?.used_at||current?.fresh&&current.attempts>=5){await db.query('ROLLBACK');return json({error:'Verification is locked or already used'},429);}
  if(current?.fresh){const pin=new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(current.iv)},material.cipher,bytes(current.encrypted_pin)));await db.query('COMMIT');return json({pin,purpose:'collection',expires_at:current.expires_at});}
  const pin=generatePin(),iv=crypto.getRandomValues(new Uint8Array(12));
  const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},material.cipher,text.encode(pin));
  const digest=hex(await crypto.subtle.sign('HMAC',material.hmac,message(order.id,pin)));
  const saved=(await db.query(`INSERT INTO kfh_collection_verifications(order_id,pin_digest,encrypted_pin,iv,expires_at) VALUES($1,$2,$3,$4,now()+interval '15 minutes')
   ON CONFLICT(order_id) DO UPDATE SET pin_digest=EXCLUDED.pin_digest,encrypted_pin=EXCLUDED.encrypted_pin,iv=EXCLUDED.iv,expires_at=EXCLUDED.expires_at,attempts=0,used_at=NULL RETURNING expires_at`,[order.id,digest,base64(encrypted),base64(iv)])).rows[0];
  await db.query('COMMIT');return json({pin,purpose:'collection',expires_at:saved.expires_at});
 }catch(error){await db.query('ROLLBACK');throw error;}});
}
// Caller owns the ready order row lock and transaction. A failed attempt must be COMMITTED.
export async function verifyCollection(db,env,orderId,pin){
 let material;try{material=await keys(env);}catch{return {ok:false,status:503,error:'Collection verification unavailable'};}
 const row=(await db.query('SELECT *,expires_at>now() AS fresh FROM kfh_collection_verifications WHERE order_id=$1 FOR UPDATE',[orderId])).rows[0];
 if(!row||!row.fresh||row.used_at)return {ok:false,status:409,error:'Collection code is missing, expired or already used'};
 if(row.attempts>=5)return {ok:false,status:429,error:'Collection verification is locked until the code expires'};
 const valid=typeof pin==='string'&&/^\d{6}$/.test(pin)&&await crypto.subtle.verify('HMAC',material.hmac,Uint8Array.from(row.pin_digest.match(/../g),value=>parseInt(value,16)),message(orderId,pin));
 if(!valid){await db.query('UPDATE kfh_collection_verifications SET attempts=attempts+1 WHERE order_id=$1',[orderId]);return {ok:false,status:409,error:'Incorrect collection code'};}
 await db.query('UPDATE kfh_collection_verifications SET used_at=now() WHERE order_id=$1',[orderId]);return {ok:true};
}
