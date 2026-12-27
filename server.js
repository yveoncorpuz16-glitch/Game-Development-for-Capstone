'use strict';
/*
 * LAB BREACH - authoritative multiplayer server.
 * Static files + WebSocket game rooms (lobby, roles, tasks, vulnerabilities, sabotage, meetings, bots).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const M = require('./shared/map.js');
const { TASKS, SABOTAGES, EXTRA_SKILLS } = require('./shared/taskdefs.js');

const PORT = process.env.PORT || 3000;
const TIMESCALE = Number(process.env.LB_TIMESCALE) || 1; // >1 only for automated tests
const C = {
  SPEED: 150, RANGE: 64, MAX: 10, MIN: 4,
  PLANT_CD: 25, SAB_CD: 40, SAB_TIME: 50, FIRST_PLANT: 15, FIRST_SAB: 30, POST_MEETING_CD: 15,
  DISCUSS: Number(process.env.LB_DISCUSS) || 40, VOTE: Number(process.env.LB_VOTE) || 25, RESULT: Number(process.env.LB_RESULT) || 6,
  DRAIN: 0.3,           // integrity % per second per open vulnerability
  WINDOW: 90,           // seconds of badge history shown in a log entry
  TICK: 66,
};
const COLORS = [
  ['Red', '#e5484d'], ['Blue', '#3b82f6'], ['Green', '#22a55b'], ['Yellow', '#f5c542'], ['Orange', '#f97316'],
  ['Purple', '#8b5cf6'], ['Cyan', '#22d3ee'], ['Pink', '#ec4899'], ['Lime', '#a3e635'], ['White', '#e5e7eb'],
];
const BOT_NAMES = ['Bot-Ada', 'Bot-Linus', 'Bot-Grace', 'Bot-Alan', 'Bot-Tim', 'Bot-Hedy', 'Bot-Dennis', 'Bot-Radia', 'Bot-Ken', 'Bot-Margaret'];
const SKILLS = new Set([...TASKS.map(t => t.skill), ...EXTRA_SKILLS]);
const DATA_DIR = path.join(__dirname, 'data');

// ---------- helpers ----------
const rnd = a => a[Math.floor(Math.random() * a.length)];
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const clean = (s, n) => String(s == null ? '' : s).replace(/[<>&"'`]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
const mmss = s => { s = Math.max(0, Math.floor(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
function send(p, obj) { if (p && p.ws && p.ws.readyState === 1) p.ws.send(JSON.stringify(obj)); }
function bcast(room, obj) { const s = JSON.stringify(obj); for (const p of room.players.values()) if (p.ws && p.ws.readyState === 1) p.ws.send(s); }

// ---------- static server ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const server = http.createServer((req, res) => {
  let url;
  try { url = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400); return res.end('Bad request'); }
  if (url === '/') url = '/index.html';
  let file, root;
  if (url.startsWith('/shared/')) { root = path.join(__dirname, 'shared') + path.sep; file = path.join(__dirname, url); }
  else { root = path.join(__dirname, 'public') + path.sep; file = path.join(__dirname, 'public', url); }
  file = path.normalize(file);
  if (!file.startsWith(root)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
});
const wss = new WebSocketServer({ server });

// ---------- rooms ----------
const rooms = new Map();
function newCode() {
  const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (;;) { let c = ''; for (let i = 0; i < 4; i++) c += L[Math.floor(Math.random() * L.length)]; if (!rooms.has(c)) return c; }
}
function createRoom() {
  const room = { code: newCode(), players: new Map(), nextId: 1, hostId: null, phase: 'lobby', settings: { impostors: 1, tasks: 5 } };
  resetRoomState(room);
  rooms.set(room.code, room);
  return room;
}
function resetRoomState(room) {
  Object.assign(room, { clock: 0, vulns: new Set(), integ: 100, sab: null, events: [], access: [], lastMeetingClock: -1, done: 0, total: 0, fixBot: null, meeting: null, vulnSeq: new Map(), reported: new Set() });
}
function addPlayer(room, name, ws, bot) {
  const used = new Set([...room.players.values()].map(p => p.color));
  const ci = COLORS.findIndex(c => !used.has(c[1]));
  let nm = clean(name, 14) || 'Player';
  const names = new Set([...room.players.values()].map(p => p.name.toLowerCase()));
  if (names.has(nm.toLowerCase())) { let k = 2; while (names.has((nm + k).toLowerCase())) k++; nm = nm + k; }
  const p = { id: room.nextId++, name: nm, color: COLORS[ci][1], colorName: COLORS[ci][0], ws, bot: !!bot };
  resetPlayer(p);
  room.players.set(p.id, p);
  if (!room.hostId && !bot) room.hostId = p.id;
  if (ws) { ws.pid = p.id; ws.room = room; }
  return p;
}
function resetPlayer(p) {
  Object.assign(p, { role: 'crew', alive: true, tasks: [], x: 20 * M.TILE, y: 12 * M.TILE, f: 1, cur: 'hall', emerg: 1, plantReady: 0, sabReady: 0, spoofCharges: 2, spoofArmed: false, stats: {}, lastMoveT: Date.now(), lastChat: 0 });
  p.ai = { path: [], target: null, mode: 'idle', dwell: 0, seen: new Set() };
}
function lobbyInfo(room) {
  return { t: 'lobby', code: room.code, hostId: room.hostId, settings: room.settings, minPlayers: C.MIN, maxPlayers: C.MAX, players: [...room.players.values()].map(p => ({ id: p.id, name: p.name, color: p.color, bot: p.bot })) };
}
const sendLobby = room => bcast(room, lobbyInfo(room));

// ---------- game start ----------
function startGame(room) {
  const ps = [...room.players.values()];
  const n = ps.length;
  resetRoomState(room);
  room.phase = 'playing';
  const imp = Math.min(room.settings.impostors, n >= 8 ? 2 : 1);
  ps.forEach(resetPlayer);
  shuffle(ps.slice()).slice(0, imp).forEach(p => { p.role = 'insider'; });
  const spawns = shuffle(M.SPAWNS.slice());
  ps.forEach((p, i) => {
    p.x = spawns[i].x; p.y = spawns[i].y; p.cur = 'hall';
    p.plantReady = C.FIRST_PLANT; p.sabReady = C.FIRST_SAB;
    const defs = shuffle(TASKS.slice()).slice(0, room.settings.tasks);
    p.tasks = defs.map((d, k) => {
      const opts = M.STATIONS.filter(s => d.at.includes(s.type));
      return { id: k, def: d.id, name: d.name, skill: d.skill, station: rnd(opts).id, done: false };
    });
    if (p.role === 'crew') room.total += p.tasks.length;
  });
  const insiders = ps.filter(p => p.role === 'insider').map(p => ({ id: p.id, name: p.name }));
  const roster = ps.map(p => ({ id: p.id, name: p.name, color: p.color }));
  for (const p of ps) {
    send(p, { t: 'start', you: p.id, role: p.role, tasks: p.tasks, insiders: p.role === 'insider' ? insiders : [], players: roster, x: p.x, y: p.y, total: room.total, cfg: { speed: C.SPEED, range: C.RANGE, plantCd: C.PLANT_CD, sabCd: C.SAB_CD } });
  }
}

// ---------- gameplay actions ----------
function inRange(p, st, extra) { return dist(p.x, p.y, st.cx, st.cy) <= C.RANGE + (extra || 0); }
function playerRoomName(id) { return (M.ROOM_BY_ID[id] || { name: id }).name; }

function doPlant(room, p, stId) {
  const st = M.STATION_BY_ID[stId];
  if (room.phase !== 'playing' || !st || st.type !== 'ws') return false;
  if (p.role !== 'insider' || !p.alive || room.clock < p.plantReady) return false;
  if (room.vulns.has(stId) || !inRange(p, st)) return false;
  room.vulns.add(stId);
  room.vulnSeq.set(stId, (room.vulnSeq.get(stId) || 0) + 1);
  p.plantReady = room.clock + C.PLANT_CD;
  let shown = p.id, spoof = false;
  if (p.spoofArmed && p.spoofCharges > 0) {
    const others = [...room.players.values()].filter(q => q.id !== p.id && q.alive);
    if (others.length) { shown = rnd(others).id; spoof = true; p.spoofCharges--; p.spoofArmed = false; }
  }
  const occ = [...room.players.values()].filter(q => q.alive && q.cur === st.room).length;
  room.events.push({ t: room.clock, station: stId, room: st.room, real: p.id, shown, spoof, occ, gap: !spoof && Math.random() < 0.25 });
  send(p, { t: 'planted', station: stId });
  return true;
}
function doPatch(room, p, stId) {
  const st = M.STATION_BY_ID[stId];
  if (room.phase !== 'playing' || !st || p.role !== 'crew' || !room.vulns.has(stId) || !inRange(p, st)) return false;
  room.vulns.delete(stId);
  return true;
}
function doSabotage(room, p, kind) {
  const def = SABOTAGES[kind];
  if (!def || room.phase !== 'playing' || room.sab || p.role !== 'insider' || !p.alive || room.clock < p.sabReady) return false;
  room.sab = { kind, left: C.SAB_TIME };
  p.sabReady = room.clock + C.SAB_CD;
  room.fixBot = null;
  bcast(room, { t: 'alert', kind, name: def.name, desc: def.desc, station: def.station, left: C.SAB_TIME });
  return true;
}
function doFix(room, p, kind) {
  if (room.phase !== 'playing' || !room.sab || room.sab.kind !== kind || p.role !== 'crew') return false;
  const st = M.STATION_BY_ID[SABOTAGES[kind].station];
  if (!inRange(p, st)) return false;
  room.sab = null; room.fixBot = null;
  bcast(room, { t: 'alertClear', by: p.name });
  return true;
}
function doTaskDone(room, p, taskId) {
  const t = p.tasks[taskId];
  if (room.phase !== 'playing' || !t || t.done) return false;
  if (!inRange(p, M.STATION_BY_ID[t.station], 16)) return false;
  t.done = true;
  if (p.role === 'crew') { room.done++; checkWin(room); }
  return true;
}
function recordAttempt(p, skill, ok) {
  if (!SKILLS.has(skill)) return;
  const s = p.stats[skill] || (p.stats[skill] = { ok: 0, total: 0 });
  s.total++; if (ok) s.ok++;
}

function trackRooms(room) {
  for (const p of room.players.values()) {
    if (!p.alive) continue;
    const r = M.roomAt(Math.floor(p.x / M.TILE), Math.floor(p.y / M.TILE));
    if (r !== p.cur) {
      p.cur = r;
      if (r !== 'hall') { room.access.push({ t: room.clock, room: r, pid: p.id }); if (room.access.length > 500) room.access.shift(); }
    }
  }
}

// ---------- win / end ----------
function checkWin(room) {
  if (room.phase === 'ended') return true;
  const alive = [...room.players.values()].filter(p => p.alive);
  const ai = alive.filter(p => p.role === 'insider').length, ac = alive.length - ai;
  if (ai === 0) return endGame(room, 'crew', 'Every insider threat was identified and removed.');
  if (ai >= ac) return endGame(room, 'threat', 'The insider now has control: not enough crew left to stop them.');
  if (room.total > 0 && room.done >= room.total) return endGame(room, 'crew', 'All maintenance tasks were finished before the audit deadline.');
  return false;
}
function endGame(room, winner, reason) {
  if (room.phase === 'ended') return true;
  room.phase = 'ended'; room.meeting = null; room.sab = null;
  const ps = [...room.players.values()];
  const skills = {};
  const report = ps.map(p => {
    let ok = 0, total = 0;
    for (const [k, v] of Object.entries(p.stats)) { ok += v.ok; total += v.total; const s = skills[k] || (skills[k] = { ok: 0, total: 0 }); s.ok += v.ok; s.total += v.total; }
    return { id: p.id, name: p.name, color: p.color, insider: p.role === 'insider', bot: p.bot, tasks: p.tasks.filter(t => t.done).length, tasksTotal: p.tasks.length, ok, total, stats: p.stats };
  });
  bcast(room, { t: 'end', winner, reason, duration: Math.round(room.clock), report, skills });
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const rec = { ts: new Date().toISOString(), code: room.code, winner, reason, seconds: Math.round(room.clock), players: report.map(r => ({ name: r.name, bot: r.bot, role: r.insider ? 'insider' : 'crew', tasks: r.tasks, tasksTotal: r.tasksTotal, correct: r.ok, attempts: r.total, bySkill: r.stats })) };
    fs.appendFile(path.join(DATA_DIR, 'sessions.jsonl'), JSON.stringify(rec) + '\n', () => {});
  } catch (e) { /* logging is best-effort */ }
  return true;
}

