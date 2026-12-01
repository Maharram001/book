{
const C = window.BOOKING_CONFIG || {};
// LIVE = Supabase keys are filled in. If the Supabase script fails to load, calls fail loudly
// instead of quietly saving bookings into one visitor's browser.
const LIVE = !!(C.supabaseUrl && C.supabaseAnonKey);
const sb = LIVE && window.supabase && window.supabase.createClient ? window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey) : null;
const need = () => { if (!sb) throw new Error('offline'); };
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LS = 'booking-demo-v1';
const FRIENDS = C.friends || [], ROMANTIC = C.romantic || [], ACTS = C.activities || [], SLOTS = C.timeSlots || [];

/* ───────── data layer: Supabase when configured, this browser otherwise ───────── */
const local = {
  read(){ try { return JSON.parse(localStorage.getItem(LS)) || []; } catch { return []; } },
  write(a){ try { localStorage.setItem(LS, JSON.stringify(a)); return true; } catch { return false; } }
};
const newId = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2);
const store = {
  async checkPassword(pw){
    if (!LIVE) return pw === C.demoPassword;
    need();
    const { data, error } = await sb.rpc('check_romantic_password', { p_password: pw });
    if (error) throw error;
    return data === true;
  },
  async submit(b, pw){
    if (!LIVE){
      const all = local.read();
      all.push({ ...b, id: newId(), created_at: new Date().toISOString(), status: 'pending' });
      if (!local.write(all)) throw new Error('storage');
      return;
    }
    need();
    const { error } = await sb.rpc('submit_booking', {
      p_relation: b.relation, p_name: b.name, p_activities: b.activities,
      p_date: b.date, p_time: b.time, p_note: b.note || null, p_password: pw || null
    });
    if (error) throw error;
  },
  async list(){
    if (!LIVE) return local.read();
    need();
    const { data, error } = await sb.from('bookings').select('*').order('date').order('time');
    if (error) throw error;
    return data || [];
  },
  async setStatus(id, status){
    if (!LIVE){ const a = local.read(); const x = a.find(r => r.id === id); if (x) x.status = status; local.write(a); return; }
    need(); const { error } = await sb.from('bookings').update({ status }).eq('id', id);
    if (error) throw error;
  },
  async remove(id){
    if (!LIVE){ local.write(local.read().filter(r => r.id !== id)); return; }
    need(); const { error } = await sb.from('bookings').delete().eq('id', id);
    if (error) throw error;
  },
  async session(){
    if (!LIVE) return { demo: true };
    if (!sb) return null;
    const { data } = await sb.auth.getSession();
    return data.session;
  },
  async signIn(email, password){ need(); const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw error; },
  async signOut(){ if (sb) await sb.auth.signOut(); }
};

if (!LIVE){ $('#demo').hidden = false; $('#demoPw').textContent = C.demoPassword || ''; }

/* ───────── helpers ───────── */
const today = () => { const t = new Date(); t.setMinutes(t.getMinutes() - t.getTimezoneOffset()); return t.toISOString().slice(0, 10); };
const fmtDate = (d, o) => { if (!d) return '—'; const x = new Date(d + 'T00:00'); return isNaN(x) ? d : x.toLocaleDateString(undefined, o || { weekday: 'short', day: 'numeric', month: 'short' }); };
const hhmm = t => (t || '').slice(0, 5);
const ago = iso => {
  const s = (Date.now() - new Date(iso)) / 1000;
  if (!isFinite(s)) return '';
  if (s < 3600) return Math.max(1, Math.round(s / 60)) + ' min ago';
  if (s < 86400) return Math.round(s / 3600) + ' h ago';
  return Math.round(s / 86400) + ' d ago';
};

/* ───────── booking form ───────── */
const S = { relation: null, unlocked: false, pw: '', name: '', other: false, acts: new Set(), custom: [], date: '', time: '' };
const ticket = $('#ticket');
const pop = () => { ticket.classList.remove('pop'); void ticket.offsetWidth; ticket.classList.add('pop'); };

