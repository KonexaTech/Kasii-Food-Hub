import {deliveryRequest} from './delivery-client.js';
const json=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store'}});
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export async function cancelDelivery(env,withDb,id,subject){
 try{
  const order=await withDb(env,async db=>(await db.query('SELECT o.id,o.status,o.fulfillment_type,o.checkout_quote_id,s.owner_subject FROM kfh_orders o JOIN kfh_shops s ON s.id=o.shop_id WHERE o.id=$1 AND s.owner_subject=$2',[id,subject])).rows[0]);
  if(!order)return json({error:'Order not found'},404);
  if(order.fulfillment_type!=='delivery'||!order.checkout_quote_id)return json({error:'Not an authoritative delivery order'},409);
  if(order.status==='rejected'&&(await withDb(env,async db=>(await db.query('SELECT order_id FROM kfh_delivery_cancellations WHERE order_id=$1',[id])).rows.length)))return json({status:'rejected',replayed:true});
  if(!['pending','accepted','preparing','delayed','ready_for_collection'].includes(order.status))return json({error:'Courier collection has already started'},409);
  // Cancellation must remain available when new dispatch is disabled.
  if(env.DELIVERY_SOURCE_LOOKUP_ENABLED!=='true'||typeof env.DELIVERY_INTAKE_SECRET!=='string'||new TextEncoder().encode(env.DELIVERY_INTAKE_SECRET).length<32||env.DELIVERY_SERVICE_URL!=='https://konexa-delivery-private-staging.pages.dev')return json({error:'Courier cancellation unavailable'},503);
  const response=await deliveryRequest(env,'/v1/delivery/jobs','konexa-delivery-v1',{version:1,source_order_id:id,operation:'cancel'});
  if(response.status!==200)return json({error:response.status===409?'Courier collection has already started':'Courier cancellation unavailable; retry safely'},response.status===409?409:503);
  if(response.body?.status!=='cancelled'||!(response.body.job_id===null||typeof response.body.job_id==='string'&&uuid.test(response.body.job_id)))throw Error('Invalid cancellation acknowledgement');
  return await withDb(env,async db=>{await db.query('BEGIN');try{
   const row=(await db.query('SELECT o.status,o.customer_subject FROM kfh_orders o JOIN kfh_shops s ON s.id=o.shop_id WHERE o.id=$1 AND s.owner_subject=$2 FOR UPDATE OF o',[id,subject])).rows[0];
   if(!row){await db.query('ROLLBACK');return json({error:'Order not found'},404);}
   if(row.status==='rejected'){await db.query('COMMIT');return json({status:'rejected',replayed:true});}
   if(!['pending','accepted','preparing','delayed','ready_for_collection'].includes(row.status)){await db.query('ROLLBACK');return json({error:'Order state requires reconciliation'},409);}
   const pinned=(await db.query('SELECT job_id FROM kfh_delivery_dispatches WHERE order_id=$1',[id])).rows[0];
   if(pinned&&pinned.job_id!==response.body.job_id){await db.query('ROLLBACK');return json({error:'Courier job identity conflict'},409);}
   await db.query('INSERT INTO kfh_delivery_cancellations(order_id,job_id,confirmed_by) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[id,response.body.job_id,subject]);
   await db.query("UPDATE kfh_orders SET status='rejected',owner_note='Courier cancellation confirmed',updated_at=now() WHERE id=$1",[id]);
   await db.query("INSERT INTO kfh_order_status_events(order_id,previous_status,new_status,actor_subject,actor_role,note) VALUES($1,$2,'rejected',$3,'owner','Courier cancellation confirmed')",[id,row.status,subject]);
   await db.query("INSERT INTO kfh_notifications(recipient_subject,order_id,kind,title,body) VALUES($1,$2,'order_status','Order cancelled','The restaurant cancelled this synthetic delivery order.')",[row.customer_subject,id]);
   await db.query('COMMIT');return json({status:'rejected'});
  }catch(e){await db.query('ROLLBACK');throw e;}});
 }catch{return json({error:'Courier cancellation unavailable; retry safely'},503);}
}
