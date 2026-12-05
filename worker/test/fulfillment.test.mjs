import test from 'node:test';
import assert from 'node:assert/strict';
import {priceCart,deliveryQuote,gpsDistanceMeters,commissionCents} from '../src/fulfillment.js';
const meal={id:'meal',name:'Test meal',price_cents:5000,package_weight_grams:700,available:true,stock_quantity:3,customizations:[{id:'extra',available:true,price_cents:500,weight_grams:100}]};
const tariff={version:'synthetic-fixture-only',base_cents:1000,per_km_cents:200,driver_base_cents:800,driver_per_km_cents:100,max_weight_grams:5000,max_distance_m:20000};
test('authoritative prices, options, quantities and package weights ignore client totals',()=>{
  const cart=priceCart([{itemId:'meal',quantity:2,options:['extra'],price_cents:1,weight_grams:1}],[meal]);
  assert.equal(cart.subtotalCents,11000);assert.equal(cart.weightGrams,1600);
  for(const line of [{itemId:'meal',quantity:4},{itemId:'meal',quantity:1,options:['missing']},{itemId:'meal',quantity:1,options:['extra','extra']},{itemId:'meal',quantity:0}])assert.throws(()=>priceCart([line],[meal]));
  assert.throws(()=>priceCart([{itemId:'meal',quantity:1},{itemId:'meal',quantity:1}],[meal]));
  assert.throws(()=>priceCart([{itemId:'meal',quantity:1}],[{...meal,package_weight_grams:null}]));
});
test('GPS quotes validate coordinates, configured tariff, distance, payout and motorcycle capacity',()=>{
  const pickup={lat:-27.75,lng:29.93},destination={lat:-27.76,lng:29.94};
  const quote=deliveryQuote({pickup,destination,weightGrams:1600,tariff});
  assert.equal(quote.vehicle,'motorcycle');assert.equal(quote.distanceMethod,'gps_straight_line_estimate');
  assert(quote.distanceMeters>1400&&quote.distanceMeters<1500);assert(quote.driverPayoutCents<=quote.feeCents);
  assert.equal(gpsDistanceMeters(pickup,pickup),0);
  for(const changed of [{tariff:null},{weightGrams:5001},{destination:{lat:91,lng:0}},{destination:{lat:0,lng:0}},{destination:{lat:20,lng:30}},{tariff:{...tariff,driver_base_cents:100000}}])
    assert.throws(()=>deliveryQuote({pickup,destination,weightGrams:1600,tariff,...changed}));
});
test('R3 commission requires genuine eligible verified completion',()=>{
  const eligible={status:'completed',test_order:false,completion_verified:true,commission_eligible:true};
  assert.equal(commissionCents(eligible),300);
  for(const changed of [{test_order:true},{status:'preparing'},{completion_verified:false},{commission_eligible:false},{test_order:undefined}])assert.equal(commissionCents({...eligible,...changed}),0);
});