function render(){
  document.body.dataset.mode = S.relation || '';
  document.querySelectorAll('.relbtn').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rel === S.relation)));
  $('#pw').hidden = !(S.relation === 'romantic' && !S.unlocked);
  $('[data-rel=romantic] span').textContent = S.unlocked ? 'Unlocked' : 'Password needed';
  $('#rest').hidden = !(S.relation === 'friend' || (S.relation === 'romantic' && S.unlocked));

  const names = S.relation === 'romantic' ? ROMANTIC : [...FRIENDS, 'Other'];
  $('#names').innerHTML = names.map(n => {
    const on = n === 'Other' ? S.other : (!S.other && S.name === n);
    return `<button type="button" class="chip" data-name="${esc(n)}" aria-pressed="${on}">${esc(n)}</button>`;
  }).join('');
  $('#otherName').hidden = !S.other;

  const all = [...ACTS, ...S.custom];
  $('#acts').innerHTML = all.map(a => {
    const mine = S.custom.includes(a);
    return `<button type="button" class="chip" data-act="${esc(a)}" aria-pressed="${S.acts.has(a)}">${esc(a)}${mine ? '<span class="x" data-rm="1" aria-label="Remove">×</span>' : ''}</button>`;
  }).join('');

  $('#slots').innerHTML = SLOTS.map(t => `<button type="button" class="chip" data-slot="${esc(t)}" aria-pressed="${S.time === t}">${esc(t)}</button>`).join('');
  renderTicket();
}

function currentName(){ return S.other ? $('#otherName').value.trim() : S.name; }

function renderTicket(){
  $('#tKind').textContent = S.relation === 'romantic' ? 'Date pass' : S.relation === 'friend' ? 'Friend pass' : 'Your pass';
  $('#tName').textContent = currentName() || 'You';
  const acts = [...S.acts];
  $('#tActs').textContent = acts.length ? acts.join(' · ') : 'Pick something to do';
  $('#tDate').textContent = fmtDate(S.date);
  $('#tTime').textContent = S.time || '—';
}

document.querySelector('.rel').addEventListener('click', e => {
  const b = e.target.closest('.relbtn'); if (!b) return;
  if (S.relation === b.dataset.rel) return;
  S.relation = b.dataset.rel;
  S.name = ''; S.other = false; $('#otherName').value = '';
  if (S.relation === 'romantic' && ROMANTIC.length === 1) S.name = ROMANTIC[0];
  $('#pwErr').textContent = ''; $('#formErr').textContent = '';
  render(); pop();
  if (S.relation === 'romantic' && !S.unlocked) $('#pwIn').focus();
});

async function unlock(){
  const pw = $('#pwIn').value;
  if (!pw){ $('#pwErr').textContent = 'Enter the password.'; return; }
  const btn = $('#pwBtn'); btn.disabled = true; btn.textContent = 'Checking…';
  try {
    if (await store.checkPassword(pw)){ S.unlocked = true; S.pw = pw; $('#pwErr').textContent = ''; render(); pop(); }
    else $('#pwErr').textContent = "That's not it. Try again.";
  } catch { $('#pwErr').textContent = "Couldn't check the password. Try again in a moment."; }
  btn.disabled = false; btn.textContent = 'Unlock';
}
$('#pwBtn').addEventListener('click', unlock);
$('#pwIn').addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); unlock(); } });

$('#names').addEventListener('click', e => {
  const b = e.target.closest('[data-name]'); if (!b) return;
  const n = b.dataset.name;
  if (n === 'Other' && S.relation === 'friend'){ S.other = true; S.name = ''; render(); $('#otherName').focus(); }
  else { S.other = false; S.name = n; render(); }
});
$('#otherName').addEventListener('input', renderTicket);

$('#acts').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act;
  if (e.target.closest('[data-rm]')){ S.custom = S.custom.filter(x => x !== a); S.acts.delete(a); }
  else if (S.acts.has(a)) S.acts.delete(a); else S.acts.add(a);
  render();
});
function addCustom(){
  const inp = $('#custom'); const v = inp.value.trim().replace(/\s+/g, ' ');
  if (!v) return;
  const exists = [...ACTS, ...S.custom].find(x => x.toLowerCase() === v.toLowerCase());
  if (exists) S.acts.add(exists); else { S.custom.push(v); S.acts.add(v); }
  inp.value = ''; render(); inp.focus();
}
$('#addBtn').addEventListener('click', addCustom);
$('#custom').addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); addCustom(); } });

$('#date').min = today();
$('#form').addEventListener('input', () => { $('#formErr').textContent = ''; });
$('#date').addEventListener('input', e => { S.date = e.target.value; renderTicket(); });
$('#time').addEventListener('input', e => { S.time = e.target.value; render(); });
$('#slots').addEventListener('click', e => {
  const b = e.target.closest('[data-slot]'); if (!b) return;
  S.time = b.dataset.slot; $('#time').value = S.time; render();
});

