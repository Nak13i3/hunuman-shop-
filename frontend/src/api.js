const TOKEN_KEY = 'hb_token';

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* private mode: the session just won't survive a reload */
  }
}

async function request(method, path, body) {
  const token = getToken();
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('Cannot reach the server. Check your connection.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // An expired session: drop the token so the UI falls back to signed-out.
    if (res.status === 401 && token && !path.startsWith('/auth/login')) {
      setToken('');
      window.dispatchEvent(new Event('hb-logout'));
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function uploadImage(path, file) {
  const res = await fetch(`/api${path}`, {
    method: 'PUT',
    headers: { 'content-type': file.type || 'application/octet-stream', authorization: `Bearer ${getToken()}` },
    body: file,
  }).catch(() => { throw new Error('Cannot reach the server. Check your connection.'); });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || (res.status === 413 ? 'Image is too large (max 3 MB)' : `Upload failed (${res.status})`));
}

export const api = {
  get: (p) => request('GET', p),
  post: (p, b) => request('POST', p, b ?? {}),
  put: (p, b) => request('PUT', p, b ?? {}),
  patch: (p, b) => request('PATCH', p, b ?? {}),
  del: (p) => request('DELETE', p),
};
