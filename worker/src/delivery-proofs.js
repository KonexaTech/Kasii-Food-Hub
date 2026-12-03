import {deliveryCapabilities} from './delivery-dispatch.js';
import {deliveryRequest} from './delivery-client.js';
const json=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store'}});
export async function deliveryProof(env,withDb,id,subject,purpose){
 if(!['collection','handover'].includes(purpose))return json({error:'Invalid purpose'},400);
 try{
  const order=await withDb(env,async db=>(await db.query('SELECT o.status,o.fulfillment_type,o.customer_subject,s.owner_subject FROM kfh_orders o JOIN kfh_shops s ON s.id=o.shop_id WHERE o.id=$1',[id])).rows[0]);
  if(!order||(purpose==='collection'?order.owner_subject!==subject:order.customer_subject!==subject))return json({error:'Order not found'},404);
  if(order.fulfillment_type!=='delivery'||!['ready_for_collection','out_for_delivery'].includes(order.status))return json({error:'Delivery verification unavailable at this stage'},409);
  if(!deliveryCapabilities(env).dispatch_enabled)return json({error:'Delivery verification unavailable'},503);
  const response=await deliveryRequest(env,'/v1/delivery/source-verification','konexa-delivery-proof-v1',{version:1,source_order_id:id,purpose});
  if(response.status!==200)return json({error:'Courier verification unavailable; retry safely'},response.status===409?409:503);
  const result=response.body;
  if(!/^\d{6}$/.test(result?.pin)||result.purpose!==purpose||result.expires_in!==900)throw Error('Invalid proof response');
  return json({pin:result.pin,purpose,expires_in:result.expires_in});
 }catch{return json({error:'Delivery verification unavailable'},503);}
}
