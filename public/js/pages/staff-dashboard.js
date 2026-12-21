/* Staff dashboard (FR12). Protected page (NFR08).
   Communication officer: every feedback case.
   Site supervisor: only the cases assigned to them, without contact details
   (the API decides what each role receives). */
MC.page(async () => {
  const staff = await MC.requireStaff([MC.ROLES.OFFICER, MC.ROLES.SUPERVISOR]);
  const isSupervisor = staff.role === MC.ROLES.SUPERVISOR;
  const esc = MC.esc;

  if (isSupervisor) {
    MC.$('#dash-title').textContent = 'Cases assigned to you';
    MC.$('#dash-intro').textContent = `Cases in ${staff.workZone || 'your zone'} that the communication team assigned to you. Open a case to see what to fix, then report the work as complete.`;
    MC.$('#f-q').placeholder = 'Reference or location';
    document.title = 'My cases | MutiaraConnect staff';
  } else {
    MC.$('#publish-link').hidden = false;
  }

  const tabs = MC.$('#status-tabs');
  const form = MC.$('#filters');
  const catSelect = MC.$('#f-category');
  const tbody = MC.$('#case-table tbody');
  const empty = MC.$('#empty');
  const countEl = MC.$('#result-count');

  catSelect.insertAdjacentHTML('beforeend',
    MC.CATEGORIES.map((c) => `<option value="${c.value}">${esc(c.label)}</option>`).join(''));

  const params = new URLSearchParams(window.location.search);
  const state = {
    status: MC.STATUSES.some((s) => s.value === params.get('status')) ? params.get('status') : '',
    category: MC.CATEGORIES.some((c) => c.value === params.get('category')) ? params.get('category') : '',
    q: params.get('q') || ''
  };
  catSelect.value = state.category;
  MC.$('#f-q').value = state.q;

  const cases = await MC.api.listCases();

  function renderTabs() {
    const counts = { '': cases.length };
    MC.STATUSES.forEach((s) => { counts[s.value] = cases.filter((c) => c.status === s.value).length; });
    const items = [{ value: '', label: 'All cases' }].concat(MC.STATUSES);
    tabs.innerHTML = items.map((s) => `
      <li><button type="button" data-status="${s.value}" aria-pressed="${state.status === s.value}">
        ${esc(s.label)} <span class="count">${counts[s.value]}</span>
      </button></li>`).join('');
  }

  function render() {
    const q = state.q.toLowerCase();
    const list = cases.filter((c) =>
      (!state.status || c.status === state.status) &&
      (!state.category || c.category === state.category) &&
      (!q || [c.referenceNo, c.location, c.contactName].filter(Boolean).join(' ').toLowerCase().includes(q)));

    countEl.textContent = list.length === 1 ? '1 case' : `${list.length} cases`;
    empty.hidden = list.length > 0;
    tbody.innerHTML = list.map((c) => `
      <tr data-href="staff-case.html?ref=${encodeURIComponent(c.referenceNo)}">
        <td data-label="Reference"><a href="staff-case.html?ref=${encodeURIComponent(c.referenceNo)}" class="nowrap">${esc(c.referenceNo)}</a></td>
        <td data-label="Category">${esc(MC.categoryLabel(c.category))}</td>
        <td data-label="Location">${esc(c.location)}</td>
        <td data-label="Submitted"><span class="nowrap">${MC.fmt.dateTime(c.submittedAt)}</span></td>
        <td data-label="Status">${MC.ui.statusBadge(c.status)}${c.status === 'Assigned' && c.workCompletedAt ? '<span class="cell-note">Work reported complete</span>' : ''}</td>
      </tr>`).join('');

    renderTabs();
    const p = new URLSearchParams();
    if (state.status) p.set('status', state.status);
    if (state.category) p.set('category', state.category);
    if (state.q) p.set('q', state.q);
    history.replaceState(null, '', 'staff-dashboard.html' + (p.toString() ? '?' + p.toString() : ''));
  }

  tabs.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-status]');
    if (!b) return;
    state.status = b.dataset.status;
    render();
    const again = MC.$(`button[data-status="${state.status}"]`, tabs);
    if (again) again.focus();
  });
  catSelect.addEventListener('change', () => { state.category = catSelect.value; render(); });
  MC.$('#f-q').addEventListener('input', (e) => { state.q = e.target.value.trim(); render(); });
  form.addEventListener('submit', (e) => e.preventDefault());

  MC.$('#clear-filters').addEventListener('click', () => {
    state.status = ''; state.category = ''; state.q = '';
    catSelect.value = ''; MC.$('#f-q').value = '';
    render();
  });

  // Whole row opens the case (the reference link does the same for keyboard users)
  tbody.addEventListener('click', (e) => {
    if (e.target.closest('a')) return;
    const row = e.target.closest('tr[data-href]');
    if (row) window.location.href = row.dataset.href;
  });

  render();
});
