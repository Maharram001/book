// Holiday decorations: Christmas lights, New Year's Eve lights + snow + fireworks.
// Mode comes from the visitor's last choice, else config.holidayMode ("auto" picks by date).
{
  const C = window.BOOKING_CONFIG || {};
  const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MODES = ['christmas', 'newyear', 'off'];
  const KEY = 'booking-festive-v1';
  const NAMES = { christmas: 'Christmas lights', newyear: "New Year's Eve", off: 'Decorations off' };
  const ICON = {
    christmas: '<path d="M12 2 6.5 9.5H9L4.5 15.5H8L4 21h16l-4-5.5h3.5L15 9.5h2.5z" /><path d="M12 21v1.5" />',
    newyear: '<path d="M5.8 11.3 2 22l10.7-3.79" /><path d="M4 3h.01" /><path d="M22 8h.01" /><path d="M15 2h.01" /><path d="M22 20h.01" /><path d="m22 2-2.24.75a2.9 2.9 0 0 0-1.96 3.12c.1.86-.57 1.63-1.45 1.63h-.38c-.86 0-1.6.6-1.76 1.44L14 10" /><path d="m22 13-.82-.33c-.86-.34-1.82.2-1.98 1.11c-.11.7-.72 1.22-1.43 1.22H17" /><path d="m11 2 .33.82c.34.86-.2 1.82-1.11 1.98C9.52 4.9 9 5.52 9 6.23V7" /><path d="M11 13c1.93 1.93 2.83 4.17 2 5-.83.83-3.07-.07-5-2-1.93-1.93-2.83-4.17-2-5 .83-.83 3.07.07 5 2Z" />',
    off: '<path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z" />'
  };
  const BULBS = { christmas: ['#ff3b3b', '#2fd06b', '#ffcc33', '#3aa0ff', '#ff7ad9'], newyear: ['#ffd76a', '#ffffff', '#ffb347', '#e9dcff', '#ffe9a8'] };

  const seasonal = () => {
    const d = new Date(), m = d.getMonth(), day = d.getDate();
    if (m === 11 && day <= 26) return 'christmas';
    if ((m === 11 && day >= 27) || (m === 0 && day <= 6)) return 'newyear';
    return 'off';
  };
  const initial = () => {
    let saved = null; try { saved = localStorage.getItem(KEY); } catch {}
    if (MODES.includes(saved)) return saved;
    const c = C.holidayMode || 'auto';
    return c === 'auto' ? seasonal() : (MODES.includes(c) ? c : 'off');
  };

  let mode = initial();
  const btn = document.getElementById('festBtn');
  const lights = document.getElementById('lights');
  const badge = document.getElementById('festBadge');

  /* ── string of lights under the header ── */
  function buildLights(){
    if (mode === 'off'){ lights.innerHTML = ''; return; }
    const W = lights.clientWidth || innerWidth, step = W < 600 ? 40 : 54, sag = 12, n = Math.ceil(W / step) + 1;
    let d = 'M0 1', bulbs = '';
    const cols = BULBS[mode];
    for (let i = 0; i < n; i++){
      const x0 = i * step;
      d += ` Q${x0 + step / 2} ${1 + sag * 2} ${x0 + step} 1`;
      const delay = ((i * 0.37) % 2.4).toFixed(2);
      bulbs += `<i class="bulb" style="left:${x0 + step / 2}px;top:${1 + sag}px;--c:${cols[i % cols.length]};--d:${delay}s;--r:${(i % 2 ? 1 : -1) * 6}deg"></i>`;
    }
    lights.innerHTML = `<svg width="${W}" height="${sag * 2 + 4}" aria-hidden="true"><path d="${d}" /></svg>${bulbs}`;
  }

  /* ── countdown badge in the hero ── */
  function setBadge(){
    const now = new Date(), y = now.getFullYear(), m = now.getMonth(), day = now.getDate();
    const daysTo = t => Math.ceil((t - new Date(y, m, day)) / 864e5);
    let text = '';
    if (mode === 'christmas'){
      if (m === 11 && day >= 24 && day <= 26) text = 'Merry Christmas';
      else { const xmas = new Date(m === 11 && day > 26 ? y + 1 : y, 11, 25); const n = daysTo(xmas); text = `${n} day${n === 1 ? '' : 's'} to Christmas`; }
    } else if (mode === 'newyear'){
      if (m === 0 && day <= 6) text = `Happy ${y}!`;
      else if (m === 11 && day === 31) text = `Tonight we welcome ${y + 1}`;
      else { const n = daysTo(new Date(y + 1, 0, 1)); text = `${n} day${n === 1 ? '' : 's'} to ${y + 1}`; }
    }
    badge.textContent = text; badge.hidden = !text;
  }

  /* ── snow + fireworks on one canvas ── */
  const cv = document.createElement('canvas');
  cv.className = 'snowfx'; cv.setAttribute('aria-hidden', 'true');
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, flakes = [], sparks = [], running = false, nextFw = 0, raf = 0;
  function resize(){
    dpr = Math.min(window.devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(W * H / (mode === 'newyear' ? 9000 : 16000));
    flakes = Array.from({ length: Math.min(n, 220) }, () => newFlake(true));
  }
  function newFlake(anywhere){
    const r = .8 + Math.random() * 2.4;
    return { x: Math.random() * W, y: anywhere ? Math.random() * H : -6, r, v: .35 + r * .28, ph: Math.random() * 6.28, sw: .3 + Math.random() * .7 };
  }
  function firework(){
    const hero = document.querySelector('.hero');
    if (!hero || hero.hidden) return;
    const hr = hero.getBoundingClientRect();
    if (hr.bottom < 120) return;
    const x = W * (.15 + Math.random() * .7), y = Math.max(hr.top + 60, 70) + Math.random() * Math.max(40, hr.height * .35);
    const cols = ['#ffd76a', '#ffffff', '#ff8fab', '#9ad0ff', '#ffb347'];
    const c = cols[Math.floor(Math.random() * cols.length)], n = 46 + Math.floor(Math.random() * 20);
    for (let i = 0; i < n; i++){
      const a = (i / n) * Math.PI * 2, s = 1.6 + Math.random() * 2.2;
      sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, c });
    }
  }
  function frame(t){
    ctx.clearRect(0, 0, W, H);
    for (const f of flakes){
      f.y += f.v; f.x += Math.sin(t / 1300 + f.ph) * f.sw * .5;
      if (f.y > H + 6){ Object.assign(f, newFlake(false)); }
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r + .9, 0, 6.283); ctx.fillStyle = 'rgba(90,110,160,.16)'; ctx.fill();
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fill();
    }
    if (mode === 'newyear'){
      if (t > nextFw){ firework(); nextFw = t + 1400 + Math.random() * 1600; }
      for (const p of sparks){
        p.x += p.vx; p.y += p.vy; p.vy += .035; p.vx *= .985; p.vy *= .985; p.life -= .012;
        ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.c;
        ctx.beginPath(); ctx.arc(p.x, p.y, 1.8, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;
      sparks = sparks.filter(p => p.life > 0);
    }
    raf = requestAnimationFrame(frame);
  }
  function startFx(){
    if (calm || running) return;
    if (!cv.isConnected) document.body.appendChild(cv);
    running = true; resize(); raf = requestAnimationFrame(frame);
  }
  function stopFx(){ running = false; cancelAnimationFrame(raf); sparks = []; if (cv.isConnected) cv.remove(); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancelAnimationFrame(raf); else if (running) raf = requestAnimationFrame(frame); });
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { buildLights(); if (running) resize(); }, 150); });

  /* ── switching ── */
  function apply(){
    document.body.dataset.festive = mode;
    btn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[mode]}</svg>`;
    const next = MODES[(MODES.indexOf(mode) + 1) % MODES.length];
    btn.setAttribute('aria-label', `${NAMES[mode]}. Switch to ${NAMES[next].toLowerCase()}`);
    btn.title = `${NAMES[mode]} (tap to switch)`;
    buildLights(); setBadge();
    if (mode === 'off') stopFx(); else { stopFx(); startFx(); }
  }
  btn.addEventListener('click', () => {
    mode = MODES[(MODES.indexOf(mode) + 1) % MODES.length];
    try { localStorage.setItem(KEY, mode); } catch {}
    apply();
    btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop');
  });
  apply();
}
