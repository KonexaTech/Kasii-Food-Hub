import {dispatchDelivery,deliveryCapabilities} from './delivery-dispatch.js';
// Atomic expiring leases permit concurrent drains and recovery after worker loss.
// Remote retries always reuse the source order ID, including lost acknowledgements.
export async function drainDeliveryQueue(env,withDb){
 if(!deliveryCapabilities(env).dispatch_enabled)return {attempted:0,sent:0,disabled:true};
 let attempted=0,sent=0;
 for(let i=0;i<5;i++){
  let item;
  try{item=await withDb(env,async db=>(await db.query(`WITH due AS (
   SELECT q.order_id FROM kfh_delivery_queue q WHERE q.state='pending' AND q.next_attempt_at<=now()
   AND (q.lease_until IS NULL OR q.lease_until<now()) ORDER BY q.created_at LIMIT 1 FOR UPDATE SKIP LOCKED
  ) UPDATE kfh_delivery_queue q SET lease_token=gen_random_uuid(),lease_until=now()+interval '2 minutes',attempts=attempts+1
  FROM due WHERE q.order_id=due.order_id RETURNING q.order_id,q.lease_token,
  (SELECT s.owner_subject FROM kfh_orders o JOIN kfh_shops s ON s.id=o.shop_id WHERE o.id=q.order_id) AS owner_subject`)).rows[0]);}
  catch{break;}
  if(!item)break;attempted++;
  try{
   const response=await dispatchDelivery(env,withDb,item.order_id,item.owner_subject);
   const ok=response.ok,blocked=[400,404,409].includes(response.status);await response.body?.cancel();
   const saved=await withDb(env,async db=>(await db.query("UPDATE kfh_delivery_queue SET state=$3,last_error_code=$4,lease_token=NULL,lease_until=NULL,next_attempt_at=now()+(LEAST(3600,5*power(2,LEAST(attempts,10)))::int*interval '1 second') WHERE order_id=$1 AND lease_token=$2 RETURNING order_id",[item.order_id,item.lease_token,ok?'sent':blocked?'blocked':'pending',ok?null:blocked?'eligibility_review':'delivery_unavailable'])).rows.length);
   if(ok&&saved)sent++;
  }catch{ /* The lease expires; a later drain safely retries the same source order. */ }
 }
 return {attempted,sent,disabled:false};
}
