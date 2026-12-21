/*
 * MutiaraConnect - data layer (api.js)
 * ------------------------------------------------------------
 * Every page talks to the server through window.MC_API only. Each function
 * returns a Promise. The REST routes are listed in src/routes/index.js.
 *
 * Security details handled here:
 *   - The session cookie is HttpOnly, so this script never sees it; the
 *     browser sends it automatically (credentials: 'same-origin').
 *   - Requests that change data send the CSRF token in X-CSRF-Token. The
 *     token comes from the sign-in and /api/auth/me responses and is kept
 *     in memory only, never in localStorage.
 *   - A 401 on a staff page means the session ended (idle timeout or
 *     sign-out elsewhere), so the user is sent to the login page.
 *
 * Errors: non-2xx responses become ApiError { status, message, fieldErrors }.
 */
(function () {
  'use strict';

  const cfg = window.MC_CONFIG;
  const SAFE_METHODS = ['GET', 'HEAD'];
  let csrfToken = null;

  class ApiError extends Error {
    constructor(status, message, fieldErrors) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.fieldErrors = fieldErrors || null;
    }
  }

  const query = (params) => {
    const q = new URLSearchParams();
    Object.keys(params || {}).forEach((k) => {
      if (params[k] !== undefined && params[k] !== null && params[k] !== '') q.set(k, params[k]);
    });
    const s = q.toString();
    return s ? `?${s}` : '';
  };

  // Keeps the token in memory and returns the user without it
  function takeToken(data) {
    if (!data) return data;
    const { csrfToken: token, ...user } = data;
    if (token) csrfToken = token;
    return user;
  }

  async function http(method, path, body, opts) {
    opts = opts || {};
    const init = { method, credentials: 'same-origin', headers: { Accept: 'application/json' } };
    if (!SAFE_METHODS.includes(method) && csrfToken) init.headers['X-CSRF-Token'] = csrfToken;
    if (body instanceof FormData) {
      init.body = body; // the browser sets the multipart boundary
    } else if (body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }

    let res;
    try {
      res = await fetch(cfg.API_BASE + path, init);
    } catch (e) {
      throw new ApiError(0, 'Could not reach the server. Check your connection and try again.');
    }
    if (res.status === 204) return null;
    const data = await res.json().catch(() => ({}));

    if (res.status === 401 && !opts.allow401 && document.body.dataset.area === 'staff' && window.MC) {
      window.MC.onSessionLost();
      return new Promise(() => {}); // the page is leaving; stop the caller here
    }
    if (!res.ok) throw new ApiError(res.status, data.message || res.statusText, data.fieldErrors);
    return data;
  }

  const enc = encodeURIComponent;

  window.MC_API = {
    ApiError,

    /* ----- public ----- */
    getNotices: (opts) => http('GET', '/notices' + query(opts)),
    getNotice: (id) => http('GET', '/notices/' + enc(id)),
    getClosures: (opts) => http('GET', '/closures' + query(opts)),
    getSchedule: (opts) => http('GET', '/schedule' + query(opts)),
    submitFeedback: (fields, photoFile) => {
      const fd = new FormData();
      Object.keys(fields).forEach((k) => fd.append(k, fields[k]));
      if (photoFile) fd.append('photo', photoFile);
      return http('POST', '/feedback', fd);
    },
    trackFeedback: (ref) => http('GET', '/feedback/' + enc(ref) + '/status'),

    /* ----- session ----- */
    login: async (email, password) => takeToken(await http('POST', '/auth/login', { email, password }, { allow401: true })),
    logout: async () => {
      try { await http('POST', '/auth/logout', undefined, { allow401: true }); } finally { csrfToken = null; }
    },
    getSession: () => http('GET', '/auth/me', undefined, { allow401: true })
      .then(takeToken)
      .catch((e) => { if (e.status === 401) return null; throw e; }),

    /* ----- staff: cases and notices ----- */
    listCases: (opts) => http('GET', '/staff/feedback' + query(opts)),
    getCase: (ref) => http('GET', '/staff/feedback/' + enc(ref)),
    updateCase: (ref, payload) => http('POST', '/staff/feedback/' + enc(ref) + '/updates', payload),
    reportCompletion: (ref, note) => http('POST', '/staff/feedback/' + enc(ref) + '/completion', { note }),
    listSupervisors: () => http('GET', '/staff/supervisors'),
    publishNotice: (data) => http('POST', '/staff/notices', data),

    /* ----- administrator ----- */
    listStaff: () => http('GET', '/admin/staff'),
    createStaff: (data) => http('POST', '/admin/staff', data),
    setStaffActive: (staffId, isActive) => http('PATCH', '/admin/staff/' + enc(staffId), { isActive }),
    listAuthEvents: (limit) => http('GET', '/admin/auth-events' + query({ limit })),
    resetDemoData: () => http('POST', '/admin/demo-reset')
  };
})();
