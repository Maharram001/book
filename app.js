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
const FRIENDS = C.friends || [], ROMANTIC = C.romantic || [], SLOTS = C.timeSlots || [];
const PCOL = C.personColors || {};
const EXTRA = [['#ff8a3d', '#2a1000'], ['#2f6bff', '#fff'], ['#18a072', '#fff'], ['#8b5cf6', '#fff'], ['#0ea5b7', '#fff'], ['#e5484d', '#fff'], ['#f4b400', '#231a00'], ['#ec4899', '#fff']];
const colorOf = name => {
  if (!name) return null;
  if (PCOL[name]) return PCOL[name];
  let h = 0; for (const ch of name.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return EXTRA[h % EXTRA.length];
};
/* line icons that fit who's booking and what they picked (icons.js) */
const IC = window.ICONS || {};
const EMO_REL = { friend: ['smile', 'party-popper', 'hand-metal', 'laugh', 'star', 'zap'], romantic: ['heart', 'sparkles', 'flower-2', 'wine', 'gem', 'heart-handshake', 'moon-star', 'heart'] };
const EMO_ACT = {
  'Play GTA VI': ['gamepad-2', 'car', 'dollar-sign', 'palmtree'],
  'Watch Chungking Express': ['pineapple', 'tin', 'film', 'plane', 'moon-star', 'music'],
  'Rave party': ['disc-3', 'headphones', 'speaker', 'music', 'zap'],
  'Dinner': ['utensils', 'wine', 'flame'],
  'Breakfast': ['croissant', 'coffee', 'egg-fried'],
  'Coffee & a walk': ['coffee', 'footprints', 'leaf'],
  'Cinema': ['popcorn', 'clapperboard', 'ticket'],
  'Board games': ['dice-5', 'puzzle', 'crown'],
  'Cook together': ['chef-hat', 'cooking-pot', 'soup'],
  'Museum or gallery': ['frame', 'palette', 'landmark'],
  'Gym session': ['dumbbell', 'activity'],
  'Day trip': ['map', 'mountain', 'backpack', 'car']
};
const EMO_WORDS = [[/picnic/, ['sandwich', 'sun', 'leaf']], [/beach|sea|swim/, ['waves', 'sun', 'shell']], [/sunset|sunrise/, ['sunset']], [/pizza/, ['pizza']], [/sushi|fish/, ['fish']], [/burger|sandwich/, ['sandwich']], [/wine/, ['wine']], [/drink|bar|cocktail/, ['martini', 'beer']], [/beer|pub/, ['beer']], [/concert|music|gig|karaoke|sing/, ['mic', 'music', 'guitar']], [/game|play/, ['gamepad-2', 'dice-5']], [/movie|film|watch|series|netflix/, ['popcorn', 'film']], [/walk|hike|park/, ['footprints', 'trees', 'mountain']], [/bike|cycl/, ['bike']], [/run/, ['footprints', 'activity']], [/travel|trip|flight/, ['plane', 'luggage', 'globe']], [/book|read/, ['book-open']], [/photo|camera/, ['camera']], [/dance/, ['music', 'disc-3']], [/tea|coffee/, ['coffee']], [/ice cream|dessert|cake/, ['ice-cream-cone', 'cake']], [/ski|snow/, ['snowflake', 'mountain']], [/study|work|code/, ['laptop']], [/space|launch/, ['rocket']]];
const emojisFor = act => EMO_ACT[act] || (EMO_WORDS.find(([re]) => re.test(act.toLowerCase())) || [0, ['sparkles', 'star']])[1];
// deterministic shuffle, then cycle, so every icon in the set shows up and neighbours differ
const shuffled = pool => { const a = [...new Set(pool)]; let sd = a.length * 9301 + 49297; for (let i = a.length - 1; i > 0; i--){ sd = (sd * 16807) % 2147483647; const j = sd % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pickEmo = (pool, i) => pool[i % pool.length];
const svgIcon = n => IC[n] ? `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>` : '';
const DEFAULT_ACTS = { friend: C.activities || [], romantic: C.romanticActivities || C.activities || [] };
const LS_ACTS = 'booking-demo-acts-v1';
const LS_EV = 'booking-demo-events-v1';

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
  async getActivities(kind, pw){
    if (!LIVE){ try { const o = JSON.parse(localStorage.getItem(LS_ACTS)) || {}; return o[kind] || DEFAULT_ACTS[kind]; } catch { return DEFAULT_ACTS[kind]; } }
    need();
    const { data, error } = await sb.rpc('get_activities', { p_kind: kind, p_password: pw || null });
    if (error) throw error;
    return Array.isArray(data) && data.length ? data : DEFAULT_ACTS[kind];
  },
  async listActivities(){
    if (!LIVE){ return { friend: await store.getActivities('friend'), romantic: await store.getActivities('romantic') }; }
    need();
    const { data, error } = await sb.from('activity_lists').select('kind,items');
    if (error) throw error;
    const o = { ...DEFAULT_ACTS };
    (data || []).forEach(r => { if (Array.isArray(r.items)) o[r.kind] = r.items; });
    return o;
  },
  async saveActivities(kind, items){
    if (!LIVE){ let o = {}; try { o = JSON.parse(localStorage.getItem(LS_ACTS)) || {}; } catch {} o[kind] = items; try { localStorage.setItem(LS_ACTS, JSON.stringify(o)); } catch { throw new Error('storage'); } return; }
    need();
    const { error } = await sb.from('activity_lists').upsert({ kind, items, updated_at: new Date().toISOString() });
    if (error) throw error;
  },
  async track(ev){
    if (!LIVE){
      let a = []; try { a = JSON.parse(localStorage.getItem(LS_EV)) || []; } catch {}
      a.push({ ...ev, at: new Date().toISOString() }); if (a.length > 3000) a = a.slice(-3000);
      try { localStorage.setItem(LS_EV, JSON.stringify(a)); } catch {}
      return;
    }
    if (!sb) return;
    await sb.rpc('track', { p_visit: ev.visit, p_name: ev.name, p_detail: ev.detail, p_device: ev.device, p_ref: ev.ref });
  },
  async listEvents(since){
    if (!LIVE){ let a = []; try { a = JSON.parse(localStorage.getItem(LS_EV)) || []; } catch {} return since ? a.filter(e => e.at >= since) : a; }
    need();
    const out = [];
    for (let from = 0; from < 30000; from += 1000){ // the API returns at most 1000 rows per request
      let q = sb.from('events').select('at,visit,name,detail,device,ref').order('at').range(from, from + 999);
      if (since) q = q.gte('at', since);
      const { data, error } = await q;
      if (error) throw error;
      out.push(...(data || []));
      if (!data || data.length < 1000) break;
    }
    return out;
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

/* ───────── anonymous visit stats ───────── */
const VISIT = newId().replace(/[^\w-]/g, '').slice(0, 36);
const OWNER_KEY = 'booking-owner-device';
const ownerDevice = () => { try { return localStorage.getItem(OWNER_KEY) === '1'; } catch { return false; } };
const tracked = new Set();
function track(name, detail){
  if (ownerDevice() || location.hash === '#dashboard') return;
  const key = name + '|' + (detail || '');
  if (tracked.has(key)) return;
  tracked.add(key);
  const device = matchMedia('(max-width: 900px), (pointer: coarse)').matches ? 'phone' : 'desktop';
  let ref = null;
  try { if (document.referrer){ const u = new URL(document.referrer); if (u.hostname !== location.hostname) ref = u.hostname.replace(/^www\./, ''); } } catch {}
  store.track({ visit: VISIT, name, detail: detail ? String(detail).slice(0, 80) : null, device, ref }).catch(() => {});
}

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
const LISTS = { friend: null, romantic: null };
const S = { step: 0, seen: new Set([0]), relation: null, unlocked: false, pw: '', name: '', other: false, acts: new Set(), custom: [], date: '', time: '' };
const ticket = $('#ticket');
const LAST = 5;
const LABELS = { 1: 'Unlock', 2: 'Name', 3: 'Plans', 4: 'When', 5: 'Send' };
// step order per path: 0 who · 1 password (romantic only) · 2 name · 3 plans · 4 when · 5 send
const flow = () => S.relation === 'romantic' ? [0, 1, 2, 3, 4, 5] : S.relation === 'friend' ? [0, 2, 3, 4, 5] : [0];
const panes = [...document.querySelectorAll('.pane')];
const CHECK = '<svg class="ck" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3L13 5"/></svg>';

const anim = (el, cls) => { if (!el || calm) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
const pop = () => anim(ticket, 'pop');
const shake = el => anim(el, 'shake');
const currentActs = () => (S.relation && (LISTS[S.relation] || DEFAULT_ACTS[S.relation])) || [];
async function loadActs(kind){
  try { LISTS[kind] = await store.getActivities(kind, kind === 'romantic' ? S.pw : ''); }
  catch { LISTS[kind] = LISTS[kind] || DEFAULT_ACTS[kind]; }
  if (S.relation === kind) render();
}
loadActs('friend');
const currentName = () => S.other ? $('#otherName').value.trim() : S.name;
const first = () => (currentName().split(' ')[0] || '');

/* little particles: hearts for romance, sparkles for friends, confetti on send */
const SHAPES = {
  heart: '<svg viewBox="0 0 24 24"><path d="M12 21S2 14.5 2 8.2C2 5 4.5 3 7 3c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 2.5 0 5 2 5 5.2C22 14.5 12 21 12 21z"/></svg>',
  spark: '<svg viewBox="0 0 24 24"><path d="M12 1l2.6 8.4L23 12l-8.4 2.6L12 23l-2.6-8.4L1 12l8.4-2.6z"/></svg>',
  dot: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="9" rx="2"/></svg>'
};
let fx;
const fxLayer = () => { if (!fx){ fx = document.createElement('div'); fx.className = 'fx'; fx.setAttribute('aria-hidden', 'true'); document.body.appendChild(fx); } return fx; };
function burst(from, kind, n, spread, emo){
  if (calm || !from) return;
  const r = from.getBoundingClientRect();
  const gold = document.body.dataset.festive === 'newyear' && kind === 'dot';
  const colors = gold ? ['#ffd76a', '#fff3c4', '#ffb347', '#ffffff', '#e9c46a'] : kind === 'heart' ? ['#ff3b6b', '#ff8fab', '#ffd1dc', '#7d0f36'] : kind === 'spark' ? ['#ffcc33', '#2b3bd6', '#ffe08a'] : ['#ffcc33', '#ff3b6b', '#2b3bd6', '#4ad08a', '#ffffff'];
  for (let i = 0; i < n; i++){
    const p = document.createElement('span');
    p.className = 'pt';
    p.innerHTML = emo ? svgIcon(emo[i % emo.length]) : SHAPES[kind];
    if (emo) p.classList.add('ic');
    p.style.color = colors[i % colors.length];
    const size = 10 + Math.random() * 14;
    p.style.width = p.style.height = size + 'px';
    if (emo){ p.style.width = p.style.height = (size + 8) + 'px'; }
    p.style.left = (r.left + r.width / 2 + (Math.random() - .5) * r.width * .6) + 'px';
    p.style.top = (r.top + r.height / 2) + 'px';
    fxLayer().appendChild(p);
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
function go(n){
  const f = flow();
  if (!f.includes(n)) return;
  const back = f.indexOf(n) < f.indexOf(S.step);
  S.step = n; S.seen.add(n);
  if (n === 4) track('when'); if (n === LAST) track('review');
  panes.forEach(p => {
    const on = +p.dataset.step === n;
    p.hidden = !on;
    if (on){ anim(p, back ? 'in-b' : 'in-f'); clearTimeout(p._t); p._t = setTimeout(() => p.classList.remove('in-f', 'in-b'), 900); }
  });
  $('#formErr').textContent = '';
  render();
  const pane = panes.find(p => +p.dataset.step === n);
  const h = pane && [...pane.querySelectorAll('h2')].find(x => x.offsetParent);
  if (h){ h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  if (n === 1 && !S.unlocked) setTimeout(() => $('#pwIn').focus({ preventScroll: true }), 60);
  bringIntoView();
}
// phones/tablets: the pass sits above the form, so keep it in sight with the question below it
const narrow = matchMedia('(max-width: 900px)');
function bringIntoView(){
  const behavior = calm ? 'auto' : 'smooth';
  if (narrow.matches){
    // pass sits right under the sticky header, question below it
    const gap = document.querySelector('.top').offsetHeight + 10;
    const top = document.querySelector('.tkwrap').getBoundingClientRect().top;
    if (Math.abs(top - gap) > 16) scrollTo({ top: scrollY + top - gap, behavior });
    return;
  }
  const top = $('#formcol').getBoundingClientRect().top;
  if (top < 0 || top > innerHeight * .6) $('#formcol').scrollIntoView({ behavior, block: 'start' });
}
function check(step){
  if (step === 0 && !S.relation) return 'Pick Friend or Romantic.';
  if (step === 1 && !S.unlocked) return 'Unlock it first.';
  if (step === 2 && !currentName()) return S.other ? 'Type your name.' : 'Pick your name.';
  if (step === 3 && !S.acts.size) return 'Pick at least one thing.';
  if (step === 4){
    if (!S.date) return 'Pick a date.';
    if (S.date < today()) return 'Pick a date from today on.';
    if (!S.time) return 'Pick a time.';
  }
  return '';
}
const paneOf = n => panes.find(p => +p.dataset.step === n);
function next(){
  const e = check(S.step);
  if (e){ $('#formErr').textContent = e; shake(paneOf(S.step).querySelector('.next:not([hidden])') || paneOf(S.step)); return; }
  const f = flow(); go(f[f.indexOf(S.step) + 1]);
}
function prev(){ const f = flow(); const i = f.indexOf(S.step); if (i > 0) go(f[i - 1]); }
document.querySelectorAll('[data-next]').forEach(b => b.addEventListener('click', next));
document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', prev));
$('#prog').addEventListener('click', e => {
  const b = e.target.closest('[data-go]'); if (!b) return;
  const n = +b.dataset.go;
  if (S.seen.has(n)) go(n);
});

/* ── render ── */
function render(){
  document.body.dataset.mode = S.relation || '';
  document.querySelectorAll('.relbtn').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rel === S.relation)));
  $('#romSub').textContent = S.unlocked ? 'Unlocked' : 'Password needed';
  $('#pwForm').hidden = S.unlocked; $('#pwDone').hidden = !S.unlocked; $('#pwNext').hidden = !S.unlocked;
  $('#lock').classList.toggle('open', S.unlocked);

  // the full-size pass for the final step and the thank-you screen
  const big = S.step === LAST || !$('#thanks').hidden;
  const tw = document.querySelector('.tkwrap');
  if (tw.classList.contains('big') !== big){ tw.classList.toggle('big', big); if (big) anim(ticket, 'grow'); }
  // progress (only once a path is chosen)
  const f = flow().slice(1);
  $('#progwrap').hidden = S.step === 0 || !f.length || !$('#thanks').hidden;
  const psig = f.join(',') + '|' + S.step + '|' + [...S.seen].join(',');
  if ($('#prog').dataset.sig !== psig){
    $('#prog').dataset.sig = psig;
    $('#prog').style.gridTemplateColumns = `repeat(${f.length},minmax(0,1fr))`;
    $('#prog').innerHTML = f.map(n => `<li class="${n === S.step ? 'now' : S.seen.has(n) ? 'done' : ''}"><button type="button" data-go="${n}"${S.seen.has(n) ? '' : ' disabled'}${n === S.step ? ' aria-current="step"' : ''}><i></i><span>${LABELS[n]}</span></button></li>`).join('');
  }
  const pos = f.indexOf(S.step);
  $('#stepTxt').textContent = pos < 0 ? '' : `Step ${pos + 1} of ${f.length} · ${LABELS[S.step]}`;
  $('#barFill').style.width = (pos < 0 ? 0 : f.length > 1 ? pos / (f.length - 1) * 100 : 100) + '%';

  // names
  const names = S.relation === 'romantic' ? ROMANTIC : [...FRIENDS, 'Other'];
  chips($('#names'), names.map(n => ['name', n, n, n === 'Other' ? S.other : (!S.other && S.name === n), n === 'Other' ? '' : `<i class="dot" style="--c:${colorOf(n)[0]}"></i>`]));
  $('#otherWrap').hidden = !S.other;
  $('#nameNext').hidden = !S.other;

  // plans
  const all = [...currentActs(), ...S.custom];
  chips($('#acts'), all.map(a => ['act', a, a, S.acts.has(a), S.custom.includes(a) ? '<span class="x" data-rm="1" aria-label="Remove">×</span>' : '']));
  $('#actCnt').textContent = S.acts.size ? '· ' + S.acts.size : '';
  $('#qPlans').textContent = first() ? `Nice, ${first()}. What do you want to do?` : 'What do you want to do?';
  $('#qSend').textContent = first() ? `Anything else, ${first()}?` : 'Anything else?';

  // when
  chips($('#days'), quickDays().map(([iso, label]) => ['day', iso, label, S.date === iso]));
  chips($('#slots'), SLOTS.map(t => ['slot', t, t, S.time === t]));

  // summary
  const rows = [
    ['Who', currentName() ? `${currentName()} · ${S.relation === 'romantic' ? 'Romantic' : 'Friend'}` : '—', 2],
    ['Plans', [...S.acts].join(' · ') || '—', 3],
    ['When', S.date ? `${fmtDate(S.date, { weekday: 'long', day: 'numeric', month: 'long' })} at ${S.time || '—'}` : '—', 4]
  ];
  $('#sum').innerHTML = rows.map(([k, v, s]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd><button type="button" class="edit" data-go="${s}">Edit</button></div>`).join('');

  renderTicket();
}
$('#sum').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(+b.dataset.go); });

const scene = $('#tkscene');
let painted = null;
const paintedCol = () => painted ? painted.split(',') : null;
// colour the pass for this person; when it changes, shuffle the deck like a stack of cards
function paint(name){
  const col = !name ? null : S.other ? ['#ffcc33', '#1b1500'] : colorOf(name);
  const order = S.relation === 'romantic' ? ROMANTIC : FRIENDS;
  const i = Math.max(0, order.indexOf(name));
  const next = S.relation === 'romantic' ? [['#7d0f36'], ['#ffb3c6']] : [colorOf(FRIENDS[(i + 1) % FRIENDS.length] || 'a'), colorOf(FRIENDS[(i + 2) % FRIENDS.length] || 'b')];
  scene.style.setProperty('--c1', next[0][0]); scene.style.setProperty('--c2', next[1][0]);
  const before = painted;
  if (col){ scene.style.setProperty('--accent', col[0]); scene.style.setProperty('--on-accent', col[1]); }
  else { scene.style.removeProperty('--accent'); scene.style.removeProperty('--on-accent'); }
  painted = col ? col.join() : null;
  if (before !== painted && before !== null && !calm) shuffle(before.split(','));
}
function shuffle(old){
  const front = ticket.querySelector('.tk-front');
  const ghost = front.cloneNode(true);
  ghost.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'));
  ghost.classList.add('tk-ghost'); ghost.setAttribute('aria-hidden', 'true');
  ghost.style.setProperty('--accent', old[0]); ghost.style.setProperty('--on-accent', old[1]); ghost.style.color = old[1];
  ghost.style.width = ticket.offsetWidth + 'px';
  scene.appendChild(ghost);
  ghost.animate([
    { transform: 'translateX(0) rotateY(0deg) scale(1)', opacity: 1, zIndex: 3 },
    { transform: 'translateX(-58%) rotateY(32deg) scale(.92)', opacity: 1, zIndex: 3, offset: .45 },
    { transform: 'translateX(8%) rotateY(0deg) scale(.86)', opacity: 0, zIndex: 0 }
  ], { duration: 720, easing: 'cubic-bezier(.45,0,.2,1)' }).onfinish = () => ghost.remove();
  ticket.animate([
    { transform: 'translateX(34px) scale(.9) rotateY(-16deg)', opacity: .5 },
    { transform: 'translateX(0) scale(1) rotateY(0deg)', opacity: 1 }
  ], { duration: 640, delay: 140, easing: 'cubic-bezier(.2,.9,.3,1.15)', fill: 'backwards' });
}
const spots = (() => { // fixed scatter positions so emojis don't jump around
  const out = []; let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let r = 0; r < 7; r++) for (let c = 0; c < 8; c++) out.push([(c + .15 + rnd() * .7) / 8 * 100, (r + .15 + rnd() * .7) / 7 * 100, (rnd() - .5) * 50, 13 + rnd() * 10]);
  return out;
})();
let emoKey = '';
function renderEmojis(){
  const pool = [];
  [...S.acts].forEach(a => pool.push(...emojisFor(a)));
  pool.push(...(EMO_REL[S.relation] || ['sparkles', 'star', 'ticket']));
  if (S.relation === 'romantic') pool.push('heart', 'heart');
  const key = pool.join('');
  if (key === emoKey) return;
  emoKey = key;
  const mix = shuffled(pool);
  ticket.querySelector('.pattern').innerHTML = spots.map(([x, y, r, s], i) => `<span style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;--r:${r.toFixed(0)}deg;--s:${s.toFixed(0)}px">${svgIcon(pickEmo(mix, i))}</span>`).join('');
}
let lastName = '', lastActs = { key: null, list: [] };
function renderTicket(){
  $('#tKind').textContent = S.relation === 'romantic' ? 'Date pass' : S.relation === 'friend' ? 'Friend pass' : 'Your pass';
  const nm = currentName() || 'You';
  if (nm !== lastName){ paint(currentName()); $('#tName').textContent = nm; anim($('#tName'), 'flip'); lastName = nm; }
  const acts = [...S.acts], key = acts.join('\u0001');
  if (key !== lastActs.key){
    $('#tActs').innerHTML = acts.length ? acts.map((a, i) => `<li class="${lastActs.list.includes(a) ? '' : 'new'}" style="--i:${i}">${esc(a)}</li>`).join('') : '<li class="ph">Pick something to do</li>';
    lastActs = { key, list: acts };
  }
  $('#tShort').textContent = acts.length ? acts.slice(0, 2).join(' · ') + (acts.length > 2 ? ` +${acts.length - 2}` : '') : 'Pick something to do';
  renderEmojis();
  const note = $('#note').value.trim();
  $('#tNote').textContent = note ? `“${note}”` : '';
  $('#tDate').textContent = fmtDate(S.date);
  $('#tTime').textContent = S.time || '—';
  $('#tkHint').textContent = ['Your pass fills in as you go. Tap it to flip.', 'Shh, it\'s a secret.', 'Your name goes here.', 'Now the fun part.', 'Almost there.', 'Looks good. Send it!'][S.step];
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
    S.acts = new Set(); S.custom = [];
    S.seen = new Set([0]); if (S.unlocked && rel === 'romantic') S.seen.add(1);
    pop();
  }
  burst(b, rel === 'romantic' ? 'heart' : 'spark', 10, 90);
  track('choose', rel);
  $('#pwErr').textContent = '';
  render();
  setTimeout(() => go(rel === 'romantic' && !S.unlocked ? 1 : 2), calm ? 0 : 380);
});

async function unlock(){
  const pw = $('#pwIn').value;
  if (!pw){ $('#pwErr').textContent = 'Type the password first.'; shake($('#pwIn')); return; }
  const btn = $('#pwBtn'); btn.disabled = true; btn.textContent = 'Checking…';
  try {
    if (await store.checkPassword(pw)){
      S.unlocked = true; S.pw = pw; S.seen.add(1); $('#pwErr').textContent = ''; track('unlock');
      loadActs('romantic');
      $('#lock').classList.add('open');
      burst($('#lock'), 'heart', 16, 120);
      setTimeout(() => { pop(); go(2); }, calm ? 0 : 650);
    } else { track('unlock_fail'); $('#pwErr').textContent = "Hmm, that's not it. Try again."; shake($('#pw')); $('#pwIn').select(); }
  } catch { $('#pwErr').textContent = "Couldn't check the password. Try again in a moment."; }
  btn.disabled = false; btn.textContent = 'Unlock';
}
$('#pwBtn').addEventListener('click', unlock);
$('#pwIn').addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); unlock(); } });

/* ── step 1: name ── */
$('#names').addEventListener('click', e => {
  const b = e.target.closest('[data-name]'); if (!b) return;
  const n = b.dataset.name;
  track('name', n);
  if (n === 'Other' && S.relation === 'friend'){ S.other = true; S.name = ''; render(); $('#otherName').focus(); return; }
  S.other = false; S.name = n; render(); pop();
  burst(document.querySelector(`#names [data-name="${CSS.escape(n)}"]`), 'spark', 6, 60);
  setTimeout(() => go(3), calm ? 0 : 420);
});
$('#otherName').addEventListener('input', renderTicket);
$('#otherName').addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); next(); } });