$('#form').addEventListener('submit', async e => {
  e.preventDefault();
  const name = currentName();
  const errs = [];
  if (!name) errs.push(S.other ? 'type your name' : 'pick your name');
  if (!S.acts.size) errs.push('choose at least one thing to do');
  if (!S.date) errs.push('pick a date');
  else if (S.date < today()) errs.push('pick a date from today on');
  if (!S.time) errs.push('pick a time');
  if (errs.length){ $('#formErr').textContent = 'Almost there: ' + errs.join(', ') + '.'; return; }
  $('#formErr').textContent = '';
  const btn = $('#submit'); btn.disabled = true; btn.textContent = 'Sending…';
  try {
    await store.submit({ relation: S.relation, name, activities: [...S.acts], date: S.date, time: S.time, note: $('#note').value.trim() }, S.relation === 'romantic' ? S.pw : '');
    $('#form').hidden = true; $('#thanks').hidden = false; $('#thanks').focus();
    $('#thanks').scrollIntoView({ block: 'center' });
  } catch (err) {
    const m = String(err && err.message || '');
    $('#formErr').textContent = m.includes('wrong_password') ? 'The romantic password was rejected. Choose Romantic again and re-enter it.'
      : m === 'storage' ? "This browser wouldn't save the booking." : "Couldn't send your booking. Check your connection and try again.";
    if (m.includes('wrong_password')){ S.unlocked = false; S.pw = ''; render(); }
  }
  btn.disabled = false; btn.textContent = 'Submit booking';
});

$('#again').addEventListener('click', () => {
  Object.assign(S, { relation: null, name: '', other: false, acts: new Set(), custom: [], date: '', time: '' });
  ['#otherName', '#custom', '#date', '#time', '#note', '#pwIn'].forEach(s => $(s).value = '');
  $('#thanks').hidden = true; $('#form').hidden = false; render();
  $('#book').scrollIntoView();
});

/* ───────── dashboard ───────── */
const D = { rows: [], f: 'all', type: 'all', q: '', armed: null, armTimer: 0, loaded: false };

