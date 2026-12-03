export function bindLiveTracking({api}){
 const id=document.getElementById('orderId'),box=document.getElementById('liveTracking');if(!id||!box)return;
 let busy=false,epoch=0;
 const reset=()=>{epoch++;box.textContent='Select your order to follow its progress.';};
 const poll=async()=>{
  if(busy||document.hidden||!id.value.match(/^[a-f0-9-]{36}$/i))return;
  busy=true;const current=epoch,orderId=id.value;
  try{
   const result=await api('/api/orders/'+encodeURIComponent(orderId));let delivery;
   if(result.order.fulfillment_type==='delivery')delivery=(await api('/api/orders/'+encodeURIComponent(orderId)+'/delivery')).delivery;
   if(current!==epoch||id.value!==orderId)return;
   box.replaceChildren(document.createTextNode('Order: '+String(result.order.status).replaceAll('_',' ')+(delivery?' · Courier: '+delivery.status:'')));
   const location=delivery?.courier_location;
   if(location){
    const link=document.createElement('a');link.textContent=' View courier location ('+new Date(location.observed_at).toLocaleTimeString()+')';link.href='https://www.google.com/maps?q='+encodeURIComponent(location.latitude+','+location.longitude);link.target='_blank';link.rel='noopener noreferrer';box.append(link);
   }
  }catch{if(current===epoch&&id.value===orderId)box.textContent='Tracking unavailable. Retrying when connected.';}
  finally{busy=false;}
 };
 id.addEventListener('input',()=>{reset();poll();});document.getElementById('track')?.addEventListener('click',poll);window.addEventListener('kasii:session-ended',reset);window.addEventListener('online',poll);document.addEventListener('visibilitychange',poll);setInterval(poll,10000);poll();
}