/* ── step 2: plans ── */
$('#acts').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act;
  if (e.target.closest('[data-rm]')){ S.custom = S.custom.filter(x => x !== a); S.acts.delete(a); }
  else if (S.acts.has(a)) S.acts.delete(a);
  else { S.acts.add(a); burst(b, 'spark', 6, 60, emojisFor(a)); track('plan', a); }
  render(); pop();
});
function addCustom(){
  const inp = $('#custom'); const v = inp.value.trim().replace(/\s+/g, ' ');
  if (!v){ shake(inp); return; }
  const exists = [...currentActs(), ...S.custom].find(x => x.toLowerCase() === v.toLowerCase());
  if (exists) S.acts.add(exists); else { S.custom.push(v); S.acts.add(v); }
  track('plan', exists || v);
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
$('#note').addEventListener('input', renderTicket);

/* ── the pass: tilt + glare on desktop, flip anywhere ── */
if (!calm && matchMedia('(hover: hover) and (pointer: fine)').matches){
  ticket.addEventListener('pointermove', e => {
    const r = ticket.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    ticket.classList.add('tilting');
    ticket.style.setProperty('--ry', ((px - .5) * 18).toFixed(2) + 'deg');
    ticket.style.setProperty('--rx', ((.5 - py) * 14).toFixed(2) + 'deg');
    ticket.style.setProperty('--gx', (px * 100).toFixed(1) + '%');
    ticket.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
  });
  ticket.addEventListener('pointerleave', () => {
    ticket.classList.remove('tilting');
    ticket.style.setProperty('--rx', '0deg'); ticket.style.setProperty('--ry', '0deg');
  });
}
ticket.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse') return;
  const r = ticket.getBoundingClientRect();
  ticket.style.setProperty('--gx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
  ticket.style.setProperty('--gy', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
  ticket.classList.add('touching'); clearTimeout(ticket._tt); ticket._tt = setTimeout(() => ticket.classList.remove('touching'), 900);
});
function flipPass(force){
  const f = typeof force === 'boolean' ? force : !ticket.classList.contains('flipped');
  ticket.classList.toggle('flipped', f);
  if (f) track('flip');
  ticket.setAttribute('aria-pressed', String(f));
  ticket.querySelector('.tk-front').setAttribute('aria-hidden', String(f));
  ticket.querySelector('.tk-back').setAttribute('aria-hidden', String(!f));
}
ticket.addEventListener('click', () => flipPass());
ticket.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); flipPass(); } });