async function openDash(){
  const s = await store.session();
  $('#out').hidden = !LIVE || !s;
  $('#login').hidden = !!s; $('#panel').hidden = !s;
  if (s) load(); else $('#lEmail').focus();
}
async function load(){
  $('#dmsg').textContent = D.loaded ? '' : 'Loading bookings…';
  try { D.rows = await store.list(); D.loaded = true; $('#dmsg').textContent = ''; renderDash(); }
  catch { $('#dmsg').textContent = "Couldn't load bookings. Check that you're signed in as the owner, then press Refresh."; }
}
function renderDash(){
  const t = today();
  const r = D.rows;
  const stats = [
    [r.length, 'Total bookings'],
    [r.filter(x => x.status === 'pending').length, 'Waiting for you'],
    [r.filter(x => x.date >= t && x.status === 'accepted').length, 'Upcoming, accepted'],
    [r.filter(x => x.relation === 'romantic').length, 'Romantic']
  ];
  $('#stats').innerHTML = stats.map(([n, l]) => `<div class="stat"><b>${n}</b><span>${l}</span></div>`).join('');

  const q = D.q.toLowerCase();
  const rows = r.filter(x => (D.f === 'all' || x.status === D.f) && (D.type === 'all' || x.relation === D.type) &&
    (!q || (x.name + ' ' + (x.activities || []).join(' ') + ' ' + (x.note || '')).toLowerCase().includes(q)));
  const key = x => (x.date || '') + ' ' + hhmm(x.time);
  const up = rows.filter(x => x.date >= t).sort((a, b) => key(a).localeCompare(key(b)));
  const past = rows.filter(x => x.date < t).sort((a, b) => key(b).localeCompare(key(a)));
  $('#up').innerHTML = up.length ? up.map(x => row(x, false)).join('') : `<li class="empty">${r.length ? 'Nothing matches these filters.' : 'No bookings yet. Share the site and they will show up here.'}</li>`;
  $('#past').innerHTML = past.length ? past.map(x => row(x, true)).join('') : '<li class="empty">No past bookings.</li>';
}
function row(x, isPast){
  const id = esc(x.id), st = ['pending', 'accepted', 'declined'].includes(x.status) ? x.status : 'pending';
  const rel = x.relation === 'romantic' ? 'romantic' : 'friend';
  const btns = [
    st !== 'accepted' ? `<button type="button" class="yes" data-s="accepted">Accept</button>` : '',
    st !== 'declined' ? `<button type="button" class="no" data-s="declined">Decline</button>` : '',
    st !== 'pending' ? `<button type="button" data-s="pending">Mark pending</button>` : '',
    `<button type="button" class="del${D.armed === x.id ? ' armed' : ''}" data-del="1">${D.armed === x.id ? 'Confirm delete' : 'Delete'}</button>`
  ].join('');
  return `<li class="bk${isPast ? ' past' : ''}" data-id="${id}">
    <div class="date"><b>${esc(fmtDate(x.date, { day: 'numeric' }))}</b><span>${esc(fmtDate(x.date, { weekday: 'short' }) + ' · ' + fmtDate(x.date, { month: 'short', year: 'numeric' }))}</span><em>${esc(hhmm(x.time))}</em></div>
    <div><h3>${esc(x.name)} <span class="tag ${rel}">${rel === 'romantic' ? 'Romantic' : 'Friend'}</span><span class="tag ${st}">${st[0].toUpperCase() + st.slice(1)}</span></h3>
      <p>${esc((x.activities || []).join(' · '))}</p>
      ${x.note ? `<p class="note">“${esc(x.note)}”</p>` : ''}
      <p class="meta">Requested ${esc(ago(x.created_at))}</p></div>
    <div class="acts2">${btns}</div></li>`;
}
['#up', '#past'].forEach(sel => $(sel).addEventListener('click', async e => {
  const li = e.target.closest('.bk'); if (!li) return;
  const id = li.dataset.id;
  const s = e.target.closest('[data-s]'); const del = e.target.closest('[data-del]');
  try {
    if (s){ await store.setStatus(id, s.dataset.s); const x = D.rows.find(r => r.id === id); if (x) x.status = s.dataset.s; renderDash(); }
    else if (del){
      if (D.armed !== id){ D.armed = id; clearTimeout(D.armTimer); D.armTimer = setTimeout(() => { D.armed = null; renderDash(); }, 4000); renderDash(); return; }
      D.armed = null; await store.remove(id); D.rows = D.rows.filter(r => r.id !== id); renderDash();
    }
  } catch { $('#dmsg').textContent = "That change didn't save. Press Refresh and try again."; }
}));
$('#seg').addEventListener('click', e => {
  const b = e.target.closest('[data-f]'); if (!b) return;
  D.f = b.dataset.f;
  document.querySelectorAll('#seg button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  renderDash();
});
$('#fType').addEventListener('change', e => { D.type = e.target.value; renderDash(); });
$('#fq').addEventListener('input', e => { D.q = e.target.value.trim(); renderDash(); });
$('#refresh').addEventListener('click', load);
$('#out').addEventListener('click', async () => { await store.signOut(); D.rows = []; D.loaded = false; openDash(); });
$('#csv').addEventListener('click', () => {
  const cols = ['date', 'time', 'name', 'relation', 'activities', 'note', 'status', 'created_at'];
  const cell = v => '"' + String(Array.isArray(v) ? v.join('; ') : (v ?? '')).replace(/"/g, '""') + '"';
  const csv = [cols.join(','), ...D.rows.map(r => cols.map(c => cell(c === 'time' ? hhmm(r[c]) : r[c])).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = 'bookings-' + today() + '.csv';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$('#login').addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('#lBtn'); btn.disabled = true; $('#lErr').textContent = '';
  try { await store.signIn($('#lEmail').value.trim(), $('#lPw').value); $('#lPw').value = ''; await openDash(); }
  catch { $('#lErr').textContent = 'Wrong email or password.'; }
  btn.disabled = false;
});
window.addEventListener('focus', () => { if (location.hash === '#dashboard' && !$('#panel').hidden) load(); });

/* ───────── routing ───────── */
function route(){
  const dash = location.hash === '#dashboard';
  $('#main').hidden = dash; $('#dash').hidden = !dash;
  document.title = dash ? 'Bookings · Dashboard' : 'Book time with ' + (C.ownerName || 'me');
  if (dash){ window.scrollTo(0, 0); openDash(); }
  else if (location.hash){ const el = document.getElementById(location.hash.slice(1)); if (el) el.scrollIntoView(); }
}
window.addEventListener('hashchange', route);
render();
route();
}
