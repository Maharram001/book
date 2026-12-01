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

/* ───────── booking form: one step at a time ───────── */
const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const S = { step: 0, max: 0, relation: null, unlocked: false, pw: '', name: '', other: false, acts: new Set(), custom: [], date: '', time: '' };
const ticket = $('#ticket');
const LAST = 4;
const panes = [...document.querySelectorAll('.pane')];
const CHECK = '<svg class="ck" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3L13 5"/></svg>';

const anim = (el, cls) => { if (!el || calm) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
const pop = () => anim(ticket, 'pop');
const shake = el => anim(el, 'shake');
const skipName = () => S.relation === 'romantic' && ROMANTIC.length === 1;
const currentName = () => S.other ? $('#otherName').value.trim() : S.name;
const first = () => (currentName().split(' ')[0] || '');

/* little particles: hearts for romance, sparkles for friends, confetti on send */
const SHAPES = {
  heart: '<svg viewBox="0 0 24 24"><path d="M12 21S2 14.5 2 8.2C2 5 4.5 3 7 3c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 2.5 0 5 2 5 5.2C22 14.5 12 21 12 21z"/></svg>',
  spark: '<svg viewBox="0 0 24 24"><path d="M12 1l2.6 8.4L23 12l-8.4 2.6L12 23l-2.6-8.4L1 12l8.4-2.6z"/></svg>',
  dot: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="9" rx="2"/></svg>'
};
function burst(from, kind, n, spread){
  if (calm || !from) return;
  const r = from.getBoundingClientRect();
  const colors = kind === 'heart' ? ['#ff3b6b', '#ff8fab', '#ffd1dc', '#7d0f36'] : kind === 'spark' ? ['#ffcc33', '#2b3bd6', '#ffe08a'] : ['#ffcc33', '#ff3b6b', '#2b3bd6', '#4ad08a', '#ffffff'];
  for (let i = 0; i < n; i++){
    const p = document.createElement('span');
    p.className = 'pt';
    p.innerHTML = SHAPES[kind];
    p.style.color = colors[i % colors.length];
    const size = 10 + Math.random() * 14;
    p.style.width = p.style.height = size + 'px';
    p.style.left = (r.left + r.width / 2 + (Math.random() - .5) * r.width * .6) + 'px';
    p.style.top = (r.top + r.height / 2) + 'px';
    document.body.appendChild(p);
    const a = Math.random() * Math.PI * 2, d = spread * (.5 + Math.random() * .7);
    const dx = Math.cos(a) * d, dy = Math.sin(a) * d - spread * .6;
    p.animate([
      { transform: 'translate(-50%,-50%) scale(.3) rotate(0deg)', opacity: 1 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1) rotate(${(Math.random() - .5) * 240}deg)`, opacity: 1, offset: .7 },
      { transform: `translate(calc(-50% + ${dx * 1.1}px), calc(-50% + ${dy + 60}px)) scale(.8) rotate(${(Math.random() - .5) * 360}deg)`, opacity: 0 }
    ], { duration: 900 + Math.random() * 700, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => p.remove();
  }
}


/* rebuild a chip row only when its items change; otherwise just flip pressed states (keeps animations per chip) */
function chips(el, list){
  const sig = list.map(x => x[1] + (x[4] ? '*' : '')).join('\u0001');
  if (el.dataset.sig !== sig){
    el.dataset.sig = sig;
    el.innerHTML = list.map(([attr, v, label, on, extra], i) => `<button type="button" class="chip" style="--i:${i}" data-${attr}="${esc(v)}" aria-pressed="${!!on}">${CHECK}${esc(label)}${extra || ''}</button>`).join('');
    return;
  }
  [...el.children].forEach((c, i) => c.setAttribute('aria-pressed', String(!!list[i][3])));
}

/* ── steps ── */
function go(n, dir){
  if (n === 1 && skipName()) n = dir < 0 ? 0 : 2;
  n = Math.max(0, Math.min(LAST, n));
  const back = n < S.step;
  S.step = n; S.max = Math.max(S.max, n);
  panes.forEach(p => {
    const on = +p.dataset.step === n;
    p.hidden = !on;
    if (on){ anim(p, back ? 'in-b' : 'in-f'); clearTimeout(p._t); p._t = setTimeout(() => p.classList.remove('in-f', 'in-b'), 900); }
  });
  $('#formErr').textContent = '';
  render();
  const focusable = panes[n].querySelector('h2');
  if (focusable){ focusable.setAttribute('tabindex', '-1'); focusable.focus({ preventScroll: true }); }
  const top = $('#formcol').getBoundingClientRect().top;
  if (top < 0 || top > innerHeight * .6) $('#formcol').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
}
function check(step){
  if (step === 0 && !(S.relation === 'friend' || S.unlocked)) return S.relation === 'romantic' ? 'Unlock it first.' : 'Pick Friend or Romantic.';
  if (step === 1 && !currentName()) return S.other ? 'Type your name.' : 'Pick your name.';
  if (step === 2 && !S.acts.size) return 'Pick at least one thing.';
  if (step === 3){
    if (!S.date) return 'Pick a date.';
    if (S.date < today()) return 'Pick a date from today on.';
    if (!S.time) return 'Pick a time.';
  }
  return '';
}
function next(){
  const e = check(S.step);
  if (e){ $('#formErr').textContent = e; shake(panes[S.step].querySelector('.next') || panes[S.step]); return; }
  go(S.step + 1, 1);
}
document.querySelectorAll('[data-next]').forEach(b => b.addEventListener('click', next));
document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => go(S.step - 1, -1)));
$('#prog').addEventListener('click', e => {
  const b = e.target.closest('[data-go]'); if (!b) return;
  const n = +b.dataset.go;
  if (n <= S.max) go(n, n < S.step ? -1 : 1);
});

/* ── render ── */
function render(){
  document.body.dataset.mode = S.relation || '';
  document.querySelectorAll('.relbtn').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rel === S.relation)));
  $('#romSub').textContent = S.unlocked ? 'Unlocked' : 'Password needed';
  $('#pw').hidden = !(S.relation === 'romantic' && !S.unlocked);

  // progress
  const items = [...document.querySelectorAll('#prog li')];
  items.forEach((li, i) => {
    li.className = i === S.step ? 'now' : i < S.step || i <= S.max ? 'done' : '';
    if (i === 1 && skipName() && S.max >= 2) li.className = 'done';
    li.querySelector('button').disabled = i > S.max;
    li.querySelector('button').setAttribute('aria-current', i === S.step ? 'step' : 'false');
  });
  $('#barFill').style.width = (S.step / LAST * 100) + '%';

  // names
  const names = S.relation === 'romantic' ? ROMANTIC : [...FRIENDS, 'Other'];
  chips($('#names'), names.map(n => ['name', n, n, n === 'Other' ? S.other : (!S.other && S.name === n)]));
  $('#otherWrap').hidden = !S.other;
  $('#nameNext').hidden = !S.other;

  // plans
  const all = [...ACTS, ...S.custom];
  chips($('#acts'), all.map(a => ['act', a, a, S.acts.has(a), S.custom.includes(a) ? '<span class="x" data-rm="1" aria-label="Remove">×</span>' : '']));
  $('#actCnt').textContent = S.acts.size ? '· ' + S.acts.size : '';
  $('#qPlans').textContent = first() ? `Nice, ${first()}. What do you want to do?` : 'What do you want to do?';
  $('#qSend').textContent = first() ? `Anything else, ${first()}?` : 'Anything else?';

  // when
  chips($('#days'), quickDays().map(([iso, label]) => ['day', iso, label, S.date === iso]));
  chips($('#slots'), SLOTS.map(t => ['slot', t, t, S.time === t]));

  // summary
  const rows = [
    ['Who', currentName() ? `${currentName()} · ${S.relation === 'romantic' ? 'Romantic' : 'Friend'}` : '—', skipName() ? 0 : 1],
    ['Plans', [...S.acts].join(' · ') || '—', 2],
    ['When', S.date ? `${fmtDate(S.date, { weekday: 'long', day: 'numeric', month: 'long' })} at ${S.time || '—'}` : '—', 3]
  ];
  $('#sum').innerHTML = rows.map(([k, v, s]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd><button type="button" class="edit" data-go="${s}">Edit</button></div>`).join('');

  renderTicket();
}
$('#sum').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(+b.dataset.go, -1); });

let lastName = '';
function renderTicket(){
  $('#tKind').textContent = S.relation === 'romantic' ? 'Date pass' : S.relation === 'friend' ? 'Friend pass' : 'Your pass';
  const nm = currentName() || 'You';
  if (nm !== lastName){ $('#tName').textContent = nm; anim($('#tName'), 'flip'); lastName = nm; }
  const acts = [...S.acts];
  $('#tActs').textContent = acts.length ? acts.join(' · ') : 'Pick something to do';
  $('#tDate').textContent = fmtDate(S.date);
  $('#tTime').textContent = S.time || '—';
  $('#tkHint').textContent = ['Your pass fills in as you go.', 'Your name goes here.', 'Now the fun part.', 'Almost there.', 'Looks good. Send it!'][S.step];
}

function quickDays(){
  const out = [], base = new Date(); base.setHours(12, 0, 0, 0);
  const iso = d => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
  const t = new Date(base); t.setDate(t.getDate() + 1); out.push([iso(t), 'Tomorrow']);
  for (const wd of [5, 6, 0]){ // next Fri, Sat, Sun
    const d = new Date(base); let add = (wd - d.getDay() + 7) % 7; if (add <= 1) add += 7;
    d.setDate(d.getDate() + add);
    out.push([iso(d), d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })]);
  }
  return out;
}

