// Shared admin code. Uses only the publishable key from ../config.js; every permission is enforced by RLS in the database.
(function () {
  const C = window.EVASUE_CONFIG;
  const sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });

  async function isAdmin(session) {
    if (!session) return false;
    const { data, error } = await sb.from('admin_users').select('user_id').maybeSingle();
    return !error && !!data;
  }
  async function requireAdmin() {
    const { data: { session } } = await sb.auth.getSession();
    if (!(await isAdmin(session))) {
      if (session) await sb.auth.signOut();
      location.replace('login.html' + (session ? '?denied=1' : ''));
      return null;
    }
    document.body.classList.remove('guard');
    return session;
  }
  function toast(text) {
    let t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = text; t.style.display = 'block'; clearTimeout(t._h); t._h = setTimeout(() => t.style.display = 'none', 3500);
  }
  const NAV = [['index.html', '📊', 'Overview'], ['applicants.html', '👥', 'Applicants'], ['unassigned.html', '⏳', 'Unassigned Students'],
    ['teams.html', '🧩', 'Team Management'], ['reports.html', '📄', 'Reports'], ['settings.html', '⚙️', 'Settings']];
  const BUILT = ['index.html', 'applicants.html', 'unassigned.html', 'teams.html', 'reports.html', 'settings.html'];
  function shell(active) {
    const links = NAV.map(([h, i, l]) => BUILT.includes(h)
      ? `<a href="${h}" class="${h === active ? 'on' : ''}"><span aria-hidden="true">${i}</span>${l}</a>`
      : `<a class="off" aria-disabled="true" title="Coming in a later phase"><span aria-hidden="true">${i}</span>${l}</a>`).join('');
    document.body.insertAdjacentHTML('afterbegin',
      `<nav class="side" id="side"><div class="brand">MWU EvaSUE Fellowship<small>Admin</small></div>${links}<span class="sp"></span>
       <button id="logout"><span aria-hidden="true">🚪</span>Logout</button></nav>`);
    document.getElementById('logout').onclick = async () => { await sb.auth.signOut(); location.replace('login.html'); };
    const top = document.querySelector('.top button');
    if (top) top.onclick = () => document.getElementById('side').classList.toggle('open');
  }
  window.EVA = { sb, requireAdmin, isAdmin, toast, shell };
})();
