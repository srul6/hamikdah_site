/**
 * Small fetch wrapper for admin calls.
 * - Always sends the HttpOnly session cookie.
 * - Throws an Error carrying the server's message on a non-2xx response or `{ success: false }`.
 * - On 401 it fires `admin:unauthorized` so the shell can return to the login screen.
 */
export const UNAUTHORIZED_EVENT = 'admin:unauthorized';

export async function request(url, { method = 'GET', body, form } = {}) {
  let res;
  try {
    res = await fetch(url, {
      method,
      credentials: 'include',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: form || (body !== undefined ? JSON.stringify(body) : undefined)
    });
  } catch (_) {
    throw new Error('אין חיבור לשרת. בדקו את החיבור לאינטרנט ונסו שוב.');
  }

  const data = await res.json().catch(() => ({}));

  if (res.status === 401) {
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    throw new Error('פג תוקף ההתחברות. יש להתחבר מחדש.');
  }
  if (!res.ok || (data && data.success === false)) {
    throw new Error((data && (data.message || data.error)) || `הבקשה נכשלה (${res.status})`);
  }
  return data;
}

export const get = (url) => request(url);
export const post = (url, body) => request(url, { method: 'POST', body });
export const put = (url, body) => request(url, { method: 'PUT', body });
export const patch = (url, body) => request(url, { method: 'PATCH', body });
export const del = (url) => request(url, { method: 'DELETE' });
