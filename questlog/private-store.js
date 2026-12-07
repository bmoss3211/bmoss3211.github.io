/* Browser client for the Supabase Auth and PostgREST endpoints. No third-party JS. */
const questlogPrivateStore = (() => {
  class RequestError extends Error {
    constructor(status, message) {
      super(message);
      this.status = status;
    }
  }

  function open({url, publishableKey}, fetcher = fetch) {
    if (!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url) ||
        !/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)) {
      throw new Error('Private sync is not configured correctly.');
    }
    const origin = new URL(url).origin;
    const endpoint = '/rest/v1/questlog_state?select=revision,roles,vault';
    let accessToken = '';
    let expiresAt = 0;
    let generation = 0;

    async function request(path, { method = 'GET', token = accessToken, body, prefer } = {}) {
      const headers = { apikey: publishableKey };
      if (token) headers.Authorization = 'Bearer ' + token;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      if (prefer) headers.Prefer = prefer;
      let response;
      try {
        response = await fetcher(origin + path, {
          method, headers, body: body === undefined ? undefined : JSON.stringify(body),
          cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
          signal: AbortSignal.timeout(15000)
        });
      } catch {
        throw new RequestError(0, 'Could not reach private storage. Check your connection and try again.');
      }
      if (!response.ok) {
        throw new RequestError(response.status, 'Private storage rejected the request.');
      }
      return response.status === 204 ? null : response.json();
    }

    function clear() {
      ++generation;
      accessToken = '';
      expiresAt = 0;
    }
    function active() {
      if (accessToken && Date.now() < expiresAt) return true;
      clear();
      return false;
    }
    function requireSession() {
      if (!active()) throw new RequestError(401, 'Your session expired. Please sign in again.');
    }
    function readRow(row) {
      if (!Number.isSafeInteger(row?.revision) || !Array.isArray(row.roles) ||
          !row.vault || typeof row.vault !== 'object' || Array.isArray(row.vault)) {
        throw new Error('Private storage returned an unexpected record.');
      }
      return row;
    }
    async function read() {
      requireSession();
      const rows = await request(endpoint);
      if (rows?.length !== 1) throw new Error('This account does not have access to the private board.');
      return readRow(rows[0]);
    }
    return Object.freeze({
      active,
      clear,
      expiresAt: () => expiresAt,
      read,
      async signIn(email, password) {
        const attempt=++generation;
        const session = await request('/auth/v1/token?grant_type=password', {
          method: 'POST', body: {email, password}, token: ''
        });
        if (typeof session?.access_token !== 'string' || !Number.isFinite(session.expires_in) ||
            session.expires_in <= 0) throw new Error('Could not start a private session.');
        if (attempt!==generation) throw new Error('Sign-in was cancelled.');
        // Keep the access token in memory only. Never keep the refresh token.
        accessToken = session.access_token;
        expiresAt = Date.now() + Math.max(0, session.expires_in - 10) * 1000;
        try {
          const board=await read();
          if (attempt!==generation) throw new Error('Sign-in was cancelled.');
          return board;
        } catch (err) {
          if (attempt===generation) clear();
          throw err;
        }
      },
      async write(revision, roles, vault) {
        requireSession();
        if (!Number.isSafeInteger(revision) || revision < 0) throw new Error('Invalid board version.');
        const rows = await request(endpoint + '&revision=eq.' + revision, {
          method: 'PATCH', prefer: 'return=representation', body: {roles, vault}
        });
        if (!rows?.length) throw new RequestError(409, 'This board changed elsewhere. Refresh from cloud and try again.');
        return readRow(rows[0]);
      },
      async signOut() {
        const token = accessToken;
        clear();
        if (token) await request('/auth/v1/logout?scope=local', {method:'POST',token});
      }
    });
  }

  return Object.freeze({open});
})();
