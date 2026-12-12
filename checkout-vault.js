const dbName='kasii-private-checkout',storeName='recovery';
function open(){return new Promise((resolve,reject)=>{const request=indexedDB.open(dbName,1);request.onupgradeneeded=()=>request.result.createObjectStore(storeName);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(Error('Secure order recovery storage is unavailable'));});}
async function read(key){const db=await open();try{return await new Promise((resolve,reject)=>{const request=db.transaction(storeName,'readonly').objectStore(storeName).get(key);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}finally{db.close();}}
async function write(key,value){const db=await open();try{return await new Promise((resolve,reject)=>{const tx=db.transaction(storeName,'readwrite');const store=tx.objectStore(storeName);if(value===undefined)store.delete(key);else store.put(value,key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}finally{db.close();}}
async function key(){
 const existing=await read('key');if(existing)return existing;
 // Generate outside the transaction: WebCrypto awaits would let IndexedDB
 // close an idle transaction. Only the atomic read/write below selects a key.
 const candidate=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 const db=await open();
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction(storeName,'readwrite'),store=tx.objectStore(storeName);
  let selected;const request=store.get('key');
  request.onsuccess=()=>{selected=request.result||candidate;if(!request.result)store.add(candidate,'key');};
  // Competing tabs serialize these transactions, so a persisted key is never
  // overwritten while another tab is encrypting a pending checkout.
  tx.oncomplete=()=>resolve(selected);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 });}finally{db.close();}
}
export async function loadCheckoutRecovery(){const saved=await read('pending');if(!saved)return null;const cryptoKey=await read('key');if(!cryptoKey)throw Error('Secure order recovery key is unavailable');return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:saved.iv},cryptoKey,saved.ciphertext)));}
export async function saveCheckoutRecovery(value){const iv=crypto.getRandomValues(new Uint8Array(12)),plaintext=new TextEncoder().encode(JSON.stringify(value));const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(),plaintext);await write('pending',{iv,ciphertext});}
export async function clearCheckoutRecovery(){await write('pending',undefined);}
