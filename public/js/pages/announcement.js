/* Announcement details: affected area, dates and contact information (FR02) */
MC.page(async () => {
  const esc = MC.esc;
  const host = MC.$('#detail');
  const id = MC.param('id');
  if (!id) throw new MC.api.ApiError(404, 'No announcement was selected. Choose one from the home page.');

  const n = await MC.api.getNotice(id);
  if (n.type === 'RoadClosure') { window.location.replace('closure.html?id=' + encodeURIComponent(id)); return; }

  document.title = `${n.title} | MutiaraConnect`;

  host.innerHTML = `
    <a class="back-link" href="index.html">Home</a>
    <article>
      <div class="tag-row">${MC.ui.noticeTag(n)}</div>
      <h1 class="detail-title">${esc(n.title)}</h1>
      <div class="two-col">
        <div class="panel">
          ${MC.ui.paragraphs(n.details)}
        </div>
        <aside class="side-stack">
          <section class="panel" aria-labelledby="facts-title">
            <h2 id="facts-title" class="visually-hidden">Key facts</h2>
            <dl class="facts">
              <dt>Area</dt><dd>${esc(n.area)}</dd>
              <dt>Dates</dt><dd>${MC.fmt.dateRange(n.startDate, n.endDate)}</dd>
              <dt>Published</dt><dd>${MC.fmt.dateTime(n.publishedAt)}</dd>
            </dl>
          </section>
          <section class="panel" aria-labelledby="contact-title">
            <h2 id="contact-title">Contact</h2>
            <p>${esc(n.contactInfo)}</p>
            <p class="small muted">Affected by these works? <a href="${n.area === 'All zones' ? 'feedback.html' : 'feedback.html?location=' + encodeURIComponent(n.area)}">Submit feedback</a> and track the reply with your reference number.</p>
          </section>
        </aside>
      </div>
    </article>`;
});
