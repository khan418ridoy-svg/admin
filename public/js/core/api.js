import { getToken, logout } from './auth.js';

export async function api(path, { method = 'GET', body } = {}) {
  const token = await getToken();
  const res = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) logout();
    const err = new Error(data.error || 'কিছু একটা ভুল হয়েছে');
    err.status = res.status;
    throw err;
  }
  return data;
}
