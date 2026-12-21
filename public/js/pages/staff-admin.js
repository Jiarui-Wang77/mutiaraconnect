/* Staff accounts (Administrator only): list accounts, add an account with a
   role, deactivate or reactivate an account, and review sign-in activity
   (session tracking). */
MC.page(async () => {
  const me = await MC.requireStaff([MC.ROLES.ADMIN]);
  const esc = MC.esc;

  const ROLE_PILL = {
    Admin: ['Administrator', 'is-admin'],
    CommunicationOfficer: ['Communication Officer', ''],
    SiteSupervisor: ['Site Supervisor', 'is-supervisor']
  };
  const EVENT_TEXT = {
    LOGIN_SUCCESS: ['Signed in', ''],
    LOGIN_FAILED: ['Failed sign-in', 'event-failed'],
    LOGOUT: ['Signed out', '']
  };

  const staffBody = MC.$('#staff-table tbody');
  const activityBody = MC.$('#activity-table tbody');

  /* ---------- Accounts ---------- */
  function renderStaff(list) {
    staffBody.innerHTML = list.map((s) => {
      const [label, css] = ROLE_PILL[s.role] || [s.role, ''];
      const self = s.staffId === me.staffId;
      const action = self
        ? '<span class="muted">This is you</span>'
        : `<button type="button" class="btn btn-secondary btn-small" data-toggle="${esc(s.staffId)}" data-active="${s.isActive}">
             ${s.isActive ? 'Deactivate' : 'Reactivate'}<span class="visually-hidden"> ${esc(s.name)}</span></button>`;
      return `
        <tr class="${s.isActive ? '' : 'account-off'}">
          <td data-label="Name"><strong>${esc(s.name)}</strong><br><span class="muted small">${esc(s.email)}</span></td>
          <td data-label="Role"><span class="role-pill ${css}">${esc(label)}</span>${s.workZone ? `<br><span class="muted small">${esc(s.workZone)}</span>` : ''}</td>
          <td data-label="Last sign-in">${s.lastLoginAt ? MC.fmt.dateTime(s.lastLoginAt) : '<span class="muted">Never</span>'}</td>
          <td data-label="Status">${s.isActive ? 'Active' : 'Deactivated'}</td>
          <td data-label="Action">${action}</td>
        </tr>`;
    }).join('');
  }

  async function loadStaff() {
    const data = await MC.api.listStaff();
    renderStaff(data.staff);
    MC.$('#demo-panel').hidden = !data.demoResetEnabled;
  }

  staffBody.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-toggle]');
    if (!b) return;
    const activate = b.dataset.active !== 'true';
    const name = b.closest('tr').querySelector('strong').textContent;
    if (!activate && !window.confirm(`Deactivate ${name}? They are signed out at once and cannot sign in until the account is reactivated.`)) return;
    b.disabled = true;
    try {
      await MC.api.setStaffActive(b.dataset.toggle, activate);
      MC.toast(`${name} ${activate ? 'can sign in again' : 'is deactivated'}`);
      await loadStaff();
    } catch (err) {
      b.disabled = false;
      MC.toast(err.message || 'The account could not be changed.');
    }
  });

  /* ---------- Sign-in activity ---------- */
  async function loadActivity() {
    const events = await MC.api.listAuthEvents(15);
    activityBody.innerHTML = events.length
      ? events.map((ev) => {
        const [text, css] = EVENT_TEXT[ev.eventType] || [ev.eventType, ''];
        return `
          <tr>
            <td data-label="Time"><span class="nowrap">${MC.fmt.dateTime(ev.createdAt)}</span></td>
            <td data-label="Event"><span class="${css}">${esc(text)}</span></td>
            <td data-label="Email">${esc(ev.email)}${ev.staffName ? `<br><span class="muted small">${esc(ev.staffName)}</span>` : ''}</td>
            <td data-label="IP address">${esc(ev.ipAddress || '')}</td>
          </tr>`;
      }).join('')
      : '<tr><td colspan="4" class="muted">No sign-in activity yet.</td></tr>';
  }

  /* ---------- Add an account ---------- */
  const form = MC.$('#staff-form');
  const btn = MC.$('#add-btn');
  const role = MC.$('#role');
  MC.$('#workZone').insertAdjacentHTML('beforeend', MC.ZONES.map((z) => `<option value="${esc(z)}">${esc(z)}</option>`).join(''));
  role.addEventListener('change', () => { MC.$('#zone-field').hidden = role.value !== MC.ROLES.SUPERVISOR; });

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const v = MC.form.values(form);
    v.password = MC.$('#password').value; // passwords are not trimmed
    if (v.role !== MC.ROLES.SUPERVISOR) delete v.workZone;
    if (MC.form.showErrors(form, MC.rules.staffAccount(v))) return;

    MC.form.busy(btn, true, 'Adding…');
    try {
      const created = await MC.api.createStaff(v);
      form.reset();
      MC.$('#zone-field').hidden = true;
      MC.form.clearErrors(form);
      MC.toast(`Account added for ${created.name}`);
      await loadStaff();
    } catch (err) {
      if (err.fieldErrors) MC.form.showErrors(form, err.fieldErrors);
      else MC.toast(err.message || 'The account could not be added.');
    } finally {
      MC.form.busy(btn, false);
    }
  });

  /* ---------- Demo reset ---------- */
  MC.$('#reset-btn').addEventListener('click', async () => {
    if (!window.confirm('Reset all data to the original sample data? Every new case, notice and staff account will be deleted.')) return;
    try {
      await MC.api.resetDemoData();
      window.location.reload();
    } catch (err) {
      MC.toast(err.message || 'The demo data could not be reset.');
    }
  });

  await Promise.all([loadStaff(), loadActivity()]);
});
