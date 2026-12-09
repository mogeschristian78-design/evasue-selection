(async () => {
  if (!(await EVA.requireAdmin())) return;
  EVA.shell('teams.html');
  const sb = EVA.sb, $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let teams = [], rows = [], team = null, cur = null;
  async function load() {
    const [t, a] = await Promise.all([sb.from('teams').select('name').order('sort'),
      sb.from('applications').select('id,full_name,phone_number,gender,stream,first_choice,second_choice,third_choice,assigned_team,assigned_at')
        .eq('archived', false).not('assigned_team', 'is', null).order('full_name').limit(5000)]);
    if (t.error || a.error) { $('tg').innerHTML = '<div class="empty">Could not load teams. Please refresh.</div>'; console.error(t.error || a.error); return; }
    teams = t.data.map(x => x.name); rows = a.data; team ? showTeam(team) : showCards();
  }
  const members = n => rows.filter(r => r.assigned_team === n);
  function showCards() {
    team = null; $('v2').hidden = true; $('v1').hidden = false;
    $('tg').innerHTML = teams.map((n, i) => `<div class="card"><h3>${esc(n)}</h3><div class="n">${members(n).length}</div><div class="l">assigned students</div>
      <button class="btn" style="margin-top:12px" data-i="${i}">View Members</button></div>`).join('');
  }
  function showTeam(n) {
    team = n; $('v1').hidden = true; $('v2').hidden = false; $('tn').textContent = `${n} (${members(n).length})`;
    const q = $('q').value.trim().toLowerCase(), qd = q.replace(/\D/g, '');
    const list = members(n).filter(r => !q || r.full_name.toLowerCase().includes(q) || (qd && r.phone_number.replace(/\D/g, '').includes(qd)));
    $('mb').innerHTML = list.length ? list.map((r, i) => `<tr><td>${i + 1}</td><td><button class="lk" data-id="${r.id}">${esc(r.full_name)}</button></td><td>${esc(r.phone_number)}</td>
      <td>${r.gender}</td><td>${r.stream}</td><td>${r.assigned_at ? new Date(r.assigned_at).toLocaleDateString() : '—'}</td>
      <td><button class="sm" data-id="${r.id}">Details / Reassign</button></td></tr>`).join('') : '<tr><td colspan="7" class="empty">No members found.</td></tr>';
    window._list = list;
  }
  const cell = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  $('csv').onclick = () => {
    const list = window._list || []; if (!list.length) { EVA.toast('Nothing to export.'); return; }
    const name = s => /^[=+\-@]/.test(s) ? "'" + s : s;   // stop spreadsheet formula injection
    const lines = [['No.', 'Full name', 'Phone', 'Gender', 'Stream', 'Assigned on'].map(cell).join(',')].concat(list.map((r, i) =>
      [i + 1, name(r.full_name), '="' + r.phone_number + '"', r.gender, r.stream, r.assigned_at ? new Date(r.assigned_at).toLocaleDateString() : ''].map((v, k) => k === 2 ? v : cell(v)).join(',')));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = team.toLowerCase().replace(/\s+/g, '-') + '-members.csv'; a.click(); URL.revokeObjectURL(a.href);
  };
  $('prn').onclick = () => window.print();
  $('back').onclick = () => { $('q').value = ''; showCards(); };
  $('q').oninput = () => showTeam(team);
  $('tg').onclick = e => { const b = e.target.closest('button'); if (b) { $('q').value = ''; showTeam(teams[+b.dataset.i]); } };
  $('mb').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; cur = rows.find(x => x.id === b.dataset.id); if (!cur) return;
    $('dname').textContent = cur.full_name;
    $('dinfo').innerHTML = `<dt>Phone</dt><dd>${esc(cur.phone_number)}</dd><dt>Gender / stream</dt><dd>${cur.gender} / ${cur.stream}</dd><dt>First choice</dt><dd>${esc(cur.first_choice)}</dd>
      <dt>Second choice</dt><dd>${esc(cur.second_choice)}</dd><dt>Third choice</dt><dd>${esc(cur.third_choice)}</dd><dt>Current team</dt><dd>${esc(cur.assigned_team)}</dd>`;
    $('team').innerHTML = '<option value="">Move to…</option>' + teams.map(n => `<option ${n === cur.assigned_team ? 'disabled' : ''}>${esc(n)}</option>`).join('');
    $('dlg').showModal();
  };
  $('go').onclick = async () => {
    const t = $('team').value; if (!t) { EVA.toast('Select a team first.'); return; }
    if (!confirm(`Move ${cur.full_name} from ${cur.assigned_team} to ${t}?`)) return;
    $('go').disabled = true; const { error } = await sb.rpc('assign_team', { p_id: cur.id, p_team: t }); $('go').disabled = false;
    if (error) { EVA.toast('Action failed: ' + error.message); return; }
    $('dlg').close(); EVA.toast('Student moved.'); load();
  };
  $('close').onclick = () => $('dlg').close();
  load();
})();