// ---------- meetings ----------
function buildLog(room, e) {
  const names = new Set();
  for (const a of room.access) if (a.room === e.room && a.t <= e.t + 0.5 && a.t >= e.t - C.WINDOW) names.add(a.pid);
  if (e.spoof) { names.delete(e.real); names.add(e.shown); }
  else if (!e.gap) names.add(e.real);
  const nm = id => { const q = room.players.get(id); return q ? q.name : '?'; };
  return {
    time: mmss(e.t), station: M.STATION_BY_ID[e.station].name, where: playerRoomName(e.room),
    status: room.vulns.has(e.station) ? 'OPEN' : 'PATCHED',
    badges: [...names].map(nm).sort(), occ: e.occ,
  };
}
function startMeeting(room, caller, reason, stationId) {
  if (room.phase !== 'playing') return false;
  room.phase = 'meeting';
  for (const id of room.vulns) room.reported.add(id + '#' + room.vulnSeq.get(id));
  const now = Date.now();
  const events = room.events.filter(e => e.t > room.lastMeetingClock || room.vulns.has(e.station));
  const logs = events.map(e => buildLog(room, e));
  const ps = [...room.players.values()];
  const alive = ps.filter(p => p.alive);
  room.meeting = { caller: caller.id, reason, stage: 'discuss', endsAt: now + C.DISCUSS * 1000, votes: new Map(), plan: [], logs, closing: false };
  // seat everybody around the table
  alive.forEach((p, i) => {
    const a = (i / alive.length) * Math.PI * 2;
    p.x = M.MEETING_CENTER.x + Math.cos(a) * 80; p.y = M.MEETING_CENTER.y + Math.sin(a) * 60;
    p.cur = 'hall'; p.ai.path = []; p.ai.target = null; p.ai.mode = 'idle'; p.ai.dwell = 0;
  });
  bcast(room, {
    t: 'meeting', reason, caller: caller.name, station: stationId ? M.STATION_BY_ID[stationId].name : null,
    logs, stage: 'discuss', endsAt: room.meeting.endsAt, discuss: C.DISCUSS, vote: C.VOTE,
    players: ps.map(p => ({ id: p.id, name: p.name, color: p.color, alive: p.alive })),
    pos: { x: M.MEETING_CENTER.x, y: M.MEETING_CENTER.y },
  });
  for (const p of ps) send(p, { t: 'pos', x: p.x, y: p.y });
  botMeetingPlan(room);
  return true;
}
function tickMeeting(room) {
  const m = room.meeting; if (!m) return;
  const now = Date.now();
  for (const it of m.plan.slice()) if (now >= it.at) { m.plan.splice(m.plan.indexOf(it), 1); try { it.fn(); } catch (e) { console.error(e); } }
  if (m.stage === 'discuss' && now >= m.endsAt) {
    m.stage = 'vote'; m.endsAt = now + C.VOTE * 1000;
    bcast(room, { t: 'stage', stage: 'vote', endsAt: m.endsAt });
    for (const p of room.players.values()) if (p.bot && p.alive) scheduleBotVote(room, p);
  } else if (m.stage === 'vote') {
    const voters = [...room.players.values()].filter(p => p.alive);
    if (!m.closing && voters.every(p => m.votes.has(p.id))) { m.closing = true; m.endsAt = Math.min(m.endsAt, now + 1500); }
    if (now >= m.endsAt) resolveVotes(room);
  } else if (m.stage === 'result' && now >= m.endsAt) endMeeting(room);
}
function resolveVotes(room) {
  const m = room.meeting;
  const tally = {}; const votes = [];
  for (const [voter, target] of m.votes) { tally[target] = (tally[target] || 0) + 1; votes.push({ voter, target }); }
  let top = null, topN = 0, tie = false;
  for (const [k, n] of Object.entries(tally)) { if (n > topN) { top = k; topN = n; tie = false; } else if (n === topN) tie = true; }
  let ejected = null;
  if (top && top !== 'skip' && !tie) {
    const p = room.players.get(Number(top));
    if (p) { p.alive = false; ejected = { id: p.id, name: p.name, color: p.color, insider: p.role === 'insider' }; }
  }
  m.stage = 'result'; m.endsAt = Date.now() + C.RESULT * 1000;
  bcast(room, { t: 'result', ejected, tally, votes, tie: tie && !!top, endsAt: m.endsAt });
}
function endMeeting(room) {
  room.meeting = null;
  if (checkWin(room)) return;
  room.phase = 'playing';
  room.lastMeetingClock = room.clock;
  for (const p of room.players.values()) {
    p.plantReady = room.clock + C.POST_MEETING_CD; p.lastMoveT = Date.now();
    p.ai.path = []; p.ai.target = null; p.ai.mode = 'idle'; p.ai.dwell = 0; p.ai.seen.clear();
  }
  room.fixBot = null;
  bcast(room, { t: 'resume' });
}

