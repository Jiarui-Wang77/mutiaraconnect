/* Publish a new announcement or road closure notice (FR14).
   Published notices appear at the top of the public home page. */
MC.page(async () => {
  await MC.requireStaff([MC.ROLES.OFFICER]);
  const esc = MC.esc;
  const form = MC.$('#publish-form');
  const btn = MC.$('#publish-btn');
  const done = MC.$('#publish-done');
  const areaSelect = MC.$('#area');
  const today = MC.today();

  let pickMap = null;
  let pin = null;

  function fillAreas(isClosure) {
    const current = areaSelect.value;
    const areas = isClosure ? MC.ZONES : MC.ZONES.concat(['All zones']);
    areaSelect.innerHTML = '<option value="">Choose an area</option>' +
      areas.map((a) => `<option value="${esc(a)}">${esc(a)}</option>`).join('');
    if (areas.includes(current)) areaSelect.value = current;
  }

  function setPin(lat, lng, fromInputs) {
    if (!pickMap) return;
    if (!pin) {
      pin = window.L.marker([lat, lng], { draggable: true, keyboard: true, title: 'Closure location' }).addTo(pickMap);
      pin.on('dragend', () => {
        const p = pin.getLatLng();
        MC.$('#latitude').value = p.lat.toFixed(4);
        MC.$('#longitude').value = p.lng.toFixed(4);
      });
    } else {
      pin.setLatLng([lat, lng]);
    }
    if (!fromInputs) {
      MC.$('#latitude').value = Number(lat).toFixed(4);
      MC.$('#longitude').value = Number(lng).toFixed(4);
    }
  }

  function ensureMap() {
    if (pickMap || !MC.map.available()) {
      if (!MC.map.available()) MC.map.create(MC.$('#pick-map'));
      return;
    }
    pickMap = MC.map.create(MC.$('#pick-map'), { center: [5.37, 100.305], zoom: 12 });
    pickMap.on('click', (e) => setPin(e.latlng.lat, e.latlng.lng, false));
  }

  function syncType() {
    const isClosure = MC.$('#type-closure').checked;
    MC.$('#closure-fields').hidden = !isClosure;
    MC.$('#announcement-fields').hidden = isClosure;
    fillAreas(isClosure);
    if (isClosure) {
      ensureMap();
      if (pickMap) setTimeout(() => pickMap.invalidateSize(), 0);
    }
  }

  ['latitude', 'longitude'].forEach((id) => {
    MC.$('#' + id).addEventListener('change', () => {
      const lat = Number(MC.$('#latitude').value);
      const lng = Number(MC.$('#longitude').value);
      if (lat && lng) { setPin(lat, lng, true); if (pickMap) pickMap.setView([lat, lng], 15); }
    });
  });

  MC.$$('input[name="type"]').forEach((r) => r.addEventListener('change', syncType));
  MC.$('#startDate').value = today;
  MC.$('#endDate').value = today;
  MC.$('#startDate').addEventListener('change', (e) => {
    if (MC.$('#endDate').value < e.target.value) MC.$('#endDate').value = e.target.value;
  });
  syncType();

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const v = MC.form.values(form);
    if (MC.form.showErrors(form, MC.rules.notice(v))) return;

    MC.form.busy(btn, true, 'Publishing\u2026');
    try {
      const n = await MC.api.publishNotice(v);
      showDone(n);
    } catch (err) {
      MC.form.busy(btn, false);
      if (err.fieldErrors) MC.form.showErrors(form, err.fieldErrors);
      else MC.toast(err.message || 'The notice could not be published. Try again.');
    }
  });

  function showDone(n) {
    form.hidden = true;
    done.hidden = false;
    done.innerHTML = `
      <section class="panel success-panel" aria-labelledby="done-title" tabindex="-1" id="done-panel">
        <div class="tag-row">${MC.ui.noticeTag(n)}</div>
        <h2 id="done-title" class="detail-title">Notice published</h2>
        <p><strong>${esc(n.title)}</strong></p>
        <p class="muted">It is now the first item under Latest announcements on the home page${n.type === 'RoadClosure' ? ' and is marked on the closure map' : ''}.</p>
        <div class="actions">
          <a class="btn" href="${MC.ui.noticeHref(n)}">View the public notice</a>
          <a class="btn btn-secondary" href="index.html">Open the home page</a>
          <button type="button" class="btn btn-secondary" id="publish-another">Publish another notice</button>
        </div>
      </section>`;
    MC.$('#done-panel').focus();
    MC.toast('Notice published');
    MC.$('#publish-another').addEventListener('click', () => {
      form.reset();
      MC.form.clearErrors(form);
      MC.form.busy(btn, false);
      MC.$('#startDate').value = today;
      MC.$('#endDate').value = today;
      if (pin) { pin.remove(); pin = null; }
      done.hidden = true;
      form.hidden = false;
      syncType();
      MC.$('#title').focus();
    });
  }
});