/* ── step 0: who ── */
document.querySelector('.rel').addEventListener('click', e => {
  const b = e.target.closest('.relbtn'); if (!b) return;
  const rel = b.dataset.rel;
  if (S.relation !== rel){
    S.relation = rel; S.name = ''; S.other = false; $('#otherName').value = '';
    if (rel === 'romantic' && ROMANTIC.length === 1) S.name = ROMANTIC[0];
    S.max = 0;
    pop();
  }
  burst(b, rel === 'romantic' ? 'heart' : 'spark', 10, 90);
  $('#pwErr').textContent = '';
  render();
  if (rel === 'friend') setTimeout(() => go(1, 1), calm ? 0 : 380);
  else if (S.unlocked) setTimeout(() => go(1, 1), calm ? 0 : 380);
  else setTimeout(() => $('#pwIn').focus(), 50);
});

async function unlock(){
  const pw = $('#pwIn').value;
  if (!pw){ $('#pwErr').textContent = 'Type the password first.'; shake($('#pwIn')); return; }
  const btn = $('#pwBtn'); btn.disabled = true; btn.textContent = 'Checking…';
  try {
    if (await store.checkPassword(pw)){
      S.unlocked = true; S.pw = pw; $('#pwErr').textContent = '';
      $('#lock').classList.add('open');
      burst($('#lock'), 'heart', 16, 120);
      setTimeout(() => { render(); pop(); go(1, 1); }, calm ? 0 : 650);
    } else { $('#pwErr').textContent = "Hmm, that's not it. Try again."; shake($('#pw')); $('#pwIn').select(); }
  } catch { $('#pwErr').textContent = "Couldn't check the password. Try again in a moment."; }
  btn.disabled = false; btn.textContent = 'Unlock';
}
$('#pwBtn').addEventListener('click', unlock);
$('#pwIn').addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); unlock(); } });

