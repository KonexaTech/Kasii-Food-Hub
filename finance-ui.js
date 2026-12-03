const el=(tag,text)=>{const node=document.createElement(tag);if(text!==null)node.textContent=text;return node;};
const money=value=>{const cents=BigInt(value||0),absolute=cents<0n?-cents:cents;return (cents<0n?'-':'')+'R'+new Intl.NumberFormat('en-ZA').format(absolute/100n)+'.'+String(absolute%100n).padStart(2,'0');};
export function bindFinancialPanels({role,api,out,safe}){
 if(!['owner','admin'].includes(role))return;
 const section=el('section');section.setAttribute('data-restricted-panel','');section.hidden=true;
 section.append(el('h2',role==='owner'?'Sales & commission statement':'Financial reports'),el('p','Verified genuine completed orders only. Synthetic test orders are excluded. R3 is recorded per eligible order; payments are disabled.'));
 const refresh=el('button','Load financial report');refresh.type='button';const results=el('div');results.className='report-scroll';section.append(refresh,results);
 refresh.onclick=safe(async()=>{
  const report=await api(role==='owner'?'/api/owner/statements':'/api/admin/financial-report');results.replaceChildren();
  const table=el('table'),head=el('tr');for(const text of ['Restaurant','Completed orders','Sales','Commission','Net sales'])head.append(el('th',text));table.append(head);
  for(const row of report.statements){const tr=el('tr');for(const value of [row.shop_name,String(row.completed_orders),money(row.gross_subtotal_cents),money(row.commission_cents),money(row.net_subtotal_cents)])tr.append(el('td',value));table.append(tr);}
  results.append(table);if(!report.statements.length)results.append(el('p','No restaurant statements available.'));out('Financial report loaded. Synthetic orders excluded.');
 });
 if(role==='admin'){
  const audit=el('button','View security and audit log');audit.type='button';section.append(audit);
  audit.onclick=safe(async()=>{const report=await api('/api/admin/audit-events');results.replaceChildren();for(const row of report.events){const item=el('p',new Date(row.created_at).toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg'})+' SAST · '+row.entity_type+' · '+row.action+' · '+row.actor_subject);results.append(item);}if(!report.events.length)results.append(el('p','No audit events yet.'));out('Audit log loaded. Verification codes and customer contact details are excluded.');});
 }
 document.querySelector('main').insertBefore(section,document.querySelector('main').lastElementChild);
}
