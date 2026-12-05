// A guest is a customer identity only. This token never authorizes owner/admin routes.
const cookieName = '__Host-kfh_guest';
const lifetime = 7 * 24 * 60 * 60;
const encode = value => new TextEncoder().encode(value);
const hex = value => Array.from(new Uint8Array(value), byte => byte.toString(16).padStart(2, '0')).join('');
async function key(env) {
  if (typeof env.GUEST_SESSION_SECRET !== 'string' || encode(env.GUEST_SESSION_SECRET).length < 32)
    throw new Error('Guest session signing is not configured');
  return crypto.subtle.importKey('raw', encode(env.GUEST_SESSION_SECRET), {name:'HMAC', hash:'SHA-256'}, false, ['sign', 'verify']);
}
export function guestCustomerRoute(request) {
  const path = new URL(request.url).pathname;
  if(['/api/quotes','/api/checkout'].includes(path))return request.method==='POST';
  if(/^\/api\/orders\/[a-f0-9-]{36}\/(?:collection-code|delivery-code)$/i.test(path))return request.method==='POST';
  if(path==='/api/service-requests')return ['GET','POST'].includes(request.method);
  if(/^\/api\/service-requests\/[a-f0-9-]{36}$/i.test(path))return request.method==='PATCH';
  if(/^\/api\/notifications\/[a-f0-9-]{36}\/read$/i.test(path))return request.method==='PATCH';
  return (request.method === 'POST' && path === '/api/orders') ||
    (request.method === 'GET' && (path === '/api/orders/mine' || path === '/api/delivery/capabilities' || path === '/api/notifications' ||
      /^\/api\/orders\/[a-f0-9-]{36}(?:\/(?:delivery|items|history))?$/i.test(path))) ||
    (request.method === 'PATCH' && path === '/api/notifications/read-all');
}
export async function issueGuestSession(env, now = Math.floor(Date.now()/1000)) {
  const subject = 'guest:' + crypto.randomUUID();
  const payload = subject + '.' + now + '.' + (now + lifetime);
  const signature = hex(await crypto.subtle.sign('HMAC', await key(env), encode(payload)));
  return {subject, cookie:`${cookieName}=${payload}.${signature}; Path=/; Max-Age=${lifetime}; HttpOnly; Secure; SameSite=Strict`};
}
export async function verifiedGuestSubject(request, env, now = Math.floor(Date.now()/1000)) {
  // Duplicate cookies and malformed/expired tokens fail closed.
  const cookies = (request.headers.get('cookie') || '').split(';').map(x => x.trim()).filter(x => x.startsWith(cookieName + '='));
  if (cookies.length !== 1) return null;
  const token = cookies[0].slice(cookieName.length + 1);
  const match = /^(guest:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\.(\d{10})\.(\d{10})\.([a-f0-9]{64})$/.exec(token);
  if (!match) return null;
  const [,subject,issued,expiry,signature] = match;
  if (+issued > now || +expiry <= now || +expiry - +issued !== lifetime) return null;
  try {
    const bytes = Uint8Array.from(signature.match(/../g), byte => parseInt(byte,16));
    return await crypto.subtle.verify('HMAC', await key(env), bytes, encode(`${subject}.${issued}.${expiry}`)) ? subject : null;
  } catch { return null; }
}
export function guestCookieHeader(raw) {
  const cookies = (raw || '').split(';').map(x=>x.trim()).filter(x=>x.startsWith(cookieName+'='));
  return cookies.length === 1 ? cookies[0] : '';
}