/* ── step 4: send ── */
$('#form').addEventListener('submit', async e => {
  e.preventDefault();
  if (S.step !== LAST){ next(); return; }
  for (const st of flow().filter(x => x < LAST)){ const err = check(st); if (err){ go(st); $('#formErr').textContent = err; return; } }
  const btn = $('#submit'); btn.disabled = true; btn.classList.add('sending'); btn.textContent = 'Sending…';
  try {
    await store.submit({ relation: S.relation, name: currentName(), activities: [...S.acts], date: S.date, time: S.time, note: $('#note').value.trim() }, S.relation === 'romantic' ? S.pw : '');
    $('#form').hidden = true; $('#prog').hidden = true; document.querySelector('.bar').hidden = true;
    $('#thanks').hidden = false; render(); anim($('#thanks'), 'in-f'); $('#thanks').focus({ preventScroll: true });
    bringIntoView();
    flipPass(false); ticket.classList.add('sent'); prepSave(); track('sent', S.relation);
    $('#tkHint').textContent = 'See you soon.';
    burst(ticket, S.relation === 'romantic' ? 'heart' : 'dot', 40, 220);
    setTimeout(() => burst($('#thanks .tick'), S.relation === 'romantic' ? 'heart' : 'spark', 18, 140), 250);
  } catch (err) {
    const m = String(err && err.message || '');
    if (m.includes('wrong_password')){ S.unlocked = false; S.pw = ''; $('#lock').classList.remove('open'); S.seen.delete(1); go(1); $('#formErr').textContent = 'The password was rejected. Enter it again.'; }
    else $('#formErr').textContent = m === 'storage' ? "This browser wouldn't save the booking." : "Couldn't send your booking. Check your connection and try again.";
    shake(btn);
  }
  btn.disabled = false; btn.classList.remove('sending'); btn.textContent = 'Send booking';
});

