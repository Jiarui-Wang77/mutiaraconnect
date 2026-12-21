/* Feedback case details for staff (FR12).
   Communication officer: description, photo, contact details (NFR07) and the
   "Update case" action. Site supervisor (own cases only): description, photo
   and a form to report the site work as complete. Contact details are not
   sent to supervisors by the API. */
MC.page(async () => {
  const staff = await MC.requireStaff([MC.ROLES.OFFICER, MC.ROLES.SUPERVISOR]);
  const isOfficer = staff.role === MC.ROLES.OFFICER;
  const esc = MC.esc;
  const host = MC.$('#case');
  const ref = MC.normalizeRef(MC.param('ref'));
  if (!MC.isValidRef(ref)) throw new MC.api.ApiError(404, 'No case was selected. Open a case from the dashboard.');

  const c = await MC.api.getCase(ref);
  document.title = `${c.referenceNo} | MutiaraConnect staff`;

  const canUpdate = isOfficer && (MC.TRANSITIONS[c.status] || []).length > 0;
  const canReport = !isOfficer && c.status === 'Assigned' && !c.workCompletedAt;

  const nextText = isOfficer
    ? {
      Submitted: 'This case is new. Start the review to let the submitter know it is being checked.',
      UnderReview: 'Assign the case to a site supervisor, or add a reply while you keep reviewing.',
      Assigned: c.workCompletedAt
        ? 'The site supervisor reported the work as complete. Check the report, then mark the case as resolved.'
        : 'Waiting for the site supervisor to report the work as complete.',
      Resolved: 'This case is resolved. It stays available on the Track page for the submitter.'
    }[c.status]
    : {
      Assigned: c.workCompletedAt
        ? 'You reported this work as complete. The communication officer will close the case and reply to the public.'
        : 'Fix the problem on site, then report the work as complete below.',
      Resolved: 'This case is resolved. Thank you.'
    }[c.status] || 'This case is not active.';

  const historyHtml = c.updates.map((u) => `
    <li>
      <strong>${esc(MC.statusLabel(u.newStatus))}</strong>
      <span class="when">${MC.fmt.dateTime(u.updatedAt)}${u.recordedByName ? `, by ${esc(u.recordedByName)}` : ', submitted by the public'}</span>
      ${u.assignedTo ? `<p>Assigned to <strong>${esc(u.assignedTo)}</strong></p>` : ''}
      ${u.replyText ? `<p>Reply: ${esc(u.replyText)}</p>` : ''}
    </li>`).join('');

  // Site work: the supervisor's completion report, once a supervisor is assigned
  let siteWork = '';
  if (c.assignedTo) {
    siteWork = c.workCompletedAt
      ? `<div class="work-report">
           <p><strong>Work reported complete</strong> ${MC.fmt.dateTimeInline(c.workCompletedAt)}</p>
           <p>${esc(c.workCompletedNote)}</p>
         </div>`
      : `<div class="work-waiting"><p>Not reported as complete yet.</p></div>`;
  }

  const contactPanel = isOfficer
    ? `<section class="panel" aria-labelledby="contact-title">
         <h2 id="contact-title">Contact details</h2>
         <dl class="contact-list">
           <dt>Name</dt><dd>${esc(c.contactName)}</dd>
           <dt>Phone</dt><dd><a href="tel:${esc(c.contactPhone.replace(/[^\d+]/g, ''))}">${esc(c.contactPhone)}</a></dd>
           <dt>Email</dt><dd><a href="mailto:${esc(c.contactEmail)}">${esc(c.contactEmail)}</a></dd>
         </dl>
         <p class="privacy">Visible to the communication team only. Never shown on public pages or to site supervisors, in line with the Personal Data Protection Act 2010.</p>
       </section>`
    : `<section class="panel" aria-labelledby="contact-title">
         <h2 id="contact-title">Contact details</h2>
         <p class="privacy">The communication officer keeps in touch with the submitter, so their contact details are not shown to site supervisors (Personal Data Protection Act 2010).</p>
       </section>`;

  const reportForm = canReport
    ? `<section class="panel" aria-labelledby="report-form-title">
         <h2 id="report-form-title">Report the work as complete</h2>
         <form id="report-form" novalidate>
           <div class="error-summary" tabindex="-1" role="alert" hidden></div>
           <div class="field" data-field="note">
             <label for="note">What was done on site?</label>
             <span class="hint" id="note-hint">The communication officer reads this before closing the case. It is not shown to the public.</span>
             <textarea id="note" name="note" maxlength="500" aria-describedby="note-hint"></textarea>
           </div>
           <div class="actions">
             <button type="submit" class="btn btn-amber" id="report-btn">Report work complete</button>
           </div>
         </form>
       </section>`
    : '';

  host.innerHTML = `
    <a class="back-link" href="staff-dashboard.html">${isOfficer ? 'Dashboard' : 'My cases'}</a>
    <div class="result-head">
      <div>
        <p class="label-small">Feedback case</p>
        <h1 class="ref-title">${esc(c.referenceNo)}</h1>
      </div>
      ${MC.ui.statusBadge(c.status)}
    </div>

    <div class="two-col">
      <div>
        <section class="panel" aria-labelledby="report-title">
          <h2 id="report-title">What was reported</h2>
          <dl class="facts">
            <dt>Category</dt><dd>${esc(MC.categoryLabel(c.category))}</dd>
            <dt>Location</dt><dd>${esc(c.location)}</dd>
            <dt>Submitted</dt><dd>${MC.fmt.dateTime(c.submittedAt)}</dd>
          </dl>
          <h3 class="spaced-heading">Description</h3>
          ${MC.ui.paragraphs(c.description)}
          <h3>Photo</h3>
          ${c.photo
            ? `<img class="case-photo" src="${esc(c.photo)}" alt="Photo attached to ${esc(c.referenceNo)} showing ${esc(c.location)}">`
            : '<p class="muted">No photo attached.</p>'}
        </section>

        ${reportForm}

        <section class="panel" aria-labelledby="history-title">
          <h2 id="history-title">Status history</h2>
          <ol class="timeline">${historyHtml}</ol>
        </section>
      </div>

      <aside class="side-stack">
        <section class="panel" aria-labelledby="next-title">
          <h2 id="next-title">Next step</h2>
          <p>${esc(nextText)}</p>
          ${c.assignedTo ? `<p><strong>Site supervisor:</strong> ${esc(c.assignedTo)}</p>` : ''}
          ${siteWork}
          ${canUpdate ? `<p class="actions-spaced"><a class="btn btn-amber" href="staff-update.html?ref=${encodeURIComponent(c.referenceNo)}">Update case</a></p>` : ''}
        </section>
        ${contactPanel}
      </aside>
    </div>`;

  if (canReport) {
    const form = MC.$('#report-form');
    const btn = MC.$('#report-btn');
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const v = MC.form.values(form);
      if (MC.form.showErrors(form, MC.rules.completion(v))) return;
      MC.form.busy(btn, true, 'Sending…');
      try {
        await MC.api.reportCompletion(c.referenceNo, v.note);
        window.location.href = `staff-case.html?ref=${encodeURIComponent(c.referenceNo)}&reported=1`;
      } catch (err) {
        MC.form.busy(btn, false);
        if (err.fieldErrors) MC.form.showErrors(form, err.fieldErrors);
        else MC.toast(err.message || 'The report could not be sent. Try again.');
      }
    });
  }

  if (MC.param('updated') || MC.param('reported')) {
    MC.toast(MC.param('reported')
      ? `Work on ${c.referenceNo} reported as complete`
      : `Case ${c.referenceNo} updated to ${MC.statusLabel(c.status)}`);
    history.replaceState(null, '', 'staff-case.html?ref=' + encodeURIComponent(c.referenceNo));
  }
});
