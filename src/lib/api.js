// Thin client for the Worker API. Same origin, so the session cookie is sent automatically.
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function call(path, { method = 'GET', body } = {}) {
  const init = { method, credentials: 'same-origin', headers: {} };
  if (body !== undefined) {
    init.headers['content-type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const res = await fetch(`/api${path}`, init);
  let data = null;
  try { data = await res.json(); } catch { /* empty or non-JSON body */ }
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `HTTP ${res.status}`);
  return data;
}

// Name-only accounts sign in with the username alone. For the others the first call (no password)
// answers { passwordRequired: true }, and the caller asks for the password and calls again.
export const login = (username, password) => call('/login', {
  method: 'POST',
  body: password === undefined ? { username } : { username, password },
});
export const logout = () => call('/logout', { method: 'POST', body: {} });
export const me = () => call('/me');
export const sync = payload => call('/sync', { method: 'POST', body: payload });
