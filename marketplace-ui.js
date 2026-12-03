// DOM construction keeps restaurant names, notes and customer input out of HTML injection sinks.
const node=(tag,text,attributes={})=>{const element=document.createElement(tag);if(text!==null)element.textContent=text;for(const [key,value]of Object.entries(attributes))element.setAttribute(key,value);return element;};
const money=cents=>'R'+(cents/100).toFixed(2);
export function enhanceMarketplace({role,api,out,safe}){
  const main=document.querySelector('main'),header=document.querySelector('header');
  const logo=node('img',null,{src:'./icon.png',alt:'Kasii Food Hub',width:'64',height:'64',class:'brand-icon'});header.prepend(logo);
  const services=node('section',null,role==='customer'?{}:{'data-restricted-panel':'',hidden:''});
  services.append(node('h2',role==='customer'?'Plan something delicious':'Catering & booking calendar'));
  services.append(node('p',role==='customer'?'Request a catering quotation or book a meal in advance. All times are South African time.':'Review upcoming requests, send a quotation, and confirm accepted bookings.'));
  const list=node('div',null,{class:'service-list','aria-live':'polite'});
  const refresh=node('button','Refresh requests',{type:'button'});services.append(refresh,list);
  let pendingId=crypto.randomUUID();
  const refreshRequests=async()=>{
    const data=await api('/api/service-requests');list.replaceChildren();
    if(!data.requests.length)list.append(node('p','No requests yet.'));
    for(const request of data.requests){
      const card=node('article',null,{class:'service-card'});
      card.append(node('h3',request.kind==='catering'?'Catering quotation':'Advance booking'),node('p',new Date(request.event_at).toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg'})+' SAST · '+request.guests+' guests'),node('p',request.requirements),node('strong',request.status+(request.quoted_cents?' · '+money(request.quoted_cents):'')));
      if(request.owner_note)card.append(node('p',request.owner_note));
      const transition=(label,status,body={})=>{const button=node('button',label,{type:'button'});button.onclick=safe(async()=>{await api('/api/service-requests/'+request.id,'PATCH',{status,...body});await refreshRequests();out('Request updated');});card.append(button);};
      if(role==='customer'){
        if(request.status==='quoted')transition('Accept quotation','accepted');
        if(['requested','quoted','accepted'].includes(request.status))transition('Cancel request','cancelled');
      }
      if(role==='owner'){
        if(['requested','quoted'].includes(request.status)){
          const amount=node('input',null,{type:'number',min:'0.01',max:'1000000',step:'0.01',placeholder:'Quotation total in rand','aria-label':'Quotation total in rand'});
          const expiry=node('input',null,{type:'datetime-local','aria-label':'Quotation expiry in SAST'});
          const note=node('textarea',null,{maxlength:'2000',placeholder:'Quotation details','aria-label':'Quotation details'});
          const submit=node('button','Send quotation',{type:'button'});submit.onclick=safe(async()=>{
            const quotedCents=Math.round(Number(amount.value)*100);if(!expiry.value||!Number.isSafeInteger(quotedCents)||quotedCents<1)throw Error('Enter a quotation amount and expiry');
            await api('/api/service-requests/'+request.id,'PATCH',{status:'quoted',quotedCents,expiresAt:new Date(expiry.value+':00+02:00').toISOString(),note:note.value});await refreshRequests();out('Quotation sent');
          });card.append(amount,expiry,note,submit);
        }
        if(request.status==='requested')transition('Reject request','rejected');
        if(request.status==='accepted')transition('Confirm booking','confirmed');
      }
      list.append(card);
    }
  };
  refresh.onclick=safe(refreshRequests);
  if(role==='customer'){
    const form=node('form',null,{class:'service-form'});
    const field=(label,type,name,extra={})=>{const wrap=node('label',label),input=node(type==='textarea'?'textarea':'input',null,{name,...(type==='textarea'?{}:{type}),required:'',...extra});wrap.append(input);form.append(wrap);return input;};
    const kind=node('select',null,{name:'kind','aria-label':'Request type'});for(const [value,label]of [['catering','Catering quotation'],['booking','Advance booking']])kind.append(node('option',label,{value}));form.append(kind);
    field('Your name','text','customerName',{maxlength:'100'});field('Phone','tel','customerPhone',{maxlength:'30'});
    field('Event date and time (SAST)','datetime-local','eventAt');field('Number of guests','number','guests',{min:'1',max:'10000',value:'1'});field('What would you like?','textarea','requirements',{maxlength:'2000'});
    const submit=node('button','Request a quotation or booking',{type:'submit'});form.append(submit);
    form.oninput=()=>{pendingId=crypto.randomUUID();};
    form.onsubmit=event=>{event.preventDefault();safe(async()=>{
      const values=Object.fromEntries(new FormData(form));const shopId=document.getElementById('shop').value;if(!shopId)throw Error('Choose a restaurant first');
      submit.disabled=true;try{await api('/api/service-requests','POST',{...values,requestId:pendingId,shopId,guests:Number(values.guests),eventAt:new Date(values.eventAt+':00+02:00').toISOString()});pendingId=crypto.randomUUID();form.reset();await refreshRequests();out('Request saved. The restaurant will respond with a quotation.');}finally{submit.disabled=false;}
    })();};services.insertBefore(form,refresh);
  }
  if(['customer','owner','admin'].includes(role))main.insertBefore(services,main.lastElementChild);
  let gallery;
  if(role==='customer'){
    const hero=node('section',null,{class:'kasii-hero'});hero.append(node('p','NEWCASTLE · MADE LOCAL',{class:'eyebrow'}),node('h1','Good food. Closer to home.'),node('p','Shisanyama, traditional favourites and takeaways — with collection or Konexa motorcycle delivery.'));
    main.insertBefore(hero,main.children[1]);
    gallery=node('div',null,{class:'meal-grid'});document.getElementById('shop').closest('section').append(gallery);
    const category=node('select',null,{'aria-label':'Meal category',id:'mealCategory'});for(const [value,label]of [['','All meals'],['shisanyama','Shisanyama'],['traditional','Traditional meals'],['takeaways','Takeaways'],['catering','Catering']])category.append(node('option',label,{value}));gallery.before(category);
    category.onchange=()=>renderMeals(currentMenu);
  }
  let currentMenu=[];
  function renderMeals(items){
    currentMenu=items;if(!gallery)return;gallery.replaceChildren();
    const selected=document.getElementById('mealCategory').value;
    for(const item of items.filter(item=>!selected||item.category===selected)){
      const card=node('article',null,{class:'meal-card'});
      if(item.photograph_url){try{const imageUrl=new URL(item.photograph_url,location.origin);if(imageUrl.protocol==='https:')card.append(node('img',null,{src:imageUrl.href,alt:item.name,loading:'lazy'}));}catch{}}
      card.append(node('h3',item.name),node('p',item.package_weight_grams?item.package_weight_grams+' g package':'Package weight awaiting restaurant configuration'),node('strong',money(item.price_cents)));
      for(const choice of item.customizations||[]){
        if(choice?.available!==true)continue;
        const label=node('label',null,{class:'meal-option'}),input=node('input',null,{type:'checkbox','data-meal-option':item.id,value:choice.id});
        label.append(input,document.createTextNode((choice.label||choice.id)+' · '+money(choice.price_cents)));card.append(label);
      }
      const add=node('button','Add to order',{type:'button'});add.onclick=()=>{document.getElementById('item').value=item.id;document.getElementById('addCart').click();};card.append(add);gallery.append(card);
    }
    if(!gallery.children.length)gallery.append(node('p','No available meals in this category.'));
  }
  return {renderMeals};
}
