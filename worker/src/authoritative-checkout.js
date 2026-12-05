import {privateAccessReady} from './delivery-client.js';
import {roadRoute} from './road-routing.js';
import {priceCart,deliveryQuote,CheckoutError,gpsDistanceMeters} from './fulfillment.js';
const areas=['Newcastle','Newcastle CBD','Madadeni Section 1','Madadeni Section 2','Madadeni Section 3','Madadeni Section 4','Madadeni Section 5','Madadeni Section 6','Madadeni Section 7','Osizweni','Other Newcastle area'];
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const json=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
const encode=value=>new TextEncoder().encode(value);
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;
const fingerprint=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encode(JSON.stringify(canonical(value))))),b=>b.toString(16).padStart(2,'0')).join('');
const text=(value,min,max)=>typeof value==='string'&&value.trim().length>=min&&value.length<=max;
export function isBusinessOpen(hours,now=new Date()){
  if(hours?.timezone!=='Africa/Johannesburg'||hours.closed===true||!Array.isArray(hours.weekly))return false;
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Johannesburg',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]));
  const day=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(parts.weekday),minute=Number(parts.hour)*60+Number(parts.minute);
  return hours.weekly.some(period=>period?.day===day&&Number.isInteger(period.openMinute)&&Number.isInteger(period.closeMinute)&&period.openMinute>=0&&period.closeMinute<=1440&&period.closeMinute>period.openMinute&&minute>=period.openMinute&&minute<period.closeMinute);
}
async function readBody(request){
 const reader=request.body?.getReader();if(!reader)throw new CheckoutError('JSON body required');
 const chunks=[];let size=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>16384){await reader.cancel();throw new CheckoutError('Request exceeds 16KB');}chunks.push(value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 try{return JSON.parse(new TextDecoder().decode(bytes));}catch{throw new CheckoutError('Invalid JSON');}
}
export async function authoritativeCheckout(request,env,withDb,subject){
 const path=new URL(request.url).pathname;if(!['/api/quotes','/api/checkout'].includes(path))return null;
 if(request.method!=='POST')return json({error:'Method not allowed'},405);
 if(!subject)return json({error:'Sign in or continue as a guest'},401);
 try{
  const data=await readBody(request);
  if(path==='/api/quotes'){
   if(!data||!uuid.test(data.shopId)||!['pickup','delivery'].includes(data.fulfillmentType)||!Array.isArray(data.items)||!data.items.length||data.items.length>30)throw new CheckoutError('Invalid quote request');
   const shopId=data.shopId.toLowerCase();
   const items=data.items.map(item=>{if(!item||!uuid.test(item.itemId))throw new CheckoutError('Invalid meal');return {...item,itemId:item.itemId.toLowerCase()};});
   const quote=await withDb(env,async db=>{
    const shop=(await db.query('SELECT id,approved,pickup_lat,pickup_lng,business_hours FROM kfh_shops WHERE id=$1 AND approved=true',[shopId])).rows[0];
    if(!shop||!isBusinessOpen(shop.business_hours))throw new CheckoutError('Restaurant is closed or its hours are not configured');
    const menu=(await db.query('SELECT id,name,price_cents,available,stock_quantity,package_weight_grams,customizations FROM kfh_menu_items WHERE shop_id=$1 AND id=ANY($2::uuid[])',[shopId,items.map(i=>i.itemId)])).rows;
    const cart=priceCart(items,menu);let delivery=null;
    if(data.fulfillmentType==='delivery'){
     if(env.DELIVERY_DISPATCH_ENABLED!=='true'||!privateAccessReady(env))throw new CheckoutError('Motorcycle delivery is not enabled for this staging candidate');
     let tariff;try{tariff=JSON.parse(env.DELIVERY_STAGING_TARIFF);}catch{throw new CheckoutError('Delivery tariff is not configured');}
     if(tariff.test_only!==true)throw new CheckoutError('Only synthetic staging quotations are supported');
     const centre={lat:-27.7577,lng:29.9318};
     if(gpsDistanceMeters(centre,{lat:shop.pickup_lat,lng:shop.pickup_lng})>40000||gpsDistanceMeters(centre,data.destination)>40000)throw new CheckoutError('Delivery is limited to the configured Newcastle service area');
     if(cart.weightGrams>tariff.max_weight_grams)throw new CheckoutError('Order exceeds motorcycle capacity');
     const routed=await roadRoute(env,db,{lat:shop.pickup_lat,lng:shop.pickup_lng},data.destination);
     delivery=deliveryQuote({roadRoute:routed,pickup:{lat:shop.pickup_lat,lng:shop.pickup_lng},destination:data.destination,weightGrams:cart.weightGrams,tariff});
     if(delivery.distanceMeters<1)throw new CheckoutError('Use collection when pickup and destination are identical');
    }
    const snapshot={...cart,delivery,pickup:{lat:shop.pickup_lat,lng:shop.pickup_lng},destination:delivery?{lat:data.destination.lat,lng:data.destination.lng}:null,totalCents:cart.subtotalCents+(delivery?.feeCents||0),testOnly:true};
    return (await db.query('INSERT INTO kfh_checkout_quotes(customer_subject,shop_id,fulfillment_type,snapshot) VALUES($1,$2,$3,$4) RETURNING id,expires_at,snapshot',[subject,shopId,data.fulfillmentType,JSON.stringify(snapshot)])).rows[0];
   });return json({quote},201);
  }
  if(!data||!uuid.test(data.requestId)||!uuid.test(data.quoteId)||!text(data.customerName,2,100)||!text(data.customerPhone,1,30)||!areas.includes(data.area)||!text(data.deliveryAddress??'',0,300))throw new CheckoutError('Invalid checkout details or Newcastle area');
  const details={requestId:data.requestId.toLowerCase(),quoteId:data.quoteId.toLowerCase(),customerName:data.customerName.trim(),customerPhone:data.customerPhone.trim(),area:data.area.trim(),deliveryAddress:(data.deliveryAddress||'').trim()};
  const hash=await fingerprint(details);
  const result=await withDb(env,async db=>{
   await db.query('BEGIN');try{
    await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[subject+':'+details.requestId]);
    const replay=(await db.query('SELECT id,order_number,status,total_cents,checkout_fingerprint FROM kfh_orders WHERE customer_subject=$1 AND client_request_id=$2',[subject,details.requestId])).rows[0];
    if(replay){if(replay.checkout_fingerprint!==hash)throw new CheckoutError('Request ID already used for another checkout');await db.query('COMMIT');return {order:replay,replayed:true};}
    await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['checkout-quote:'+details.quoteId]);
    const quote=(await db.query('SELECT q.*,q.expires_at>now() AS fresh FROM kfh_checkout_quotes q WHERE id=$1 AND customer_subject=$2',[details.quoteId,subject])).rows[0];
    if(!quote||!quote.fresh)throw new CheckoutError('Quotation is missing or expired; request a new quote');
    if((await db.query('SELECT id FROM kfh_orders WHERE checkout_quote_id=$1',[quote.id])).rows.length)throw new CheckoutError('Quotation has already been used');
    if(quote.fulfillment_type==='delivery'&&!details.deliveryAddress)throw new CheckoutError('Delivery address required');
    const shop=(await db.query('SELECT id,owner_subject,approved,business_hours FROM kfh_shops WHERE id=$1 AND approved=true',[quote.shop_id])).rows[0];
    if(!shop||!isBusinessOpen(shop.business_hours))throw new CheckoutError('Restaurant is closed or unavailable');
    const snapshot=quote.snapshot;
    await db.query("SELECT set_config('app.reserve_quote',$1,true)",[quote.id]);
    const rows=(await db.query('SELECT id,name,price_cents,available,stock_quantity,package_weight_grams,customizations FROM kfh_menu_items WHERE shop_id=$1 AND id=ANY($2::uuid[]) ORDER BY id FOR UPDATE',[shop.id,snapshot.lines.map(i=>i.itemId)])).rows;
    const current=priceCart(snapshot.lines,rows);
    if(await fingerprint(current)!==await fingerprint({lines:snapshot.lines,subtotalCents:snapshot.subtotalCents,weightGrams:snapshot.weightGrams}))throw new CheckoutError('Menu changed; request a new quotation');
    if(snapshot.delivery&&(env.DELIVERY_DISPATCH_ENABLED!=='true'||!privateAccessReady(env)))throw new CheckoutError('Delivery is temporarily unavailable');
    const order=(await db.query(`INSERT INTO kfh_orders(order_number,shop_id,customer_subject,customer_name,customer_phone,area,delivery_address,fulfillment_type,subtotal_cents,delivery_cents,total_cents,test_order,client_request_id,checkout_quote_id,checkout_fingerprint,package_weight_grams)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,true,$12,$13,$14,$15) RETURNING id,order_number,status,total_cents`,['KFH-'+crypto.randomUUID().slice(0,12).toUpperCase(),shop.id,subject,details.customerName,details.customerPhone,details.area,details.deliveryAddress||null,quote.fulfillment_type,snapshot.subtotalCents,snapshot.delivery?.feeCents||0,snapshot.totalCents,details.requestId,quote.id,hash,snapshot.weightGrams])).rows[0];
    await db.query("SELECT set_config('app.reserve_order',$1,true)",[order.id]);
    for(const line of snapshot.lines){
     await db.query('INSERT INTO kfh_order_items(order_id,menu_item_id,item_name,unit_price_cents,quantity,customization_ids,unit_weight_grams) VALUES($1,$2,$3,$4,$5,$6,$7)',[order.id,line.itemId,line.name,line.unitPriceCents,line.quantity,JSON.stringify(line.options),line.unitWeightGrams]);
     const meal=rows.find(row=>row.id===line.itemId);if(meal.stock_quantity!==null)await db.query('UPDATE kfh_menu_items SET stock_quantity=stock_quantity-$2 WHERE id=$1 AND stock_quantity>=$2',[line.itemId,line.quantity]);
    }
    if(snapshot.delivery)await db.query(`INSERT INTO kfh_delivery_quotes(order_id,pickup_lat,pickup_lon,dropoff_lat,dropoff_lon,route_distance_m,distance_method,weight_grams,fee_cents,payout_cents,route_provider,approved_by)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'system:synthetic-staging-cod')`,[order.id,snapshot.pickup.lat,snapshot.pickup.lng,snapshot.destination.lat,snapshot.destination.lng,snapshot.delivery.distanceMeters,snapshot.delivery.distanceMethod,snapshot.weightGrams,snapshot.delivery.feeCents,snapshot.delivery.driverPayoutCents,snapshot.delivery.routeProvider||null]);
    await db.query("INSERT INTO kfh_order_status_events(order_id,previous_status,new_status,actor_subject,actor_role) VALUES($1,NULL,'pending',$2,'customer')",[order.id,subject]);
    await db.query("INSERT INTO kfh_notifications(recipient_subject,order_id,kind,title,body) VALUES($1,$2,'new_order','New Kasii Food Hub order','Synthetic staging order; no payment collected')",[shop.owner_subject,order.id]);
    await db.query('COMMIT');return {order,replayed:false};
   }catch(error){await db.query('ROLLBACK');throw error;}
  });return json(result,result.replayed?200:201);
 }catch(error){if(error instanceof CheckoutError)return json({error:error.message},409);throw error;}
}
