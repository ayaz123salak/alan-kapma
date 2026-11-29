'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { WebSocketServer, WebSocket } = require('ws');
const config = require('../shared/config.js');
const { GameDatabase } = require('./db.js');
const { GameWorld } = require('./world.js');

const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const DB_FILE = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'game.db');

const db = new GameDatabase(DB_FILE);
const worlds = new Map([
  [1, new GameWorld(1, db)],
  [2, new GameWorld(2, db)]
]);
for (const world of worlds.values()) {
  world.onCapture = (playerId, tiles, count) => {
    broadcast(world, {
      type: 'capture',
      playerId,
      tiles,
      count,
      color: world.ownerInfo[playerId] ? world.ownerInfo[playerId].color : '#ffffff'
    });
  };
  world.onDeath = (victimId, killerId, killerName, x, z) => {
    broadcast(world, { type: 'death', victimId, killerId, killerName, x, z });
    const victim = world.ownerInfo[victimId]?.name || victimId;
    console.log(`[death] ${victim} -> ${killerName} (server ${world.id})`);
  };
  world.onWipe = (playerId, tiles) => {
    const name = world.ownerInfo[playerId]?.name || playerId;
    broadcast(world, { type: 'wipe', playerId, tiles, count: tiles.length });
    console.log(`[sil] ${name} ayrıldı, ${tiles.length} kare silindi (server ${world.id})`);
  };
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.mp3': 'audio/mpeg'
};

function sendJSON(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

const server = http.createServer((req, res) => {
  let urlPath;
  try { urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch (_) { res.writeHead(400); return res.end('Bad request'); }

  if (urlPath === '/asset-status') {
    return sendJSON(res, 200, { photo: fs.existsSync(path.join(PUBLIC_DIR, 'assets', 'istanbul.jpg')) });
  }

  // Arama motorlari icin dinamik adres: tunnel/host ne olursa olsun dogru URL uretilir.
  function publicOrigin() {
    const forwarded = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    const protocol = forwarded || (req.socket.encrypted ? 'https' : 'http');
    return `${protocol}://${req.headers.host || 'localhost:4173'}`;
  }

  if (urlPath === '/robots.txt') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache' });
    return res.end(`User-agent: *\nAllow: /\nSitemap: ${publicOrigin()}/sitemap.xml\n`);
  }

  if (urlPath === '/sitemap.xml') {
    res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'no-cache' });
    return res.end(
      '<?xml version="1.0" encoding="UTF-8"?>' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      `<url><loc>${publicOrigin()}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>` +
      '</urlset>'
    );
  }

  if (urlPath === '/health') {
    const status = {};
    for (const world of worlds.values()) status[world.id] = world.players.size;
    return sendJSON(res, 200, { ok: true, players: status, uptime: process.uptime() });
  }

  if (urlPath === '/shared/config.js' || urlPath === '/shared/city.js') {
    const sharedFile = path.join(__dirname, '..', 'shared', path.basename(urlPath));
    return fs.readFile(sharedFile, (error, data) => {
      if (error) { res.writeHead(404); res.end('Not found'); return; }
      res.writeHead(200, { 'Content-Type': MIME['.js'], 'Cache-Control': 'no-cache' });
      res.end(data);
    });
  }

  if (urlPath === '/') urlPath = '/index.html';
  const filePath = path.resolve(PUBLIC_DIR, '.' + urlPath);
  if (!filePath.startsWith(PUBLIC_DIR + path.sep) && filePath !== path.join(PUBLIC_DIR, 'index.html')) {
    res.writeHead(403); return res.end('Forbidden');
  }
  fs.readFile(filePath, (error, data) => {
    if (error) {
      if (urlPath.endsWith('.html') || !path.extname(urlPath)) {
        return fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (e, fallback) => {
          if (e) { res.writeHead(404); res.end('Not found'); }
          else { res.writeHead(200, { 'Content-Type': MIME['.html'] }); res.end(fallback); }
        });
      }
      res.writeHead(404); res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });

function send(ws, data) {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
}

function broadcast(world, data) {
  const message = JSON.stringify(data);
  for (const player of world.players.values()) {
    if (player.ws.readyState === WebSocket.OPEN) player.ws.send(message);
  }
}

function statusMessage() {
  const servers = {};
  for (const world of worlds.values()) {
    servers[world.id] = { players: world.players.size, tiles: world.config.totalTiles };
  }
  return { type: 'status', servers };
}

function broadcastStatus() {
  const message = JSON.stringify(statusMessage());
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) client.send(message);
  }
}

