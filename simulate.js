'use strict';
/*
 * End-to-end simulation: starts the real server (with accelerated bots) and plays full rounds with a scripted client.
 * Usage: npm test
 */
process.env.LB_TIMESCALE = process.env.LB_TIMESCALE || '12';
process.env.LB_DISCUSS = '2'; process.env.LB_VOTE = '3'; process.env.LB_RESULT = '1';
const WebSocket = require('ws');
const M = require('../shared/map.js');
const { server, rooms } = require('../server.js');

const PORT = 3999;
const results = { crewRounds: 0, insiderRounds: 0, ends: [], checks: [] };
const check = (name, ok, extra) => { results.checks.push({ name, ok: !!ok }); console.log((ok ? '  PASS ' : '  FAIL ') + name + (extra ? ' ' + extra : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

class Client {
  constructor(name) { this.name = name; this.msgs = []; this.listeners = []; this.x = 0; this.y = 0; this.me = null; this.phase = 'lobby'; }
  connect() {
    return new Promise((res, rej) => {
      this.ws = new WebSocket('ws://localhost:' + PORT);
      this.ws.on('open', res); this.ws.on('error', rej);
      this.ws.on('message', raw => { const m = JSON.parse(raw); this.msgs.push(m); this.onMsg(m); this.listeners.forEach(l => l(m)); });
    });
  }
  send(o) { this.ws.send(JSON.stringify(o)); }
  onMsg(m) {
    if (m.t === 'joined') this.id = m.you, this.code = m.code;
    if (m.t === 'start') { this.role = m.role; this.tasks = m.tasks; this.x = m.x; this.y = m.y; this.phase = 'playing'; this.done = 0; this.cfg = m.cfg; }
    if (m.t === 'pos') { this.x = m.x; this.y = m.y; }
    if (m.t === 'state') { this.state = m; this.me = m.me; }
    if (m.t === 'meeting') this.phase = 'meeting';
    if (m.t === 'resume') this.phase = 'playing';
    if (m.t === 'end') { this.phase = 'ended'; this.end = m; }
    if (m.t === 'lobby') { this.lobby = m; if (this.phase === 'ended') this.phase = 'lobby'; }
  }
  waitFor(pred, ms) {
    return new Promise(res => {
      const found = this.msgs.find(pred); if (found) return res(found);
      const to = setTimeout(() => { this.listeners = this.listeners.filter(l => l !== h); res(null); }, ms || 8000);
      const h = m => { if (pred(m)) { clearTimeout(to); this.listeners = this.listeners.filter(l => l !== h); res(m); } };
      this.listeners.push(h);
    });
  }
  waitNext(pred, ms) { // only messages that arrive after this call
    return new Promise(res => {
      const to = setTimeout(() => { this.listeners = this.listeners.filter(l => l !== h); res(null); }, ms || 8000);
      const h = m => { if (pred(m)) { clearTimeout(to); this.listeners = this.listeners.filter(l => l !== h); res(m); } };
      this.listeners.push(h);
    });
  }
}

function bfs(sx, sy, tx, ty) {
  const key = (x, y) => y * M.W + x, prev = new Map([[key(sx, sy), -1]]), q = [[sx, sy]];
  while (q.length) { const [x, y] = q.shift(); if (x === tx && y === ty) break; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (M.tileSolid(nx, ny) || prev.has(key(nx, ny))) continue; prev.set(key(nx, ny), key(x, y)); q.push([nx, ny]); } }
  const path = []; let k = key(tx, ty); while (k !== -1 && k !== key(sx, sy)) { path.push({ x: k % M.W, y: Math.floor(k / M.W) }); k = prev.get(k); } return path.reverse();
}
async function walkTo(c, st, maxMs) {
  const path = bfs(Math.floor(c.x / M.TILE), Math.floor(c.y / M.TILE), st.x, st.y);
  const start = Date.now(); let corrected = 0;
  for (const w of path) {
    const wx = w.x * M.TILE + 16, wy = w.y * M.TILE + 16;
    while (Math.hypot(wx - c.x, wy - c.y) > 1) {
      if (c.phase !== 'playing' || Date.now() - start > (maxMs || 25000)) return { ok: false, corrected };
      const d = Math.hypot(wx - c.x, wy - c.y), step = Math.min(d, 150 * 0.05 * 0.85);
      c.x += (wx - c.x) / d * step; c.y += (wy - c.y) / d * step;
      const px = c.x, py = c.y;
      c.send({ t: 'move', x: c.x, y: c.y, f: 1 });
      await sleep(50);
      if (Math.hypot(c.x - px, c.y - py) > 0.01) corrected++; // a 'pos' message moved us
    }
  }
  return { ok: Math.hypot(st.cx - c.x, st.cy - c.y) <= 64, corrected };
}

async function playRound(round, wantRole) {
  console.log(`\n=== Round ${round} ===`);
  const c = new Client('Tester'); await c.connect();
  c.send({ t: 'create', name: 'Tester' });
  await c.waitFor(m => m.t === 'lobby');
  for (let i = 0; i < 5; i++) c.send({ t: 'addBot' });
  c.send({ t: 'settings', impostors: 1, tasks: 3 });
  await sleep(200);
  check('lobby has 6 players', c.lobby && c.lobby.players.length === 6);
  c.send({ t: 'start' });
  const st = await c.waitFor(m => m.t === 'start');
  check('start message received', !!st);
  if (!st) return null;
  check('3 tasks assigned', st.tasks.length === 3);
  check('role is crew or insider', st.role === 'crew' || st.role === 'insider');
  const gotState = await c.waitFor(m => m.t === 'state', 3000);
  check('state broadcasts arriving', !!gotState);
  let myTask = null, sentAttempt = false;

  if (c.role === 'crew') {
    results.crewRounds++;
    // 1) cheat attempt: teleport must be rejected
    c.send({ t: 'move', x: 30 * 32, y: 20 * 32, f: 1 });
    const corr = await c.waitFor(m => m.t === 'pos', 2000);
    check('teleport rejected with position correction', !!corr);
    // 2) completing a task out of range must fail
    c.send({ t: 'taskDone', id: 0 });
    await sleep(300);
    check('out-of-range task completion rejected', !c.msgs.some(m => m.t === 'taskOk'));
    // 3) walk to a task and complete it
    myTask = c.tasks.slice().sort((a, b) => Math.hypot(M.STATION_BY_ID[a.station].cx - c.x, M.STATION_BY_ID[a.station].cy - c.y) - Math.hypot(M.STATION_BY_ID[b.station].cx - c.x, M.STATION_BY_ID[b.station].cy - c.y))[0];
    const stn = M.STATION_BY_ID[myTask.station];
    const w = await walkTo(c, stn, 20000);
    if (c.phase === 'playing') {
      check('walked to task station within range', w.ok, `(corrections=${w.corrected})`);
      c.send({ t: 'attempt', skill: myTask.skill, ok: true }); sentAttempt = true;
      c.send({ t: 'taskDone', id: myTask.id });
      const ok = await c.waitFor(m => m.t === 'taskOk' && m.id === myTask.id, 2000);
      check('task completion accepted in range', !!ok);
    }
  } else {
    results.insiderRounds++;
    const insiders = st.insiders; check('insider receives insider list', insiders.length === 1 && insiders[0].id === c.id);
    c.send({ t: 'plant', station: 'wsA1' });
    await sleep(300);
    check('plant before cooldown/out of range rejected', !c.msgs.some(m => m.t === 'planted'));
    c.send({ t: 'sabotage', kind: 'ddos' });
    await sleep(300);
    check('sabotage before cooldown rejected', !c.msgs.some(m => m.t === 'alert'));
    // wait for cooldown (15s game time ~ 1.3s at x12), then walk to nearest workstation and plant
    const wsList = M.STATIONS.filter(s => s.type === 'ws').sort((a, b) => Math.hypot(a.cx - c.x, a.cy - c.y) - Math.hypot(b.cx - c.x, b.cy - c.y));
    const target = wsList[0];
    const w = await walkTo(c, target, 20000);
    if (c.phase === 'playing') {
      c.send({ t: 'spoof' });
      await sleep(1500);
      c.send({ t: 'plant', station: target.id });
      const pl = await c.waitFor(m => m.t === 'planted', 2000);
      check('plant accepted at workstation', !!pl, w.ok ? '' : '(not in range?)');
      await sleep(300);
      check('vulnerability appears in state', c.state && c.state.v.includes(target.id));
      for (let i = 0; i < 80 && !(c.phase === 'playing' && c.me && c.me.sabCd === 0 && !c.state.sab); i++) await sleep(100);
      if (c.phase === 'playing' && c.me && c.me.sabCd === 0) {
        c.send({ t: 'sabotage', kind: 'wifi' });
        const al = await c.waitFor(m => m.t === 'alert', 2500);
        check('sabotage accepted after cooldown', !!al);
      } else console.log('  (skipped sabotage check: a meeting or end interrupted)');
    }
  }

  // Scripted part done: hand this seat to the bot AI (same as a disconnect takeover) so the round can finish.
  { const r = rooms.get(c.code); const me = r && r.players.get(c.id); if (me) { me.bot = true; me.ai.path = []; me.ai.target = null; me.ai.mode = 'idle'; } }
  // Let the bots play. Handle meetings; wait for the round to end.
  const meetings = [];
  c.listeners.push(m => {
    if (m.t === 'meeting') {
      meetings.push(m); setTimeout(() => c.send({ t: 'chat', text: 'testing chat <b>' }), 300);
      if (c.me && c.me.alive) setTimeout(() => c.send({ t: 'vote', target: 'skip' }), 2600);
    }
    if (m.t === 'stage' && m.stage === 'vote') setTimeout(() => c.send({ t: 'vote', target: 'skip' }), 100);
  });
  const end = await c.waitFor(m => m.t === 'end', 120000);
  check('round ended with a winner', !!end, end ? `(${end.winner}: ${end.reason})` : '');
  if (end) {
    results.ends.push(end.winner);
    check('end report lists all players', end.report.length === 6);
    check('report records my quiz attempt (crew)', c.role !== 'crew' || !sentAttempt || (end.report.find(r => r.id === c.id).total >= 1));
    const chats = c.msgs.filter(m => m.t === 'chat').map(m => m.text);
    check('chat text is sanitized', !chats.some(t => /[<>]/.test(t)));
    if (meetings.length) {
      const logs = meetings[0].logs;
      check('meeting message includes logs array', Array.isArray(logs));
      if (logs.length) check('log entries have badges/occupancy', logs.every(l => Array.isArray(l.badges) && typeof l.occ === 'number'));
    }
  }
  console.log(`  summary: role=${c.role} meetings=${meetings.length} winner=${end && end.winner}`);
  // Back to lobby test
  if (end) {
    c.send({ t: 'again' });
    const lob = await c.waitNext(m => m.t === 'lobby', 2000);
    check('host can return to lobby after the game', !!lob && lob.players.length === 6);
  }
  c.ws.close(); await sleep(150);
  return end;
}

async function multiHumanTest() {
  console.log('\n=== Multi-human + disconnect test ===');
  const a = new Client('A'), b = new Client('B');
  await a.connect(); a.send({ t: 'create', name: 'Alice' }); await a.waitFor(m => m.t === 'lobby');
  await b.connect(); b.send({ t: 'join', name: 'Alice', code: a.code }); // duplicate name on purpose
  const j = await b.waitFor(m => m.t === 'joined');
  check('second human joined by code', !!j);
  await sleep(150);
  check('duplicate names are made unique', new Set(b.lobby.players.map(p => p.name.toLowerCase())).size === b.lobby.players.length);
  const bad = new Client('C'); await bad.connect(); bad.send({ t: 'join', name: 'X', code: 'ZZZZ' });
  const err = await bad.waitFor(m => m.t === 'err'); check('bad room code gives an error', !!err); bad.ws.close();
  a.send({ t: 'addBot' }); a.send({ t: 'addBot' }); await sleep(150);
  b.send({ t: 'start' }); await sleep(200);
  check('non-host cannot start the game', a.phase !== 'playing');
  a.send({ t: 'start' });
  const s = await a.waitFor(m => m.t === 'start'); check('host starts 4-player game', !!s);
  await b.waitFor(m => m.t === 'start');
  b.ws.close(); await sleep(300);
  const late = new Client('D'); await late.connect(); late.send({ t: 'join', name: 'Late', code: a.code });
  const e2 = await late.waitFor(m => m.t === 'err'); check('cannot join a game in progress', !!e2); late.ws.close();
  const st1 = await a.waitNext(m => m.t === 'state', 1500);
  check('game continues after a player disconnects', !!st1);
  const room = rooms.get(a.code);
  check('disconnected player replaced by a bot', room && [...room.players.values()].filter(p => p.bot).length === 3);
  a.ws.close(); await sleep(400);
  check('room is deleted when the last human leaves', !rooms.has(a.code));
}

(async () => {
  await new Promise(r => server.listen(PORT, r));
  const t0 = Date.now();
  let round = 0;
  while ((results.crewRounds < 2 || results.insiderRounds < 1) && round < 10) { round++; await playRound(round); }
  await multiHumanTest();
  const fails = results.checks.filter(c => !c.ok);
  console.log(`\nRounds played: ${round} (crew ${results.crewRounds}, insider ${results.insiderRounds}) winners: ${results.ends.join(', ')}`);
  console.log(`Checks: ${results.checks.length - fails.length}/${results.checks.length} passed in ${Math.round((Date.now() - t0) / 1000)}s`);
  fails.forEach(f => console.log('  FAILED:', f.name));
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('TEST CRASH', e); process.exit(2); });
