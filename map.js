/* Shared map definition: used by the Node server (require) and the browser (<script>). */
(function (root) {
  'use strict';

  const W = 40, H = 26, TILE = 32;

  // 1 = wall/solid, 0 = floor
  const grid = [];
  for (let y = 0; y < H; y++) grid.push(new Array(W).fill(1));

  function carve(x0, y0, x1, y1) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) grid[y][x] = 0;
  }
  function solid(x0, y0, x1, y1) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) grid[y][x] = 1;
  }

  const ROOMS = [
    { id: 'server',  name: 'Server Room',        x0: 1,  y0: 1,  x1: 11, y1: 8,  floor: '#27303f' },
    { id: 'netops',  name: 'Network Ops Center', x0: 13, y0: 1,  x1: 25, y1: 8,  floor: '#232f45' },
    { id: 'faculty', name: 'Faculty Area',       x0: 27, y0: 1,  x1: 38, y1: 8,  floor: '#3a3226' },
    { id: 'hall',    name: 'Main Hallway',       x0: 1,  y0: 10, x1: 38, y1: 15, floor: '#2b3038' },
    { id: 'laba',    name: 'Computer Lab A',     x0: 1,  y0: 17, x1: 11, y1: 24, floor: '#233a3a' },
    { id: 'labb',    name: 'Computer Lab B',     x0: 13, y0: 17, x1: 25, y1: 24, floor: '#2a3a2a' },
    { id: 'router',  name: 'Router Rack Room',   x0: 27, y0: 17, x1: 38, y1: 24, floor: '#352a3f' },
  ];
  const ROOM_BY_ID = {};
  ROOMS.forEach(r => { ROOM_BY_ID[r.id] = r; carve(r.x0, r.y0, r.x1, r.y1); });

  // Doors between the hallway and the six rooms
  [[5, 7], [18, 20], [31, 33]].forEach(([a, b]) => { carve(a, 9, b, 9); carve(a, 16, b, 16); });

  // Solid furniture (racks, desks)
  const FURNITURE = [];
  function furniture(kind, x0, y0, x1, y1) { solid(x0, y0, x1, y1); FURNITURE.push({ kind, x0, y0, x1, y1 }); }
  // Server racks
  furniture('rack', 2, 1, 3, 3); furniture('rack', 9, 1, 10, 3);
  furniture('rack', 2, 5, 3, 6); furniture('rack', 9, 5, 10, 6);
  // Network Ops desks
  furniture('desk', 14, 4, 16, 5); furniture('desk', 22, 4, 24, 5);
  // Faculty desks
  furniture('desk', 28, 3, 30, 4); furniture('desk', 35, 3, 37, 4);
  // Lab A desks
  [20, 23].forEach(y => { furniture('desk', 2, y, 4, y); furniture('desk', 8, y, 10, y); });
  // Lab B desks
  [20, 23].forEach(y => { furniture('desk', 14, y, 16, y); furniture('desk', 22, y, 24, y); });
  // Router racks
  furniture('rack', 28, 18, 29, 22); furniture('rack', 36, 18, 37, 22);

  // Interactive stations. type: ws | srv | router | net | console | kiosk
  const STATIONS = [
    { id: 'wsA1', name: 'Workstation A1', type: 'ws', x: 3,  y: 19 },
    { id: 'wsA2', name: 'Workstation A2', type: 'ws', x: 9,  y: 19 },
    { id: 'wsA3', name: 'Workstation A3', type: 'ws', x: 3,  y: 22 },
    { id: 'wsA4', name: 'Workstation A4', type: 'ws', x: 9,  y: 22 },
    { id: 'wsB1', name: 'Workstation B1', type: 'ws', x: 15, y: 19 },
    { id: 'wsB2', name: 'Workstation B2', type: 'ws', x: 23, y: 19 },
    { id: 'wsB3', name: 'Workstation B3', type: 'ws', x: 15, y: 22 },
    { id: 'wsB4', name: 'Workstation B4', type: 'ws', x: 23, y: 22 },
    { id: 'wsF1', name: 'Faculty PC 1',   type: 'ws', x: 29, y: 5 },
    { id: 'wsF2', name: 'Faculty PC 2',   type: 'ws', x: 36, y: 5 },
    { id: 'srv1', name: 'Backup Server',  type: 'srv', x: 6, y: 2 },
    { id: 'srv2', name: 'File Server',    type: 'srv', x: 6, y: 6 },
    { id: 'rt1',  name: 'Core Router',    type: 'router', x: 33, y: 19 },
    { id: 'rt2',  name: 'Firewall Appliance', type: 'router', x: 33, y: 22 },
    { id: 'net1', name: 'Wi-Fi Controller', type: 'net', x: 15, y: 7 },
    { id: 'net2', name: 'Traffic Monitor',  type: 'net', x: 23, y: 7 },
    { id: 'con1', name: 'Incident Console', type: 'console', x: 19, y: 3 },
    { id: 'kiosk1', name: 'Help Desk Kiosk', type: 'kiosk', x: 10, y: 12 },
    { id: 'kiosk2', name: 'Print Station',   type: 'kiosk', x: 30, y: 12 },
  ];
  const STATION_BY_ID = {};

  function roomAt(tx, ty) {
    for (const r of ROOMS) if (tx >= r.x0 && tx <= r.x1 && ty >= r.y0 && ty <= r.y1) return r.id;
    return 'hall'; // doorways
  }

  STATIONS.forEach(s => {
    s.cx = s.x * TILE + TILE / 2;
    s.cy = s.y * TILE + TILE / 2;
    s.room = roomAt(s.x, s.y);
    STATION_BY_ID[s.id] = s;
    if (grid[s.y][s.x] !== 0) throw new Error('Station on a wall: ' + s.id);
  });

  const SPAWNS = [];
  for (let i = 0; i < 10; i++) SPAWNS.push({ x: (16 + i * 0.9) * TILE, y: (11.6 + (i % 2) * 1.8) * TILE });

  const MEETING_CENTER = { x: 20 * TILE, y: 12.5 * TILE };

  function tileSolid(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return true;
    return grid[ty][tx] === 1;
  }
  // circle-vs-tile check (approximated by 4 corners + centre)
  function blocked(px, py, r) {
    r = r || 10;
    const pts = [[0, 0], [-r, -r], [r, -r], [-r, r], [r, r]];
    for (const [dx, dy] of pts) {
      if (tileSolid(Math.floor((px + dx) / TILE), Math.floor((py + dy) / TILE))) return true;
    }
    return false;
  }

  const api = { W, H, TILE, grid, ROOMS, ROOM_BY_ID, FURNITURE, STATIONS, STATION_BY_ID, SPAWNS, MEETING_CENTER, roomAt, tileSolid, blocked };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GAMEMAP = api;
})(typeof window !== 'undefined' ? window : globalThis);
