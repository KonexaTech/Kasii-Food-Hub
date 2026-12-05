const storageKey='kasii.private.checkout.v2';
export function bindAuthoritativeCheckout({api,out,readOrder,onOrder}){
 const form=document.getElementById('checkout'),submit=form.querySelector('button[type="submit"],button:not([type])');
 let pending=null;
 try{const saved=JSON.parse(sessionStorage.getItem(storageKey));if(typeof saved?.body?.requestId==='string'&&typeof saved?.body?.quoteId==='string'&&Number.isSafeInteger(saved.summary?.totalCents)&&saved.summary.totalCents>=0&&['quoted','uncertain'].includes(saved.state))pending=saved;}catch{}
 const save=()=>{try{if(pending)sessionStorage.setItem(storageKey,JSON.stringify(pending));else sessionStorage.removeItem(storageKey);}catch{out('This browser cannot save retry details. Keep this tab open until checkout is confirmed.');}};
 const label=()=>{
  submit.textContent=pending?.state==='uncertain'?'Retry previous checkout':pending?'Confirm order · R'+(pending.summary.totalCents/100).toFixed(2):'Review order and quotation';
  for(const control of [...form.querySelectorAll('input,select,textarea'),...document.querySelectorAll('#shop,#item,#addCart,#clearCart,#loadShops')])control.disabled=pending?.state==='uncertain';
 };
 label();
 window.addEventListener('kasii:session-ended',()=>{pending=null;save();label();});
 if(pending)out(pending.state==='uncertain'?'A previous checkout is awaiting confirmation. Retry it to recover the original order without creating another.':'A saved quotation is ready for confirmation.');
 const invalidate=()=>{if(pending?.state==='quoted'){pending=null;save();label();}};
 form.addEventListener('input',invalidate);window.addEventListener('kasii:cart-changed',invalidate);
 for(const control of document.querySelectorAll('#shop,#item'))control.addEventListener('change',invalidate);
 form.onsubmit=async event=>{
  event.preventDefault();submit.disabled=true;
  try{
   if(!pending){
    const details=readOrder();
    const {quote}=await api('/api/quotes','POST',{shopId:details.shopId,items:details.items,fulfillmentType:details.fulfillmentType,destination:details.destination});
    pending={state:'quoted',body:{requestId:crypto.randomUUID(),quoteId:quote.id,customerName:details.customerName,customerPhone:details.customerPhone,area:details.area,deliveryAddress:details.deliveryAddress},summary:{lines:quote.snapshot.lines,totalCents:quote.snapshot.totalCents,weightGrams:quote.snapshot.weightGrams,expiresAt:quote.expires_at,delivery:quote.snapshot.delivery}};
    save();out({message:'Review the quotation, then confirm the order. All staging orders are synthetic; no payment is collected.',...pending.summary});label();return;
   }
   pending.state='uncertain';save();label();
   const response=await api('/api/checkout','POST',pending.body);
   pending=null;save();label();onOrder(response.order);out(response);
  }catch(error){
   if(pending?.state==='uncertain'&&[400,403,404,409,422].includes(error.status)){pending=null;save();}
   label();out('Checkout: '+(error?.message||'Unable to confirm. Retry the previous checkout.'));
  }finally{submit.disabled=false;}
 };
 return {clear(){pending=null;save();label();}};
}
