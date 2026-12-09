(async () => {
  const sess = await EVA.requireAdmin(); if (!sess) return;
  EVA.shell('settings.html');
  const sb = EVA.sb, app = document.getElementById('app'), email = sess.user.email;
  const c = q => sb.from('applications').select('id', { count: 'exact', head: true }).match(q);
  const [tot, asg, arc] = await Promise.all([c({ archived: false }), sb.from('applications').select('id', { count: 'exact', head: true }).eq('archived', false).not('assigned_team', 'is', null), c({ archived: true })]);
  const n = r => r.error ? '?' : r.count;
  app.innerHTML = `<div class="two"><div class="card"><h2 class="s">Administrator account</h2><dl><dt>Email</dt><dd>${email.replace(/</g, '&lt;')}</dd><dt>Last sign-in</dt><dd>${new Date(sess.user.last_sign_in_at || Date.now()).toLocaleString()}</dd></dl></div>
    <div class="card"><h2 class="s">Application statistics</h2><dl><dt>Active</dt><dd>${n(tot)}</dd><dt>Assigned</dt><dd>${n(asg)}</dd><dt>Unassigned</dt><dd>${tot.error || asg.error ? '?' : tot.count - asg.count}</dd><dt>Archived</dt><dd>${n(arc)}</dd></dl></div></div>
    <div class="two"><div class="card"><h2 class="s">Change password</h2><div class="msg" id="msg" role="alert"></div>
    <form id="pf" novalidate><label class="field">Current password<input id="cur" type="password" autocomplete="current-password"></label>
    <label class="field">New password (at least 8 characters)<input id="np" type="password" autocomplete="new-password"></label>
    <label class="field">Confirm new password<input id="np2" type="password" autocomplete="new-password"></label><button class="btn" id="sv">Update password</button></form></div>
    <div class="card"><h2 class="s">System information</h2><dl><dt>Backend</dt><dd>Supabase (${new URL(window.EVASUE_CONFIG.SUPABASE_URL).host.split('.')[0]})</dd><dt>Dashboard</dt><dd>Phase 4 build</dd><dt>Student form</dt><dd>Independent, unchanged</dd></dl></div></div>`;
  const $ = id => document.getElementById(id), msg = $('msg');
  $('pf').onsubmit = async e => {
    e.preventDefault(); msg.textContent = '';
    if (!$('cur').value) return msg.textContent = 'Enter your current password.';
    if ($('np').value.length < 8) return msg.textContent = 'New password must be at least 8 characters.';
    if ($('np').value !== $('np2').value) return msg.textContent = 'The new passwords do not match.';
    $('sv').disabled = true;
    const chk = await sb.auth.signInWithPassword({ email, password: $('cur').value });
    if (chk.error) { msg.textContent = 'Current password is incorrect.'; $('sv').disabled = false; return; }
    const { error } = await sb.auth.updateUser({ password: $('np').value }); $('sv').disabled = false;
    if (error) { msg.textContent = 'Could not update password: ' + error.message; return; }
    $('pf').reset(); EVA.toast('Password updated.');
  };
})();