function sanitizeName(value) {
  return String(value || '').replace(/[<>\r\n\t]/g, '').trim().slice(0, 16) || 'Oyuncu';
}

function cleanup(ws) {
  const player = ws.player;
  if (!player) return;
  const world = worlds.get(player.serverId);
  if (world && world.players.get(player.id) === player) world.removePlayer(player.id);
  ws.player = null;
  if (world) broadcast(world, world.snapshot());
  broadcastStatus();
  console.log(`[leave] ${player.name} (server ${player.serverId})`);
}

wss.on('connection', (ws) => {
  send(ws, statusMessage());
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch (_) { return; }
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'ping') { send(ws, { type: 'pong', t: msg.t || Date.now() }); return; }

    if (msg.type === 'join') {
      if (ws.player) return;
      const world = worlds.get(Number(msg.serverId));
      if (!world) { send(ws, { type: 'error', text: 'Sunucu bulunamadi.' }); return; }
      const name = sanitizeName(msg.name);
      const color = config.COLORS.includes(msg.color) ? msg.color : config.COLORS[Math.floor(Math.random() * config.COLORS.length)];
      const token = typeof msg.token === 'string' && /^[a-f0-9]{32}$/.test(msg.token) ? msg.token : crypto.randomBytes(16).toString('hex');
      const record = db.getOrCreatePlayer({ token, name, color, serverId: world.id });
      for (const other of worlds.values()) {
        if (other === world) continue;
        const otherPlayer = other.players.get(record.id);
        if (otherPlayer) {
          send(otherPlayer.ws, { type: 'error', text: 'Baska bir sunucuya girdin.' });
          otherPlayer.ws.close(4002, 'switched');
          cleanup(otherPlayer.ws);
        }
      }
      const existing = world.players.get(record.id);
      if (existing && existing.ws !== ws) {
        send(existing.ws, { type: 'error', text: 'Bu oturum baska bir sekmede acik.' });
        existing.ws.close(4001, 'replaced');
        cleanup(existing.ws);
      }
      const player = world.addPlayer({ id: record.id, name, color, token: record.token || token, ws });
      player.serverId = world.id;
      ws.player = player;
      send(ws, {
        type: 'welcome',
        self: { id: player.id, name: player.name, color: player.color, token: player.token },
        server: world.config,
        city: world.city,
        tiles: world.serializeTiles(),
        snapshot: world.snapshot()
      });
      broadcast(world, world.snapshot());
      broadcastStatus();
      console.log(`[join] ${name} -> server ${world.id} (${world.players.size} oyuncu)`);
      return;
    }

    if (msg.type === 'input') {
      if (!ws.player || !worlds.get(ws.player.serverId)) return;
      worlds.get(ws.player.serverId).applyInput(ws.player, msg.input);
      return;
    }

    if (msg.type === 'leave') { cleanup(ws); ws.close(1000, 'leave'); }
  });

  ws.on('close', () => cleanup(ws));
  ws.on('error', () => cleanup(ws));
});

const heartbeat = setInterval(() => {
  for (const client of wss.clients) {
    if (!client.isAlive) { client.terminate(); continue; }
    client.isAlive = false;
    try { client.ping(); } catch (_) { /* kopacak */ }
  }
}, 30000);

let lastTick = Date.now();
let snapshotAccumulator = 0;
const loop = setInterval(() => {
  const now = Date.now();
  const dt = Math.min((now - lastTick) / 1000, 0.05);
  lastTick = now;
  for (const world of worlds.values()) world.step(dt);
  snapshotAccumulator += dt * 1000;
  if (snapshotAccumulator >= config.PHYSICS.snapshotMs) {
    snapshotAccumulator = 0;
    for (const world of worlds.values()) {
      if (world.players.size) broadcast(world, world.snapshot());
    }
  }
}, config.PHYSICS.tickMs);

server.listen(PORT, HOST, () => {
  console.log(`\n  ALAN KAPMACALI ISTANBUL - online oyun sunucusu`);
  console.log(`  Yerel:   http://localhost:${PORT}`);
  console.log(`  Ag:      http://${require('node:os').networkInterfaces()['Ethernet']?.[0]?.address || 'localhost'}:${PORT}`);
  console.log(`  WS:      ws://localhost:${PORT}/ws`);
  console.log(`  Veri:    ${DB_FILE}\n`);
});

function shutdown() {
  clearInterval(loop);
  clearInterval(heartbeat);
  wss.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