// ---------- bots ----------
function bfs(sx, sy, tx, ty) {
  const key = (x, y) => y * M.W + x;
  const prev = new Map([[key(sx, sy), -1]]);
  const q = [[sx, sy]];
  while (q.length) {
    const [x, y] = q.shift();
    if (x === tx && y === ty) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (M.tileSolid(nx, ny) || prev.has(key(nx, ny))) continue;
      prev.set(key(nx, ny), key(x, y)); q.push([nx, ny]);
    }
  }
  if (!prev.has(key(tx, ty))) return [];
  const path = []; let k = key(tx, ty);
  while (k !== -1 && k !== key(sx, sy)) { path.push({ x: k % M.W, y: Math.floor(k / M.W) }); k = prev.get(k); }
  return path.reverse();
}
function botGo(p, stId, mode, dwell) {
  const st = M.STATION_BY_ID[stId];
  p.ai.target = stId; p.ai.mode = mode; p.ai.dwell = 0; p.ai.dwellFor = dwell;
  p.ai.path = bfs(Math.floor(p.x / M.TILE), Math.floor(p.y / M.TILE), st.x, st.y);
}
function botIdle(p) { p.ai.target = null; p.ai.mode = 'idle'; p.ai.dwell = 0; p.ai.path = []; }

function updateBots(room, dt) {
  for (const p of room.players.values()) if (p.bot) { try { botTick(room, p, dt); } catch (e) { console.error('bot error', e); } if (room.phase !== 'playing') return; }
}
function botTick(room, p, dt) {
  const ai = p.ai;
  // perception: crew bots notice open vulnerabilities
  if (p.alive && p.role === 'crew' && ai.mode !== 'report' && ai.mode !== 'patch' && ai.mode !== 'fix') {
    for (const id of room.vulns) {
      const st = M.STATION_BY_ID[id];
      const key = id + '#' + room.vulnSeq.get(id);
      if (ai.seen.has(key) || dist(p.x, p.y, st.cx, st.cy) > 7 * M.TILE) continue;
      ai.seen.add(key);
      // vulnerabilities already discussed in a meeting are simply patched
      botGo(p, id, (!room.reported.has(key) && Math.random() < 0.5) ? 'report' : 'patch', 1.2);
      break;
    }
  }
  // dwelling at a station
  if (ai.target && !ai.path.length && ai.dwell > 0) {
    ai.dwell -= dt;
    if (ai.dwell <= 0) botFinish(room, p);
    return;
  }
  // walking
  if (ai.path.length) {
    const w = ai.path[0], wx = w.x * M.TILE + M.TILE / 2, wy = w.y * M.TILE + M.TILE / 2;
    const dx = wx - p.x, dy = wy - p.y, d = Math.hypot(dx, dy), step = C.SPEED * 0.8 * dt;
    if (d <= step) { p.x = wx; p.y = wy; ai.path.shift(); }
    else { p.x += dx / d * step; p.y += dy / d * step; if (Math.abs(dx) > 1) p.f = dx < 0 ? -1 : 1; }
    return;
  }
  // arrived (or nothing to do)
  if (ai.target) {
    const st = M.STATION_BY_ID[ai.target];
    if (dist(p.x, p.y, st.cx, st.cy) <= 50) { ai.dwell = ai.dwellFor || 2; ai.dwellFor = 0; return; }
    botIdle(p); return;
  }
  botChoose(room, p);
}
function botFinish(room, p) {
  const ai = p.ai, id = ai.target, mode = ai.mode;
  botIdle(p);
  if (room.phase !== 'playing') return;
  if (mode === 'task') {
    const t = p.tasks.find(t => t.station === id && !t.done);
    if (t) { t.done = true; if (p.role === 'crew') { room.done++; checkWin(room); } }
  } else if (mode === 'patch') { if (p.alive) doPatch(room, p, id); }
  else if (mode === 'report') { if (p.alive && room.vulns.has(id)) startMeeting(room, p, 'vuln', id); }
  else if (mode === 'fix') { if (room.sab) doFix(room, p, room.sab.kind); }
  else if (mode === 'plant') {
    const witnesses = [...room.players.values()].filter(q => q.alive && q.id !== p.id && q.role !== 'insider' && dist(p.x, p.y, q.x, q.y) < 7 * M.TILE);
    if (witnesses.length === 0 || Math.random() < 0.15) doPlant(room, p, id);
  }
}
function botChoose(room, p) {
  const ai = p.ai;
  if (!p.alive && p.role === 'insider') return;
  if (p.role === 'insider') {
    if (!room.sab && room.clock >= p.sabReady && Math.random() < 0.01) { doSabotage(room, p, rnd(Object.keys(SABOTAGES))); return; }
    if (room.clock >= p.plantReady) {
      const opts = M.STATIONS.filter(s => s.type === 'ws' && !room.vulns.has(s.id));
      if (opts.length) { botGo(p, rnd(opts).id, 'plant', 0.8); return; }
    }
    const open = p.tasks.filter(t => !t.done);
    const st = open.length ? M.STATION_BY_ID[rnd(open).station] : rnd(M.STATIONS);
    botGo(p, st.id, 'fake', 3 + Math.random() * 3);
    return;
  }
  // crew
  if (room.sab && p.alive && (room.fixBot == null || !room.players.has(room.fixBot)) && Math.random() < 0.02 && room.sab.left < C.SAB_TIME - 9) {
    room.fixBot = p.id; botGo(p, SABOTAGES[room.sab.kind].station, 'fix', 2.5); return;
  }
  // proactive maintenance: crew bots sweep for open vulnerabilities, nearest first
  if (p.alive && room.vulns.size && Math.random() < 0.6) {
    const near = [...room.vulns].map(id => M.STATION_BY_ID[id]).sort((a, b) => dist(p.x, p.y, a.cx, a.cy) - dist(p.x, p.y, b.cx, b.cy))[0];
    botGo(p, near.id, 'patch', 1.2); return;
  }
  const open = p.tasks.filter(t => !t.done);
  if (open.length) { const t = rnd(open); botGo(p, t.station, 'task', 3 + Math.random() * 3.5); }
  else botGo(p, rnd(M.STATIONS).id, 'wander', 1 + Math.random() * 2);
}
function suspectCounts(room) {
  const c = {};
  for (const l of room.meeting.logs) for (const n of l.badges) c[n] = (c[n] || 0) + 1;
  return c;
}
function botMeetingPlan(room) {
  const m = room.meeting, now = Date.now();
  const bots = [...room.players.values()].filter(p => p.bot && p.alive);
  const roomNames = M.ROOMS.map(r => r.name);
  const sayers = shuffle(bots.slice());
  sayers.forEach((p, i) => {
    const at = now + 3000 + Math.random() * 28000;
    m.plan.push({ at, fn: () => {
      if (room.phase !== 'meeting' || !m || m.stage !== 'discuss') return;
      let text;
      if (p.role === 'insider') {
        const others = [...room.players.values()].filter(q => q.alive && q.role !== 'insider');
        text = Math.random() < 0.5 || !others.length ? `I was working in ${rnd(roomNames)} the whole time.` : `${rnd(others).name} has been acting strange. Check the logs!`;
      } else if (i === 0 && m.logs.length) {
        const l = rnd(m.logs);
        text = `${l.station} in ${l.where} was hit at ${l.time}. Badge scans: ${l.badges.join(', ') || 'none recorded'}.`;
      } else text = rnd([`I was doing my tasks near ${rnd(roomNames)}.`, 'Nothing suspicious on my side.', 'Compare the badge logs with who was where.', 'Do not skip if we have solid evidence!']);
      bcast(room, { t: 'chat', from: p.id, text });
    } });
  });
}
function scheduleBotVote(room, p) {
  const m = room.meeting;
  m.plan.push({ at: Date.now() + 2000 + Math.random() * 14000, fn: () => {
    if (!room.meeting || m.stage !== 'vote' || m.votes.has(p.id) || !p.alive) return;
    const cands = [...room.players.values()].filter(q => q.alive && q.id !== p.id);
    let target = 'skip';
    if (p.role === 'insider') {
      const crew = cands.filter(q => q.role !== 'insider');
      if (crew.length && Math.random() < 0.6) target = rnd(crew).id;
    } else {
      const counts = suspectCounts(room);
      const scored = cands.map(q => ({ q, s: counts[q.name] || 0 })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
      if (scored.length && Math.random() < 0.7) target = scored[0].q.id;
      else if (Math.random() < 0.3 && cands.length) target = rnd(cands).id;
    }
    m.votes.set(p.id, target);
    bcast(room, { t: 'voted', who: p.id });
  } });
}

// ---------- message handling ----------
function handle(ws, m) {
  const room = ws.room, p = room && room.players.get(ws.pid);
  switch (m.t) {
    case 'create': {
      if (room) return;
      const r = createRoom(); const pl = addPlayer(r, m.name, ws, false);
      send(pl, { t: 'joined', you: pl.id, code: r.code }); sendLobby(r); return;
    }
    case 'join': {
      if (room) return;
      const r = rooms.get(clean(m.code, 4).toUpperCase());
      if (!r) return send({ ws }, { t: 'err', msg: 'Room not found. Check the code.' });
      if (r.phase !== 'lobby') return send({ ws }, { t: 'err', msg: 'That game has already started.' });
      if (r.players.size >= C.MAX) return send({ ws }, { t: 'err', msg: 'Room is full.' });
      const pl = addPlayer(r, m.name, ws, false);
      send(pl, { t: 'joined', you: pl.id, code: r.code }); sendLobby(r); return;
    }
    default: break;
  }
  if (!room || !p) return;
  const isHost = room.hostId === p.id;
  switch (m.t) {
    case 'addBot': if (isHost && room.phase === 'lobby' && room.players.size < C.MAX) {
      const used = new Set([...room.players.values()].map(q => q.name));
      addPlayer(room, BOT_NAMES.find(n => !used.has(n)) || 'Bot', null, true).bot = true; sendLobby(room);
    } return;
    case 'removeBot': if (isHost && room.phase === 'lobby') {
      const bots = [...room.players.values()].filter(q => q.bot);
      if (bots.length) { room.players.delete(bots[bots.length - 1].id); sendLobby(room); }
    } return;
    case 'settings': if (isHost && room.phase === 'lobby') {
      room.settings.impostors = Math.max(1, Math.min(2, Number(m.impostors) || 1));
      room.settings.tasks = Math.max(3, Math.min(8, Number(m.tasks) || 5));
      sendLobby(room);
    } return;
    case 'start': if (isHost && room.phase === 'lobby') {
      if (room.players.size < C.MIN) return send(p, { t: 'err', msg: `Need at least ${C.MIN} players. Add some bots!` });
      startGame(room);
    } return;
    case 'again': if (isHost && room.phase === 'ended') {
      room.phase = 'lobby'; resetRoomState(room); room.players.forEach(resetPlayer); sendLobby(room);
    } return;
    case 'move': {
      if (room.phase !== 'playing') return;
      const x = Number(m.x), y = Number(m.y);
      if (!isFinite(x) || !isFinite(y)) return;
      const now = Date.now(), dt = Math.min(0.6, (now - p.lastMoveT) / 1000);
      p.lastMoveT = now;
      if (dist(x, y, p.x, p.y) > C.SPEED * 1.7 * dt + 14 || M.blocked(x, y, 10)) { send(p, { t: 'pos', x: p.x, y: p.y }); return; }
      p.x = x; p.y = y; p.f = m.f < 0 ? -1 : 1; return;
    }
    case 'attempt': recordAttempt(p, String(m.skill), !!m.ok); return;
    case 'taskDone': if (doTaskDone(room, p, Number(m.id))) send(p, { t: 'taskOk', id: Number(m.id) }); return;
    case 'plant': doPlant(room, p, String(m.station)); return;
    case 'spoof': if (p.role === 'insider' && p.spoofCharges > 0) p.spoofArmed = !p.spoofArmed; return;
    case 'patch': if (doPatch(room, p, String(m.station))) send(p, { t: 'patched', station: String(m.station) }); return;
    case 'sabotage': doSabotage(room, p, String(m.kind)); return;
    case 'fixDone': doFix(room, p, String(m.kind)); return;
    case 'report': {
      const st = M.STATION_BY_ID[String(m.station)];
      if (p.alive && st && room.vulns.has(st.id) && inRange(p, st, 40)) startMeeting(room, p, 'vuln', st.id);
      return;
    }
    case 'emergency': {
      const st = M.STATION_BY_ID.con1;
      if (!p.alive || p.emerg <= 0 || room.sab || room.phase !== 'playing' || !inRange(p, st)) return;
      p.emerg--; startMeeting(room, p, 'emergency', null); return;
    }
    case 'chat': {
      const mt = room.meeting, now = Date.now();
      if (room.phase !== 'meeting' || !mt || !p.alive || now - p.lastChat < 500) return;
      const text = clean(m.text, 120); if (!text) return;
      p.lastChat = now; bcast(room, { t: 'chat', from: p.id, text }); return;
    }
    case 'vote': {
      const mt = room.meeting;
      if (room.phase !== 'meeting' || !mt || mt.stage !== 'vote' || !p.alive || mt.votes.has(p.id)) return;
      let target = m.target === 'skip' ? 'skip' : Number(m.target);
      if (target !== 'skip') { const q = room.players.get(target); if (!q || !q.alive || q.id === p.id) return; }
      mt.votes.set(p.id, target); bcast(room, { t: 'voted', who: p.id }); return;
    }
    default: return;
  }
}

function onClose(ws) {
  const room = ws.room; if (!room) return;
  const p = room.players.get(ws.pid); if (!p) return;
  p.ws = null;
  if (room.phase === 'lobby') {
    room.players.delete(p.id);
    if (room.hostId === p.id) { const h = [...room.players.values()].find(q => !q.bot); room.hostId = h ? h.id : null; }
  } else {
    // keep the game going: a bot takes over the disconnected player
    p.bot = true; p.name = p.name;
    if (room.hostId === p.id) { const h = [...room.players.values()].find(q => !q.bot && q.ws); room.hostId = h ? h.id : null; }
    if (room.meeting && room.meeting.stage === 'vote' && p.alive && !room.meeting.votes.has(p.id)) scheduleBotVote(room, p);
  }
  const humans = [...room.players.values()].filter(q => !q.bot && q.ws);
  if (!humans.length) { rooms.delete(room.code); return; }
  if (room.phase === 'lobby') sendLobby(room);
}

wss.on('connection', ws => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', raw => { let m; try { m = JSON.parse(raw); } catch { return; } if (m && typeof m.t === 'string') { try { handle(ws, m); } catch (e) { console.error(e); } } });
  ws.on('close', () => onClose(ws));
  ws.on('error', () => {});
});
setInterval(() => { wss.clients.forEach(ws => { if (!ws.isAlive) return ws.terminate(); ws.isAlive = false; try { ws.ping(); } catch {} }); }, 30000);

