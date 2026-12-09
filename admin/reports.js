(async () => {
  if (!(await EVA.requireAdmin())) return;
  EVA.shell('reports.html');
  const sb = EVA.sb, app = document.getElementById('app');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const [a, t] = await Promise.all([sb.from('applications').select('full_name,phone_number,gender,stream,first_choice,second_choice,third_choice,assigned_team,assigned_at,created_at,archived').order('full_name').limit(5000),
    sb.from('teams').select('name').order('sort')]);
  if (a.error || t.error) { app.innerHTML = '<div class="empty">Could not load report data. Please refresh.</div>'; console.error(a.error || t.error); return; }
  const all = a.data, teams = t.data.map(x => x.name), act = all.filter(r => !r.archived), asg = act.filter(r => r.assigned_team), un = act.filter(r => !r.assigned_team), arc = all.filter(r => r.archived);
  const d = v => v ? new Date(v).toLocaleDateString() : '';
  const cell = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  function save(name, head, rows, phoneCol = -1) {
    if (!rows.length) { EVA.toast('Nothing to export for this report.'); return; }
    const fx = s => /^[=+\-@]/.test(s) ? "'" + s : s;
    const lines = [head.map(cell).join(',')].concat(rows.map(r => r.map((v, i) => i === phoneCol ? '="' + v + '"' : cell(typeof v === 'string' ? fx(v) : v)).join(',')));
    const l = document.createElement('a'); l.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    l.download = name + '.csv'; l.click(); URL.revokeObjectURL(l.href);
  }
  const H = ['Full name', 'Phone', 'Gender', 'Stream', 'First choice', 'Second choice', 'Third choice', 'Assigned team', 'Assigned on', 'Registered'];
  const row = r => [r.full_name, r.phone_number, r.gender, r.stream, r.first_choice, r.second_choice, r.third_choice, r.assigned_team || '', d(r.assigned_at), d(r.created_at)];
  const cnt = (list, k) => list.reduce((m, r) => (m[r[k]] = (m[r[k]] || 0) + 1, m), {});
  const g = cnt(act, 'gender'), s = cnt(act, 'stream'), tc = cnt(asg, 'assigned_team');
  const stat = [['Total active applicants', act.length], ['Assigned', asg.length], ['Unassigned', un.length], ['Archived', arc.length],
    ['Male', g.Male || 0], ['Female', g.Female || 0], ['Natural stream', s.Natural || 0], ['Social stream', s.Social || 0], ...teams.map(n => ['Members: ' + n, tc[n] || 0])];
  const tbl = rows => `<table><tbody>${rows.map(r => `<tr><td>${esc(r[0])}</td><td><strong>${r[1]}</strong></td></tr>`).join('')}</tbody></table>`;
  const reps = { all: ['All active applicants', act], asg: ['Assigned applicants', asg], un: ['Unassigned applicants', un], arc: ['Archived applications', arc] };
  app.innerHTML = `<div class="card noprint" style="margin-bottom:16px"><h2 class="s">Applicant reports</h2><div class="ex">${Object.entries(reps).map(([k, v]) =>
      `<button class="sm pri" data-r="${k}">${v[0]} (${v[1].length})</button>`).join('')}</div></div>
    <div class="card noprint" style="margin-bottom:16px"><h2 class="s">Team member lists</h2><div class="ex"><button class="sm pri" data-all="1">All eight teams (one file)</button>
      ${teams.map((n, i) => `<button class="sm" data-t="${i}">${esc(n)} (${tc[n] || 0})</button>`).join('')}</div></div>
    <div class="card" style="margin-bottom:16px"><h2 class="s">Statistics</h2><div class="two"><div>${tbl(stat.slice(0, 8))}</div><div>${tbl(stat.slice(8))}</div></div>
      <div class="ex noprint"><button class="sm pri" data-stats="1">Export statistics</button><button class="sm" data-print="1">Print report</button></div></div>`;
  app.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const D = b.dataset;
    if (D.r) save(D.r + '-applicants', H, reps[D.r][1].map(row), 1);
    else if (D.t) { const n = teams[+D.t]; save(n.toLowerCase().replace(/\s+/g, '-') + '-members', H.filter((_, i) => i !== 7), asg.filter(r => r.assigned_team === n).map(r => { const x = row(r); x.splice(7, 1); return x; }), 1); }
    else if (D.all) save('all-teams-members', ['Team', ...H.filter((_, i) => i !== 7)], [...asg].sort((x, y) => teams.indexOf(x.assigned_team) - teams.indexOf(y.assigned_team) || x.full_name.localeCompare(y.full_name)).map(r => { const x = row(r); x.splice(7, 1); return [r.assigned_team, ...x]; }), 2);
    else if (D.stats) save('statistics-report', ['Metric', 'Value'], stat);
    else if (D.print) window.print();
  };
})();
