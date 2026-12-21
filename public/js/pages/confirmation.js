/* Submission confirmation: shows the reference number (FR09) and links to tracking */
MC.page(async () => {
  const esc = MC.esc;
  const host = MC.$('#confirm');
  const ref = MC.normalizeRef(MC.param('ref'));

  if (!MC.isValidRef(ref)) {
    host.innerHTML = `
      <div class="panel empty-state">
        <h1>No reference number to show</h1>
        <p>This page opens after you submit feedback. To check feedback you sent before, use the Track page.</p>
        <div class="actions">
          <a class="btn" href="feedback.html">Submit feedback</a>
          <a class="btn btn-secondary" href="track.html">Track feedback</a>
        </div>
      </div>`;
    return;
  }

  const info = await MC.api.trackFeedback(ref);

  host.innerHTML = `
    <section class="panel success-panel" aria-labelledby="done-title">
      <h1 id="done-title">Feedback submitted</h1>
      <p class="lede">Thank you. The project team will review it. Your reference number is:</p>
      <div class="sign-plate"><span class="sign-plate-inner" id="ref-value">${esc(info.referenceNo)}</span></div>
      <div class="copy-row">
        <button type="button" class="btn btn-secondary btn-small" id="copy-ref">Copy reference number</button>
        <span class="muted small">Save it. You need it to check the status and read replies.</span>
      </div>

      <dl class="facts">
        <dt>Category</dt><dd>${esc(MC.categoryLabel(info.category))}</dd>
        <dt>Location</dt><dd>${esc(info.location)}</dd>
        <dt>Submitted</dt><dd>${MC.fmt.dateTime(info.submittedAt)}</dd>
        <dt>Status</dt><dd>${MC.ui.statusBadge(info.status)}</dd>
      </dl>

      <div class="actions actions-spaced">
        <a class="btn" href="track.html?ref=${encodeURIComponent(info.referenceNo)}">Track this feedback</a>
        <a class="btn btn-secondary" href="index.html">Back to home</a>
      </div>
    </section>`;

  const copyBtn = MC.$('#copy-ref');
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(info.referenceNo);
    } catch (e) {
      // Fallback for browsers that block the clipboard API on local files
      const range = document.createRange();
      range.selectNodeContents(MC.$('#ref-value'));
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      try { document.execCommand('copy'); } catch (e2) { /* text stays selected */ }
    }
    MC.toast(`Copied ${info.referenceNo}`);
  });
});
