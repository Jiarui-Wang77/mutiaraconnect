/* Staff login (FR11). After signing in, staff go to the page they asked for
   if their role may open it, otherwise to their role's home page. */
MC.page(async () => {
  const form = MC.$('#login-form');
  const btn = MC.$('#login-btn');
  const next = MC.safeNext(MC.param('next'));
  const destination = (staff) => (MC.canOpenPage(next, staff.role) ? next : MC.roleHome(staff.role));

  // Already signed in: go straight to the portal
  const existing = await MC.api.getSession().catch(() => null);
  if (existing) {
    MC.session.set(existing);
    window.location.replace(destination(existing));
    return;
  }

  if (MC.param('expired')) {
    MC.$('#login-required-text').textContent = 'Your session ended, either after a period of inactivity or because you signed out elsewhere. Sign in again to continue.';
    MC.$('#login-required').hidden = false;
  } else if (MC.param('next')) {
    MC.$('#login-required').hidden = false;
  }

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const v = MC.form.values(form);
    if (MC.form.showErrors(form, MC.rules.login(v))) return;

    MC.form.busy(btn, true, 'Signing in…');
    try {
      const staff = await MC.api.login(v.email, MC.$('#password').value);
      MC.session.set(staff);
      window.location.href = destination(staff);
    } catch (err) {
      MC.form.busy(btn, false);
      MC.$('#password').value = '';
      if (err.status === 401) {
        MC.form.showErrors(form, { password: 'The email or password is incorrect. Check both and try again.' });
      } else if (err.fieldErrors) {
        MC.form.showErrors(form, err.fieldErrors);
      } else {
        // e.g. 429: too many failed attempts
        MC.form.showErrors(form, { password: err.message || 'Sign in is not available right now.' });
      }
    }
  });
});
