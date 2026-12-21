/* Closure details: vehicle detour or pedestrian diversion for one closure (FR04) */
MC.page(async () => {
  const esc = MC.esc;
  const host = MC.$('#detail');
  const id = MC.param('id');
  if (!id) throw new MC.api.ApiError(404, 'No closure was selected. Choose one from the closures page.');

  const c = await MC.api.getNotice(id);
  if (c.type !== 'RoadClosure') { window.location.replace('announcement.html?id=' + encodeURIComponent(id)); return; }

  document.title = `${c.roadName} | MutiaraConnect`;
  const state = MC.closureState(c);
  const category = c.isPedestrianRoute ? 'PedestrianAccess' : 'RoadAndTraffic';
  const reportHref = `feedback.html?category=${category}&location=${encodeURIComponent(c.roadName)}`;

  host.innerHTML = `
    <a class="back-link" href="closures.html">All closures</a>
    <article>
      <div class="tag-row">
        ${MC.ui.noticeTag(c)}
        <span class="${state === 'current' ? 'when-now' : 'muted'}">${esc(MC.closureStateText(c))}</span>
      </div>
      <h1 class="detail-title">${esc(c.roadName)}</h1>
      <p class="lede">${esc(c.title)}</p>

      <div class="two-col">
        <div>
          <section class="detour${c.isPedestrianRoute ? ' is-ped' : ''}" aria-labelledby="detour-title">
            <h2 id="detour-title">${c.isPedestrianRoute ? 'Pedestrian diversion' : 'Suggested detour'}</h2>
            ${MC.ui.paragraphs(c.detourRoute)}
          </section>
          <section class="panel" aria-labelledby="facts-title">
            <h2 id="facts-title" class="visually-hidden">Closure facts</h2>
            <dl class="facts">
              <dt>Area</dt><dd>${esc(c.area)}</dd>
              <dt>Dates</dt><dd>${MC.fmt.dateRange(c.startDate, c.endDate)}</dd>
              <dt>Closed</dt><dd>${esc(c.closingHours)}</dd>
              <dt>Published</dt><dd>${MC.fmt.dateTime(c.publishedAt)}</dd>
            </dl>
          </section>
          <div class="note note-after">
            <p>Is the ${c.isPedestrianRoute ? 'diverted route' : 'detour'} unclear or unsafe? <a href="${reportHref}">Report it</a> and track the reply with your reference number.</p>
          </div>
        </div>
        <div>
          <div id="map" class="map map-small" role="region" aria-label="Map showing ${esc(c.roadName)}"></div>
          <ul class="map-legend">
            <li><span class="swatch ${c.isPedestrianRoute ? 'swatch-ped' : 'swatch-vehicle'}" aria-hidden="true"></span>${c.isPedestrianRoute ? 'Pedestrian diversion' : 'Vehicle detour'}</li>
          </ul>
        </div>
      </div>
    </article>`;

  const map = MC.map.create(MC.$('#map'), { center: [c.latitude, c.longitude], zoom: 16 });
  if (map) {
    MC.map.marker(map, c.latitude, c.longitude, c.isPedestrianRoute)
      .bindPopup(`<strong>${esc(c.roadName)}</strong>${esc(c.closingHours)}`)
      .openPopup();
  }
});
