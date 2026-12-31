let token;
const call = (path, method, body) => fetch('/api' + path, { method, credentials: 'include',
  headers: { ...(body && { 'content-type': 'application/json' }), ...(token && { authorization: `Bearer ${token}` }) },
  body: body && JSON.stringify(body) });
let pending;
export const refresh = () => pending ??= call('/auth/refresh', 'POST').then(async r => {
  token = r.ok ? (await r.json()).accessToken : undefined;
  return token;
}).finally(() => pending = undefined);
export async function api(path, method = 'GET', body) {
  let r = await call(path, method, body);
  if (r.status === 401 && !path.startsWith('/auth') && await refresh()) r = await call(path, method, body);
  const data = await r.json();
  if (!r.ok) throw new Error(data.error);
  if (data.accessToken) token = data.accessToken;
  return data;
}
export const logout = async () => { await api('/auth/logout', 'POST'); token = undefined; };