// ---------- main loop ----------
function broadcastState(room) {
  const ps = [...room.players.values()];
  const base = {
    t: 'state', clock: Math.floor(room.clock),
    p: ps.map(p => [p.id, Math.round(p.x), Math.round(p.y), p.f, p.alive ? 1 : 0]),
    v: [...room.vulns], integ: Math.round(room.integ * 10) / 10, done: room.done, total: room.total,
    sab: room.sab ? { k: room.sab.kind, left: Math.ceil(room.sab.left) } : null,
  };
  for (const p of ps) {
    if (!p.ws) continue;
    send(p, Object.assign({ me: { plantCd: Math.max(0, Math.ceil(p.plantReady - room.clock)), sabCd: Math.max(0, Math.ceil(p.sabReady - room.clock)), emerg: p.emerg, spoof: p.spoofCharges, armed: p.spoofArmed, alive: p.alive } }, base));
  }
}
let last = Date.now();
setInterval(() => {
  const now = Date.now(), dt = Math.min(0.25, (now - last) / 1000) * TIMESCALE; last = now;
  for (const room of rooms.values()) {
    try {
      if (room.phase === 'playing') {
        room.clock += dt;
        updateBots(room, dt);
        if (room.phase !== 'playing') continue;
        trackRooms(room);
        if (room.vulns.size) room.integ -= room.vulns.size * C.DRAIN * dt;
        if (room.sab) { room.sab.left -= dt; if (room.sab.left <= 0) { endGame(room, 'threat', `The ${SABOTAGES[room.sab.kind].name} was not fixed in time.`); continue; } }
        if (room.integ <= 0) { room.integ = 0; endGame(room, 'threat', 'System integrity collapsed: too many unpatched vulnerabilities.'); continue; }
        broadcastState(room);
      } else if (room.phase === 'meeting') tickMeeting(room);
    } catch (e) { console.error('tick error', e); }
  }
}, C.TICK);

if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => {
    const nets = require('os').networkInterfaces();
    const ips = Object.values(nets).flat().filter(n => n && n.family === 'IPv4' && !n.internal).map(n => n.address);
    console.log(`LAB BREACH server running on port ${PORT}`);
    console.log(`  This computer : http://localhost:${PORT}`);
    ips.forEach(ip => console.log(`  Same Wi-Fi/LAN: http://${ip}:${PORT}`));
  });
}
module.exports = { server, wss, rooms, C };
