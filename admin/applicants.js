(async () => {
  if (!(await EVA.requireAdmin())) return;
  const MODE = document.body.dataset.mode, sb = EVA.sb, $ = id => document.getElementById(id);
  EVA.shell(MODE === 'unassigned' ? 'unassigned.html' : 'applicants.html');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const COLS = 'id,full_name,phone_number,stream,gender,first_choice,second_choice,third_choice,assigned_team,assigned_at,status,archived,created_at';
  let rows = [], teams = [], cur = null;
  const state = r => r.archived ? ['Archived', 'p-r'] : r.assigned_team ? ['Assigned', 'p-a'] : ['Pending', 'p-p'];
  const digits = s => String(s).replace(/\D/g, '');
  const opts = (id, label, list) => { $(id).innerHTML = `<option value="">${label}</option>` + list.map(v => `<option>${esc(v)}</option>`).join(''); };

  async function load() {
    $('body').innerHTML = '<tr><td colspan="9" class="empty">Loading…</td></tr>';
    const [a, t] = await Promise.all([sb.from('applications').select(COLS).order('created_at', { ascending: false }).limit(5000), sb.from('teams').select('name').order('sort')]);
    if (a.error || t.error) { $('body').innerHTML = '<tr><td colspan="9" class="empty">Could not load applicants. Please refresh.</td></tr>'; console.error(a.error || t.error); return; }
    rows = a.data; teams = t.data.map(x => x.name); render();
  }
  function render() {
    const q = $('q').value.trim().toLowerCase(), qd = digits(q), f = id => $(id) ? $(id).value : '';
    const list = rows.filter(r => {
      if (MODE === 'unassigned' ? (r.archived || r.assigned_team) : (f('view') === 'archived') !== r.archived) return false;
      if (q && !(r.full_name.toLowerCase().includes(q) || (qd && digits(r.phone_number).includes(qd)))) return false;
      if (f('g') && r.gender !== f('g')) return false; if (f('s') && r.stream !== f('s')) return false;
      if (f('c1') && r.first_choice !== f('c1')) return false;
      const at = f('at'); if (at && (at === '__none' ? r.assigned_team : r.assigned_team !== at)) return false;
      return true;
    });
    $('count').textContent = `${list.length} shown`;
    $('body').innerHTML = list.length ? list.map(r => {
      const [sl, sc] = state(r);
      const act = r.archived ? `<button class="sm" data-a="restore" data-id="${r.id}">Restore</button>`
        : `<button class="sm pri" data-a="assign" data-id="${r.id}">${r.assigned_team ? 'Reassign' : 'Assign Team'}</button><button class="sm" data-a="archive" data-id="${r.id}">Archive</button>`;
      return `<tr><td><button class="lk" data-a="view" data-id="${r.id}">${esc(r.full_name)}</button></td><td>${esc(r.phone_number)}</td><td>${r.gender}</td><td>${r.stream}</td>
        <td>${esc(r.first_choice)}</td><td>${esc(r.second_choice)}</td><td>${esc(r.third_choice)}</td><td>${esc(r.assigned_team || '—')}</td>
        <td><span class="pill ${sc}">${sl}</span></td><td>${act}</td></tr>`;
    }).join('') : '<tr><td colspan="10" class="empty">No applicants match.</td></tr>';
  }
  async function openDetail(r, assign) {
    cur = r; const [sl, sc] = state(r);
    $('dname').textContent = r.full_name;
    $('dinfo').innerHTML = `<dt>Phone</dt><dd>${esc(r.phone_number)}</dd><dt>Gender / stream</dt><dd>${r.gender} / ${r.stream}</dd>
      <dt>First choice</dt><dd>${esc(r.first_choice)}</dd><dt>Second choice</dt><dd>${esc(r.second_choice)}</dd><dt>Third choice</dt><dd>${esc(r.third_choice)}</dd>
      <dt>Registered</dt><dd>${new Date(r.created_at).toLocaleString()}</dd><dt>Current team</dt><dd>${esc(r.assigned_team || 'Not assigned')}</dd>
      <dt>Status</dt><dd><span class="pill ${sc}">${sl}</span></dd>`;
    $('asg').style.display = r.archived ? 'none' : 'flex';
    $('team').innerHTML = '<option value="">Select a team…</option>' + teams.map(n => `<option ${n === r.assigned_team ? 'disabled' : ''}>${esc(n)}</option>`).join('');
    $('go').textContent = r.assigned_team ? 'Reassign' : 'Assign team';
    $('hist').innerHTML = '';
    $('dlg').showModal(); if (assign) $('team').focus();
    const h = await sb.from('assignment_history').select('previous_team,new_team,created_at').eq('application_id', r.id).order('created_at', { ascending: false });
    if (!h.error && h.data.length) $('hist').innerHTML = '<strong>Assignment history</strong><ul class="hist">' + h.data.map(x => `<li>${new Date(x.created_at).toLocaleString()}: ${esc(x.previous_team || 'unassigned')} → ${esc(x.new_team)}</li>`).join('') + '</ul>';
  }
  async function rpc(fn, args, ok) {
    const { error } = await sb.rpc(fn, args);
    if (error) { EVA.toast(error.message.includes('already_assigned') ? 'Already assigned to that team.' : 'Action failed: ' + error.message); return false; }
    EVA.toast(ok); await load(); return true;
  }
  $('body').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const r = rows.find(x => x.id === b.dataset.id); if (!r) return;
    if (b.dataset.a === 'view') openDetail(r, false); else if (b.dataset.a === 'assign') openDetail(r, true);
    else if (b.dataset.a === 'archive' && confirm(`Archive ${r.full_name}? Their data and history are kept, and you can restore them later.`)) rpc('set_archived', { p_id: r.id, p_flag: true }, 'Application archived.');
    else if (b.dataset.a === 'restore' && confirm(`Restore ${r.full_name}?`)) rpc('set_archived', { p_id: r.id, p_flag: false }, 'Application restored.');
  };
  $('go').onclick = async () => {
    const t = $('team').value; if (!t) { EVA.toast('Select a team first.'); return; }
    if (!confirm(cur.assigned_team ? `Move ${cur.full_name} from ${cur.assigned_team} to ${t}?` : `Assign ${cur.full_name} to ${t}?`)) return;
    $('go').disabled = true; const ok = await rpc('assign_team', { p_id: cur.id, p_team: t }, 'Team saved.'); $('go').disabled = false; if (ok) $('dlg').close();
  };
  $('close').onclick = () => $('dlg').close();
  opts('c1', 'First choice: any', ['ART TEAM', 'BIBLE STUDY TEAM', 'EVANGE TEAM', 'FUNDRAISING TEAM', 'PRAYER TEAM', 'LOVE SHARING TEAM', 'NETHINIM TEAM', 'ZEMA TEAM']);
  if ($('at')) $('at').innerHTML = '<option value="">Assigned team: any</option><option value="__none">Not assigned</option>' + $('c1').innerHTML.split('</option>').slice(1).join('</option>');
  document.querySelectorAll('.bx input,.bx select').forEach(el => el.oninput = render);
  load();
})();
