'use strict';

const config = require('../shared/config.js');
const cityLayout = require('../shared/city.js');
const { PHYSICS, CAPTURE } = config;

// Merkez + 4 komsu = 5 karelik baslangic alani.
const START_OFFSETS = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];


function clamp(v, min, max) { return v < min ? min : v > max ? max : v; }
function finite(v, fallback = 0) { return Number.isFinite(v) ? v : fallback; }

function pointInPolygon(x, z, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const xi = points[i].x, zi = points[i].z;
    const xj = points[j].x, zj = points[j].z;
    if (((zi > z) !== (zj > z)) && (x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi)) inside = !inside;
  }
  return inside;
}

function polygonArea(points) {
  let area = 0;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    area += (points[j].x + points[i].x) * (points[j].z - points[i].z);
  }
  return Math.abs(area / 2);
}

function polygonPerimeter(points) {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
  }
  return total;
}

function pointSegmentDistanceSquared(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const lengthSquared = dx * dx + dz * dz;
  let t = lengthSquared > 1e-9 ? ((px - ax) * dx + (pz - az) * dz) / lengthSquared : 0;
  t = clamp(t, 0, 1);
  const nearestX = ax + dx * t, nearestZ = az + dz * t;
  return (px - nearestX) ** 2 + (pz - nearestZ) ** 2;
}

class GameWorld {
  constructor(serverId, db) {
    this.config = config.getServer(serverId);
    this.city = cityLayout.generateCity(this.config);
    this.capture = { ...CAPTURE };
    this.db = db;
    this.players = new Map();
    this.tiles = db.loadTiles(serverId, this.config.cols, this.config.rows);
    this.ownerInfo = db.getOwnersInfo(serverId);
    this.counts = new Map();
    this.recomputeCounts();
    this.spawnCursor = 0;
    this.lastSnapshotAt = 0;
  }

  get id() { return this.config.id; }

  recomputeCounts() {
    this.counts.clear();
    for (let i = 0; i < this.tiles.length; i++) {
      const owner = this.tiles[i];
      if (owner) this.counts.set(owner, (this.counts.get(owner) || 0) + 1);
    }
  }

  tileIndexAt(x, z) {
    const { cols, rows, tileSize, worldWidth, worldDepth } = this.config;
    const tx = Math.floor((x + worldWidth / 2) / tileSize);
    const ty = Math.floor((z + worldDepth / 2) / tileSize);
    if (tx < 0 || ty < 0 || tx >= cols || ty >= rows) return -1;
    return ty * cols + tx;
  }

  tileCenter(index) {
    const { cols, tileSize, worldWidth, worldDepth } = this.config;
    const tx = index % cols;
    const ty = Math.floor(index / cols);
    return {
      x: -worldWidth / 2 + (tx + 0.5) * tileSize,
      z: -worldDepth / 2 + (ty + 0.5) * tileSize
    };
  }

  isTileClear(tx, ty) {
    const index = ty * this.config.cols + tx;
    const center = this.tileCenter(index);
    const resolved = cityLayout.resolveCollision(center.x, center.z, 2.2, this.city.buildings);
    return Math.hypot(resolved.x - center.x, resolved.z - center.z) < 0.01;
  }

  // Oyuncu tam olarak bu 5 karenin ortasina dogar: merkez + 4 yon komsusu.
  startTilesAt(tx, ty, playerId) {
    const { cols, rows } = this.config;
    const tiles = [];
    for (const [dx, dy] of START_OFFSETS) {
      const nx = tx + dx, ny = ty + dy;
      if (nx < 2 || ny < 2 || nx >= cols - 2 || ny >= rows - 2) return null;
      const index = ny * cols + nx;
      const owner = this.tiles[index];
      if (owner !== 0 && owner !== playerId) return null;
      if (!this.isTileClear(nx, ny)) return null;
      tiles.push({ tx: nx, ty: ny, index, owner });
    }
    return { tiles, centerOwned: this.tiles[ty * cols + tx] === playerId };
  }

