import { verifiedNeonSubject } from './neon-auth.js';
import { guestCustomerRoute, verifiedGuestSubject } from './guest-session.js';
export async function orderSubject(request, env) {
  const authenticated = await verifiedNeonSubject(request, env);
  if (authenticated) return authenticated;
  // An invalid supplied bearer must not silently downgrade to a guest identity.
  if (request.headers.has('authorization') || !guestCustomerRoute(request)) return null;
  return verifiedGuestSubject(request, env);
}
