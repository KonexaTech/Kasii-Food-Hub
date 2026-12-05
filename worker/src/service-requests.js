const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const text=(value,min,max)=>typeof value==='string'&&value.trim().length>=min&&value.length<=max;
const json=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store'}});
export function validateServiceRequest(data,now=Date.now()) {
  return Boolean(data && uuid.test(data.requestId) && uuid.test(data.shopId) && ['catering','booking'].includes(data.kind) &&
    text(data.customerName,2,100) && text(data.customerPhone,1,30) && text(data.requirements,1,2000) &&
    Number.isInteger(data.guests) && data.guests>=1 && data.guests<=10000 &&
    typeof data.eventAt==='string' && Number.isFinite(Date.parse(data.eventAt)) && Date.parse(data.eventAt)>now &&
    Date.parse(data.eventAt)<=now+366*24*60*60*1000);
}
export function serviceTransition(row,data,isOwner,now=Date.now()) {
  if(!data || !['quoted','accepted','rejected','cancelled','confirmed'].includes(data.status))return false;
  if(isOwner){
    if(['requested','quoted'].includes(row.status)&&data.status==='quoted')return Number.isSafeInteger(data.quotedCents)&&data.quotedCents>0&&data.quotedCents<=100000000&&
      text(data.note??'',0,2000)&&typeof data.expiresAt==='string'&&Date.parse(data.expiresAt)>now&&Date.parse(data.expiresAt)<=Date.parse(row.event_at);
    return (row.status==='requested'&&data.status==='rejected') || (row.status==='accepted'&&data.status==='confirmed');
  }
  return (['requested','quoted','accepted'].includes(row.status)&&data.status==='cancelled') ||
    (row.status==='quoted'&&data.status==='accepted'&&row.quoted_cents>0&&Date.parse(row.quote_expires_at)>now&&Date.parse(row.event_at)>now);
}
export async function serviceRequests(request,env,withDb,subject){
  const path=new URL(request.url).pathname;
  const match=/^\/api\/service-requests(?:\/([a-f0-9-]{36}))?$/i.exec(path);
  if(!match)return null;
  if(!subject)return json({error:'Customer session required'},401);
  if(request.method==='GET'&&!match[1])return json({requests:await withDb(env,async db=>(await db.query(
    'SELECT r.* FROM kfh_service_requests r JOIN kfh_shops s ON s.id=r.shop_id WHERE r.customer_subject=$1 OR s.owner_subject=$1 OR EXISTS(SELECT 1 FROM kfh_admins WHERE subject=$1) ORDER BY r.event_at LIMIT 200',[subject])).rows)});
  let data;try{data=await request.json();}catch{return json({error:'Invalid request'},400);}
  if(request.method==='POST'&&!match[1]){
    if(!validateServiceRequest(data))return json({error:'Provide a valid future event, guest count and contact details'},400);
    const values=[subject,data.requestId.toLowerCase(),data.shopId.toLowerCase(),data.kind,data.customerName.trim(),data.customerPhone.trim(),new Date(data.eventAt).toISOString(),data.guests,data.requirements.trim()];
    return withDb(env,async db=>{
      const result=await db.query(`INSERT INTO kfh_service_requests(customer_subject,request_id,shop_id,kind,customer_name,customer_phone,event_at,guests,requirements)
        SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9 FROM kfh_shops WHERE id=$3 AND approved=true
        ON CONFLICT(customer_subject,request_id) DO NOTHING RETURNING *`,values);
      if(result.rowCount)return json({request:result.rows[0]},201);
      const replay=(await db.query('SELECT * FROM kfh_service_requests WHERE customer_subject=$1 AND request_id=$2',values.slice(0,2))).rows[0];
      if(!replay)return json({error:'Approved restaurant not found'},409);
      const identical=replay.shop_id===values[2]&&replay.kind===values[3]&&replay.customer_name===values[4]&&replay.customer_phone===values[5]&&new Date(replay.event_at).toISOString()===values[6]&&replay.guests===values[7]&&replay.requirements===values[8];
      return identical?json({request:replay,replayed:true}):json({error:'Request ID already used for another event'},409);
    });
  }
  if(request.method==='PATCH'&&uuid.test(match[1]||''))return withDb(env,async db=>{
    await db.query('BEGIN');
    try{
      const row=(await db.query('SELECT r.*,s.owner_subject FROM kfh_service_requests r JOIN kfh_shops s ON s.id=r.shop_id WHERE r.id=$1 AND (r.customer_subject=$2 OR s.owner_subject=$2) FOR UPDATE OF r',[match[1],subject])).rows[0];
      if(!row){await db.query('ROLLBACK');return json({error:'Request not found'},404);}
      if(!serviceTransition(row,data,row.owner_subject===subject)){await db.query('ROLLBACK');return json({error:'Invalid or expired quotation transition'},409);}
      const updated=(await db.query(`UPDATE kfh_service_requests SET status=$2,quoted_cents=CASE WHEN $2='quoted' THEN $3 ELSE quoted_cents END,
        quote_expires_at=CASE WHEN $2='quoted' THEN $4 ELSE quote_expires_at END,owner_note=CASE WHEN $2='quoted' THEN $5 ELSE owner_note END,updated_at=now() WHERE id=$1 RETURNING *`,
        [row.id,data.status,data.status==='quoted'?data.quotedCents:null,data.status==='quoted'?data.expiresAt:null,data.status==='quoted'?(data.note||''):null])).rows[0];
      await db.query('COMMIT');return json({request:updated});
    }catch(error){await db.query('ROLLBACK');throw error;}
  });
  return json({error:'Method not allowed'},405);
}