/* ── step 1: name ── */
$('#names').addEventListener('click', e => {
  const b = e.target.closest('[data-name]'); if (!b) return;
  const n = b.dataset.name;
  if (n === 'Other' && S.relation === 'friend'){ S.other = true; S.name = ''; render(); $('#otherName').focus(); return; }
  S.other = false; S.name = n; render(); pop();
  burst(document.querySelector(`#names [data-name="${CSS.escape(n)}"]`), 'spark', 6, 60);
  setTimeout(() => go(2, 1), calm ? 0 : 420);
});
$('#otherName').addEventListener('input', renderTicket);
$('#otherName').addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); next(); } });

/* ── step 2: plans ── */
$('#acts').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act;
  if (e.target.closest('[data-rm]')){ S.custom = S.custom.filter(x => x !== a); S.acts.delete(a); }
  else if (S.acts.has(a)) S.acts.delete(a);
  else { S.acts.add(a); burst(b, S.relation === 'romantic' ? 'heart' : 'spark', 5, 50); }
  render(); pop();
});
function addCustom(){
  const inp = $('#custom'); const v = inp.value.trim().replace(/\s+/g, ' ');
  if (!v){ shake(inp); return; }
  const exists = [...ACTS, ...S.custom].find(x => x.toLowerCase() === v.toLowerCase());
  if (exists) S.acts.add(exists); else { S.custom.push(v); S.acts.add(v); }
  inp.value = ''; render(); pop(); inp.focus();
  const chip = document.querySelector(`#acts [data-act="${CSS.escape(exists || v)}"]`);
  anim(chip, 'born');
}
$('#addBtn').addEventListener('click', addCustom);
$('#custom').addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); addCustom(); } });

