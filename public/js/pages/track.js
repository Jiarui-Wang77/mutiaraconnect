/* Track feedback: status (Submitted, Under Review, Assigned, Resolved) and
   replies for a reference number (FR10). Read-only: tracking never changes a case. */
MC.page(async () => {
  const esc = MC.esc;
  const form = MC.$('#track-form');
  const input = MC.$('#referenceNo');
  const btn = MC.$('#search-btn');
  const out = MC.$('#track-result');

  MC.$('#ref-hint').textContent = `For example MC-${new Date().getFullYear()}-0153`;

  function render(data) {
    const order = MC.STATUSES.map((s) => s.value);
    const reached = order.indexOf(data.status);
    const resolved = data.status === 'Resolved';
    const firstAt = (status) => (data.history.find((h) => h.newStatus === status) || {}).updatedAt;

    const steps = MC.STATUSES.map((s, i) => {
      const cls = i < reached || (resolved && i === reached) ? 'is-done' : i === reached ? 'is-current' : 'is-todo';
      const at = firstAt(s.value);
      const marker = cls === 'is-done' ? '&#10003;' : String(i + 1);
      const sr = cls === 'is-done' ? 'completed' : cls === 'is-current' ? 'current step' : 'not reached yet';
      return `
        <li class="step ${cls}"${cls === 'is-current' || (resolved && i === reached) ? ' aria-current="step"' : ''}>
          <span class="step-marker" aria-hidden="true">${marker}</span>
          <span class="step-name">${esc(s.label)}<span class="visually-hidden">, ${sr}</span></span>
          <span class="step-date">${at ? MC.fmt.dateTime(at) : ''}</span>
        </li>`;
    }).join('');

    const replies = data.history.filter((h) => h.replyText);
    const latest = replies[replies.length - 1];

    out.innerHTML = `
      <section class="panel" aria-labelledby="result-title">
        <div class="result-head">
          <div>
            <p class="label-small">Reference number</p>
            <h2 class="ref-inline" id="result-title">${esc(data.referenceNo)}</h2>
          </div>
          ${MC.ui.statusBadge(data.status)}
        </div>
        <dl class="facts">
          <dt>Category</dt><dd>${esc(MC.categoryLabel(data.category))}</dd>
          <dt>Location</dt><dd>${esc(data.location)}</dd>
          <dt>Submitted</dt><dd>${MC.fmt.dateTime(data.submittedAt)}</dd>
        </dl>
      </section>

      <section class="panel" aria-labelledby="status-title">
        <h2 id="status-title">Current status</h2>
        <ol class="stepper">${steps}</ol>

        <h2>Project team reply</h2>
        ${latest
          ? `<div class="reply"><p class="reply-meta">${MC.fmt.dateTime(latest.updatedAt)}</p><p>${esc(latest.replyText)}</p></div>`
          : '<p class="muted">No reply yet. The project team replies once they start reviewing your feedback.</p>'}

        <h2>History</h2>
        <ol class="timeline">
          ${data.history.map((h) => `
            <li>
              <strong>${esc(MC.statusLabel(h.newStatus))}</strong>
              <span class="when">${MC.fmt.dateTime(h.updatedAt)}</span>
              ${h.replyText ? `<p>${esc(h.replyText)}</p>` : ''}
            </li>`).join('')}
        </ol>
      </section>`;
  }

  async function search(raw) {
    const ref = MC.normalizeRef(raw);
    if (MC.form.showErrors(form, MC.rules.trackRef(raw))) { out.innerHTML = ''; return; }
    MC.form.clearErrors(form);
    input.value = ref;
    MC.form.busy(btn, true, 'Searching\u2026');
    out.innerHTML = MC.ui.loading('Looking up your feedback\u2026');
    try {
      const data = await MC.api.trackFeedback(ref);
      render(data);
      history.replaceState(null, '', 'track.html?ref=' + encodeURIComponent(ref));
    } catch (err) {
      out.innerHTML = '';
      if (err.status === 404) {
        MC.form.showErrors(form, { referenceNo: `No feedback matches ${ref}. Check the number on your confirmation page and try again.` });
      } else {
        MC.toast('Tracking is not available right now. Try again in a moment.');
      }
    } finally {
      MC.form.busy(btn, false);
    }
  }

  form.addEventListener('submit', (ev) => { ev.preventDefault(); search(input.value); });

  // Arriving from the confirmation page: track.html?ref=MC-2026-0153
  const pRef = MC.param('ref');
  if (pRef) { input.value = pRef; search(pRef); }
});
