import test from 'node:test';import assert from 'node:assert/strict';import {validatedCourierLocation} from '../worker/src/delivery-dispatch.js';
test('courier tracking only publishes fresh bounded coordinates and never extra identity fields',()=>{
 const now=Date.now(),value={latitude:-27.75,longitude:29.93,accuracy_m:10,observed_at:new Date(now-1000).toISOString()};assert.deepEqual(validatedCourierLocation({...value,driver_id:'PRIVATE'},now),value);
 for(const patch of [{latitude:91},{longitude:NaN},{accuracy_m:101},{observed_at:new Date(now-91000).toISOString()},{observed_at:new Date(now+6000).toISOString()}])assert.equal(validatedCourierLocation({...value,...patch},now),null);
});
