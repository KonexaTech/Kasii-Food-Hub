const json=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
export async function financialReports(request,env,withDb,subject,isAdmin){
 const path=new URL(request.url).pathname;if(!['/api/owner/statements','/api/admin/financial-report','/api/admin/audit-events'].includes(path))return null;
 if(request.method!=='GET')return json({error:'Method not allowed'},405);
 if(path.startsWith('/api/admin/')&&!isAdmin)return json({error:'Administrator access required'},403);
 if(path==='/api/admin/audit-events')return json({events:await withDb(env,async db=>(await db.query('SELECT id,entity_type,entity_id,action,actor_subject,details,created_at FROM kfh_audit_events ORDER BY created_at DESC LIMIT 200')).rows)});
 return withDb(env,async db=>{
  const statements=(await db.query(`SELECT s.id AS shop_id,s.name AS shop_name,count(o.id)::integer AS completed_orders,
   COALESCE(sum(o.subtotal_cents),0)::bigint AS gross_subtotal_cents,COALESCE(sum(c.amount_cents),0)::bigint AS commission_cents,
   (COALESCE(sum(o.subtotal_cents),0)-COALESCE(sum(c.amount_cents),0))::bigint AS net_subtotal_cents
   FROM kfh_shops s LEFT JOIN kfh_orders o ON o.shop_id=s.id AND o.status='completed' AND o.test_order=false AND o.completion_verified=true
   LEFT JOIN kfh_commissions_v2 c ON c.order_id=o.id WHERE ($2::boolean OR s.owner_subject=$1) GROUP BY s.id,s.name ORDER BY s.name`,[subject,isAdmin&&path.startsWith('/api/admin/')])).rows;
  return json({currency:'ZAR',period:'all_time',commission_per_eligible_order_cents:300,payments_enabled:false,synthetic_orders_excluded:true,statements});
 });
}
