import {validGps,gpsDistanceMeters} from './fulfillment.js';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const json=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store'}});
const text=(value,max)=>typeof value==='string'&&value.length<=max;
export function validBusinessHours(hours){
 return Boolean(hours&&hours.timezone==='Africa/Johannesburg'&&typeof hours.closed==='boolean'&&Array.isArray(hours.weekly)&&hours.weekly.length<=28&&hours.weekly.every(period=>period&&Number.isInteger(period.day)&&period.day>=0&&period.day<=6&&Number.isInteger(period.openMinute)&&Number.isInteger(period.closeMinute)&&period.openMinute>=0&&period.closeMinute<=1440&&period.closeMinute>period.openMinute));
}
export function validMealDetails(data){
 if(!data||!Number.isSafeInteger(data.packageWeightGrams)||data.packageWeightGrams<1||data.packageWeightGrams>1000000||!(data.stockQuantity===null||Number.isInteger(data.stockQuantity)&&data.stockQuantity>=0&&data.stockQuantity<=10000)||!['shisanyama','traditional','takeaways','catering'].includes(data.category)||!text(data.photographUrl||'',2048)||!Array.isArray(data.customizations)||data.customizations.length>20)return false;
 if(data.photographUrl&&!/^\/assets\/meals\/meal-[1-4]\.jpg$/.test(data.photographUrl)){try{const url=new URL(data.photographUrl);if(url.protocol!=='https:'||url.username||url.password)return false;}catch{return false;}}
 const ids=new Set();
 return data.customizations.every(option=>{
  if(!option||typeof option.id!=='string'||!/^[a-z0-9][a-z0-9_-]{0,39}$/.test(option.id)||ids.has(option.id)||!text(option.label,80)||!option.label.trim()||typeof option.available!=='boolean'||!Number.isSafeInteger(option.price_cents)||option.price_cents<0||option.price_cents>1000000||!Number.isSafeInteger(option.weight_grams)||option.weight_grams<0||option.weight_grams>100000)return false;
  ids.add(option.id);return true;
 });
}
export async function ownerSettings(request,env,withDb,subject){
 const path=new URL(request.url).pathname;
 const settings=/^\/api\/owner\/shops\/([a-f0-9-]{36})\/settings$/i.exec(path);
 const meal=/^\/api\/owner\/menu\/([a-f0-9-]{36})\/details$/i.exec(path);
 if(!settings&&!meal)return null;
 const id=settings?.[1]||meal?.[1];if(!uuid.test(id))return json({error:'Not found'},404);
 if(!subject)return json({error:'Owner authentication required'},401);
 if(request.method==='GET'&&settings){const row=await withDb(env,async db=>(await db.query('SELECT id,name,address,phone,pickup_lat,pickup_lng,business_hours FROM kfh_shops WHERE id=$1 AND owner_subject=$2',[id,subject])).rows[0]);return row?json({shop:row}):json({error:'Shop not found'},404);}
 if(request.method!=='PATCH')return json({error:'Method not allowed'},405);
 let data;try{data=await request.json();}catch{return json({error:'Invalid JSON'},400);}
 if(settings){
  const pickup={lat:data?.pickupLat,lng:data?.pickupLng};
  if(!validGps(pickup)||gpsDistanceMeters({lat:-27.7577,lng:29.9318},pickup)>40000||!validBusinessHours(data.businessHours)||!text(data.address,300)||!text(data.phone,30))return json({error:'Provide Newcastle pickup GPS, address, phone and valid South African business hours'},400);
  const row=await withDb(env,async db=>(await db.query('UPDATE kfh_shops SET pickup_lat=$3,pickup_lng=$4,business_hours=$5,address=$6,phone=$7 WHERE id=$1 AND owner_subject=$2 AND approved=true RETURNING id,pickup_lat,pickup_lng,business_hours',[id,subject,pickup.lat,pickup.lng,JSON.stringify(data.businessHours),data.address.trim(),data.phone.trim()])).rows[0]);
  return row?json({shop:row}):json({error:'Approved shop not found'},404);
 }
 if(!validMealDetails(data))return json({error:'Provide valid weight, stock, category, photograph URL and meal customizations'},400);
 const row=await withDb(env,async db=>(await db.query(`UPDATE kfh_menu_items m SET package_weight_grams=$3,stock_quantity=$4,category=$5,photograph_url=$6,customizations=$7 FROM kfh_shops s WHERE m.id=$1 AND m.shop_id=s.id AND s.owner_subject=$2 AND s.approved=true RETURNING m.*`,[id,subject,data.packageWeightGrams,data.stockQuantity,data.category,data.photographUrl||null,JSON.stringify(data.customizations)])).rows[0]);
 return row?json({item:row}):json({error:'Owned menu item not found'},404);
}
