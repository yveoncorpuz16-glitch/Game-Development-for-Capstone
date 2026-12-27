/* LAB BREACH client: networking, rendering, input, HUD, meetings. */
(function () {
  'use strict';
  const M = window.GAMEMAP, TD = window.TASKDEFS, CONTENT = window.CONTENT, MG = window.MINIGAMES;
  const $ = id => document.getElementById(id);
  const canvas = $('game'), ctx = canvas.getContext('2d');
  const fog = document.createElement('canvas'), fctx = fog.getContext('2d');
  let dpr = 1, W = 0, H = 0;

  const S = {
    ws: null, you: null, code: null, hostId: null, phase: 'title', role: 'crew', players: new Map(), tasks: [], insiders: [],
    vulns: new Set(), integ: 100, done: 0, total: 0, sab: null, me: { plantCd: 0, sabCd: 0, emerg: 1, spoof: 2, armed: false, alive: true },
    cfg: { speed: 150, range: 64 }, x: 0, y: 0, f: 1, keys: {}, joy: null, modalOpen: false, closeModal: null, meeting: null, autoStart: false,
    moving: false, lastSent: 0, lastSentX: 0, lastSentY: 0, wasAlive: true,
  };

  // ---------- utils ----------
  const rand = a => a[Math.floor(Math.random() * a.length)];
  const rr = (x, y, w, h, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };
  function show(id) { $(id).classList.remove('hidden'); }
  function hide(id) { $(id).classList.add('hidden'); }
  let toastT = 0;
  function toast(msg, ms) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms || 2600); }
  const stName = id => M.STATION_BY_ID[id].name;
  const roomName = id => M.ROOM_BY_ID[id].name;
  const pname = id => { const p = S.players.get(id); return p ? p.name : '?'; };
  const pcolor = id => { const p = S.players.get(id); return p ? p.color : '#888'; };

  // ---------- audio ----------
  let ac;
  function beep(f, d, type, v, delay) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain(); o.type = type || 'sine'; o.frequency.value = f; o.connect(g); g.connect(ac.destination);
      const t = ac.currentTime + (delay || 0), vol = v || 0.05; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (d || 0.12)); o.start(t); o.stop(t + (d || 0.12) + 0.03);
    } catch (e) { /* audio is optional */ }
  }
  const sfx = {
    ok() { beep(660, .1); beep(880, .14, 'sine', .05, .1); },
    bad() { beep(180, .18, 'square', .04); },
    alert() { for (let i = 0; i < 4; i++) { beep(720, .18, 'sawtooth', .05, i * .4); beep(520, .18, 'sawtooth', .05, i * .4 + .2); } },
    meet() { beep(440, .15, 'triangle', .07); beep(330, .3, 'triangle', .07, .18); },
    vote() { beep(520, .08, 'square', .04); },
    win() { [523, 659, 784, 1047].forEach((f, i) => beep(f, .2, 'triangle', .06, i * .13)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => beep(f, .25, 'sawtooth', .05, i * .18)); },
  };

  // ---------- networking ----------
  function connect(cb) {
    $('titleErr').textContent = '';
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(proto + '://' + location.host);
    S.ws = ws;
    ws.onopen = cb;
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } try { onMsg(m); } catch (err) { console.error(err); } };
    ws.onerror = () => { if (S.phase === 'title') $('titleErr').textContent = 'Could not reach the game server.'; };
    ws.onclose = () => { if (S.phase !== 'title') { toast('Disconnected from the server. Reloading…', 4000); setTimeout(() => location.reload(), 2500); } };
  }
  function send(o) { if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify(o)); }
  const getName = () => { const n = $('nameInput').value.trim() || 'Player'; try { localStorage.setItem('lb_name', n); } catch (e) { /* ignore */ } return n; };

  $('btnCreate').onclick = () => connect(() => send({ t: 'create', name: getName() }));
  $('btnSolo').onclick = () => { S.autoStart = true; connect(() => send({ t: 'create', name: getName() })); };
  $('btnJoin').onclick = () => {
    const code = $('codeInput').value.trim().toUpperCase();
    if (code.length !== 4) { $('titleErr').textContent = 'Enter the 4-letter room code.'; return; }
    connect(() => send({ t: 'join', name: getName(), code }));
  };
  $('codeInput').addEventListener('keydown', e => { if (e.key === 'Enter') $('btnJoin').click(); });
  $('nameInput').addEventListener('keydown', e => { if (e.key === 'Enter') $('btnCreate').click(); });
  try { $('nameInput').value = localStorage.getItem('lb_name') || ''; } catch (e) { /* ignore */ }
  const qp = new URLSearchParams(location.search).get('code'); if (qp) $('codeInput').value = qp.slice(0, 4).toUpperCase();

  $('btnAddBot').onclick = () => send({ t: 'addBot' });
  $('btnRemBot').onclick = () => send({ t: 'removeBot' });
  $('btnStart').onclick = () => send({ t: 'start' });
  const sendSettings = () => send({ t: 'settings', impostors: $('setImp').value, tasks: $('setTasks').value });
  $('setImp').onchange = sendSettings; $('setTasks').onchange = sendSettings;
  $('btnCopy').onclick = () => {
    const url = location.origin + '/?code=' + S.code;
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => toast('Invite link copied!'), () => toast(url, 6000));
  };

  // ---------- message handling ----------
  function onMsg(m) {
    switch (m.t) {
      case 'joined': S.you = m.you; S.code = m.code; return;
      case 'err':
        if (S.phase === 'title') { $('titleErr').textContent = m.msg; if (S.ws) S.ws.close(); } else $('lobbyErr').textContent = m.msg;
        return;
      case 'lobby': return onLobby(m);
      case 'start': return onStart(m);
      case 'state': return onState(m);
      case 'pos': S.x = m.x; S.y = m.y; return;
      case 'taskOk': { const t = S.tasks.find(t => t.id === m.id); if (t) { t.done = true; toast('Task complete: ' + t.name); sfx.ok(); renderTasks(); } return; }
      case 'planted': toast('Vulnerability planted. Slip away before someone sees it!'); return;
      case 'patched': toast('Patched! The vulnerability is closed.'); sfx.ok(); return;
      case 'alert': { const d = TD.SABOTAGES[m.kind]; toast('SABOTAGE: ' + d.name, 3500); sfx.alert(); return; }
      case 'alertClear': toast('Sabotage fixed by ' + m.by + '!'); sfx.ok(); return;
      case 'meeting': return onMeeting(m);
      case 'stage': return onStage(m);
      case 'chat': return addChat(m.from, m.text);
      case 'voted': return markVoted(m.who);
      case 'result': return onResult(m);
      case 'resume': return onResume();
      case 'end': return onEnd(m);
      default: return;
    }
  }

  // ---------- lobby ----------
  function onLobby(m) {
    S.hostId = m.hostId; S.code = S.code || m.code;
    if (S.phase === 'title' || S.phase === 'ended') {
      S.phase = 'lobby'; hide('title'); hide('end'); hide('hud'); hide('meeting'); hide('roleReveal'); show('lobby'); document.body.classList.remove('sabotage');
    }
    $('roomCode').textContent = m.code;
    const box = $('lobbyPlayers'); box.innerHTML = '';
    m.players.forEach(p => {
      const d = document.createElement('div'); d.className = 'lp';
      const dot = document.createElement('span'); dot.className = 'dot'; dot.style.background = p.color;
      const nm = document.createElement('span'); nm.textContent = p.name;
      d.appendChild(dot); d.appendChild(nm);
      const tag = (p.id === m.hostId) ? 'HOST' : (p.bot ? 'BOT' : (p.id === S.you ? 'YOU' : ''));
      if (tag) { const t = document.createElement('span'); t.className = 'tag'; t.textContent = tag; d.appendChild(t); }
      box.appendChild(d);
    });
    const host = m.hostId === S.you;
    $('hostControls').classList.toggle('hidden', !host);
    $('waitHost').classList.toggle('hidden', host);
    $('setImp').value = m.settings.impostors; $('setTasks').value = m.settings.tasks;
    $('btnStart').disabled = m.players.length < m.minPlayers;
    $('btnStart').textContent = m.players.length < m.minPlayers ? `Need ${m.minPlayers - m.players.length} more player(s) or bots` : 'Start Game';
    $('btnAddBot').disabled = m.players.length >= m.maxPlayers;
    $('lobbyErr').textContent = '';
    if (S.autoStart && host) {
      const bots = m.players.filter(p => p.bot).length;
      if (bots < 5) send({ t: 'addBot' });
      else { S.autoStart = false; send({ t: 'start' }); }
    }
  }

  // ---------- game start ----------
  function onStart(m) {
    S.phase = 'playing'; S.role = m.role; S.tasks = m.tasks.map(t => Object.assign({}, t)); S.insiders = m.insiders; S.cfg = m.cfg;
    S.players = new Map(m.players.map(p => [p.id, Object.assign({}, p, { x: m.x, y: m.y, tx: m.x, ty: m.y, rx: m.x, ry: m.y, f: 1, alive: true, moving: false, seen: false })]));
    S.x = m.x; S.y = m.y; S.total = m.total; S.done = 0; S.vulns = new Set(); S.sab = null; S.integ = 100; S.wasAlive = true;
    S.me = { plantCd: 15, sabCd: 30, emerg: 1, spoof: 2, armed: false, alive: true };
    hide('lobby'); hide('end'); hide('meeting'); show('hud'); hide('ghostTag'); hide('alertBar');
    const insider = m.role === 'insider';
    const rt = $('roleTag'); rt.textContent = insider ? 'INSIDER THREAT' : 'CREW'; rt.className = 'hud-h ' + (insider ? 'insider' : 'crew');
    $('taskHeader').textContent = insider ? 'Fake tasks (blend in!)' : 'Your tasks';
    const info = $('insiderInfo');
    if (insider) {
      info.classList.remove('hidden');
      const mates = m.insiders.filter(i => i.id !== S.you).map(i => i.name);
      info.textContent = 'Plant vulnerabilities (Q) and sabotage (F). Spoof (X) hides your badge on the next plant.' + (mates.length ? ' Fellow insider: ' + mates.join(', ') + '.' : '');
    } else info.classList.add('hidden');
    ['btnSpoof', 'btnSab', 'btnPlant'].forEach(id => $(id).classList.toggle('hidden', !insider));
    renderTasks(); updateHud();
    const box = $('roleBox'); box.className = 'role-box ' + (insider ? 'insider' : 'crew');
    box.innerHTML = '';
    const h = document.createElement('h1'); h.textContent = insider ? 'INSIDER THREAT' : 'CREW';
    const p = document.createElement('p'); p.textContent = insider
      ? 'You are the threat actor. Plant vulnerabilities, trigger sabotage, and avoid suspicion. Your cover: look busy with your tasks.'
      : 'Keep the lab safe. Finish your tasks, patch vulnerable PCs, fix sabotage, and find the insider before the audit deadline.';
    box.appendChild(h); box.appendChild(p);
    show('roleReveal'); setTimeout(() => hide('roleReveal'), 3600);
    sfx.meet();
  }

  function renderTasks() {
    const ul = $('taskList'); ul.innerHTML = '';
    S.tasks.forEach(t => {
      const li = document.createElement('li'); if (t.done) li.className = 'done';
      li.textContent = (t.done ? '✔ ' : '☐ ') + t.name;
      const s = document.createElement('small'); const st = M.STATION_BY_ID[t.station]; s.textContent = st.name + ' · ' + roomName(st.room);
      li.appendChild(s); ul.appendChild(li);
    });
  }

  // ---------- state updates ----------
  function onState(m) {
    if (S.phase === 'ended') return;
    if (S.phase !== 'playing') { if (S.phase === 'meeting') return; }
    const now = performance.now();
    for (const [id, x, y, f, al] of m.p) {
      const p = S.players.get(id); if (!p) continue;
      if (Math.abs(x - p.tx) + Math.abs(y - p.ty) > 0.5) p.lastMove = now;
      p.tx = x; p.ty = y; p.f = f; p.alive = !!al;
      if (!p.seen) { p.rx = x; p.ry = y; p.seen = true; }
    }
    S.vulns = new Set(m.v); S.integ = m.integ; S.done = m.done; S.total = m.total; S.sab = m.sab; S.me = m.me;
    if (S.wasAlive && !m.me.alive) { toast('You were ejected. You are now a ghost.', 3500); }
    S.wasAlive = m.me.alive;
    updateHud();
  }
  function updateHud() {
    $('progTxt').textContent = S.done + '/' + S.total;
    $('progBar').style.width = (S.total ? S.done / S.total * 100 : 0) + '%';
    const integ = Math.max(0, S.integ);
    $('integTxt').textContent = Math.round(integ) + '%';
    const ib = $('integBar'); ib.style.width = integ + '%';
    ib.style.background = integ > 60 ? 'var(--ok)' : integ > 30 ? 'var(--warn)' : 'var(--bad)';
    const ab = $('alertBar');
    if (S.sab) {
      const d = TD.SABOTAGES[S.sab.k];
      ab.classList.remove('hidden'); ab.innerHTML = '';
      const b = document.createElement('b'); b.textContent = '⚠ ' + d.name.toUpperCase() + ' · ' + S.sab.left + 's';
      const sp = document.createElement('span'); sp.textContent = S.role === 'insider' ? 'Your sabotage is active. Keep crew busy and away from ' + stName(d.station) + '.' : d.desc;
      ab.appendChild(b); ab.appendChild(sp);
    } else ab.classList.add('hidden');
    document.body.classList.toggle('sabotage', !!S.sab && S.phase === 'playing');
    $('ghostTag').classList.toggle('hidden', S.me.alive);
  }

  // ---------- interaction ----------
  function nearestStation() {
    let best = null, bd = 1e9;
    for (const s of M.STATIONS) { const d = Math.hypot(S.x - s.cx, S.y - s.cy); if (d < bd) { bd = d; best = s; } }
    return bd <= S.cfg.range ? best : null;
  }
  function contextFor(st) {
    const c = { use: null, report: false, plant: false, emerg: false };
    if (!st || S.phase !== 'playing' || S.modalOpen) return c;
    const alive = S.me.alive, crew = S.role === 'crew';
    const task = S.tasks.find(t => t.station === st.id && !t.done);
    if (alive && crew && S.sab && TD.SABOTAGES[S.sab.k].station === st.id) c.use = { label: 'FIX', fn: () => startFix(S.sab.k) };
    else if (alive && crew && S.vulns.has(st.id)) c.use = { label: 'PATCH', fn: () => startPatch(st.id) };
    else if (task) c.use = { label: 'USE', fn: () => startTask(task) };
    if (alive && S.vulns.has(st.id)) c.report = true;
    if (alive && !crew && st.type === 'ws' && !S.vulns.has(st.id)) c.plant = true;
    if (alive && st.id === 'con1' && S.me.emerg > 0 && !S.sab) c.emerg = true;
    return c;
  }
  function openMinigame(item, opts) {
    S.modalOpen = true;
    const stop = MG.run(item, Object.assign({}, opts, {
      onSuccess() { S.modalOpen = false; S.closeModal = null; opts.onSuccess && opts.onSuccess(); },
      onClose() { S.modalOpen = false; S.closeModal = null; },
    }));
    S.closeModal = stop;
  }
  function startTask(t) {
    openMinigame(rand(CONTENT.pools[t.def]), { title: t.name, skill: t.skill, onAttempt: ok => { send({ t: 'attempt', skill: t.skill, ok }); if (!ok) sfx.bad(); }, onSuccess: () => send({ t: 'taskDone', id: t.id }) });
  }
  function startPatch(stId) {
    openMinigame(rand(CONTENT.patch), { title: 'Patch ' + stName(stId), skill: 'Patching & Updates', onAttempt: ok => { send({ t: 'attempt', skill: 'Patching & Updates', ok }); if (!ok) sfx.bad(); }, onSuccess: () => send({ t: 'patch', station: stId }) });
  }
  function startFix(kind) {
    const d = TD.SABOTAGES[kind];
    openMinigame(rand(CONTENT.fixes[d.fix]), { title: 'Fix: ' + d.name, skill: 'Incident Response', onAttempt: ok => { send({ t: 'attempt', skill: 'Incident Response', ok }); if (!ok) sfx.bad(); }, onSuccess: () => send({ t: 'fixDone', kind }) });
  }
  function doUse() { const c = contextFor(nearestStation()); if (c.use) c.use.fn(); }
  function doReport() { const st = nearestStation(); if (st && contextFor(st).report) send({ t: 'report', station: st.id }); }
  function doPlant() { const st = nearestStation(); if (st && contextFor(st).plant && S.me.plantCd === 0) send({ t: 'plant', station: st.id }); else if (S.me.plantCd > 0) toast('Plant is recharging (' + S.me.plantCd + 's)'); }
  function doEmerg() { if (contextFor(nearestStation()).emerg) send({ t: 'emergency' }); }
  function doSpoof() { if (S.role === 'insider' && S.me.spoof > 0) send({ t: 'spoof' }); }
  function openSab() {
    if (S.role !== 'insider' || !S.me.alive || S.phase !== 'playing' || S.modalOpen) return;
    if (S.sab) return toast('A sabotage is already active.');
    if (S.me.sabCd > 0) return toast('Sabotage is recharging (' + S.me.sabCd + 's)');
    const list = $('sabList'); list.innerHTML = '';
    Object.entries(TD.SABOTAGES).forEach(([k, d]) => {
      const b = document.createElement('button'); b.className = 'sab-item'; b.textContent = d.name;
      const s = document.createElement('small'); s.textContent = 'Fix point: ' + stName(d.station); b.appendChild(s);
      b.onclick = () => { send({ t: 'sabotage', kind: k }); hide('sabMenu'); };
      list.appendChild(b);
    });
    show('sabMenu');
  }
  $('sabCancel').onclick = () => hide('sabMenu');
  $('btnUse').onclick = doUse; $('btnReport').onclick = doReport; $('btnPlant').onclick = doPlant; $('btnEmerg').onclick = doEmerg;
  $('btnSab').onclick = openSab; $('btnSpoof').onclick = doSpoof; $('btnMap').onclick = toggleMap;

  function updateButtons() {
    if (S.phase !== 'playing') return;
    const c = contextFor(nearestStation());
    const use = $('btnUse'); use.disabled = !c.use; use.querySelector('i').textContent = c.use ? c.use.label : 'USE';
    $('btnReport').disabled = !c.report;
    $('btnEmerg').classList.toggle('hidden', !c.emerg);
    if (S.role === 'insider') {
      const alive = S.me.alive;
      const pl = $('btnPlant'); pl.disabled = !alive || !c.plant || S.me.plantCd > 0;
      setCd(pl, S.me.plantCd);
      const sb = $('btnSab'); sb.disabled = !alive || !!S.sab || S.me.sabCd > 0; setCd(sb, S.me.sabCd);
      const sp = $('btnSpoof'); sp.disabled = !alive || S.me.spoof <= 0; sp.classList.toggle('armed', !!S.me.armed);
      sp.querySelector('i').textContent = 'SPOOF ×' + S.me.spoof;
    }
  }
  function setCd(btn, v) { let cd = btn.querySelector('.cd'); if (!cd) { cd = document.createElement('div'); cd.className = 'cd'; btn.appendChild(cd); } cd.textContent = v > 0 ? v : ''; }

  // ---------- map overlay ----------
  function toggleMap() {
    if (S.phase !== 'playing') return;
    const mm = $('mapModal');
    if (!mm.classList.contains('hidden')) { mm.classList.add('hidden'); return; }
    mm.classList.remove('hidden'); drawMap();
  }
  $('mapModal').addEventListener('click', () => hide('mapModal'));
  function drawMap() {
    const c = $('mapCanvas'), t = Math.min(22, Math.floor((innerWidth * 0.9) / M.W)); c.width = M.W * t; c.height = M.H * t;
    const g = c.getContext('2d');
    g.fillStyle = '#0b0e14'; g.fillRect(0, 0, c.width, c.height);
    for (let y = 0; y < M.H; y++) for (let x = 0; x < M.W; x++) {
      if (M.grid[y][x]) continue;
      g.fillStyle = M.ROOM_BY_ID[M.roomAt(x, y)].floor; g.fillRect(x * t, y * t, t, t);
    }
    M.FURNITURE.forEach(f => { g.fillStyle = '#10141d'; g.fillRect(f.x0 * t, f.y0 * t, (f.x1 - f.x0 + 1) * t, (f.y1 - f.y0 + 1) * t); });
    g.fillStyle = 'rgba(255,255,255,.35)'; g.font = `bold ${Math.round(t * 0.6)}px sans-serif`; g.textAlign = 'center';
    M.ROOMS.forEach(r => g.fillText(r.name, (r.x0 + r.x1 + 1) / 2 * t, (r.y0 + 1.2) * t));
    M.STATIONS.forEach(s => { g.fillStyle = '#5aa9ff'; g.beginPath(); g.arc((s.x + .5) * t, (s.y + .5) * t, t * 0.2, 0, 7); g.fill(); });
    S.tasks.forEach(tk => { if (tk.done) return; const s = M.STATION_BY_ID[tk.station]; g.fillStyle = '#ffc857'; g.beginPath(); g.arc((s.x + .5) * t, (s.y + .5) * t, t * 0.42, 0, 7); g.fill(); });
    if (S.sab) { const s = M.STATION_BY_ID[TD.SABOTAGES[S.sab.k].station]; g.strokeStyle = '#ff4d6d'; g.lineWidth = 3; g.beginPath(); g.arc((s.x + .5) * t, (s.y + .5) * t, t * 0.7, 0, 7); g.stroke(); }
    g.fillStyle = pcolor(S.you); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(S.x / M.TILE * t, S.y / M.TILE * t, t * 0.35, 0, 7); g.fill(); g.stroke();
  }

  // ---------- input ----------
  const typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'SELECT'); };
  window.addEventListener('keydown', e => {
    if (typing()) return;
    S.keys[e.code] = true;
    if (S.phase !== 'playing') return;
    if (e.code === 'KeyE' || e.code === 'Space') { e.preventDefault(); doUse(); }
    else if (e.code === 'KeyR') doReport();
    else if (e.code === 'KeyQ') doPlant();
    else if (e.code === 'KeyF') openSab();
    else if (e.code === 'KeyX') doSpoof();
    else if (e.code === 'KeyM') toggleMap();
    if (e.code.startsWith('Arrow')) e.preventDefault();
  });
  window.addEventListener('keyup', e => { S.keys[e.code] = false; });
  window.addEventListener('blur', () => { S.keys = {}; });
  canvas.addEventListener('touchstart', e => { const t = e.changedTouches[0]; S.joy = { id: t.identifier, ox: t.clientX, oy: t.clientY, dx: 0, dy: 0 }; e.preventDefault(); }, { passive: false });
  canvas.addEventListener('touchmove', e => {
    if (!S.joy) return;
    for (const t of e.changedTouches) if (t.identifier === S.joy.id) { S.joy.dx = t.clientX - S.joy.ox; S.joy.dy = t.clientY - S.joy.oy; }
    e.preventDefault();
  }, { passive: false });
  const endTouch = e => { if (S.joy) for (const t of e.changedTouches) if (t.identifier === S.joy.id) S.joy = null; };
  canvas.addEventListener('touchend', endTouch); canvas.addEventListener('touchcancel', endTouch);

  // ---------- movement ----------
  function stepMove(dt) {
    let dx = 0, dy = 0; const k = S.keys;
    if (k.KeyA || k.ArrowLeft) dx -= 1; if (k.KeyD || k.ArrowRight) dx += 1;
    if (k.KeyW || k.ArrowUp) dy -= 1; if (k.KeyS || k.ArrowDown) dy += 1;
    if (S.joy) { const m = Math.hypot(S.joy.dx, S.joy.dy); if (m > 14) { dx = S.joy.dx / m; dy = S.joy.dy / m; } }
    if (S.modalOpen || !$('sabMenu').classList.contains('hidden')) { dx = dy = 0; }
    const mag = Math.hypot(dx, dy);
    S.moving = mag > 0;
    if (!S.moving) return;
    dx /= mag; dy /= mag;
    const sp = S.cfg.speed * dt;
    const nx = S.x + dx * sp; if (!M.blocked(nx, S.y, 10)) S.x = nx;
    const ny = S.y + dy * sp; if (!M.blocked(S.x, ny, 10)) S.y = ny;
    if (dx) S.f = dx < 0 ? -1 : 1;
  }
  function netSync(now) {
    if (S.phase !== 'playing') return;
    const changed = Math.abs(S.x - S.lastSentX) + Math.abs(S.y - S.lastSentY) > 0.01;
    if ((changed && now - S.lastSent > 48) || now - S.lastSent > 450) {
      send({ t: 'move', x: Math.round(S.x * 10) / 10, y: Math.round(S.y * 10) / 10, f: S.f });
      S.lastSent = now; S.lastSentX = S.x; S.lastSentY = S.y;
    }
  }

  // ---------- rendering ----------
  const tileCol = [];
  for (let y = 0; y < M.H; y++) { tileCol.push([]); for (let x = 0; x < M.W; x++) tileCol[y].push(M.grid[y][x] ? null : M.ROOM_BY_ID[M.roomAt(x, y)].floor); }
  const ICON = { ws: '🖥️', srv: '🗄️', router: '📡', net: '📶', console: '🚨', kiosk: '🖨️' };

  function los(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 12);
    for (let i = 1; i < n; i++) { const t = i / n; if (M.tileSolid(Math.floor((x0 + (x1 - x0) * t) / M.TILE), Math.floor((y0 + (y1 - y0) * t) / M.TILE))) return false; }
    return true;
  }
  function visionRadius() {
    if (!S.me.alive) return 1e9;
    if (S.role === 'insider') return 9 * M.TILE;
    if (S.sab && TD.SABOTAGES[S.sab.k].blind) return 3.2 * M.TILE;
    return 7 * M.TILE;
  }
  function canSee(x, y, R) { return R > 1e8 || (Math.hypot(x - S.x, y - S.y) <= R && los(S.x, S.y, x, y)); }

  function drawPlayer(p, x, y, z, t, mine) {
    const ghost = !p.alive;
    ctx.save(); ctx.globalAlpha = ghost ? 0.45 : 1;
    const moving = mine ? S.moving : (performance.now() - (p.lastMove || 0) < 220);
    const bob = moving ? Math.sin(t * 14) * 2 * z : 0, leg = moving ? Math.sin(t * 14) * 4 * z : 0;
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, y + 13 * z, 10 * z, 4 * z, 0, 0, 7); ctx.fill();
    // legs
    ctx.fillStyle = '#1c2230'; rr(x - 7 * z, y + 7 * z, 6 * z, 7 * z + leg, 2 * z); ctx.fill(); rr(x + 1 * z, y + 7 * z, 6 * z, 7 * z - leg, 2 * z); ctx.fill();
    // laptop backpack
    ctx.fillStyle = '#2b3446'; rr(x - (p.f > 0 ? 13 : -3) * z, y - 8 * z + bob, 10 * z, 15 * z, 3 * z); ctx.fill();
    // hoodie body
    ctx.fillStyle = p.color; rr(x - 9 * z, y - 9 * z + bob, 18 * z, 19 * z, 6 * z); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1.5 * z; ctx.stroke();
    // ID badge on lanyard
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.2 * z; ctx.beginPath(); ctx.moveTo(x - 3 * z, y - 9 * z + bob); ctx.lineTo(x, y - 1 * z + bob); ctx.lineTo(x + 3 * z, y - 9 * z + bob); ctx.stroke();
    ctx.fillStyle = '#f8fafc'; rr(x - 3 * z, y - 1 * z + bob, 6 * z, 7 * z, 1.5 * z); ctx.fill();
    ctx.fillStyle = '#38e8c6'; ctx.fillRect(x - 2 * z, y + 0.5 * z + bob, 4 * z, 1.6 * z);
    // head
    ctx.fillStyle = '#f0c9a0'; ctx.beginPath(); ctx.arc(x, y - 14 * z + bob, 8 * z, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.stroke();
    // hair/hood
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(x, y - 16 * z + bob, 8.4 * z, Math.PI, 0); ctx.fill();
    // headset
    ctx.strokeStyle = '#e6edf7'; ctx.lineWidth = 2 * z; ctx.beginPath(); ctx.arc(x, y - 15 * z + bob, 9 * z, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.fillStyle = '#e6edf7'; ctx.fillRect(x + (p.f > 0 ? 6 : -9) * z, y - 15 * z + bob, 3 * z, 6 * z);
    // eyes
    ctx.fillStyle = '#10141d'; ctx.fillRect(x + (p.f > 0 ? 2 : -4) * z, y - 15 * z + bob, 2 * z, 3 * z); ctx.fillRect(x + (p.f > 0 ? -2 : 0) * z - (p.f > 0 ? 0 : 2 * z), y - 15 * z + bob, 2 * z, 3 * z);
    ctx.restore();
    // name
    ctx.save(); ctx.globalAlpha = ghost ? 0.5 : 1; ctx.font = `700 ${Math.round(11 * z)}px sans-serif`; ctx.textAlign = 'center';
    const mate = S.role === 'insider' && S.insiders.some(i => i.id === p.id && i.id !== S.you);
    ctx.lineWidth = 3 * z; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.strokeText(p.name, x, y - 28 * z); ctx.fillStyle = mate ? '#ff4d6d' : '#fff'; ctx.fillText(p.name, x, y - 28 * z); ctx.restore();
  }

  function draw(tms) {
    const t = tms / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0b0e14'; ctx.fillRect(0, 0, W, H);
    if (S.phase !== 'playing' && S.phase !== 'meeting') { drawBackdrop(t); return; }
    const z = Math.max(0.8, Math.min(1.6, H / 560));
    const worldW = M.W * M.TILE, worldH = M.H * M.TILE, vw = W / z, vh = H / z;
    let cx = S.x - vw / 2, cy = S.y - vh / 2;
    cx = worldW <= vw ? (worldW - vw) / 2 : Math.max(0, Math.min(worldW - vw, cx));
    cy = worldH <= vh ? (worldH - vh) / 2 : Math.max(0, Math.min(worldH - vh, cy));
    const X = x => (x - cx) * z, Y = y => (y - cy) * z, T = M.TILE * z;
    const R = visionRadius();

    const x0 = Math.max(0, Math.floor(cx / M.TILE)), x1 = Math.min(M.W - 1, Math.ceil((cx + vw) / M.TILE));
    const y0 = Math.max(0, Math.floor(cy / M.TILE)), y1 = Math.min(M.H - 1, Math.ceil((cy + vh) / M.TILE));
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const col = tileCol[ty][tx], sx = X(tx * M.TILE), sy = Y(ty * M.TILE);
      if (col) { ctx.fillStyle = col; ctx.fillRect(sx, sy, T + 1, T + 1); if ((tx + ty) & 1) { ctx.fillStyle = 'rgba(255,255,255,.025)'; ctx.fillRect(sx, sy, T + 1, T + 1); } }
      else {
        ctx.fillStyle = '#121723'; ctx.fillRect(sx, sy, T + 1, T + 1);
        if (ty + 1 < M.H && !M.grid[ty + 1][tx]) { ctx.fillStyle = '#1d2535'; ctx.fillRect(sx, sy + T - 4 * z, T + 1, 4 * z); }
      }
    }
    // room labels
    ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.font = `800 ${Math.round(20 * z)}px sans-serif`;
    M.ROOMS.forEach(r => { if (r.id === 'hall') ctx.fillText(r.name.toUpperCase(), X((r.x0 + r.x1 + 1) / 2 * M.TILE), Y((r.y0 + r.y1 + 1) / 2 * M.TILE + 70)); else ctx.fillText(r.name.toUpperCase(), X((r.x0 + r.x1 + 1) / 2 * M.TILE), Y((r.y1 + 1) * M.TILE - 10)); });
    // furniture
    M.FURNITURE.forEach(f => {
      const sx = X(f.x0 * M.TILE), sy = Y(f.y0 * M.TILE), w = (f.x1 - f.x0 + 1) * T, h = (f.y1 - f.y0 + 1) * T;
      if (f.kind === 'rack') {
        ctx.fillStyle = '#0d1018'; rr(sx + 2, sy + 2, w - 4, h - 4, 4 * z); ctx.fill(); ctx.strokeStyle = '#2a3347'; ctx.lineWidth = 1.5; ctx.stroke();
        for (let i = 0; i < h / (10 * z) - 1; i++) for (let j = 0; j < 3; j++) { const on = Math.sin(t * 2 + i * 1.7 + j * 2.3 + f.x0) > 0.2; ctx.fillStyle = on ? (j === 0 ? '#3ddc84' : '#38e8c6') : '#1b2231'; ctx.fillRect(sx + 8 * z + j * 9 * z, sy + 8 * z + i * 10 * z, 5 * z, 3 * z); }
      } else {
        ctx.fillStyle = '#4a3a2a'; rr(sx + 1, sy + 3 * z, w - 2, h - 6 * z, 5 * z); ctx.fill(); ctx.strokeStyle = '#6b5640'; ctx.lineWidth = 1.5; ctx.stroke();
        for (let i = 0; i < f.x1 - f.x0 + 1; i += 3) { ctx.fillStyle = '#10141d'; ctx.fillRect(sx + 6 * z + i * T, sy + 7 * z, 18 * z, 11 * z); ctx.fillStyle = '#2d6a8f'; ctx.fillRect(sx + 8 * z + i * T, sy + 9 * z, 14 * z, 7 * z); }
      }
    });
    // stations
    const sabSt = S.sab ? TD.SABOTAGES[S.sab.k].station : null;
    M.STATIONS.forEach(s => {
      const sx = X(s.cx), sy = Y(s.cy);
      if (sx < -40 || sy < -40 || sx > W + 40 || sy > H + 40) return;
      const vis = canSee(s.cx, s.cy, R);
      ctx.fillStyle = 'rgba(56,232,198,.12)'; ctx.beginPath(); ctx.arc(sx, sy, 17 * z, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(56,232,198,.45)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.font = `${Math.round(20 * z)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.fillText(ICON[s.type], sx, sy + 1);
      ctx.textBaseline = 'alphabetic';
      if (!vis) return;
      if (S.vulns.has(s.id) && S.me.alive) {
        const a = 0.5 + 0.5 * Math.sin(t * 6); ctx.strokeStyle = `rgba(255,77,109,${0.5 + a * .5})`; ctx.lineWidth = 3 * z; ctx.beginPath(); ctx.arc(sx, sy, (20 + a * 4) * z, 0, 7); ctx.stroke();
        ctx.font = `${Math.round(16 * z)}px sans-serif`; ctx.fillText('⚠️', sx + 14 * z, sy - 16 * z);
      }
      if (sabSt === s.id) { const a = Math.sin(t * 8) > 0; ctx.strokeStyle = a ? '#ff4d6d' : '#ffc857'; ctx.lineWidth = 4 * z; ctx.beginPath(); ctx.arc(sx, sy, 24 * z, 0, 7); ctx.stroke(); }
      if (S.tasks.some(tk => tk.station === s.id && !tk.done)) {
        const b = Math.sin(t * 4) * 3 * z; ctx.fillStyle = '#ffc857'; ctx.font = `900 ${Math.round(20 * z)}px sans-serif`; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.lineWidth = 3; ctx.strokeText('!', sx, sy - 24 * z + b); ctx.fillText('!', sx, sy - 24 * z + b);
      }
    });
    // players (sorted by y)
    const list = [];
    for (const p of S.players.values()) {
      const isMe = p.id === S.you;
      if (isMe) { p.rx = S.x; p.ry = S.y; p.f = S.f; p.alive = S.me.alive; }
      else { p.rx += (p.tx - p.rx) * 0.35; p.ry += (p.ty - p.ry) * 0.35; }
      if (!isMe) {
        if (!p.alive && S.me.alive) continue; // ghosts are invisible to the living
        if (!canSee(p.rx, p.ry, R)) continue;
      }
      list.push(p);
    }
    list.sort((a, b) => a.ry - b.ry).forEach(p => drawPlayer(p, X(p.rx), Y(p.ry), z, t, p.id === S.you));

    // fog of war
    if (R < 1e8) {
      fctx.setTransform(1, 0, 0, 1, 0, 0); fctx.globalCompositeOperation = 'source-over'; fctx.clearRect(0, 0, fog.width, fog.height);
      fctx.fillStyle = 'rgba(4,6,11,0.94)'; fctx.fillRect(0, 0, fog.width, fog.height);
      fctx.globalCompositeOperation = 'destination-out';
      const px = X(S.x) * dpr, py = Y(S.y) * dpr, rad = R * z * dpr;
      const g = fctx.createRadialGradient(px, py, rad * 0.45, px, py, rad); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      fctx.fillStyle = g; fctx.beginPath(); fctx.arc(px, py, rad, 0, 7); fctx.fill();
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(fog, 0, 0); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    // sabotage pointer
    if (sabSt && S.phase === 'playing') {
      const s = M.STATION_BY_ID[sabSt], sx = X(s.cx), sy = Y(s.cy);
      if (sx < 20 || sy < 20 || sx > W - 20 || sy > H - 20) {
        const ang = Math.atan2(sy - H / 2, sx - W / 2), ex = W / 2 + Math.cos(ang) * (Math.min(W, H) / 2 - 40), ey = H / 2 + Math.sin(ang) * (Math.min(W, H) / 2 - 40);
        ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang); ctx.fillStyle = '#ff4d6d'; ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, -12); ctx.lineTo(-10, 12); ctx.closePath(); ctx.fill(); ctx.restore();
      }
    }
  }
  function drawBackdrop(t) {
    ctx.fillStyle = 'rgba(56,232,198,.05)';
    for (let i = 0; i < 40; i++) { const x = (i * 97 + t * 14) % (W + 60) - 30, y = (i * 61) % H; ctx.fillRect(x, y, 2, 2); }
  }

  // ---------- main loop ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (S.phase === 'playing') { stepMove(dt); netSync(now); updateButtons(); }
    draw(now);
    requestAnimationFrame(frame);
  }
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1); W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); fog.width = canvas.width; fog.height = canvas.height;
  }
  window.addEventListener('resize', resize); resize(); requestAnimationFrame(frame);

  // ---------- meeting ----------
  let meetTimer = 0;
  function startTimer(seconds) {
    clearInterval(meetTimer);
    const endAt = Date.now() + seconds * 1000;
    const tick = () => { $('meetTime').textContent = Math.max(0, Math.ceil((endAt - Date.now()) / 1000)); };
    tick(); meetTimer = setInterval(tick, 250);
  }
  function onMeeting(m) {
    S.phase = 'meeting';
    if (S.closeModal) S.closeModal();
    hide('mapModal'); hide('sabMenu'); hide('modal'); hide('hud'); document.body.classList.remove('sabotage');
    S.meeting = { stage: 'discuss', voted: new Set(), myVote: null, players: m.players, vote: m.vote };
    $('meetTitle').textContent = m.reason === 'emergency' ? '🚨 Emergency Meeting' : '📢 Vulnerability Reported';
    $('meetSub').textContent = m.reason === 'emergency' ? m.caller + ' called an emergency meeting.' : m.caller + ' reported a vulnerable system' + (m.station ? ' at ' + m.station : '') + '.';
    $('meetStage').textContent = 'DISCUSS'; startTimer(m.discuss);
    const ll = $('logList'); ll.innerHTML = '';
    if (!m.logs.length) { const d = document.createElement('div'); d.className = 'log-empty'; d.textContent = 'No incident logs yet. No vulnerabilities have been recorded since the last briefing.'; ll.appendChild(d); }
    m.logs.forEach(l => {
      const d = document.createElement('div'); d.className = 'log-card' + (l.status === 'PATCHED' ? ' patched' : '');
      const st = document.createElement('span'); st.className = 'st'; st.textContent = l.status; d.appendChild(st);
      const t = document.createElement('span'); t.className = 't'; t.textContent = '[' + l.time + '] '; d.appendChild(t);
      d.appendChild(document.createTextNode('Unauthorized config change on ' + l.station + ' (' + l.where + ').'));
      d.appendChild(document.createElement('br'));
      const b = document.createElement('span'); b.textContent = '🪪 Badge scans in the last 90s: ' + (l.badges.length ? l.badges.join(', ') : 'none recorded'); d.appendChild(b);
      d.appendChild(document.createElement('br'));
      const o = document.createElement('span'); o.textContent = '📡 Motion sensor: ' + l.occ + ' ' + (l.occ === 1 ? 'person' : 'people') + ' in the room'; d.appendChild(o);
      ll.appendChild(d);
    });
    const cl = $('chatLog'); cl.innerHTML = '';
    addSys('Discuss what you saw, compare it with the logs, then vote.');
    $('chatInput').disabled = !S.me.alive; $('chatInput').value = '';
    $('resultCard').classList.add('hidden');
    show('meeting'); renderVotes(); sfx.meet();
  }
  function onStage(m) {
    S.meeting.stage = m.stage; $('meetStage').textContent = 'VOTE'; startTimer(S.meeting.vote);
    addSys('Voting has started. Choose a suspect or skip.'); renderVotes();
  }
  function addSys(text) { const d = document.createElement('div'); d.className = 'msg sys'; d.textContent = text; $('chatLog').appendChild(d); $('chatLog').scrollTop = 1e9; }
  function addChat(from, text) {
    const d = document.createElement('div'); d.className = 'msg';
    const b = document.createElement('b'); b.textContent = pname(from) + ':'; b.style.color = pcolor(from);
    d.appendChild(b); d.appendChild(document.createTextNode(text)); $('chatLog').appendChild(d); $('chatLog').scrollTop = 1e9;
  }
  $('chatForm').addEventListener('submit', e => { e.preventDefault(); const v = $('chatInput').value.trim(); if (v) send({ t: 'chat', text: v }); $('chatInput').value = ''; });
  function renderVotes() {
    const mt = S.meeting; if (!mt) return;
    const box = $('voteList'); box.innerHTML = '';
    const canVote = mt.stage === 'vote' && S.me.alive && mt.myVote == null;
    mt.players.forEach(p => {
      const alive = S.players.get(p.id) ? S.players.get(p.id).alive : p.alive;
      const r = document.createElement('div'); r.className = 'vrow' + (alive ? '' : ' dead');
      const dot = document.createElement('span'); dot.className = 'dot'; dot.style.background = p.color;
      const nm = document.createElement('span'); nm.textContent = p.name + (p.id === S.you ? ' (you)' : '') + (alive ? '' : ' 👻');
      r.appendChild(dot); r.appendChild(nm);
      if (mt.voted.has(p.id)) { const v = document.createElement('span'); v.className = 'vtag'; v.textContent = '✔ voted'; r.appendChild(v); }
      else if (canVote && alive && p.id !== S.you) { const b = document.createElement('button'); b.className = 'btn small'; b.textContent = 'Vote'; b.onclick = () => castVote(p.id); r.appendChild(b); }
      box.appendChild(r);
    });
    $('btnSkip').disabled = !canVote;
    $('voteNote').textContent = !S.me.alive ? 'Ghosts cannot vote.' : mt.stage !== 'vote' ? 'Voting opens after the discussion.' : mt.myVote != null ? 'Vote cast. Waiting for others…' : 'Pick a suspect, or skip if the evidence is unclear.';
  }
  function castVote(target) { S.meeting.myVote = target; send({ t: 'vote', target }); sfx.vote(); renderVotes(); }
  $('btnSkip').onclick = () => castVote('skip');
  function markVoted(id) { if (!S.meeting) return; S.meeting.voted.add(id); renderVotes(); }
  function onResult(m) {
    const card = $('resultCard'); card.innerHTML = ''; card.classList.remove('hidden');
    const h = document.createElement('h2'); const p = document.createElement('p');
    if (m.ejected) {
      h.textContent = m.ejected.name + ' was ejected.'; h.style.color = m.ejected.color;
      p.textContent = m.ejected.insider ? 'They WERE an Insider Threat. Great detective work!' : 'They were NOT an insider. An innocent crew member was removed, and the threat is still out there.';
      if (m.ejected.insider) sfx.win(); else sfx.lose();
    } else { h.textContent = 'No one was ejected.'; p.textContent = m.tie ? 'The vote was tied.' : 'The crew skipped or could not agree.'; }
    card.appendChild(h); card.appendChild(p);
    const tl = document.createElement('div'); tl.className = 'tally';
    const lines = m.votes.map(v => pname(v.voter) + ' → ' + (v.target === 'skip' ? 'skip' : pname(v.target)));
    tl.textContent = lines.length ? lines.join('  ·  ') : 'Nobody voted.'; card.appendChild(tl);
  }
  function onResume() {
    S.phase = 'playing'; S.meeting = null; hide('meeting'); show('hud'); $('resultCard').classList.add('hidden'); clearInterval(meetTimer);
    S.lastSent = 0; toast('Back to work!');
  }

  // ---------- end ----------
  function pct(o) { return o.total ? Math.round(o.ok / o.total * 100) : null; }
  function onEnd(m) {
    S.phase = 'ended'; clearInterval(meetTimer); if (S.closeModal) S.closeModal();
    ['hud', 'meeting', 'modal', 'mapModal', 'sabMenu', 'roleReveal'].forEach(hide); $('resultCard').classList.add('hidden'); document.body.classList.remove('sabotage');
    const iAmInsider = S.role === 'insider', won = (m.winner === 'crew') !== iAmInsider;
    if (won) sfx.win(); else sfx.lose();
    const box = $('endBox'); box.innerHTML = '';
    const ban = document.createElement('div'); ban.className = 'end-banner ' + m.winner;
    const h1 = document.createElement('h1'); h1.textContent = m.winner === 'crew' ? 'CREW WINS' : 'THREAT WINS';
    const pp = document.createElement('p'); pp.textContent = m.reason + ' (' + Math.floor(m.duration / 60) + 'm ' + (m.duration % 60) + 's)';
    ban.appendChild(h1); ban.appendChild(pp); box.appendChild(ban);

    const sh = document.createElement('div'); sh.className = 'hud-sub'; sh.textContent = 'Players and knowledge report'; box.appendChild(sh);
    const tbl = document.createElement('table'); tbl.className = 'rep';
    tbl.innerHTML = '<thead><tr><th>Player</th><th>Role</th><th>Tasks</th><th>Quiz accuracy</th></tr></thead>';
    const tb = document.createElement('tbody');
    m.report.forEach(r => {
      const tr = document.createElement('tr');
      const c1 = document.createElement('td'); c1.textContent = r.name + (r.bot ? ' (bot)' : '') + (r.id === S.you ? ' (you)' : ''); c1.style.color = r.color;
      const c2 = document.createElement('td'); c2.textContent = r.insider ? 'INSIDER' : 'Crew'; if (r.insider) c2.className = 'tag-i';
      const c3 = document.createElement('td'); c3.textContent = r.tasks + '/' + r.tasksTotal;
      const c4 = document.createElement('td'); const a = r.bot ? null : pct(r); c4.textContent = r.bot ? '—' : (a == null ? 'no answers' : a + '% (' + r.ok + '/' + r.total + ')');
      tr.append(c1, c2, c3, c4); tb.appendChild(tr);
    });
    tbl.appendChild(tb); box.appendChild(tbl);

    const sk = document.createElement('div'); sk.className = 'hud-sub'; sk.textContent = 'Team skills (accuracy by topic)'; box.appendChild(sk);
    const entries = Object.entries(m.skills).sort((a, b) => a[0].localeCompare(b[0]));
    if (!entries.length) { const e = document.createElement('div'); e.className = 'muted'; e.textContent = 'No quiz answers were recorded this round.'; box.appendChild(e); }
    entries.forEach(([name, o]) => {
      const row = document.createElement('div'); row.className = 'skillrow';
      const l = document.createElement('span'); l.textContent = name;
      const bar = document.createElement('div'); bar.className = 'bar'; const f = document.createElement('div'); f.className = 'fill'; const v = pct(o);
      f.style.width = v + '%'; f.style.background = v >= 75 ? 'var(--ok)' : v >= 50 ? 'var(--warn)' : 'var(--bad)'; bar.appendChild(f);
      const r = document.createElement('span'); r.textContent = v + '%'; row.append(l, bar, r); box.appendChild(row);
    });
    const tip = document.createElement('div'); tip.className = 'hint';
    const weak = entries.filter(([, o]) => pct(o) < 60).map(([n]) => n);
    tip.textContent = weak.length ? 'Review next: ' + weak.join(', ') + '.' : (entries.length ? 'Great job! Every topic is above 60%.' : '');
    box.appendChild(tip);

    const act = document.createElement('div'); act.className = 'end-actions';
    const dl = document.createElement('button'); dl.className = 'btn'; dl.textContent = 'Download report (CSV)'; dl.onclick = () => downloadCsv(m); act.appendChild(dl);
    if (S.hostId === S.you) { const again = document.createElement('button'); again.className = 'btn primary'; again.textContent = 'Back to lobby'; again.onclick = () => send({ t: 'again' }); act.appendChild(again); }
    else { const w = document.createElement('span'); w.className = 'muted'; w.textContent = 'Waiting for the host to return to the lobby…'; act.appendChild(w); }
    const leave = document.createElement('button'); leave.className = 'btn'; leave.textContent = 'Leave'; leave.onclick = () => location.href = location.pathname; act.appendChild(leave);
    box.appendChild(act); show('end');
  }
  function downloadCsv(m) {
    const skills = Object.keys(m.skills).sort();
    const esc = v => '"' + String(v).replace(/"/g, '""') + '"';
    const rows = [['Player', 'Bot', 'Role', 'Tasks done', 'Tasks total', 'Correct', 'Attempts', 'Accuracy %'].concat(skills.map(s => s + ' %'))];
    m.report.forEach(r => rows.push([r.name, r.bot ? 'yes' : 'no', r.insider ? 'insider' : 'crew', r.tasks, r.tasksTotal, r.ok, r.total, r.total ? Math.round(r.ok / r.total * 100) : ''].concat(skills.map(s => r.stats[s] && r.stats[s].total ? Math.round(r.stats[s].ok / r.stats[s].total * 100) : ''))));
    const blob = new Blob([rows.map(r => r.map(esc).join(',')).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'lab-breach-report.csv'; document.body.appendChild(a); a.click(); a.remove();
  }
})();
