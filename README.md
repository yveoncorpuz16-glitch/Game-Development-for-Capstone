# LAB BREACH

A multiplayer social-deduction game (Among Us style) set in a university IT lab. It teaches **computer literacy** and **cybersecurity awareness** through the tasks, the sabotage, and the incident-log investigations.

- Browser-based: players only need a web browser (laptop, tablet or phone).
- 4 to 10 players per room. Bots fill empty seats, so it also works solo.
- Server-authoritative (Node.js + WebSockets): movement, roles, cooldowns and votes are validated on the server.

## Run it

Requires [Node.js 18+](https://nodejs.org).

```bash
npm install
npm start
```

The terminal prints two addresses:

- `http://localhost:3000` for the computer running the server
- `http://<your-ip>:3000` for everyone on the same Wi-Fi / LAN (classmates open this)

One player clicks **Create Room** and shares the 4-letter code (or the *Copy invite link* button). Others click **Join**.
Use **Play Solo vs Bots** to try it alone.

To host it online, deploy the folder to any Node host (Render, Railway, Fly.io). It uses the `PORT` environment variable and needs WebSocket support.

## How to play

| Role | Goal |
|---|---|
| **Crew** (IT students) | Finish maintenance tasks, patch vulnerable PCs, fix sabotage, and vote out the insider. |
| **Insider Threat** | Plant vulnerabilities on workstations, trigger sabotage, and avoid being voted out. |

- **Tasks** are mini-games (quizzes, ordering steps, sorting, matching) that teach a skill. Walk to the glowing station with the yellow `!` and press **E**.
- **Vulnerabilities** drain **System Integrity** (0% = the threat wins). Crew patch them at the PC (a patching mini-game) or **report** them to call a meeting.
- **Sabotage** (insider): DDoS, Ransomware lockscreen (crew vision shrinks), Router disconnect, Unsecured Wi-Fi. Everyone rushes to the fix point before the timer ends.
- **Meetings** show **incident logs**: which workstation was changed, when, which badges scanned into that room in the last 90 seconds, and a motion-sensor head count. Logs can have gaps, and the insider can **spoof** a badge twice per game. Players must reason from evidence, then vote.
- Crew win by finishing all tasks or ejecting every insider. The threat wins by reaching parity, collapsing integrity, or running out a sabotage timer.

**Controls:** WASD/arrows move · E use · R report · Q plant (insider) · F sabotage (insider) · X spoof (insider) · M map · touch-drag to move on phones.

## What it teaches

Phishing and email safety · Password security · Patching and updates · Two-factor authentication · Backup and recovery (3-2-1, ransomware) · Firewall rules and ports · Wi-Fi hardening · Safe browsing / URL checking · Social engineering · Malware awareness · Hardware components · File types and storage units · Incident response.

There are 54 mini-games in total.

## Customize the content

Edit `public/content.js`. Every task has a pool of questions; one is picked at random each time. Types: `choice`, `multi`, `order`, `classify`, `match` (see the comment at the top of the file). Add questions in your own language or for your own curriculum.

Task names, where they can appear, and sabotage definitions live in `shared/taskdefs.js`. The map is in `shared/map.js`. Game timings and balance constants are at the top of `server.js` (`C = {...}`).

## Data for your capstone evaluation

- At the end of each round, every player sees a **knowledge report**: accuracy per topic, tasks done, and a "review next" suggestion. They can download it as CSV.
- The server appends every finished session to `data/sessions.jsonl` (players, roles, per-skill correct/attempts, winner, duration). Use it for your results chapter.
- Suggested evaluation: a short **pre-test and post-test** on the same topics, plus a usability questionnaire (for example SUS), with students from your target group.

## Tests

```bash
npm test                  # full end-to-end simulation: lobby, roles, validation, tasks, sabotage, meetings, chat, disconnects
node test/balance.js 12   # plays 12 all-bot games and reports win rates
node test/browser.js      # headless-browser smoke test + screenshots (needs Playwright)
```

## Project structure

```
server.js            Authoritative game server, rooms, bots, meetings, session logging
shared/map.js        Lab map and stations (used by server and client)
shared/taskdefs.js   Task and sabotage definitions
public/index.html    Screens and HUD
public/style.css     Styling
public/game.js       Client: rendering, input, networking, meetings, end report
public/minigames.js  Quiz mini-game engines
public/content.js    All questions and learning content (edit me)
test/                Simulation, balance and browser tests
```

Built with the signature crest YCDC★16 in mind. Add your own title screen credits in `public/index.html`.
