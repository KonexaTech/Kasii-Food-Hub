export class CheckoutError extends Error {}
const positive = value => Number.isSafeInteger(value) && value > 0;
export function validGps(point) {
  return point && Number.isFinite(point.lat) && Number.isFinite(point.lng) &&
    point.lat >= -90 && point.lat <= 90 && point.lng >= -180 && point.lng <= 180 &&
    !(point.lat === 0 && point.lng === 0);
}
export function gpsDistanceMeters(from, to) {
  if (!validGps(from) || !validGps(to)) throw new CheckoutError('Valid pickup and destination GPS coordinates are required');
  const radians = degrees => degrees * Math.PI / 180;
  const a = Math.sin(radians(to.lat-from.lat)/2)**2 + Math.cos(radians(from.lat))*Math.cos(radians(to.lat))*Math.sin(radians(to.lng-from.lng)/2)**2;
  return Math.ceil(6371000 * 2 * Math.atan2(Math.sqrt(Math.min(1,a)),Math.sqrt(Math.max(0,1-a))));
}
// Only database menu rows and server tariff configuration are accepted by this function.
export function priceCart(items, menu) {
  if (!Array.isArray(items) || !items.length || items.length > 30) throw new CheckoutError('Select 1–30 meal lines');
  const seen = new Set();
  let subtotalCents=0, weightGrams=0;
  const lines = items.map(item => {
    if (!item || typeof item.itemId !== 'string' || seen.has(item.itemId) || !positive(item.quantity) || item.quantity>50)
      throw new CheckoutError('Invalid or duplicate meal line');
    seen.add(item.itemId);
    const meal=menu.find(row=>row.id===item.itemId);
    if (!meal || meal.available !== true || !positive(meal.price_cents) || !positive(meal.package_weight_grams))
      throw new CheckoutError('Meal availability, price and package weight must be configured');
    if(meal.stock_quantity !== null && meal.stock_quantity !== undefined && (!Number.isInteger(meal.stock_quantity)||meal.stock_quantity<item.quantity))
      throw new CheckoutError('Meal quantity exceeds available stock');
    const selected=item.options??[];
    if(!Array.isArray(selected)||selected.length>20||new Set(selected).size!==selected.length)throw new CheckoutError('Invalid meal customizations');
    let unitPriceCents=meal.price_cents, unitWeightGrams=meal.package_weight_grams;
    for(const id of selected){
      const option=meal.customizations?.find(option=>option?.id===id && option.available===true);
      if(!option || !Number.isSafeInteger(option.price_cents)||option.price_cents<0||!Number.isSafeInteger(option.weight_grams)||option.weight_grams<0)
        throw new CheckoutError('Customization is unavailable');
      unitPriceCents+=option.price_cents;unitWeightGrams+=option.weight_grams;
    }
    subtotalCents+=unitPriceCents*item.quantity;weightGrams+=unitWeightGrams*item.quantity;
    if(!Number.isSafeInteger(subtotalCents)||subtotalCents>100000000||!Number.isSafeInteger(weightGrams)||weightGrams>1000000)
      throw new CheckoutError('Order exceeds supported limits');
    return {itemId:item.itemId,quantity:item.quantity,options:[...selected].sort(),name:meal.name,unitPriceCents,unitWeightGrams};
  });
  return {lines,subtotalCents,weightGrams};
}
export function deliveryQuote({pickup,destination,weightGrams,tariff,roadRoute}) {
  if(!tariff || !['base_cents','per_km_cents','driver_base_cents','driver_per_km_cents'].every(k=>Number.isSafeInteger(tariff[k])&&tariff[k]>=0)||
      !positive(tariff.max_weight_grams)||!positive(tariff.max_distance_m)||typeof tariff.version!=='string'||!tariff.version)
    throw new CheckoutError('Delivery tariff is not configured');
  if(!positive(weightGrams)||weightGrams>tariff.max_weight_grams)throw new CheckoutError('Order exceeds motorcycle capacity');
  const distanceMeters=roadRoute?.distanceMeters??gpsDistanceMeters(pickup,destination);
  if(!positive(distanceMeters))throw new CheckoutError('Invalid road distance');
  if(distanceMeters>tariff.max_distance_m)throw new CheckoutError('Destination is outside the configured delivery area');
  const feeCents=tariff.base_cents+Math.ceil(distanceMeters*tariff.per_km_cents/1000);
  const driverPayoutCents=tariff.driver_base_cents+Math.ceil(distanceMeters*tariff.driver_per_km_cents/1000);
  if(!Number.isSafeInteger(feeCents)||!Number.isSafeInteger(driverPayoutCents)||driverPayoutCents>feeCents)
    throw new CheckoutError('Invalid delivery tariff');
  return {currency:'ZAR',vehicle:'motorcycle',distanceMeters,distanceMethod:roadRoute?'road_route_osrm':'gps_straight_line_estimate',...(roadRoute?{routeProvider:roadRoute.provider,routeObservedAt:roadRoute.observedAt}:{}),weightGrams,feeCents,driverPayoutCents,tariffVersion:tariff.version};
}
export function commissionCents(order) {
  return order?.status==='completed' && order.test_order===false && order.completion_verified===true && order.commission_eligible===true ? 300 : 0;
}