/* ── after sending: calendar + pass image ── */
const pad = n => String(n).padStart(2, '0');
function eventTimes(){
  const [y, m, d] = S.date.split('-').map(Number); const [hh, mm] = S.time.split(':').map(Number);
  const st = new Date(y, m - 1, d, hh, mm), en = new Date(st.getTime() + 2 * 3600e3);
  const f = x => `${x.getFullYear()}${pad(x.getMonth() + 1)}${pad(x.getDate())}T${pad(x.getHours())}${pad(x.getMinutes())}00`;
  return [f(st), f(en)];
}
const evTitle = () => `${[...S.acts].join(' · ')} with ${C.ownerName || 'Maharram'}`;
const evText = () => `Booking request (pending). ${C.ownerName || 'Maharram'} will get back to you within 1-2 business days.` + ($('#note').value.trim() ? `\nNote: ${$('#note').value.trim()}` : '');
function download(blob, name){
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function prepSave(){
  const [st, en] = eventTimes();
  const q = new URLSearchParams({ action: 'TEMPLATE', text: evTitle(), dates: `${st}/${en}`, details: evText() });
  $('#gcal').href = 'https://calendar.google.com/calendar/render?' + q.toString();
}
$('#gcal').addEventListener('click', () => track('save', 'Google Calendar'));
$('#icsBtn').addEventListener('click', () => {
  track('save', 'Apple Calendar');
  const [st, en] = eventTimes();
  const e = v => String(v).replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Maharram//Book//EN', 'BEGIN:VEVENT', `UID:${newId()}@maharram-book`, `DTSTAMP:${now}`,
    `DTSTART:${st}`, `DTEND:${en}`, `SUMMARY:${e(evTitle())}`, `DESCRIPTION:${e(evText())}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  download(new Blob([ics], { type: 'text/calendar' }), 'booking.ics');
});
const iconImage = (n, color) => new Promise(res => {
  if (!IC[n]) return res(null);
  const im = new Image();
  im.onload = () => res(im); im.onerror = () => res(null);
  im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${IC[n]}</svg>`);
});
$('#pngBtn').addEventListener('click', async () => {
  track('save', 'Pass image');
  const rom0 = S.relation === 'romantic', col0 = (paintedCol() || [])[1] || (rom0 ? '#ffffff' : '#1b1500');
  const names = [...new Set([...[...S.acts].flatMap(emojisFor), ...(EMO_REL[S.relation] || [])])];
  const icons = {}; (await Promise.all(names.map(n => iconImage(n, col0)))).forEach((im, i) => { icons[names[i]] = im; });
  const W = 900, H = 1300, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d'), rom = S.relation === 'romantic';
  const pc = paintedCol(); const band = rom ? '#7d0f36' : '#2b3bd6', acc = pc ? pc[0] : (rom ? '#ff3b6b' : '#ffcc33'), ink = pc ? pc[1] : (rom ? '#ffffff' : '#1b1500');
  const head = '"Zodiak", Georgia, serif', body = '"Switzer", system-ui, sans-serif';
  x.fillStyle = band; x.fillRect(0, 0, W, H);
  const rr = (X, Y, w, h, r) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); };
  x.fillStyle = acc; rr(60, 60, W - 120, H - 120, 48); x.fill();
  { const pool = shuffled([...[...S.acts].flatMap(emojisFor), ...(EMO_REL[S.relation] || [])]);
    x.save(); x.globalAlpha = .28;
    spots.forEach(([sx, sy, r, sz], i) => { const im = icons[pickEmo(pool, i)]; if (!im) return; const d = sz * 2.6; x.save(); x.translate(60 + sx / 100 * (W - 120), 60 + sy / 100 * (H - 120)); x.rotate(r * Math.PI / 180); x.drawImage(im, -d / 2, -d / 2, d, d); x.restore(); });
    x.restore(); }
  x.fillStyle = ink; x.font = `600 34px ${body}`; x.fillText(rom ? 'Date pass' : 'Friend pass', 110, 150);
  x.textAlign = 'right'; x.globalAlpha = .75; x.fillText('with ' + (C.ownerName || 'Maharram'), W - 110, 150); x.globalAlpha = 1; x.textAlign = 'left';
  const wrap = (txt, X, Y, maxW, lh, maxLines) => { const words = txt.split(' '); let line = '', n = 0; for (const w of words){ const t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line){ x.fillText(line, X, Y); Y += lh; line = w; if (++n >= maxLines - 1) break; } else line = t; } x.fillText(line, X, Y); return Y; };
  let fs = 130; x.font = `800 ${fs}px ${head}`; while (x.measureText(currentName()).width > W - 220 && fs > 60){ fs -= 6; x.font = `800 ${fs}px ${head}`; }
  x.fillText(currentName(), 110, 330);
  x.font = `600 32px ${body}`; x.strokeStyle = ink; x.lineWidth = 3;
  let px = 110, py = 390;
  for (const a of [...S.acts]){
    const w = x.measureText(a).width + 44;
    if (px + w > W - 110){ px = 110; py += 68; }
    if (py > 600) break;
    rr(px, py, w, 54, 27); x.stroke(); x.fillText(a, px + 22, py + 37); px += w + 12;
  }
  const cut = 760; x.strokeStyle = ink; x.lineWidth = 4; x.setLineDash([16, 14]); x.beginPath(); x.moveTo(90, cut); x.lineTo(W - 90, cut); x.stroke(); x.setLineDash([]);
  x.fillStyle = band; [60, W - 60].forEach(cx => { x.beginPath(); x.arc(cx, cut, 30, 0, Math.PI * 2); x.fill(); });
  { // sticker on the perforation
    const sx = W / 2 + 40, sy = cut, sr = 80, txt = 'Book time · with ' + (C.ownerName || 'Maharram') + ' · ';
    x.save(); x.translate(sx, sy); x.rotate(-0.2);
    x.fillStyle = band; x.beginPath(); x.arc(0, 0, sr, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#fff'; x.font = `600 16px ${body}`;
    const stepA = Math.PI * 2 / txt.length;
    [...txt].forEach((ch, i) => { x.save(); x.rotate(i * stepA); x.fillText(ch, -x.measureText(ch).width / 2, -sr + 24); x.restore(); });
    x.scale(1.5, 1.5); x.translate(-50, -50);
    x.fill(new Path2D(rom ? 'M50 64S35 55 35 45.5C35 41 38.5 38 42 38c3 0 5.5 1.7 8 4.6 2.5-2.9 5-4.6 8-4.6 3.5 0 7 3 7 7.5C65 55 50 64 50 64z' : 'M50 33l4.6 12.4L67 50l-12.4 4.6L50 67l-4.6-12.4L33 50l12.4-4.6z'));
    x.restore(); x.fillStyle = ink;
  }
  x.fillStyle = ink; x.font = `500 30px ${body}`; x.globalAlpha = .75; x.fillText('Date', 110, 840); x.textAlign = 'right'; x.fillText('Time', W - 110, 840); x.textAlign = 'left'; x.globalAlpha = 1;
  x.font = `800 60px ${head}`; x.fillText(fmtDate(S.date), 110, 910); x.textAlign = 'right'; x.fillText(S.time, W - 110, 910); x.textAlign = 'left';
  let seed = [...(currentName() + S.date + S.time)].reduce((a, ch) => a * 31 + ch.charCodeAt(0) >>> 0, 7);
  for (let bx = 110; bx < W - 110;){ seed = seed * 1103515245 + 12345 >>> 0; const w = 3 + seed % 9; x.fillRect(bx, 980, w, 120); bx += w + 4 + (seed >> 8) % 8; }
  x.font = `500 28px ${body}`; x.globalAlpha = .8; x.fillText('Pending · reply within 1–2 business days', 110, 1170); x.globalAlpha = 1;
  cv.toBlob(b => b && download(b, `pass-${currentName().replace(/[^\w-]+/g, '-')}.png`), 'image/png');
});

