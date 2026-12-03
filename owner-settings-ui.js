const el=(tag,text,attrs={})=>{const e=document.createElement(tag);if(text!==null)e.textContent=text;for(const [k,v]of Object.entries(attrs))e.setAttribute(k,v);return e;};
export function bindOwnerSettings({api,out,safe}){
 const section=el('section',null,{'data-restricted-panel':'',hidden:''});section.append(el('h2','Pickup, hours & meal details'));
 const load=el('button','Load selected shop settings',{type:'button'});section.append(load);
 const form=el('form');
 const field=(label,type,attrs={})=>{const wrap=el('label',label),input=el('input',null,{type,...attrs});wrap.append(input);form.append(wrap);return input;};
 const latitude=field('Pickup latitude','number',{step:'any',min:'-90',max:'90',required:''}),longitude=field('Pickup longitude','number',{step:'any',min:'-180',max:'180',required:''});
 const locate=el('button','Use this business location',{type:'button'});locate.onclick=safe(async()=>{if(!navigator.geolocation)throw Error('Location unavailable');const p=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,timeout:15000,maximumAge:60000}));latitude.value=p.coords.latitude;longitude.value=p.coords.longitude;out('Pickup GPS selected. Confirm it matches the restaurant, then save.');});form.append(locate);
 const address=field('Pickup address','text',{maxlength:'300',required:''}),phone=field('Business phone','tel',{maxlength:'30',required:''}),closed=field('Temporarily closed','checkbox');
 const days=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];const periods=[];
 form.append(el('p','Business hours use South African time. Enter 00:00 as the closing time for midnight.'));
 for(let day=0;day<7;day++){
  const row=el('div',null,{class:'business-day'}),enabled=el('input',null,{type:'checkbox','aria-label':days[day]+' open'}),open=el('input',null,{type:'time','aria-label':days[day]+' opening time',value:'08:00'}),close=el('input',null,{type:'time','aria-label':days[day]+' closing time',value:'20:00'});
  row.append(enabled,el('span',days[day]),open,close);form.append(row);periods.push({day,enabled,open,close});
 }
 const submit=el('button','Save pickup and business hours',{type:'submit'});form.append(submit);section.append(form);
 let loadedShop='';
 const selected=()=>{const id=document.getElementById('shop').value;if(!id)throw Error('Select your shop first');return id;};
 const minute=value=>{const [h,m]=value.split(':').map(Number);return h*60+m;};
 const time=value=>`${String(Math.floor((value%1440)/60)).padStart(2,'0')}:${String(value%60).padStart(2,'0')}`;
 load.onclick=safe(async()=>{
  const id=selected();load.disabled=true;setEditing(false);loadedShop='';
  try{
   const {shop}=await api('/api/owner/shops/'+id+'/settings');latitude.value=shop.pickup_lat??'';longitude.value=shop.pickup_lng??'';address.value=shop.address||'';phone.value=shop.phone||'';closed.checked=shop.business_hours?.closed===true;
   for(const row of periods){const period=shop.business_hours?.weekly?.find(p=>p.day===row.day);row.enabled.checked=Boolean(period);row.open.value=period?time(period.openMinute):'08:00';row.close.value=period?time(period.closeMinute):'20:00';}
   await loadMeals();loadedShop=id;setEditing(true);out('Shop settings loaded');
  }finally{load.disabled=false;}
 });
 form.onsubmit=event=>{event.preventDefault();safe(async()=>{if(!loadedShop||loadedShop!==selected())throw Error('Load this shop before saving');const weekly=periods.filter(row=>row.enabled.checked).map(row=>({day:row.day,openMinute:minute(row.open.value),closeMinute:minute(row.close.value)||1440}));await api('/api/owner/shops/'+loadedShop+'/settings','PATCH',{pickupLat:Number(latitude.value),pickupLng:Number(longitude.value),address:address.value,phone:phone.value,businessHours:{timezone:'Africa/Johannesburg',closed:closed.checked,weekly}});out('Pickup and hours saved');})()};
 section.append(el('h3','Meal packaging & customization'));
 const select=el('select',null,{'aria-label':'Menu item to configure'});section.append(select);
 const mealForm=el('form');const mealField=(label,type,attrs={})=>{const wrap=el('label',label),input=el('input',null,{type,...attrs});wrap.append(input);mealForm.append(wrap);return input;};
 const weight=mealField('Packed weight in grams','number',{min:'1',max:'1000000',required:''}),stock=mealField('Available stock (leave empty for unlimited)','number',{min:'0',max:'10000'}),photo=mealField('Direct meal photograph link','url',{maxlength:'2048',placeholder:'https://…'});
 const category=el('select',null,{'aria-label':'Meal category'});for(const [value,label]of [['shisanyama','Shisanyama'],['traditional','Traditional meals'],['takeaways','Takeaways'],['catering','Catering']])category.append(el('option',label,{value}));mealForm.append(category);
 const extras=el('div',null,{class:'meal-extras'});mealForm.append(extras);
 const addExtra=el('button','Add optional extra',{type:'button'});mealForm.append(addExtra);
 const appendExtra=option=>{
  const row=el('div',null,{class:'meal-extra'});row.dataset.id=option.id||crypto.randomUUID();
  const name=el('input',null,{type:'text',placeholder:'Extra name','aria-label':'Extra name',maxlength:'80',required:''}),price=el('input',null,{type:'number',min:'0',step:'0.01',placeholder:'Price in rand','aria-label':'Extra price in rand',required:''}),grams=el('input',null,{type:'number',min:'0',step:'1',placeholder:'Additional grams','aria-label':'Extra package weight in grams',required:''}),available=el('input',null,{type:'checkbox','aria-label':'Extra available'});
  name.value=option.label||'';price.value=((option.price_cents||0)/100).toFixed(2);grams.value=option.weight_grams||0;available.checked=option.available!==false;row.append(name,price,grams,available);extras.append(row);
 };
 addExtra.onclick=()=>{if(extras.children.length<20)appendExtra({});};let meals=[];
 let existingPhoto='';
 const showMeal=()=>{const item=meals.find(item=>item.id===select.value);extras.replaceChildren();if(!item)return;weight.value=item.package_weight_grams??'';stock.value=item.stock_quantity??'';existingPhoto=item.photograph_url||'';photo.value=existingPhoto.startsWith('https://')?existingPhoto:'';photo.placeholder=existingPhoto?'Leave empty to retain the current photo':'https://…';category.value=item.category||'takeaways';for(const option of item.customizations||[])appendExtra(option);};
 const loadMeals=async()=>{const data=await api('/api/owner/shops/'+selected()+'/menu');meals=data.items;select.replaceChildren(...meals.map(item=>el('option',item.name,{value:item.id})));showMeal();};select.onchange=showMeal;
 mealForm.append(el('button','Save meal details',{type:'submit'}));
 mealForm.onsubmit=event=>{event.preventDefault();safe(async()=>{
  if(loadedShop!==selected()||!select.value)throw Error('Load your shop and select a meal');
  const customizations=Array.from(extras.children).map(row=>{const [name,price,grams,available]=row.querySelectorAll('input');return {id:row.dataset.id,label:name.value.trim(),price_cents:Math.round(Number(price.value)*100),weight_grams:Number(grams.value),available:available.checked};});
  await api('/api/owner/menu/'+select.value+'/details','PATCH',{packageWeightGrams:Number(weight.value),stockQuantity:stock.value===''?null:Number(stock.value),photographUrl:photo.value||existingPhoto,category:category.value,customizations});await loadMeals();out('Meal weight, stock, photo and customization saved');
 })();};section.append(mealForm);
 document.querySelector('main').insertBefore(section,document.querySelector('main').lastElementChild);
 function setEditing(enabled){select.disabled=!enabled;for(const control of [...form.elements,...mealForm.elements])control.disabled=!enabled;}
 setEditing(false);
}
