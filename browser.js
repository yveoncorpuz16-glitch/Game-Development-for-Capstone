// Headless-browser smoke test: loads the real client, plays solo vs bots, captures screenshots, and fails on JS errors.
process.env.LB_TIMESCALE = '1';
const { chromium } = require('playwright');
const { server } = require('../server.js');
(async () => {
  await new Promise(r => server.listen(4030, r));
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; pg.on('pageerror', e => errs.push('pageerror: ' + e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await pg.goto('http://localhost:4030/'); await pg.fill('#nameInput', 'Yveon');
  await pg.screenshot({ path: 'test/shots/1-title.png' });
  await pg.click('#btnCreate'); await pg.waitForSelector('#lobby:not(.hidden)');
  for (let i = 0; i < 4; i++) { await pg.click('#btnAddBot'); await pg.waitForTimeout(120); }
  await pg.screenshot({ path: 'test/shots/2-lobby.png' });
  await pg.click('#btnStart'); await pg.waitForSelector('#roleReveal:not(.hidden)');
  await pg.screenshot({ path: 'test/shots/3-role.png' });
  await pg.waitForSelector('#roleReveal', { state: 'hidden', timeout: 6000 });
  // walk with keyboard
  await pg.keyboard.down('KeyD'); await pg.waitForTimeout(700); await pg.keyboard.up('KeyD');
  await pg.screenshot({ path: 'test/shots/4-play.png' });
  // open map
  await pg.keyboard.press('KeyM'); await pg.waitForTimeout(200); await pg.screenshot({ path: 'test/shots/5-map.png' }); await pg.keyboard.press('KeyM');
  // teleport the player next to a task via the client state to test the minigame UI (server validates position: so walk using real keys is hard; instead open via the exposed DOM flow by moving server-side)
  const info = await pg.evaluate(() => ({ tasks: document.querySelectorAll('#taskList li').length, role: document.getElementById('roleTag').textContent }));
  console.log('HUD tasks:', info.tasks, 'role:', info.role);
  await b.close(); server.close();
  console.log(errs.length ? 'JS ERRORS:\n' + errs.join('\n') : 'No JS errors.'); process.exit(errs.length ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(2); });