$('#again').addEventListener('click', () => {
  Object.assign(S, { step: 0, seen: new Set([0]), relation: null, name: '', other: false, acts: new Set(), custom: [], date: '', time: '' });
  ['#otherName', '#custom', '#date', '#time', '#note', '#pwIn'].forEach(s => $(s).value = '');
  ticket.classList.remove('sent'); flipPass(false); painted = null;
  $('#thanks').hidden = true; $('#form').hidden = false; $('#prog').hidden = false; document.querySelector('.bar').hidden = false;
  lastName = '';
  go(0);
});

/* ───────── dashboard ───────── */
const D = { rows: [], f: 'all', type: 'all', q: '', armed: null, armTimer: 0, loaded: false };

async function openDash(){
  const s = await store.session();
  $('#out').hidden = !LIVE || !s;
  $('#login').hidden = !!s; $('#vtabs').hidden = !s;
  if (s){ try { localStorage.setItem(OWNER_KEY, '1'); } catch {} }
  showView(s ? VIEW : null);
  if (s){ load(); loadLists(); if (VIEW === 'stats') loadStats(); } else $('#lEmail').focus();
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
  const pc = colorOf(x.name);
  return `<li class="bk${isPast ? ' past' : ''}" data-id="${id}" style="--pc:${pc ? pc[0] : 'var(--line)'}">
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

/* ───────── dashboard: activity lists ───────── */
const AL = { friend: [], romantic: [] };
const alEl = k => k === 'friend' ? $('#aFriend') : $('#aRomantic');
function renderLists(){
  ['friend', 'romantic'].forEach(k => {
    alEl(k).innerHTML = AL[k].length ? AL[k].map((a, i) => `<li><span>${esc(a)}</span><span class="ops"><button type="button" data-mv="-1" data-i="${i}" aria-label="Move up"${i ? '' : ' disabled'}>↑</button><button type="button" data-mv="1" data-i="${i}" aria-label="Move down"${i < AL[k].length - 1 ? '' : ' disabled'}>↓</button><button type="button" class="rm" data-rmi="${i}" aria-label="Remove">×</button></span></li>`).join('') : '<li class="empty">No activities yet.</li>';
  });
}
async function loadLists(){
  try { Object.assign(AL, await store.listActivities()); renderLists(); }
  catch { $('#amsg').textContent = "Couldn't load the activity lists."; }
}
let saving = Promise.resolve();
function saveList(k){
  $('#amsg').textContent = 'Saving…';
  const items = [...AL[k]];
  saving = saving.then(() => store.saveActivities(k, items)).then(() => { $('#amsg').textContent = 'Saved.'; }).catch(() => { $('#amsg').textContent = "That change didn't save. Refresh and try again."; });
}
document.querySelectorAll('.alist').forEach(box => {
  const k = box.dataset.kind, inp = box.querySelector('input');
  const add = () => {
    const v = inp.value.trim().replace(/\s+/g, ' ');
    if (!v) return;
    if (AL[k].some(x => x.toLowerCase() === v.toLowerCase())){ $('#amsg').textContent = 'That one is already on the list.'; return; }
    AL[k].push(v); inp.value = ''; renderLists(); saveList(k); inp.focus();
  };
  box.querySelector('[data-add]').addEventListener('click', add);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); add(); } });
  box.querySelector('.aitems').addEventListener('click', e => {
    const mv = e.target.closest('[data-mv]'), rm = e.target.closest('[data-rmi]');
    if (mv){ const i = +mv.dataset.i, j = i + +mv.dataset.mv; [AL[k][i], AL[k][j]] = [AL[k][j], AL[k][i]]; renderLists(); saveList(k); }
    if (rm){ AL[k].splice(+rm.dataset.rmi, 1); renderLists(); saveList(k); }
  });
});

/* ───────── vibe together ───────── */
{
  const sec = $('#vibe'), tabs = [...document.querySelectorAll('.moods [role=tab]')];
  const pick = (t, focus) => {
    if (t.getAttribute('aria-selected') === 'true'){ if (focus) t.focus(); return; }
    tabs.forEach(x => { const on = x === t; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; });
    sec.dataset.mood = t.dataset.mood;
    track('mood', t.querySelector('span').textContent);
    const id = t.dataset.pl, label = t.querySelector('span').textContent;
    const f = $('#vframe');
    f.src = `https://open.spotify.com/embed/playlist/${id}?utm_source=generator${t.dataset.theme ? '&theme=' + t.dataset.theme : ''}`;
    f.title = 'Spotify playlist: ' + label;
    $('#vopen').href = 'https://open.spotify.com/playlist/' + id;
    $('#vplayer').setAttribute('aria-labelledby', t.id);
    anim($('#vplayer'), 'swap'); anim(document.querySelector('.vinyl'), 'bump');
    burst(t, t.dataset.mood === 'dark' ? 'dot' : 'spark', 8, 70);
    if (focus) t.focus();
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => pick(t));
    t.addEventListener('keydown', e => {
      const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (k){ e.preventDefault(); pick(tabs[(i + k + tabs.length) % tabs.length], true); }
      if (e.key === 'Home'){ e.preventDefault(); pick(tabs[0], true); }
      if (e.key === 'End'){ e.preventDefault(); pick(tabs[tabs.length - 1], true); }
    });
  });
}