/* ── step 3: when ── */
$('#date').min = today();
$('#date').addEventListener('input', e => { S.date = e.target.value; render(); });
$('#time').addEventListener('input', e => { S.time = e.target.value; render(); });
$('#days').addEventListener('click', e => {
  const b = e.target.closest('[data-day]'); if (!b) return;
  S.date = b.dataset.day; $('#date').value = S.date; render(); pop();
});
$('#slots').addEventListener('click', e => {
  const b = e.target.closest('[data-slot]'); if (!b) return;
  S.time = b.dataset.slot; $('#time').value = S.time; render(); pop();
});
$('#form').addEventListener('input', () => { $('#formErr').textContent = ''; });

/* ── step 4: send ── */
$('#form').addEventListener('submit', async e => {
  e.preventDefault();
  if (S.step !== LAST){ next(); return; }
  for (let s = 0; s < LAST; s++){ const err = check(s); if (err){ go(s, -1); $('#formErr').textContent = err; return; } }
  const btn = $('#submit'); btn.disabled = true; btn.classList.add('sending'); btn.textContent = 'Sending…';
  try {
    await store.submit({ relation: S.relation, name: currentName(), activities: [...S.acts], date: S.date, time: S.time, note: $('#note').value.trim() }, S.relation === 'romantic' ? S.pw : '');
    $('#form').hidden = true; $('#prog').hidden = true; document.querySelector('.bar').hidden = true;
    $('#thanks').hidden = false; anim($('#thanks'), 'in-f'); $('#thanks').focus({ preventScroll: true });
    ticket.classList.add('sent');
    $('#tkHint').textContent = 'See you soon.';
    burst(ticket, S.relation === 'romantic' ? 'heart' : 'dot', 40, 220);
    setTimeout(() => burst($('#thanks .tick'), S.relation === 'romantic' ? 'heart' : 'spark', 18, 140), 250);
  } catch (err) {
    const m = String(err && err.message || '');
    if (m.includes('wrong_password')){ S.unlocked = false; S.pw = ''; $('#lock').classList.remove('open'); go(0, -1); $('#formErr').textContent = 'The password was rejected. Enter it again.'; }
    else $('#formErr').textContent = m === 'storage' ? "This browser wouldn't save the booking." : "Couldn't send your booking. Check your connection and try again.";
    shake(btn);
  }
  btn.disabled = false; btn.classList.remove('sending'); btn.textContent = 'Send booking';
});

$('#again').addEventListener('click', () => {
  Object.assign(S, { step: 0, max: 0, relation: null, name: '', other: false, acts: new Set(), custom: [], date: '', time: '' });
  ['#otherName', '#custom', '#date', '#time', '#note', '#pwIn'].forEach(s => $(s).value = '');
  ticket.classList.remove('sent');
  $('#thanks').hidden = true; $('#form').hidden = false; $('#prog').hidden = false; document.querySelector('.bar').hidden = false;
  lastName = '';
  go(0, -1);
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
