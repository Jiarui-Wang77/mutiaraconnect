/* Home: latest announcements newest first (FR01), zone overview, closures this week */
MC.page(async () => {
  const esc = MC.esc;
  const today = MC.today();

  const [notices, closures, schedule] = await Promise.all([
    MC.api.getNotices(),
    MC.api.getClosures(),
    MC.api.getSchedule({ from: today, to: today })
  ]);

  /* ----- Along the line today ----- */
  MC.$('#line-title').textContent = `Along the line today, ${MC.fmt.dayLong(today)}`;

  MC.$('#line').innerHTML = MC.ZONES.map((zone) => {
    const active = closures.filter((c) => c.area === zone && MC.closureState(c, today) === 'current');
    const works = schedule.filter((e) => e.workZone === zone && e.workDate === today);
    const zoneParam = encodeURIComponent(zone);

    const closureLine = active.length
      ? `<li><a href="closures.html?area=${zoneParam}&amp;when=current">${active.length} ${active.length === 1 ? 'closure' : 'closures'} in effect</a></li>`
      : '<li class="quiet">No closures today</li>';

    const workLines = works.length
      ? works.map((w) => {
        const night = MC.schedule.isOvernight(w) || w.startTime >= '21:00';
        return `<li><a href="schedule.html?zone=${zoneParam}">${night ? 'Night works' : 'Works'} ${MC.fmt.timeCompact(w.startTime)} to ${MC.fmt.timeCompact(w.endTime)}</a></li>`;
      }).join('')
      : `<li class="quiet">No works today</li>`;

    return `
      <li class="stop${active.length ? ' is-active' : ''}">
        <span class="stop-dot" aria-hidden="true"></span>
        <h3 class="stop-name">${esc(zone)}</h3>
        <ul class="stop-info">${closureLine}${workLines}</ul>
      </li>`;
  }).join('');

  /* ----- Latest announcements (newest first) ----- */
  const FIRST = 5;
  const list = MC.$('#notice-list');
  const item = (n) => `
    <li>
      ${MC.ui.noticeTag(n)}
      <h3><a href="${MC.ui.noticeHref(n)}">${esc(n.title)}</a></h3>
      <p class="notice-meta"><span>${esc(n.area)}</span><span>${MC.fmt.dateRange(n.startDate, n.endDate)}</span></p>
      <p class="notice-meta">Published ${MC.fmt.dateTimeInline(n.publishedAt)}</p>
    </li>`;

  list.innerHTML = notices.length
    ? notices.slice(0, FIRST).map(item).join('')
    : '<li class="empty">No announcements yet.</li>';

  const more = MC.$('#show-all');
  if (notices.length > FIRST) {
    more.hidden = false;
    more.textContent = `Show all ${notices.length} notices`;
    more.addEventListener('click', () => {
      list.insertAdjacentHTML('beforeend', notices.slice(FIRST).map(item).join(''));
      more.hidden = true;
      const next = list.children[FIRST] && MC.$('a', list.children[FIRST]);
      if (next) next.focus();
    });
  }

  /* ----- Road closures this week ----- */
  const weekEnd = MC.addDays(today, 7);
  const week = closures
    .filter((c) => c.startDate <= weekEnd)
    .sort((a, b) => (MC.closureState(a) === 'current' ? -1 : 0) - (MC.closureState(b) === 'current' ? -1 : 0) || a.startDate.localeCompare(b.startDate));

  MC.$('#week-closures').innerHTML = week.length
    ? week.map((c) => {
      const current = MC.closureState(c, today) === 'current';
      return `
        <li>
          <a href="closure.html?id=${encodeURIComponent(c.noticeId)}">${esc(c.roadName)}</a>
          <p><span class="${current ? 'when-now' : ''}">${esc(MC.closureStateText(c))}</span>, ${esc(c.closingHours)}</p>
        </li>`;
    }).join('')
    : '<li class="empty">No closures planned in the next seven days.</li>';
});
