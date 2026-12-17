// Pip Hop Online: static file server + WebSocket lobbies.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public') + path.sep;
const MAX_PER_LOBBY = 16;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json'
};

const lobbies = new Map(); // lobby name -> Set of clients
const dirty = new Set();   // lobbies that need a broadcast
let nextId = 1;

const server = http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); }
  catch (e) { res.writeHead(400); return res.end(); }
  if (p === '/api/lobbies') {
    const o = {};
    for (const [k, s] of lobbies) o[k] = s.size;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(o));
  }
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(PUB, path.normalize(p));
  if (!file.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    res.end(data);
  });
});

// Only accept known fields with sane ranges from players.
function clean(d) {
  const o = {};
  if (!d || typeof d !== 'object') return o;
  const num = (k, lo, hi) => {
    if (typeof d[k] === 'number' && isFinite(d[k])) o[k] = Math.max(lo, Math.min(hi, d[k]));
  };
  num('x', -100, 20000); num('y', -100, 400); num('t', 0, 99999);
  num('k', 0, 9999); num('lv', 0, 20); num('a', 0, 5);
  if (typeof d.f === 'boolean') o.f = d.f;
  if (typeof d.n === 'string') o.n = d.n.slice(0, 12);
  if (typeof d.c === 'string' && /^#[0-9a-f]{6}$/i.test(d.c)) o.c = d.c;
  if (typeof d.s === 'string' && ['idle', 'run', 'done'].includes(d.s)) o.s = d.s;
  if (typeof d.sk === 'string' && /^[0-9a-f]{140}$/.test(d.sk)) o.sk = d.sk;
  return o;
}

const wss = new WebSocketServer({ server, maxPayload: 4096 });

wss.on('connection', (ws) => {
  const c = { id: 'p' + nextId++, ws, lobby: null, d: {}, n: 0, t: Date.now() };
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});

  ws.on('message', (raw) => {
    const now = Date.now();
    if (now - c.t > 1000) { c.t = now; c.n = 0; }
    if (++c.n > 60) return; // simple rate limit
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }

    if (m.t === 'join' && !c.lobby && typeof m.l === 'string' && /^[a-z0-9-]{1,24}$/.test(m.l)) {
      const set = lobbies.get(m.l) || new Set();
      if (set.size >= MAX_PER_LOBBY) {
        ws.send(JSON.stringify({ t: 'err', m: 'Lobby full' }));
        return ws.close();
      }
      set.add(c); lobbies.set(m.l, set); c.lobby = m.l;
      ws.send(JSON.stringify({ t: 'hello', id: c.id }));
      dirty.add(m.l);
    } else if (m.t === 'p' && c.lobby) {
      c.d = clean(m.d);
      dirty.add(c.lobby);
    }
  });

  ws.on('close', () => {
    if (!c.lobby) return;
    const s = lobbies.get(c.lobby);
    if (!s) return;
    s.delete(c);
    if (!s.size) lobbies.delete(c.lobby); else dirty.add(c.lobby);
  });
});

// Broadcast changed lobbies 20 times a second.
setInterval(() => {
  for (const l of dirty) {
    const s = lobbies.get(l);
    if (!s) continue;
    const msg = JSON.stringify({ t: 'peers', p: [...s].map((c) => ({ id: c.id, d: c.d })) });
    for (const c of s) if (c.ws.readyState === 1) c.ws.send(msg);
  }
  dirty.clear();
}, 50);

// Drop dead connections.
setInterval(() => {
  wss.clients.forEach((w) => {
    if (!w.alive) return w.terminate();
    w.alive = false; w.ping();
  });
}, 30000);

server.listen(PORT, () => console.log('Pip Hop Online running on http://localhost:' + PORT));
