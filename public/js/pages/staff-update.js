/* Update case: set the next status, assign a site supervisor and reply to the public (FR13).
   Only the transitions in the state diagram are offered (MC.TRANSITIONS); the
   server checks them again. Communication officers only. */
MC.page(async () => {
  await MC.requireStaff([MC.ROLES.OFFICER]);
  const esc = MC.esc;
  const host = MC.$('#update');
  const ref = MC.normalizeRef(MC.param('ref'));
  if (!MC.isValidRef(ref)) throw new MC.api.ApiError(404, 'No case was selected. Open a case from the dashboard.');

  const c = await MC.api.getCase(ref);
  document.title = `Update ${c.referenceNo} | MutiaraConnect staff`;
  const caseHref = 'staff-case.html?ref=' + encodeURIComponent(c.referenceNo);
  const options = MC.TRANSITIONS[c.status] || [];

  // Resolving needs the site supervisor's completion report (checked on the server too)
  if (c.status === 'Assigned' && !c.workCompletedAt) {
    host.innerHTML = `
      <a class="back-link" href="${caseHref}">Back to ${esc(c.referenceNo)}</a>
      <div class="panel">
        <h1>Waiting for the site supervisor</h1>
        <p>${esc(c.assignedTo || 'The site supervisor')} has not reported the work on ${esc(c.referenceNo)} as complete yet. You can mark the case as resolved after the report arrives.</p>
        <a class="btn btn-secondary" href="${caseHref}">Back to the case</a>
      </div>`;
    return;
  }

  const supervisors = options.includes('Assigned') ? await MC.api.listSupervisors() : [];

  if (!options.length) {
    host.innerHTML = `
      <a class="back-link" href="${caseHref}">Back to ${esc(c.referenceNo)}</a>
      <div class="panel">
        <h1>${esc(c.referenceNo)} is resolved</h1>
        <p>Resolved cases cannot be changed. The submitter can still see the final reply on the Track page.</p>
        <a class="btn btn-secondary" href="${caseHref}">Back to the case</a>
      </div>`;
    return;
  }

  const TEXT = {
    'Submitted>UnderReview': ['Start the review', 'Status changes to Under Review. Add a first reply so the submitter knows it is being checked.'],
    'UnderReview>Assigned': ['Assign to a site supervisor', 'Status changes to Assigned. The case appears in the supervisor\u2019s own list.'],
    'UnderReview>UnderReview': ['Reply only', 'Status stays Under Review. Your reply appears on the Track page.'],
    'Assigned>Resolved': ['Mark as resolved', 'Status changes to Resolved. Use this after the site work is complete.']
  };

  host.innerHTML = `
    <a class="back-link" href="${caseHref}">Back to ${esc(c.referenceNo)}</a>
    <div class="page-head">
      <h1>Update ${esc(c.referenceNo)}</h1>
      <p>${esc(MC.categoryLabel(c.category))} at ${esc(c.location)}</p>
    </div>

    <div class="form-layout">
      <form id="update-form" class="panel" novalidate>
        <div class="error-summary" tabindex="-1" role="alert" hidden></div>
        <p>Current status: ${MC.ui.statusBadge(c.status)}</p>

        <fieldset class="field" data-field="newStatus">
          <legend>What do you want to do?</legend>
          ${options.map((to, i) => {
            const [label, hint] = TEXT[`${c.status}>${to}`];
            return `
              <label class="choice" for="opt-${i}">
                <input type="radio" name="newStatus" id="opt-${i}" value="${to}"${i === 0 ? ' checked' : ''}>
                <span><strong>${esc(label)}</strong><span class="hint">${esc(hint)}</span></span>
              </label>`;
          }).join('')}
        </fieldset>

        <div class="field" data-field="assignedTo" id="assign-field" hidden>
          <label for="assignedTo">Site supervisor</label>
          <span class="hint" id="assign-hint">Choose the supervisor for the zone where the problem is.</span>
          <select id="assignedTo" name="assignedTo" aria-describedby="assign-hint">
            <option value="">Choose a site supervisor</option>
            ${supervisors.map((s) => `<option value="${esc(s.staffId)}">${esc(s.name)} (${esc(s.workZone)})</option>`).join('')}
          </select>
        </div>

        ${c.workCompletedAt ? `
        <div class="field" id="done-field" hidden>
          <p class="label">Site supervisor\u2019s report</p>
          <div class="work-report">
            <p><strong>${esc(c.assignedTo || 'Site supervisor')}</strong>, ${MC.fmt.dateTimeInline(c.workCompletedAt)}</p>
            <p>${esc(c.workCompletedNote)}</p>
          </div>
        </div>` : ''}

        <div class="field" data-field="replyText">
          <label for="replyText">Reply to the public <span class="optional" id="reply-optional">(optional)</span></label>
          <span class="hint" id="reply-hint">Shown on the Track page with the reference number. Do not include personal details.</span>
          <textarea id="replyText" name="replyText" maxlength="1000" aria-describedby="reply-hint"></textarea>
        </div>

        <div class="actions">
          <button type="submit" class="btn btn-amber" id="save-btn">Save and return</button>
          <a class="btn btn-secondary" href="${caseHref}">Cancel</a>
        </div>
      </form>

      <aside class="panel" aria-labelledby="summary-title">
        <h2 id="summary-title">Case summary</h2>
        <dl class="facts">
          <dt>Submitted</dt><dd>${MC.fmt.dateTime(c.submittedAt)}</dd>
          <dt>Contact</dt><dd>${esc(c.contactName)}</dd>
          ${c.assignedTo ? `<dt>Supervisor</dt><dd>${esc(c.assignedTo)}</dd>` : ''}
        </dl>
        <h3 class="spaced-heading">Description</h3>
        ${MC.ui.paragraphs(c.description)}
      </aside>
    </div>`;

  const form = MC.$('#update-form');
  const btn = MC.$('#save-btn');

  // Show only the inputs that the chosen transition needs
  function sync() {
    const to = (MC.$('input[name="newStatus"]:checked', form) || {}).value;
    const replyOnly = to === c.status;
    MC.$('#assign-field').hidden = to !== 'Assigned';
    if (MC.$('#done-field')) MC.$('#done-field').hidden = to !== 'Resolved';
    MC.$('#reply-optional').hidden = replyOnly || to === 'Resolved';
    MC.$('#replyText').placeholder = to === 'Resolved'
      ? 'Tell the submitter what was fixed.'
      : to === 'Assigned' ? 'For example: A site supervisor will fix this within two working days.' : '';
  }
  form.addEventListener('change', sync);
  sync();

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const v = MC.form.values(form);
    const payload = {
      newStatus: v.newStatus,
      replyText: v.replyText || '',
      assignedTo: v.newStatus === 'Assigned' ? v.assignedTo : ''
    };
    if (MC.form.showErrors(form, MC.rules.caseUpdate(c.status, payload))) return;

    MC.form.busy(btn, true, 'Saving\u2026');
    try {
      await MC.api.updateCase(c.referenceNo, payload);
      window.location.href = caseHref + '&updated=1';
    } catch (err) {
      MC.form.busy(btn, false);
      if (err.fieldErrors) MC.form.showErrors(form, err.fieldErrors);
      else MC.toast(err.message || 'The case could not be saved. Try again.');
    }
  });
});
