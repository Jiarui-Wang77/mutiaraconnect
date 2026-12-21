/* Road closures and diversions: map and list of current and upcoming closures (FR03, FR04) */
MC.page(async () => {
  const esc = MC.esc;
  const form = MC.$('#filters');
  const areaSelect = MC.$('#f-area');
  const listEl = MC.$('#closure-list');
  const countEl = MC.$('#result-count');

  areaSelect.insertAdjacentHTML('beforeend', MC.ZONES.map((z) => `<option value="${esc(z)}">${esc(z)}</option>`).join(''));

  // Filters can come from the URL, e.g. closures.html?area=Komtar&when=current
  const params = new URLSearchParams(window.location.search);
  const state = {
    when: ['all', 'current', 'upcoming'].includes(params.get('when')) ? params.get('when') : 'all',
    type: ['vehicle', 'pedestrian'].includes(params.get('type')) ? params.get('type') : '',
    area: MC.ZONES.includes(params.get('area')) ? params.get('area') : ''
  };
  MC.$(`#when-${state.when}`).checked = true;
  MC.$('#f-type').value = state.type;
  areaSelect.value = state.area;

  const closures = await MC.api.getClosures();

  const map = MC.map.create(MC.$('#map'));
  const markers = {};
  let layer = null;
  if (map) {
    layer = window.L.layerGroup().addTo(map);
    closures.forEach((c) => {
      const m = MC.map.marker(map, c.latitude, c.longitude, c.isPedestrianRoute);
      map.removeLayer(m);
      m.bindPopup(`<strong>${esc(c.roadName)}</strong>${esc(c.closingHours)}<br><a href="closure.html?id=${encodeURIComponent(c.noticeId)}">${c.isPedestrianRoute ? 'View the diversion' : 'View the detour'}</a>`);
      m.on('click', () => select(c.noticeId, false));
      markers[c.noticeId] = m;
    });
  }

  const firstSentence = (text) => {
    const m = String(text).match(/^.*?[.!?](\s|$)/);
    return m ? m[0].trim() : text;
  };

  function filtered() {
    return closures.filter((c) => {
      const s = MC.closureState(c);
      if (state.when !== 'all' && s !== state.when) return false;
      if (state.type === 'vehicle' && c.isPedestrianRoute) return false;
      if (state.type === 'pedestrian' && !c.isPedestrianRoute) return false;
      if (state.area && c.area !== state.area) return false;
      return true;
    });
  }

  function render() {
    const list = filtered();
    countEl.textContent = list.length === 1 ? 'Showing 1 closure' : `Showing ${list.length} closures`;

    listEl.innerHTML = list.length
      ? list.map((c) => {
        const current = MC.closureState(c) === 'current';
        return `
          <li class="closure-item${c.isPedestrianRoute ? ' is-ped' : ''}" id="item-${esc(c.noticeId)}">
            <div class="tag-row">
              ${MC.ui.noticeTag(c)}
              <span class="${current ? 'when-now' : 'muted'}">${esc(MC.closureStateText(c))}</span>
            </div>
            <h3><a href="closure.html?id=${encodeURIComponent(c.noticeId)}">${esc(c.roadName)}</a></h3>
            <p class="muted">${esc(c.area)}, ${MC.fmt.dateRange(c.startDate, c.endDate)}</p>
            <p><strong>Closed:</strong> ${esc(c.closingHours)}</p>
            <p>${esc(firstSentence(c.detourRoute))}</p>
            <div class="actions">
              <a href="closure.html?id=${encodeURIComponent(c.noticeId)}">${c.isPedestrianRoute ? 'Full diversion details' : 'Full detour details'}</a>
              ${map ? `<button type="button" class="btn-link" data-show="${esc(c.noticeId)}">Show on map</button>` : ''}
            </div>
          </li>`;
      }).join('')
      : `<li class="panel"><p>No closures match these filters.</p><button type="button" class="btn btn-secondary btn-small" id="clear-filters">Show all closures</button></li>`;

    if (map) {
      layer.clearLayers();
      list.forEach((c) => layer.addLayer(markers[c.noticeId]));
      if (list.length === 1) map.setView([list[0].latitude, list[0].longitude], 15);
      else if (list.length > 1) map.fitBounds(list.map((c) => [c.latitude, c.longitude]), { padding: [40, 40], maxZoom: 15 });
    }

    const q = new URLSearchParams();
    if (state.when !== 'all') q.set('when', state.when);
    if (state.type) q.set('type', state.type);
    if (state.area) q.set('area', state.area);
    history.replaceState(null, '', 'closures.html' + (q.toString() ? '?' + q.toString() : ''));
  }

  function select(id, moveMap) {
    MC.$$('.closure-item.is-selected').forEach((el) => el.classList.remove('is-selected'));
    const item = document.getElementById('item-' + id);
    if (item) item.classList.add('is-selected');
    if (moveMap && map && markers[id]) {
      const c = closures.find((x) => x.noticeId === id);
      map.setView([c.latitude, c.longitude], 16);
      markers[id].openPopup();
      MC.$('#map').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } else if (item) {
      item.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  form.addEventListener('change', () => {
    const v = MC.form.values(form);
    state.when = v.when || 'all';
    state.type = v.type || '';
    state.area = v.area || '';
    render();
  });
  form.addEventListener('submit', (e) => e.preventDefault());

  listEl.addEventListener('click', (e) => {
    const show = e.target.closest('[data-show]');
    if (show) select(show.dataset.show, true);
    if (e.target.id === 'clear-filters') {
      state.when = 'all'; state.type = ''; state.area = '';
      MC.$('#when-all').checked = true; MC.$('#f-type').value = ''; areaSelect.value = '';
      render();
    }
  });

  render();
});