  spawnPoint(playerId) {
    const { cols, rows } = this.config;
    const midX = Math.floor(cols / 2);
    const midY = Math.floor(rows / 2);
    // Kare haritada herkes merkezden doğar; birbirlerinin alanına binmesinler.
    const anchors = [
      { tx: midX, ty: midY },
      { tx: midX + 8, ty: midY },
      { tx: midX, ty: midY + 8 },
      { tx: midX + 8, ty: midY + 8 },
      { tx: midX - 8, ty: midY },
      { tx: midX, ty: midY - 8 }
    ];
    const base = anchors[this.spawnCursor % anchors.length];
    this.spawnCursor++;
    const hasOwn = (this.counts.get(playerId) || 0) > 0;
    let best = null, bestScore = -1;

    for (let radius = 0; radius < Math.max(cols, rows); radius++) {
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const tx = clamp(base.tx + dx, 2, cols - 3);
          const ty = clamp(base.ty + dy, 2, rows - 3);
          const start = this.startTilesAt(tx, ty, playerId);
          if (start && (!hasOwn || start.centerOwned)) {
            return { tx, ty, index: ty * cols + tx, tiles: start.tiles };
          }
          if (hasOwn && !this.isTileClear(tx, ty)) continue;
          const index = ty * cols + tx;
          const owner = this.tiles[index];
          const score = owner === playerId ? 2 : owner === 0 ? 1 : -1;
          if (score > bestScore) {
            bestScore = score;
            best = { tx, ty, index, tiles: [] };
          }
        }
      }
    }
    if (best) {
      const center = this.tileCenter(best.index);
      const resolved = cityLayout.resolveCollision(center.x, center.z, 2.2, this.city.buildings);
      best.x = resolved.x;
      best.z = resolved.z;
      return best;
    }
    const index = base.ty * cols + base.tx;
    const center = this.tileCenter(index);
    return { tx: base.tx, ty: base.ty, index, tiles: [], x: center.x, z: center.z };
  }

  addPlayer({ id, name, color, token, ws }) {
    const spawn = this.spawnPoint(id);
    const center = spawn.x !== undefined ? { x: spawn.x, z: spawn.z } : this.tileCenter(spawn.index);
    const player = {
      id, name, color, token, ws,
      x: center.x, y: 0, z: center.z,
      vx: 0, vz: 0, vy: 0,
      yaw: 0, heading: 0, onGround: true,
      input: { f: false, b: false, l: false, r: false, shift: false, jump: false, yaw: 0 },
      prevJump: false,
      trail: [],
      inOwn: true,
      lastCapture: 0,
      moving: false,
      sprinting: false,
      lastSeen: Date.now(),
      msgCount: 0,
      msgWindow: Date.now(),
      spawnIndex: spawn.index
    };
    this.players.set(id, player);
    this.ownerInfo[id] = { name, color };

    const { cols, rows } = this.config;
    const tx = spawn.index % cols;
    const ty = Math.floor(spawn.index / cols);
    const startTiles = spawn.tiles && spawn.tiles.length
      ? spawn.tiles
      : START_OFFSETS.map(([dx, dy]) => {
        const nx = clamp(tx + dx, 2, cols - 3);
        const ny = clamp(ty + dy, 2, rows - 3);
        return { tx: nx, ty: ny, index: ny * cols + nx };
      });
    let changed = 0;
    this.db.beginTileBatch();
    try {
      for (const tile of startTiles) {
        if (this.tiles[tile.index] === id) continue;
        if (this.tiles[tile.index] !== 0) continue;
        this.tiles[tile.index] = id;
        this.db.writeTile(this.id, tile.tx, tile.ty, id, Date.now());
        changed++;
      }
      this.db.endTileBatch(this.id, id, 0);
    } catch (error) {
      this.db.cancelTileBatch();
      console.error('[db] spawn yazimi hatasi:', error.message);
    }
    if (changed) {
      this.recomputeCounts();
      if (this.onCapture) this.onCapture(id, changed, 0);
    }
    return player;
  }

  removePlayer(id) {
    const player = this.players.get(id);
    if (!player) return null;
    this.players.delete(id);

    // Oyundan ayrılan oyuncunun kapladığı kareler ve izi silinir.
    const changed = [];
    const cols = this.config.cols;
    const now = Date.now();
    this.db.beginTileBatch();
    try {
      for (let i = 0; i < this.tiles.length; i++) {
        if (this.tiles[i] !== id) continue;
        this.tiles[i] = 0;
        this.db.writeTile(this.id, i % cols, Math.floor(i / cols), 0, now);
        changed.push(i);
      }
      this.db.endTileBatch(this.id, id, 0);
    } catch (error) {
      this.db.cancelTileBatch();
      for (const index of changed) this.tiles[index] = id;
      console.error('[db] çıkış temizliği hatası:', error.message);
    }

    if (changed.length) {
      this.recomputeCounts();
      if (this.onWipe) this.onWipe(id, changed);
    }
    delete this.ownerInfo[id];
    player.trail.length = 0;
    return player;
  }

  applyInput(player, input) {
    const now = Date.now();
    if (now - player.msgWindow > 1000) { player.msgWindow = now; player.msgCount = 0; }
    player.msgCount++;
    if (player.msgCount > 40) return false;
    if (!input || typeof input !== 'object') return false;
    const yaw = finite(input.yaw, player.yaw);
    player.input = {
      f: !!input.f, b: !!input.b, l: !!input.l, r: !!input.r,
      shift: !!input.shift, jump: !!input.jump,
      yaw: clamp(yaw, -1e5, 1e5)
    };
    player.lastSeen = now;
    return true;
  }

  step(dt) {
    const step = clamp(dt, 0, 0.05);
    for (const player of this.players.values()) this.stepPlayer(player, step);
    this.checkTrailHits();
  }

  checkTrailHits() {
    const now = Date.now();
    const radiusSquared = CAPTURE.trailHitRadius ** 2;
    const players = [...this.players.values()];
    for (const walker of players) {
      if (now - (walker.lastDeathAt || 0) < CAPTURE.respawnInvulnMs) continue;
      for (const owner of players) {
        if (owner.id === walker.id || owner.inOwn || owner.trail.length < 2) continue;
        if (now - (owner.lastDeathAt || 0) < CAPTURE.respawnInvulnMs) continue;
        const trail = owner.trail;
        let hit = false;
        for (let i = 1; i < trail.length; i++) {
          if (pointSegmentDistanceSquared(
            walker.x, walker.z,
            trail[i - 1].x, trail[i - 1].z,
            trail[i].x, trail[i].z
          ) <= radiusSquared) { hit = true; break; }
        }
        if (hit) {
          this.killPlayer(owner, walker, now);
          break;
        }
      }
    }
  }

  killPlayer(victim, killer, now) {
    victim.trail.length = 0;
    victim.vx = victim.vz = victim.vy = 0;
    victim.moving = false;
    victim.sprinting = false;
    victim.heading = 0;
    victim.lastDeathAt = now;
    victim.input = { f: false, b: false, l: false, r: false, shift: false, jump: false, yaw: victim.input.yaw };

    const spawn = this.spawnPoint(victim.id);
    const center = spawn.x !== undefined ? { x: spawn.x, z: spawn.z } : this.tileCenter(spawn.index);
    victim.x = center.x;
    victim.y = 0;
    victim.z = center.z;
    const index = this.tileIndexAt(victim.x, victim.z);
    victim.inOwn = index >= 0 && this.tiles[index] === victim.id;

    if (this.onDeath) {
      this.onDeath(victim.id, killer.id, killer.name, +victim.x.toFixed(2), +victim.z.toFixed(2));
    }
  }

  stepPlayer(player, dt) {
    const input = player.input;
    const maxSpeed = input.shift ? PHYSICS.sprintSpeed : PHYSICS.walkSpeed;
    let fx = 0, fz = 0;
    if (input.f) { fx += -Math.sin(input.yaw); fz += -Math.cos(input.yaw); }
    if (input.b) { fx += Math.sin(input.yaw); fz += Math.cos(input.yaw); }
    if (input.l) { fx += -Math.cos(input.yaw); fz += Math.sin(input.yaw); }
    if (input.r) { fx += Math.cos(input.yaw); fz += -Math.sin(input.yaw); }
    const len = Math.hypot(fx, fz);
    if (len > 0) { fx /= len; fz /= len; }

    const targetVx = fx * maxSpeed;
    const targetVz = fz * maxSpeed;
    const accel = 1 - Math.exp(-14 * dt);
    player.vx += (targetVx - player.vx) * accel;
    player.vz += (targetVz - player.vz) * accel;
    if (Math.hypot(player.vx, player.vz) < 0.01) { player.vx = 0; player.vz = 0; }

    const nextX = clamp(player.x + player.vx * dt, -this.config.worldWidth / 2 + PHYSICS.playerRadius, this.config.worldWidth / 2 - PHYSICS.playerRadius);
    const nextZ = clamp(player.z + player.vz * dt, -this.config.worldDepth / 2 + PHYSICS.playerRadius, this.config.worldDepth / 2 - PHYSICS.playerRadius);
    const resolved = cityLayout.resolveCollision(nextX, nextZ, PHYSICS.playerRadius, this.city.buildings);
    player.x = clamp(resolved.x, -this.config.worldWidth / 2 + PHYSICS.playerRadius, this.config.worldWidth / 2 - PHYSICS.playerRadius);
    player.z = clamp(resolved.z, -this.config.worldDepth / 2 + PHYSICS.playerRadius, this.config.worldDepth / 2 - PHYSICS.playerRadius);
    if (Math.abs(player.x - nextX) > 0.0001) player.vx = 0;
    if (Math.abs(player.z - nextZ) > 0.0001) player.vz = 0;

    if (input.jump && !player.prevJump && player.onGround) {
      player.vy = PHYSICS.jumpVelocity;
      player.onGround = false;
    }
    player.prevJump = input.jump;
    player.vy -= PHYSICS.gravity * dt;
    player.y += player.vy * dt;
    if (player.y <= 0) { player.y = 0; player.vy = 0; player.onGround = true; }

    const speed = Math.hypot(player.vx, player.vz);
    player.moving = speed > 0.6 && player.onGround;
    player.sprinting = player.moving && input.shift && speed > PHYSICS.walkSpeed * 0.8;
    if (speed > 0.4) player.heading = Math.atan2(player.vx, player.vz);

    this.updateTerritory(player);
  }

  updateTerritory(player) {
    const index = this.tileIndexAt(player.x, player.z);
    const own = index >= 0 && this.tiles[index] === player.id;
    if (own && !player.inOwn) {
      this.tryCapture(player);
      player.trail.length = 0;
    } else if (!own && player.inOwn) {
      player.trail = [{ x: player.x, z: player.z }];
    } else if (!own) {
      const last = player.trail[player.trail.length - 1];
      const distance = last ? Math.hypot(player.x - last.x, player.z - last.z) : 0;
      if (distance >= this.capture.sampleDistance) {
        player.trail.push({ x: player.x, z: player.z });
        if (player.trail.length > this.capture.maxTrailPoints) player.trail.length = 0;
      }
    }
    player.inOwn = own;
  }

  tryCapture(player) {
    const now = Date.now();
    if (now - player.lastCapture < CAPTURE.cooldownMs) return;
    const trail = player.trail;
    if (trail.length < CAPTURE.minTrailPoints) return;
    const polygon = trail.concat([{ x: player.x, z: player.z }]);
    if (polygonPerimeter(polygon) < this.capture.minPerimeter) return;
    if (polygonArea(polygon) < this.capture.minArea) return;

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of polygon) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
    }
    const { cols, rows, tileSize, worldWidth, worldDepth } = this.config;
    const x0 = clamp(Math.floor((minX + worldWidth / 2) / tileSize) - 1, 0, cols - 1);
    const x1 = clamp(Math.ceil((maxX + worldWidth / 2) / tileSize) + 1, 0, cols - 1);
    const y0 = clamp(Math.floor((minZ + worldDepth / 2) / tileSize) - 1, 0, rows - 1);
    const y1 = clamp(Math.ceil((maxZ + worldDepth / 2) / tileSize) + 1, 0, rows - 1);

    const changes = [];
    this.db.beginTileBatch();
    try {
      for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
          const index = ty * cols + tx;
          if (this.tiles[index] === player.id) continue;
          const center = this.tileCenter(index);
          if (!pointInPolygon(center.x, center.z, polygon)) continue;
          this.tiles[index] = player.id;
          this.db.writeTile(this.id, tx, ty, player.id, now);
          changes.push(index);
        }
      }
      this.db.endTileBatch(this.id, player.id, changes.length);
    } catch (error) {
      this.db.cancelTileBatch();
      for (const index of changes) this.tiles[index] = 0;
      console.error('[db] alan yazimi hatasi:', error.message);
      return;
    }
    if (!changes.length) return;
    this.recomputeCounts();
    player.lastCapture = now;
    if (this.onCapture) this.onCapture(player.id, changes, changes.length);
  }

  serializeTiles() {
    const bytes = new Uint8Array(this.tiles.buffer.slice(0));
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return Buffer.from(binary, 'binary').toString('base64');
  }

  snapshot() {
    const players = [];
    const trails = [];
    const counts = [];
    for (const player of this.players.values()) {
      players.push({
        id: player.id, name: player.name, color: player.color,
        x: +player.x.toFixed(2), y: +player.y.toFixed(2), z: +player.z.toFixed(2),
        heading: +player.heading.toFixed(2), yaw: +player.yaw.toFixed(2),
        moving: player.moving, sprinting: player.sprinting, grounded: player.onGround
      });
      if (player.trail.length > 1) {
        trails.push({
          id: player.id,
          pts: player.trail.map(p => [Math.round(p.x * 10) / 10, Math.round(p.z * 10) / 10])
        });
      }
      counts.push([player.id, this.counts.get(player.id) || 0]);
    }
    return {
      type: 'snapshot',
      t: Date.now(),
      players,
      trails,
      counts,
      owners: this.ownerInfo
    };
  }
}

module.exports = { GameWorld, pointInPolygon, polygonArea, polygonPerimeter };
