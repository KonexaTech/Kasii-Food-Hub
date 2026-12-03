import {test,expect} from '@playwright/test';
const shop='10000000-0000-4000-8000-000000000001',meal='20000000-0000-4000-8000-000000000001';
test('owner edits packaging, stock and hours without changing prices or approval',async({page})=>{
 const writes=[];
 await page.route('**/vendor/neon-auth.js',route=>route.fulfill({contentType:'application/javascript',body:'export function createAuthClient(){return {getSession:async()=>({data:{user:{email:"TEST owner"}}}),token:async()=>({data:{token:"TEST fixture only"}})};}'}));
 await page.route('https://unconfigured.invalid/**',route=>{
  const request=route.request(),path=new URL(request.url()).pathname;
  let result={};
  if(path.endsWith('/token'))result={token:'TEST fixture only'};
  else if(path==='/api/me')result={admin:false};
  else if(path==='/api/delivery/capabilities')result={dispatch_enabled:false};
  else if(path==='/api/notifications')result={notifications:[]};
  else if(path==='/api/owner/shops')result={shops:[{id:shop,name:'TEST kitchen',approved:true}]};
  else if(path==='/api/owner/shops/'+shop+'/settings'){
   if(request.method()==='PATCH')writes.push({path,body:request.postDataJSON()});
   result={shop:{id:shop,name:'TEST kitchen',pickup_lat:-27.75,pickup_lng:29.93,address:'TEST pickup',phone:'TEST ONLY',business_hours:{timezone:'Africa/Johannesburg',closed:false,weekly:[{day:1,openMinute:480,closeMinute:1200}]}}};
  }
  else if(path==='/api/owner/shops/'+shop+'/menu')result={items:[{id:meal,name:'TEST meal',price_cents:6500,available:true,package_weight_grams:800,stock_quantity:3,category:'shisanyama',photograph_url:'/assets/meals/meal-1.jpg',customizations:[{id:'extra-pap',label:'Extra pap',price_cents:1000,weight_grams:200,available:true}]}]};
  else if(path==='/api/owner/menu/'+meal+'/details'){writes.push({path,body:request.postDataJSON()});result={item:{id:meal}};}
  return route.fulfill({json:result});
 });
 await page.goto('/neon-owner.html');await expect(page.locator('#identity')).toContainText('TEST owner');
 await page.locator('#myShops').click();await page.locator('#shop').selectOption(shop);await page.getByRole('button',{name:'Load selected shop settings'}).click();
 await page.getByLabel('Packed weight in grams').fill('900');await page.getByLabel('Available stock (leave empty for unlimited)').fill('5');await page.getByRole('button',{name:'Save meal details',exact:true}).click();
 await expect(page.locator('#result')).toContainText('Meal weight, stock, photo and customization saved');
 const details=writes[0].body;expect(details.packageWeightGrams).toBe(900);expect(details.stockQuantity).toBe(5);expect(details.photographUrl).toBe('/assets/meals/meal-1.jpg');expect(details.customizations[0].id).toBe('extra-pap');expect(details).not.toHaveProperty('price_cents');expect(details).not.toHaveProperty('approved');
 await page.getByLabel('Temporarily closed',{exact:true}).check();await page.getByRole('button',{name:'Save pickup and business hours'}).click();await expect(page.locator('#result')).toContainText('Pickup and hours saved');
 expect(writes[1].body.businessHours.closed).toBe(true);expect(writes[1].body.businessHours.timezone).toBe('Africa/Johannesburg');expect(writes[1].body).not.toHaveProperty('owner_subject');
});
