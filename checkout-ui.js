import {loadCheckoutRecovery,saveCheckoutRecovery,clearCheckoutRecovery} from './checkout-vault.js';
const storageKey='kasii.private.checkout.v2';
const valid=saved=>typeof saved?.body?.requestId==='string'&&typeof saved?.body?.quoteId==='string'&&Number.isSafeInteger(saved.summary?.totalCents)&&saved.summary.totalCents>=0&&['quoted','uncertain'].includes(saved.state);
export function bindAuthoritativeCheckout({api,out,readOrder,onOrder}){
 const form=document.getElementById('checkout'),submit=form.querySelector('button[type="submit"],button:not([type])');
 let pending=null,loading=true,epoch=0,writes=Promise.resolve();
 const save=()=>{const value=pending?structuredClone(pending):null;try{if(value)sessionStorage.setItem(storageKey,JSON.stringify(value));else sessionStorage.removeItem(storageKey);}catch{}
  writes=writes.catch(()=>{}).then(()=>value?saveCheckoutRecovery(value):clearCheckoutRecovery());return writes;
 };
 const label=()=>{
  submit.textContent=loading?'Restoring secure checkout…':pending?.state==='uncertain'?'Retry previous checkout':pending?'Confirm order · R'+(pending.summary.totalCents/100).toFixed(2):'Review order and quotation';submit.disabled=loading;
  for(const control of [...form.querySelectorAll('input,select,textarea'),...document.querySelectorAll('#shop,#item,#addCart,#clearCart,#loadShops')])control.disabled=loading||pending?.state==='uncertain';
 };
 label();const initialEpoch=epoch;
 const ready=(async()=>{let saved;try{saved=JSON.parse(sessionStorage.getItem(storageKey));}catch{}if(!valid(saved))saved=await loadCheckoutRecovery();if(epoch===initialEpoch&&valid(saved))pending=saved;loading=false;label();if(pending)out(pending.state==='uncertain'?'A previous checkout is awaiting confirmation. Retry it to recover the original order without creating another.':'A saved quotation is ready for confirmation.');})().catch(()=>{loading=false;label();out('Secure order recovery is unavailable. Allow site storage and try again before confirming an order.');});
 window.addEventListener('kasii:session-ended',()=>{epoch++;pending=null;save().catch(()=>{});label();});
 const invalidate=()=>{if(pending?.state==='quoted'){pending=null;save().catch(()=>{});label();}};
 form.addEventListener('input',invalidate);window.addEventListener('kasii:cart-changed',invalidate);
 for(const control of document.querySelectorAll('#shop,#item'))control.addEventListener('change',invalidate);
 form.onsubmit=async event=>{
  event.preventDefault();await ready;const operationEpoch=epoch;const current=()=>operationEpoch===epoch;submit.disabled=true;
  try{
   if(!pending){
    const details=readOrder();const {quote}=await api('/api/quotes','POST',{shopId:details.shopId,items:details.items,fulfillmentType:details.fulfillmentType,destination:details.destination});
    if(!current())return;
    pending={state:'quoted',body:{requestId:crypto.randomUUID(),quoteId:quote.id,customerName:details.customerName,customerPhone:details.customerPhone,area:details.area,deliveryAddress:details.deliveryAddress},summary:{lines:quote.snapshot.lines,totalCents:quote.snapshot.totalCents,weightGrams:quote.snapshot.weightGrams,expiresAt:quote.expires_at,delivery:quote.snapshot.delivery}};
    await save();if(!current())return;out({message:'Review the quotation, then confirm the order. All staging orders are synthetic; no payment is collected.',...pending.summary});label();return;
   }
   pending.state='uncertain';await save();if(!current())return;label();
   const response=await api('/api/checkout','POST',pending.body);if(!current())return;pending=null;await save();if(!current())return;label();onOrder(response.order);out(response);
  }catch(error){
   if(!current())return;
   if(pending?.state==='uncertain'&&[400,403,404,409,422].includes(error.status)){pending=null;await save().catch(()=>{});}
   if(!current())return;
   label();out('Checkout: '+(error?.message||'Unable to confirm. Retry the previous checkout.'));
  }finally{if(current())submit.disabled=false;}
 };
 return {clear(){epoch++;pending=null;save().catch(()=>{});label();}};
}
