process.env.LB_TIMESCALE='30';process.env.LB_DISCUSS='1';process.env.LB_VOTE='2';process.env.LB_RESULT='1';
const WebSocket=require('ws');const {server,rooms}=require('../server.js');
(async()=>{await new Promise(r=>server.listen(4020,r));
const ws=new WebSocket('ws://localhost:4020');let started=false;
ws.on('open',()=>ws.send(JSON.stringify({t:'create',name:'Idle'})));
ws.on('message',raw=>{const m=JSON.parse(raw);
 if(m.t==='lobby'&&!started){if(m.players.length<6)ws.send(JSON.stringify({t:'addBot'}));else{started=true;ws.send(JSON.stringify({t:'start'}));}}
 if(m.t==='stage'&&m.stage==='vote')ws.send(JSON.stringify({t:'vote',target:'skip'}));
 if(m.t==='end'){console.log('END',m.winner,m.reason);process.exit(0);}});
let n=0;
setInterval(()=>{const r=[...rooms.values()][0];if(!r||r.phase==='lobby')return;
 const modes={};for(const p of r.players.values())if(p.bot){const k=p.role[0]+':'+p.ai.mode+(p.alive?'':'(dead)');modes[k]=(modes[k]||0)+1;}
 console.log(n++,'t='+Math.round(r.clock),r.phase,'vulns='+r.vulns.size,'integ='+Math.round(r.integ),'sab='+(r.sab?r.sab.kind:'-'),JSON.stringify(modes));},1500);
setTimeout(()=>process.exit(0),60000);})();
