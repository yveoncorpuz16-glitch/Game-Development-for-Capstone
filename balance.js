// Balance probe: plays N rounds with 6 bot-controlled players (the human seat is handed to the bot AI) at accelerated time.
process.env.LB_TIMESCALE = process.env.LB_TIMESCALE || '30'; process.env.LB_DISCUSS = '1'; process.env.LB_VOTE = '2'; process.env.LB_RESULT = '1';
const WebSocket = require('ws');
const { server, rooms } = require('../server.js');
const PORT = 4010, tally = { crew: 0, threat: 0 }, reasons = {};
function round() { return new Promise(res => {
  const ws = new WebSocket('ws://localhost:' + PORT); let started = false;
  ws.on('open', () => ws.send(JSON.stringify({ t: 'create', name: 'Idle' })));
  ws.on('message', raw => { const m = JSON.parse(raw);
    if (m.t === 'lobby' && !started) { if (m.players.length < 6) ws.send(JSON.stringify({ t: 'addBot' })); else { started = true; ws.send(JSON.stringify({ t: 'start' })); } }
    if (m.t === 'start') { const r = [...rooms.values()][0]; for (const p of r.players.values()) p.bot = true; } // hand the human's seat to the bot AI
    if (m.t === 'stage' && m.stage === 'vote') ws.send(JSON.stringify({ t: 'vote', target: 'skip' }));
    if (m.t === 'end') { tally[m.winner]++; const k = m.reason.slice(0, 45); reasons[k] = (reasons[k] || 0) + 1; console.log('round', m.winner, Math.round(m.duration) + 's'); ws.close(); res(); }
  }); }); }
(async () => { await new Promise(r => server.listen(PORT, r)); const N = Number(process.argv[2] || 10); for (let i = 0; i < N; i++) await round();
  console.log('games:', N, JSON.stringify(tally), JSON.stringify(reasons)); process.exit(0); })();