/* ───────── dashboard: stats ───────── */
let VIEW = 'book', RANGE = 7, EV = [];
function showView(v){
  $('#panel').hidden = v !== 'book'; $('#spanel').hidden = v !== 'stats';
  if (!v) return;
  VIEW = v;
  document.querySelector('.dhead h1').textContent = v === 'stats' ? 'Stats' : 'Bookings';
  $('#refresh').hidden = $('#csv').hidden = v === 'stats';
  [['book', '#vt-book'], ['stats', '#vt-stats']].forEach(([k, id]) => { const b = $(id); b.setAttribute('aria-selected', String(k === v)); b.tabIndex = k === v ? 0 : -1; });
}
$('#vtabs').addEventListener('click', e => {
  const b = e.target.closest('[role=tab]'); if (!b) return;
  const v = b.id === 'vt-stats' ? 'stats' : 'book';
  showView(v); if (v === 'stats') loadStats();
});
$('#vtabs').addEventListener('keydown', e => {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  const v = VIEW === 'book' ? 'stats' : 'book'; showView(v); $(v === 'stats' ? '#vt-stats' : '#vt-book').focus(); if (v === 'stats') loadStats();
});
$('#range').addEventListener('click', e => {
  const b = e.target.closest('[data-r]'); if (!b) return;
  RANGE = +b.dataset.r;
  document.querySelectorAll('#range button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  loadStats();
});
$('#sRefresh').addEventListener('click', loadStats);
async function loadStats(){
  $('#smsg').textContent = 'Loading stats…';
  const since = RANGE ? new Date(Date.now() - (RANGE - 1) * 864e5).toISOString().slice(0, 10) + 'T00:00:00' : null;
  try { EV = await store.listEvents(since ? new Date(since).toISOString() : null); $('#smsg').textContent = ''; renderStats(); }
  catch { $('#smsg').textContent = "Couldn't load stats. Check that you're signed in as the owner, then press Refresh."; }
}
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
function visitsWith(name){ const s = new Set(); EV.forEach(e => { if (e.name === name) s.add(e.visit); }); return s; }
function countBy(name, key = 'detail'){
  const m = new Map();
  EV.forEach(e => { if (e.name === name && e[key]){ const k = e[key]; m.set(k, (m.get(k) || new Set()).add(e.visit)); } });
  return [...m].map(([k, v]) => [k, v.size]).sort((a, b) => b[1] - a[1]);
}
function hbars(el, rows, empty){
  const max = Math.max(1, ...rows.map(r => r[1]));
  el.innerHTML = rows.length ? rows.slice(0, 10).map(([k, n]) => `<li><span class="hl">${esc(k)}</span><span class="hb"><i style="width:${Math.max(3, n / max * 100)}%"></i></span><b>${n}</b></li>`).join('') : `<li class="empty">${empty || 'Nothing yet.'}</li>`;
}
function renderStats(){
  const visits = new Set(EV.map(e => e.visit)).size;
  const started = visitsWith('choose').size, sentN = visitsWith('sent').size;
  $('#sTiles').innerHTML = [[visits, 'Visits'], [started, 'Started a booking'], [sentN, 'Sent a booking'], [pct(sentN, visits) + '%', 'Visit → booking']]
    .map(([n, l]) => `<div class="stat"><b>${n}</b><span>${l}</span></div>`).join('');

  // visits per day (by week when the period is long)
  const byDay = new Map();
  EV.forEach(e => { if (e.name === 'visit'){ const d = e.at.slice(0, 10); byDay.set(d, (byDay.get(d) || 0) + 1); } });
  const first = RANGE ? new Date(Date.now() - (RANGE - 1) * 864e5) : (EV.length ? new Date(EV[0].at) : new Date());
  const days = []; for (let d = new Date(first.toISOString().slice(0, 10) + 'T12:00:00'); d <= new Date(); d.setDate(d.getDate() + 1)) days.push(d.toISOString().slice(0, 10));
  let cols = days.map(d => [d, byDay.get(d) || 0, fmtDate(d, { day: 'numeric', month: 'short' })]);
  if (cols.length > 45){ const wk = []; for (let i = 0; i < cols.length; i += 7){ const c = cols.slice(i, i + 7); wk.push([c[0][0], c.reduce((a, x) => a + x[1], 0), 'Wk of ' + c[0][2]]); } cols = wk; }
  const mx = Math.max(1, ...cols.map(c => c[1]));
  $('#sDays').innerHTML = cols.map(([d, n, label], i) => `<div class="dcol" title="${esc(label)}: ${n} visit${n === 1 ? '' : 's'}"><span class="dn">${n || ''}</span><i style="height:${n ? Math.max(4, n / mx * 100) : 0}%"></i><span class="dl">${(cols.length <= 10 || i % Math.ceil(cols.length / 8) === 0) ? esc(label) : ''}</span></div>`).join('');
  $('#sDays').style.setProperty('--n', cols.length);

  // funnel
  const steps = [['Opened the site', visits], ['Chose friend or romantic', started], ['Picked a name', visitsWith('name').size], ['Picked plans', visitsWith('plan').size], ['Picked a date and time', visitsWith('review').size], ['Sent the booking', sentN]];
  $('#sFunnel').innerHTML = steps.map(([l, n], i) => `<li><span class="fl">${l}</span><span class="fb"><i style="width:${visits ? Math.max(n ? 2 : 0, pct(n, visits)) : 0}%"></i></span><b>${n}</b><em>${pct(n, visits)}%${i && steps[i - 1][1] - n > 0 ? ` · ${steps[i - 1][1] - n} dropped off` : ''}</em></li>`).join('');

  hbars($('#sActs'), countBy('plan'), 'No activities picked yet.');
  hbars($('#sRel'), countBy('choose').map(([k, n]) => [k === 'romantic' ? 'Romantic' : 'Friend', n]));
  const tries = visitsWith('unlock_fail').size, ok = visitsWith('unlock').size;
  $('#sPw').textContent = (tries || ok) ? `Password: ${ok} unlocked, ${tries} visit${tries === 1 ? '' : 's'} with a wrong try.` : '';
  hbars($('#sNames'), countBy('name'));
  hbars($('#sMoods'), countBy('mood'), 'No playlists switched yet.');
  const dev = new Map(); EV.forEach(e => { if (e.name === 'visit') dev.set(e.device || 'unknown', (dev.get(e.device || 'unknown') || 0) + 1); });
  hbars($('#sDev'), [...dev].map(([k, n]) => [k === 'phone' ? 'Phone or tablet' : k === 'desktop' ? 'Desktop' : 'Unknown', n]).sort((a, b) => b[1] - a[1]));
  const refs = new Map(); EV.forEach(e => { if (e.name === 'visit'){ const k = e.ref || 'Direct or app'; refs.set(k, (refs.get(k) || 0) + 1); } });
  hbars($('#sRef'), [...refs].sort((a, b) => b[1] - a[1]));
  hbars($('#sOther'), [['Read About me', visitsWith('about').size], ['Flipped the pass', visitsWith('flip').size], ...countBy('save').map(([k, n]) => ['Saved: ' + k, n])].filter(r => r[1]), 'Nothing else yet.');
}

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
if (location.hash !== '#dashboard') track('visit');
if ('IntersectionObserver' in window){
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)){ track('about'); io.disconnect(); } }, { threshold: .25 });
  io.observe($('#about'));
}
}
