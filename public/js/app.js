/*
 * MutiaraConnect - shared client script (app.js)
 * ------------------------------------------------------------
 * Used by every page. It holds:
 *   1. Constants that mirror the class diagram enumerations
 *   2. Date, time and text helpers
 *   3. The shared page template: header, navigation, footer (NFR02, NFR09)
 *   4. Form checks for every form (FR08). They give instant feedback in
 *      the browser; the Express API checks the same rules again on the
 *      server, because anything in the browser can be bypassed.
 *   5. Staff session and role guard for protected pages (NFR08). The
 *      server also refuses the page and the API calls for the wrong role.
 *   6. Map helper (Leaflet + OpenStreetMap tiles)
 *
 * Load order on every page:
 *   config.js -> app.js -> api.js -> pages/<page>.js
 */
(function () {
  'use strict';

  const MC = (window.MC = window.MC || {});
  Object.defineProperty(MC, 'api', { get: () => window.MC_API });

  /* =========================================================
   * 1. Constants (class diagram)
   * ========================================================= */

  // «enumeration» CaseStatus, in workflow order (state diagram)
  MC.STATUSES = [
    { value: 'Submitted', label: 'Submitted', css: 'submitted' },
    { value: 'UnderReview', label: 'Under Review', css: 'review' },
    { value: 'Assigned', label: 'Assigned', css: 'assigned' },
    { value: 'Resolved', label: 'Resolved', css: 'resolved' }
  ];

  // «enumeration» FeedbackCategory
  MC.CATEGORIES = [
    { value: 'BusinessAccess', label: 'Business Access' },
    { value: 'NoiseAndDust', label: 'Noise and Dust' },
    { value: 'PedestrianAccess', label: 'Pedestrian Access' },
    { value: 'RoadAndTraffic', label: 'Road and Traffic' },
    { value: 'Others', label: 'Others' }
  ];

  // Work zones along the line, north to south
  MC.ZONES = ['Komtar', 'Jelutong', 'Gelugor', 'Bayan Baru', 'Bayan Lepas'];

  // Allowed status changes (state diagram). A transition to the same
  // status means "add a reply, status unchanged".
  MC.TRANSITIONS = {
    Submitted: ['UnderReview'],
    UnderReview: ['Assigned', 'UnderReview'],
    Assigned: ['Resolved'],
    Resolved: []
  };

  // Staff roles (role-based access control). Same values as the server.
  MC.ROLES = { ADMIN: 'Admin', OFFICER: 'CommunicationOfficer', SUPERVISOR: 'SiteSupervisor' };

  // Which staff pages each role may open (mirrors STAFF_PAGES on the server)
  MC.PAGE_ROLES = {
    'staff-dashboard.html': [MC.ROLES.OFFICER, MC.ROLES.SUPERVISOR],
    'staff-case.html': [MC.ROLES.OFFICER, MC.ROLES.SUPERVISOR],
    'staff-update.html': [MC.ROLES.OFFICER],
    'staff-publish.html': [MC.ROLES.OFFICER],
    'staff-admin.html': [MC.ROLES.ADMIN]
  };
  MC.roleHome = (role) => (role === MC.ROLES.ADMIN ? 'staff-admin.html' : 'staff-dashboard.html');
  MC.canOpenPage = (href, role) => {
    const page = String(href || '').split('?')[0];
    return (MC.PAGE_ROLES[page] || []).includes(role);
  };

  MC.statusInfo = (v) => MC.STATUSES.find((s) => s.value === v) || { value: v, label: v, css: 'submitted' };
  MC.statusLabel = (v) => MC.statusInfo(v).label;
  MC.categoryLabel = (v) => (MC.CATEGORIES.find((c) => c.value === v) || { label: v }).label;

  /* =========================================================
   * 2. Helpers
   * ========================================================= */

  MC.esc = (value) =>
    String(value == null ? '' : value).replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  MC.$ = (sel, root) => (root || document).querySelector(sel);
  MC.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  MC.param = (name) => new URLSearchParams(window.location.search).get(name);

  const pad = (n) => String(n).padStart(2, '0');
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  MC.toYMD = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  MC.parseYMD = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
  MC.today = () => MC.toYMD(new Date());
  MC.addDays = (ymd, n) => { const d = MC.parseYMD(ymd); d.setDate(d.getDate() + n); return MC.toYMD(d); };
  MC.nowHHMM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

  MC.fmt = {
    date(ymd) { const d = MC.parseYMD(ymd); return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`; },
    dayShort(ymd) { const d = MC.parseYMD(ymd); return `${DAYS[d.getDay()].slice(0, 3)} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`; },
    dayLong(ymd) { const d = MC.parseYMD(ymd); return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`; },
    relDay(ymd) {
      const t = MC.today();
      if (ymd === t) return 'Today';
      if (ymd === MC.addDays(t, 1)) return 'Tomorrow';
      if (ymd === MC.addDays(t, -1)) return 'Yesterday';
      return MC.fmt.dayShort(ymd);
    },
    time(hhmm) {
      const [h, m] = String(hhmm).split(':').map(Number);
      const suffix = h < 12 ? 'am' : 'pm';
      const h12 = h % 12 === 0 ? 12 : h % 12;
      return `${h12}:${pad(m)} ${suffix}`;
    },
    timeRange(a, b) { return `${MC.fmt.time(a)} to ${MC.fmt.time(b)}`; },
    // "8 am", "9:30 am": for tight spaces such as the line diagram
    timeCompact(hhmm) {
      const [h, m] = String(hhmm).split(':').map(Number);
      const h12 = h % 12 === 0 ? 12 : h % 12;
      return `${h12}${m ? ':' + pad(m) : ''} ${h < 12 ? 'am' : 'pm'}`;
    },
    dateRange(a, b) {
      if (!b || a === b) return MC.fmt.date(a);
      const da = MC.parseYMD(a), db = MC.parseYMD(b);
      const left = da.getFullYear() === db.getFullYear()
        ? `${da.getDate()} ${MONTHS[da.getMonth()].slice(0, 3)}` : MC.fmt.date(a);
      return `${left} to ${MC.fmt.date(b)}`;
    },
    dateTime(iso) {
      const d = new Date(iso);
      const h = d.getHours();
      const time = `${h % 12 === 0 ? 12 : h % 12}:${pad(d.getMinutes())} ${h < 12 ? 'am' : 'pm'}`;
      const ymd = MC.toYMD(d);
      const t = MC.today();
      const day = ymd === t ? 'Today' : ymd === MC.addDays(t, -1) ? 'Yesterday' : MC.fmt.date(ymd);
      return `${day}, ${time}`;
    },
    // For use mid-sentence: "Published today, 9:15 am"
    dateTimeInline(iso) { return MC.fmt.dateTime(iso).replace(/^(Today|Yesterday)/, (w) => w.toLowerCase()); }
  };

  // Road closure timing relative to today
  MC.closureState = (notice, today) => {
    today = today || MC.today();
    if (notice.endDate < today) return 'ended';
    if (notice.startDate > today) return 'upcoming';
    return 'current';
  };
  MC.closureStateText = (notice) => {
    const s = MC.closureState(notice);
    if (s === 'current') return 'In effect now';
    if (s === 'upcoming') return `Starts ${MC.fmt.relDay(notice.startDate)}`;
    return 'Ended';
  };

  // ScheduleEntry.isWithinHours(t). Overnight entries (e.g. 11 pm to 5 am)
  // cover the evening of workDate and the early morning of the next day.
  MC.schedule = {
    isOvernight: (e) => e.startTime > e.endTime,
    isWithinHours(entry, ymd, hhmm) {
      if (entry.workDate === ymd) {
        if (entry.startTime < entry.endTime) return hhmm >= entry.startTime && hhmm < entry.endTime;
        return hhmm >= entry.startTime;
      }
      if (MC.schedule.isOvernight(entry) && entry.workDate === MC.addDays(ymd, -1)) return hhmm < entry.endTime;
      return false;
    }
  };

  /* =========================================================
   * 3. Shared page template (header, navigation, footer)
   * ========================================================= */

  const PUBLIC_NAV = [
    ['home', 'index.html', 'Home'],
    ['closures', 'closures.html', 'Closures'],
    ['schedule', 'schedule.html', 'Schedule'],
    ['feedback', 'feedback.html', 'Feedback'],
    ['track', 'track.html', 'Track']
  ];
  // Staff navigation depends on the signed-in role
  const STAFF_NAV = {
    CommunicationOfficer: [
      ['staff-dashboard', 'staff-dashboard.html', 'Dashboard'],
      ['staff-publish', 'staff-publish.html', 'Publish notice'],
      ['home', 'index.html', 'Public site']
    ],
    SiteSupervisor: [
      ['staff-dashboard', 'staff-dashboard.html', 'My cases'],
      ['home', 'index.html', 'Public site']
    ],
    Admin: [
      ['staff-admin', 'staff-admin.html', 'Staff accounts'],
      ['home', 'index.html', 'Public site']
    ]
  };
  // Detail pages highlight their parent item in the navigation bar
  const NAV_PARENT = {
    announcement: 'home', closure: 'closures', confirmation: 'feedback',
    'staff-case': 'staff-dashboard', 'staff-update': 'staff-dashboard'
  };

  const BRAND_MARK =
    '<svg class="brand-mark" viewBox="0 0 44 26" aria-hidden="true" focusable="false">' +
    '<rect x="0" y="11" width="44" height="4" rx="2" fill="#F4A300"/>' +
    '<circle cx="22" cy="13" r="9" fill="#FFFFFF" stroke="#F4A300" stroke-width="3"/>' +
    '<circle cx="19" cy="10" r="2.6" fill="#D5DEEC"/></svg>';

  // A copy of the signed-in staff member (name and role) for drawing the
  // header quickly. It is only a display cache: the server session decides
  // what the user may do.
  MC.session = {
    KEY: 'mc_staff',
    cached() { try { return JSON.parse(sessionStorage.getItem(this.KEY)); } catch (e) { return null; } },
    set(staff) { try { sessionStorage.setItem(this.KEY, JSON.stringify(staff)); } catch (e) { /* ignore */ } },
    clear() { try { sessionStorage.removeItem(this.KEY); } catch (e) { /* ignore */ } }
  };

  function navLink(item, active) {
    const [key, href, label] = item;
    const current = key === active ? ' aria-current="page"' : '';
    return `<a href="${href}"${current}>${MC.esc(label)}</a>`;
  }

  function renderHeader() {
    const host = document.getElementById('site-header');
    if (!host) return;
    const page = document.body.dataset.page || '';
    const active = NAV_PARENT[page] || page;
    const staffArea = document.body.dataset.area === 'staff';
    const staff = MC.session.cached();

    let links;
    if (staffArea) {
      const items = (staff && STAFF_NAV[staff.role]) || [['home', 'index.html', 'Public site']];
      links = items.map((i) => navLink(i, active)).join('') +
        `<button type="button" class="nav-signout" id="sign-out">Sign out${staff ? `<span class="visually-hidden"> ${MC.esc(staff.name)}</span>` : ''}</button>`;
    } else {
      const staffItem = staff
        ? ['staff-portal', MC.roleHome(staff.role), 'Staff portal']
        : ['staff-login', 'staff-login.html', 'Staff login'];
      links = PUBLIC_NAV.map((i) => navLink(i, active)).join('') +
        `<a class="nav-staff" href="${staffItem[1]}"${active === staffItem[0] ? ' aria-current="page"' : ''}>${staffItem[2]}</a>`;
    }

    host.className = 'site-header';
    host.innerHTML = `
      <div class="wrap header-inner">
        <a class="brand" href="index.html">
          ${BRAND_MARK}
          <span class="brand-text">
            <span class="brand-name">MutiaraConnect</span>
            <span class="brand-sub">${staffArea ? 'Staff portal' : 'Penang LRT Mutiara Line'}</span>
          </span>
        </a>
        <button type="button" class="menu-toggle" aria-expanded="false" aria-controls="site-nav">Menu</button>
        <nav id="site-nav" class="nav" aria-label="Main">${links}</nav>
      </div>
      ${staffArea && staff ? `<div class="staff-strip"><div class="wrap">Signed in as <strong>${MC.esc(staff.name)}</strong>, ${MC.esc(staff.roleLabel || staff.role)}</div></div>` : ''}
      <div class="hazard" aria-hidden="true"></div>`;

    const toggle = MC.$('.menu-toggle', host);
    const nav = MC.$('#site-nav', host);
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', String(open));
      nav.classList.toggle('open', open);
    });

    const signOut = MC.$('#sign-out', host);
    if (signOut) {
      signOut.addEventListener('click', async () => {
        signOut.disabled = true;
        try { await MC.api.logout(); } catch (e) { /* session ends either way */ }
        MC.session.clear();
        window.location.href = 'index.html';
      });
    }
  }

  function renderFooter() {
    const host = document.getElementById('site-footer');
    if (!host) return;
    host.className = 'site-footer';
    const cachedStaff = MC.session.cached();
    const staffLink = cachedStaff
      ? ['staff-portal', MC.roleHome(cachedStaff.role), 'Staff portal']
      : ['staff-login', 'staff-login.html', 'Staff login'];
    const links = PUBLIC_NAV.concat([staffLink])
      .map(([, href, label]) => `<li><a href="${href}">${label}</a></li>`).join('');
    host.innerHTML = `
      <div class="wrap footer-inner">
        <div class="footer-about">
          <p class="footer-name">MutiaraConnect</p>
          <p>Road closures, construction schedules and a feedback channel for people living and working along the Penang LRT Mutiara Line.</p>
        </div>
        <nav aria-label="Footer"><ul class="footer-links">${links}</ul></nav>
      </div>
      <div class="wrap footer-note">
        <p>Student project for CMT322 Web Engineering and Technologies, Universiti Sains Malaysia. Not an official Penang LRT website. All names, cases and notices are sample data. Map data &copy; OpenStreetMap contributors.</p>
      </div>`;
  }

  /* =========================================================
   * Small UI pieces shared by pages
   * ========================================================= */

  MC.ui = {
    statusBadge(status) {
      const s = MC.statusInfo(status);
      return `<span class="status status-${s.css}">${MC.esc(s.label)}</span>`;
    },
    noticeTag(n) {
      if (n.type === 'RoadClosure') {
        return n.isPedestrianRoute
          ? '<span class="tag tag-ped">Pedestrian diversion</span>'
          : '<span class="tag tag-closure">Road closure</span>';
      }
      return '<span class="tag tag-info">Announcement</span>';
    },
    noticeHref(n) {
      return (n.type === 'RoadClosure' ? 'closure.html?id=' : 'announcement.html?id=') + encodeURIComponent(n.noticeId);
    },
    paragraphs(text) {
      return String(text || '').split(/\n{2,}/).map((p) => `<p>${MC.esc(p.trim())}</p>`).join('');
    },
    loading(label) { return `<p class="loading" role="status">${MC.esc(label || 'Loading\u2026')}</p>`; }
  };

  MC.toast = (message) => {
    let el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.className = 'toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 4200);
  };

  MC.renderError = (host, err) => {
    console.error(err);
    const status = err && err.status;
    const msg = status === 404
      ? (err.message || 'This page could not be found.')
      : 'Something went wrong while loading this page. Refresh the page to try again.';
    host.innerHTML = `
      <div class="wrap">
        <div class="panel empty-state">
          <h1>${status === 404 ? 'Not found' : 'Could not load the page'}</h1>
          <p>${MC.esc(msg)}</p>
          <p><a class="btn btn-secondary" href="index.html">Go to the home page</a></p>
        </div>
      </div>`;
  };

  /* =========================================================
   * 4. Forms and validation (FR08)
   * ========================================================= */

  const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  const PHOTO_MAX = 5 * 1024 * 1024;

  MC.normalizeRef = (value) => {
    const v = String(value || '').trim().toUpperCase().replace(/\s+/g, '');
    const m = v.match(/^MC-?(\d{4})-?(\d{1,4})$/);
    return m ? `MC-${m[1]}-${m[2].padStart(4, '0')}` : v;
  };
  MC.isValidRef = (value) => /^MC-\d{4}-\d{4}$/.test(value);
  const isPhone = (v) => /^(\+?60|0)\d{8,10}$/.test(String(v).replace(/[\s-]/g, ''));
  const blank = (v) => v == null || String(v).trim() === '';
  const len = (v) => String(v || '').trim().length;

  MC.rules = {
    // FeedbackCase.validate()
    feedback(f, photo) {
      const e = {};
      if (!MC.CATEGORIES.some((c) => c.value === f.category)) e.category = 'Choose the category that best matches the problem.';
      if (blank(f.location)) e.location = 'Enter where the problem is, such as a road name or landmark.';
      else if (len(f.location) > 150) e.location = 'Keep the location under 150 characters.';
      if (blank(f.description)) e.description = 'Describe the problem so the team knows what to check.';
      else if (len(f.description) < 20) e.description = 'Add a little more detail. Use at least 20 characters.';
      else if (len(f.description) > 1000) e.description = 'Keep the description under 1,000 characters.';
      if (blank(f.contactName)) e.contactName = 'Enter your name.';
      if (blank(f.contactPhone)) e.contactPhone = 'Enter a phone number so the team can reach you.';
      else if (!isPhone(f.contactPhone)) e.contactPhone = 'Enter a Malaysian phone number, for example 012-345 6789.';
      if (blank(f.contactEmail)) e.contactEmail = 'Enter your email address.';
      else if (!RE_EMAIL.test(String(f.contactEmail).trim())) e.contactEmail = 'Enter an email address like name@example.com.';
      if (photo) {
        if (!PHOTO_TYPES.includes(photo.type)) e.photo = 'Attach a JPG, PNG or WebP photo.';
        else if (photo.size > PHOTO_MAX) e.photo = 'Choose a photo smaller than 5 MB.';
      }
      return e;
    },
    trackRef(ref) {
      if (blank(ref)) return { referenceNo: 'Enter the reference number from your confirmation page.' };
      if (!MC.isValidRef(MC.normalizeRef(ref))) return { referenceNo: `Enter the reference number in the format MC-${new Date().getFullYear()}-0153.` };
      return {};
    },
    login(f) {
      const e = {};
      if (blank(f.email)) e.email = 'Enter your staff email address.';
      else if (!RE_EMAIL.test(String(f.email).trim())) e.email = 'Enter an email address like name@mutiaraconnect.my.';
      if (blank(f.password)) e.password = 'Enter your password.';
      return e;
    },
    // FeedbackCase.updateStatus(s) follows the state diagram
    caseUpdate(currentStatus, f) {
      const e = {};
      const allowed = MC.TRANSITIONS[currentStatus] || [];
      if (!allowed.length) { e.newStatus = 'This case is resolved and can no longer be changed.'; return e; }
      if (!allowed.includes(f.newStatus)) { e.newStatus = 'Choose what to do with this case.'; return e; }
      const replyOnly = f.newStatus === currentStatus;
      if (f.newStatus === 'Assigned' && blank(f.assignedTo)) e.assignedTo = 'Choose the site supervisor responsible for this case.';
      if ((replyOnly || f.newStatus === 'Resolved') && blank(f.replyText)) {
        e.replyText = replyOnly ? 'Write the reply to send to the public.' : 'Write a resolution reply that tells the public what was fixed.';
      } else if (len(f.replyText) > 1000) e.replyText = 'Keep the reply under 1,000 characters.';
      return e;
    },
    // Site supervisor's completion report
    completion(f) {
      if (blank(f.note)) return { note: 'Describe the work that was done on site.' };
      if (len(f.note) < 10) return { note: 'Describe the work in at least 10 characters.' };
      if (len(f.note) > 500) return { note: 'Keep the note under 500 characters.' };
      return {};
    },
    // New staff account (administrator)
    staffAccount(f) {
      const e = {};
      if (blank(f.name)) e.name = 'Enter the staff member\u2019s full name.';
      else if (len(f.name) > 100) e.name = 'Keep the name under 100 characters.';
      if (blank(f.email)) e.email = 'Enter the staff email address.';
      else if (!RE_EMAIL.test(String(f.email).trim())) e.email = 'Enter an email address like name@mutiaraconnect.my.';
      if (!Object.values(MC.ROLES).includes(f.role)) e.role = 'Choose a role.';
      if (f.role === MC.ROLES.SUPERVISOR && !MC.ZONES.includes(f.workZone)) e.workZone = 'Choose the work zone for this site supervisor.';
      const pw = String(f.password || '');
      if (!pw) e.password = 'Set a temporary password.';
      else if (pw.length < 10 || pw.length > 72) e.password = 'Use 10 to 72 characters.';
      else if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) e.password = 'Use at least one letter and one number.';
      return e;
    },
    notice(f) {
      const e = {};
      const isClosure = f.type === 'RoadClosure';
      if (!['Announcement', 'RoadClosure'].includes(f.type)) e.type = 'Choose the type of notice.';
      if (blank(f.title)) e.title = 'Enter a title for the notice.';
      else if (len(f.title) > 120) e.title = 'Keep the title under 120 characters.';
      const areas = isClosure ? MC.ZONES : MC.ZONES.concat(['All zones']);
      if (!areas.includes(f.area)) e.area = 'Choose the affected area.';
      if (blank(f.startDate)) e.startDate = 'Enter the start date.';
      if (blank(f.endDate)) e.endDate = 'Enter the end date.';
      else if (!blank(f.startDate) && f.endDate < f.startDate) e.endDate = 'The end date must be on or after the start date.';
      if (isClosure) {
        if (blank(f.roadName)) e.roadName = 'Enter the road or walkway that is closed.';
        if (blank(f.closingHours)) e.closingHours = 'Enter the closing hours, for example 11:00 pm to 5:00 am.';
        if (blank(f.detourRoute)) e.detourRoute = 'Describe the detour or diverted route.';
        else if (len(f.detourRoute) < 20) e.detourRoute = 'Describe the detour in at least 20 characters.';
        const lat = Number(f.latitude), lng = Number(f.longitude);
        if (blank(f.latitude) || blank(f.longitude) || !(lat >= 5.1 && lat <= 5.6 && lng >= 100.1 && lng <= 100.6)) {
          e.latitude = 'Click the map to place the closure, or enter coordinates within Penang.';
        }
      } else if (f.type === 'Announcement') {
        if (blank(f.details)) e.details = 'Write the details of the announcement.';
        else if (len(f.details) < 20) e.details = 'Write at least 20 characters of detail.';
        if (blank(f.contactInfo)) e.contactInfo = 'Enter who the public can contact about this notice.';
      }
      return e;
    }
  };

  MC.form = {
    values(form) {
      const out = {};
      Array.from(form.elements).forEach((el) => {
        if (!el.name || el.type === 'file' || el.type === 'submit' || el.type === 'button') return;
        if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; return; }
        if (el.type === 'checkbox') { out[el.name] = el.checked; return; }
        out[el.name] = typeof el.value === 'string' ? el.value.trim() : el.value;
      });
      return out;
    },

    clearErrors(form) {
      MC.$$('.field-error', form).forEach((n) => n.remove());
      MC.$$('.has-error', form).forEach((n) => n.classList.remove('has-error'));
      MC.$$('[aria-invalid]', form).forEach((n) => {
        n.removeAttribute('aria-invalid');
        const ids = (n.getAttribute('aria-describedby') || '').split(' ').filter((id) => id && !id.endsWith('-error'));
        if (ids.length) n.setAttribute('aria-describedby', ids.join(' ')); else n.removeAttribute('aria-describedby');
      });
      const summary = MC.$('.error-summary', form);
      if (summary) { summary.hidden = true; summary.innerHTML = ''; }
    },

    // Shows each message next to its field and a summary at the top.
    // Values typed by the user stay in place (sequence diagram step 4a).
    showErrors(form, errors) {
      MC.form.clearErrors(form);
      const fields = MC.$$('[data-field]', form).filter((f) => errors[f.dataset.field]);
      if (!fields.length) return false;
      const items = [];
      fields.forEach((field) => {
        const name = field.dataset.field;
        const msgId = `${name}-error`;
        field.classList.add('has-error');
        const p = document.createElement('p');
        p.className = 'field-error';
        p.id = msgId;
        p.textContent = errors[name];
        const anchor = MC.$('[data-error-anchor]', field);
        if (anchor) anchor.after(p); else field.appendChild(p);
        const inputs = MC.$$(`[name="${name}"]`, field);
        inputs.forEach((input) => {
          input.setAttribute('aria-invalid', 'true');
          const ids = (input.getAttribute('aria-describedby') || '').split(' ').filter(Boolean);
          ids.push(msgId);
          input.setAttribute('aria-describedby', ids.join(' '));
        });
        const target = inputs[0] ? inputs[0].id : '';
        items.push(`<li><a href="#${target}">${MC.esc(errors[name])}</a></li>`);
      });
      const summary = MC.$('.error-summary', form);
      if (summary) {
        summary.innerHTML = `<h2>Check ${items.length === 1 ? 'this field' : `these ${items.length} fields`}</h2><ul>${items.join('')}</ul>`;
        summary.hidden = false;
        summary.focus();
        MC.$$('a', summary).forEach((a) => a.addEventListener('click', (ev) => {
          const el = document.getElementById(a.getAttribute('href').slice(1));
          if (el) { ev.preventDefault(); el.focus(); el.scrollIntoView({ block: 'center' }); }
        }));
      } else {
        const first = MC.$('[aria-invalid="true"]', form);
        if (first) first.focus();
      }
      return true;
    },

    busy(button, isBusy, busyLabel) {
      if (!button) return;
      if (isBusy) {
        button.dataset.label = button.textContent;
        button.textContent = busyLabel || 'Saving\u2026';
        button.disabled = true;
      } else {
        button.textContent = button.dataset.label || button.textContent;
        button.disabled = false;
      }
    }
  };

  /* =========================================================
   * 5. Staff session guard (NFR08)
   * ========================================================= */

  function loginUrl() {
    const here = window.location.pathname.split('/').pop() + window.location.search;
    return 'staff-login.html?next=' + encodeURIComponent(here);
  }

  // The session ended while the page was open (idle timeout, signed out in
  // another tab, or account deactivated): go to the login page and explain.
  MC.onSessionLost = () => {
    MC.session.clear();
    window.location.replace(loginUrl() + '&expired=1');
  };

  function renderForbidden() {
    const main = document.getElementById('main');
    main.innerHTML = `
      <div class="wrap">
        <div class="panel empty-state">
          <h1>You do not have access to this page</h1>
          <p>Your staff role cannot open this page.</p>
          <p><a class="btn btn-secondary" href="${MC.roleHome((MC.session.cached() || {}).role)}">Go to your staff home page</a></p>
        </div>
      </div>`;
  }

  // Asks the API who is signed in (GET /api/auth/me). Not signed in: go to
  // Staff login (navigation model). Signed in with a role that may not open
  // this page: show "no access". The server has already checked both before
  // sending the page; this check covers pages kept open in the browser.
  MC.requireStaff = async (allowedRoles) => {
    let staff = null;
    try { staff = await MC.api.getSession(); } catch (e) { staff = null; }
    if (!staff) {
      const hadSession = !!MC.session.cached();
      MC.session.clear();
      window.location.replace(loginUrl() + (hadSession ? '&expired=1' : ''));
      return new Promise(() => {}); // stop the page script here
    }
    MC.session.set(staff);
    renderHeader();
    if (allowedRoles && !allowedRoles.includes(staff.role)) {
      renderForbidden();
      return new Promise(() => {});
    }
    return staff;
  };

  MC.safeNext = (next) => (/^staff-[a-z-]+\.html(\?[\w=&%.-]*)?$/.test(next || '') ? next : 'staff-dashboard.html');

  /* =========================================================
   * 6. Map helper (Leaflet + OpenStreetMap)
   * ========================================================= */

  MC.map = {
    available: () => typeof window.L !== 'undefined',
    create(el, opts) {
      opts = opts || {};
      if (!MC.map.available()) {
        el.classList.add('map-fallback');
        el.innerHTML = '<p>The map could not load. Every closure is still listed with its road name and detour.</p>';
        return null;
      }
      const map = window.L.map(el, { scrollWheelZoom: false }).setView(opts.center || [5.37, 100.305], opts.zoom || 12);
      window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      }).addTo(map);
      return map;
    },
    marker(map, lat, lng, isPedestrian) {
      return window.L.circleMarker([lat, lng], {
        radius: 11, weight: 3, color: '#FFFFFF', opacity: 1,
        fillColor: isPedestrian ? '#14305A' : '#F4A300', fillOpacity: 1
      }).addTo(map);
    }
  };

  /* =========================================================
   * Page start-up
   * ========================================================= */

  // A staff page restored from the Back/Forward cache after signing out must
  // not show old data: reload it, and the server sends the login page instead.
  window.addEventListener('pageshow', (ev) => {
    if (ev.persisted && document.body.dataset.auth === 'required') window.location.reload();
  });

  renderHeader();
  renderFooter();

  // Each page script calls MC.page(async () => { ... })
  MC.page = (fn) => {
    Promise.resolve()
      .then(fn)
      .catch((err) => MC.renderError(document.getElementById('main'), err));
  };
})();
