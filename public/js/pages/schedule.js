/* Construction schedule by work zone: date, type of work, working hours (FR05).
   The checker uses ScheduleEntry.isWithinHours(t) for Scenario 3. */
MC.page(async () => {
  const esc = MC.esc;
  const today = MC.today();
  const week = Array.from({ length: 7 }, (_, i) => MC.addDays(today, i));

  const zoneSelect = MC.$('#f-zone');
  const daySelect = MC.$('#f-day');
  const zoneOptions = MC.ZONES.map((z) => `<option value="${esc(z)}">${esc(z)}</option>`).join('');
  zoneSelect.insertAdjacentHTML('beforeend', zoneOptions);
  daySelect.insertAdjacentHTML('beforeend', week.map((d) =>
    `<option value="${d}">${MC.fmt.relDay(d) === MC.fmt.dayShort(d) ? MC.fmt.dayShort(d) : `${MC.fmt.relDay(d)}, ${MC.fmt.dayShort(d)}`}</option>`).join(''));

  const pZone = MC.param('zone');
  if (MC.ZONES.includes(pZone)) zoneSelect.value = pZone;

  // Load a wider range so the checker can look at the past week too
  const from = MC.addDays(today, -7);
  const to = MC.addDays(today, 13);
  const entries = await MC.api.getSchedule({ from, to });

  const host = MC.$('#schedule');

  function hoursCell(e) {
    const night = MC.schedule.isOvernight(e) || e.startTime >= '21:00';
    return `<span class="nowrap">${MC.fmt.timeRange(e.startTime, e.endTime)}</span>${night ? ' <span class="tag tag-today">Night works</span>' : ''}`;
  }

  function render() {
    const zone = zoneSelect.value;
    const day = daySelect.value;
    const zones = zone ? [zone] : MC.ZONES;
    const inRange = (e) => (day ? e.workDate === day : e.workDate >= week[0] && e.workDate <= week[6]);

    host.innerHTML = zones.map((z) => {
      const rows = entries.filter((e) => e.workZone === z && inRange(e));
      const body = rows.length
        ? `<div class="table-wrap"><table class="table table-stack table-schedule">
            <caption class="visually-hidden">Planned work in ${esc(z)}</caption>
            <thead><tr><th scope="col">Date</th><th scope="col">Type of work</th><th scope="col">Working hours</th></tr></thead>
            <tbody>${rows.map((e) => `
              <tr${e.workDate === today ? ' class="is-today"' : ''}>
                <td data-label="Date"><span class="nowrap">${e.workDate === today ? '<strong>Today</strong>, ' : ''}${MC.fmt.dayShort(e.workDate)}</span></td>
                <td data-label="Type of work">${esc(e.workType)}</td>
                <td data-label="Working hours">${hoursCell(e)}</td>
              </tr>`).join('')}
            </tbody></table></div>`
        : `<p class="empty">No work planned ${day ? `on ${MC.fmt.dayShort(day)}` : 'in the next seven days'}.</p>`;
      return `<section class="zone-block panel" aria-labelledby="zone-${esc(z).replace(/\s/g, '-')}">
          <h2 id="zone-${esc(z).replace(/\s/g, '-')}">${esc(z)}</h2>${body}
        </section>`;
    }).join('');

    const q = new URLSearchParams();
    if (zone) q.set('zone', zone);
    if (day) q.set('day', day);
    history.replaceState(null, '', 'schedule.html' + (q.toString() ? '?' + q.toString() : ''));
  }

  const pDay = MC.param('day');
  if (week.includes(pDay)) daySelect.value = pDay;
  MC.$('#filters').addEventListener('change', render);
  MC.$('#filters').addEventListener('submit', (e) => e.preventDefault());
  render();

  /* ----- Was work scheduled at a certain time? ----- */
  const checker = MC.$('#checker');
  const cZone = MC.$('#c-zone');
  const cDate = MC.$('#c-date');
  const cTime = MC.$('#c-time');
  const out = MC.$('#checker-result');
  cZone.innerHTML = zoneOptions;
  cZone.value = zoneSelect.value || 'Gelugor';
  cDate.value = today;
  cDate.min = MC.addDays(from, 1);
  cDate.max = to;
  cTime.value = MC.nowHHMM();

  checker.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const zone = cZone.value;
    const date = cDate.value;
    const time = cTime.value;
    if (!date || !time) {
      out.innerHTML = '<p class="field-error">Enter both a date and a time to check.</p>';
      return;
    }
    const covering = entries.filter((e) => e.workZone === zone && MC.schedule.isWithinHours(e, date, time));
    const sameDay = entries.filter((e) => e.workZone === zone && e.workDate === date);
    const when = `${MC.fmt.time(time)} on ${MC.fmt.dayShort(date)}`;

    if (covering.length) {
      out.innerHTML = `
        <div class="note note-ok">
          <h3>Work was scheduled</h3>
          <p>${covering.map((e) => `${esc(e.workType)}, ${MC.fmt.timeRange(e.startTime, e.endTime)}`).join('<br>')}</p>
          <p class="small">This covers ${esc(zone)} at ${when}.</p>
        </div>`;
      return;
    }
    const hours = sameDay.length
      ? `Scheduled hours that day: ${sameDay.map((e) => MC.fmt.timeRange(e.startTime, e.endTime)).join(' and ')}.`
      : 'No work was planned in this zone that day.';
    out.innerHTML = `
      <div class="note note-amber">
        <h3>No work was scheduled at that time</h3>
        <p>Nothing was planned in ${esc(zone)} at ${when}. ${hours}</p>
        <p><a class="btn btn-small" href="feedback.html?category=NoiseAndDust&amp;location=${encodeURIComponent(zone + ' work site')}">Report work outside scheduled hours</a></p>
      </div>`;
  });
});
