import { test, expect } from '@playwright/test';

test('concurrent tabs retain one encryption key and recover the last committed checkout', async ({context}) => {
  const first=await context.newPage(),second=await context.newPage();
  // Load only a local module document, without the demo page's external photos.
  await first.goto('/checkout-vault.js');
  await second.goto('/checkout-vault.js');
  for(const [page,id] of [[first,'first-tab'],[second,'second-tab']]){
    await page.evaluate(async id=>{
      const vault=await import('/checkout-vault.js');
      const generate=crypto.subtle.generateKey.bind(crypto.subtle);
      let resume;
      const gate=new Promise(resolve=>{resume=resolve;});
      window.resumeCheckoutKey=resume;
      crypto.subtle.generateKey=async(...args)=>{
        const key=await generate(...args);window.checkoutKeyPaused=true;await gate;return key;
      };
      if(id==='first-tab'){
        const encrypt=crypto.subtle.encrypt.bind(crypto.subtle);let resumeEncrypt;
        const encryptionGate=new Promise(resolve=>{resumeEncrypt=resolve;});window.resumeCheckoutEncryption=resumeEncrypt;
        crypto.subtle.encrypt=async(...args)=>{window.checkoutEncryptionPaused=true;await encryptionGate;return encrypt(...args);};
      }
      window.pendingCheckoutSave=vault.saveCheckoutRecovery({request_id:id,delivery_notes:'SYNTHETIC ONLY'});
    },id);
    await page.waitForFunction(()=>window.checkoutKeyPaused===true);
  }
  await first.evaluate(()=>window.resumeCheckoutKey());
  await first.waitForFunction(()=>window.checkoutEncryptionPaused===true);
  await second.evaluate(async()=>{window.resumeCheckoutKey();await window.pendingCheckoutSave;});
  await first.evaluate(async()=>{window.resumeCheckoutEncryption();await window.pendingCheckoutSave;});
  const recovered=await second.evaluate(async()=>{
    const vault=await import('/checkout-vault.js');return vault.loadCheckoutRecovery();
  });
  expect(recovered).toEqual({request_id:'first-tab',delivery_notes:'SYNTHETIC ONLY'});
  await first.close();await second.close();
});

test('an in-flight quotation cannot restore a previous account checkout after sign-out',async({page})=>{
  await page.goto('/checkout-ui.js');
  await page.evaluate(async()=>{
    document.body.innerHTML='<form id="checkout"><button type="submit">Review order and quotation</button></form>';
    const {bindAuthoritativeCheckout}=await import('/checkout-ui.js');
    window.messages=[];
    bindAuthoritativeCheckout({
      api:()=>new Promise(resolve=>{window.resolvePreviousQuote=resolve;}),
      out:message=>window.messages.push(message),onOrder:()=>{},
      readOrder:()=>({shopId:'synthetic-shop',items:[],fulfillmentType:'collection',customerName:'SYNTHETIC PREVIOUS ACCOUNT',customerPhone:'TEST ONLY',area:'Newcastle',deliveryAddress:''})
    });
  });
  await expect(page.getByRole('button',{name:'Review order and quotation'})).toBeEnabled();
  await page.getByRole('button',{name:'Review order and quotation'}).click();
  await page.waitForFunction(()=>typeof window.resolvePreviousQuote==='function');
  await page.evaluate(()=>{
    window.dispatchEvent(new Event('kasii:session-ended'));
    window.resolvePreviousQuote({quote:{id:'synthetic-old-quote',expires_at:new Date(Date.now()+60000).toISOString(),snapshot:{totalCents:6500,weightGrams:850,lines:[],delivery:null}}});
  });
  // Wait for the obsolete request to settle, rather than passing before it can write.
  await expect(page.getByRole('button',{name:'Review order and quotation'})).toBeEnabled();
  await expect.poll(()=>page.evaluate(()=>sessionStorage.getItem('kasii.private.checkout.v2'))).toBeNull();
  const leaked=await page.evaluate(async()=>{
    const {loadCheckoutRecovery}=await import('/checkout-vault.js');
    return {pending:await loadCheckoutRecovery(),messages:window.messages};
  });
  expect(leaked.pending).toBeNull();
  expect(JSON.stringify(leaked.messages)).not.toContain('Review the quotation');
});
