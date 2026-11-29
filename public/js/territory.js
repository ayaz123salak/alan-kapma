import * as THREE from 'three';

function decodeOwners(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Uint16Array(bytes.buffer);
}

export class Territory {
  constructor(scene, config) {
    this.config = config;
    const { cols, rows } = config;
    this.tiles = new Uint16Array(cols * rows);
    this.colors = {};
    this.canvas = document.createElement('canvas');
    this.canvas.width = cols * 4;
    this.canvas.height = rows * 4;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;

    const material = new THREE.MeshBasicMaterial({
      map: this.texture, transparent: true, opacity: 0.72,
      depthWrite: false, side: THREE.DoubleSide
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(config.worldWidth, config.worldDepth), material);
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.y = 0.42;
    this.mesh.renderOrder = 3;
    scene.add(this.mesh);
    this.redraw();
  }

  setTiles(base64) {
    this.tiles = decodeOwners(base64);
    this.redraw();
  }

  setOwners(owners) {
    if (!owners) return;
    let changed = false;
    for (const [id, info] of Object.entries(owners)) {
      if (this.colors[id] !== info.color) { this.colors[id] = info.color; changed = true; }
    }
    // Snapshot gelince gereksiz yere 15000 kareyi yeniden çizme.
    if (changed) this.redraw();
  }

  applyCapture(playerId, indices, color) {
    let colorChanged = false;
    if (color && this.colors[playerId] !== color) { this.colors[playerId] = color; colorChanged = true; }
    for (const index of indices) {
      if (index >= 0 && index < this.tiles.length) this.tiles[index] = Number(playerId);
    }
    if (colorChanged) {
      this.redraw();
    } else {
      // Sadece değişen kareleri boya; 15000 kareyi baştan çizme.
      for (const index of indices) if (index >= 0 && index < this.tiles.length) this.paintTile(index);
      this.drawGrid();
      this.texture.needsUpdate = true;
    }
  }

  clearTiles(indices) {
    for (const index of indices) {
      if (index < 0 || index >= this.tiles.length) continue;
      this.tiles[index] = 0;
      this.paintTile(index);
    }
    this.drawGrid();
    this.texture.needsUpdate = true;
  }

  paintTile(index) {
    const ctx = this.ctx;
    const { cols } = this.config;
    const cell = this.canvas.width / cols;
    const owner = this.tiles[index];
    const x = (index % cols) * cell;
    const y = Math.floor(index / cols) * cell;
    ctx.clearRect(x, y, cell, cell);
    if (!owner || !this.colors[owner]) return;
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = this.colors[owner];
    ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(x + 1, y + 1, cell - 2, 2);
    ctx.globalAlpha = 1;
  }

  drawGrid() {
    const ctx = this.ctx;
    const { cols, rows } = this.config;
    const cell = this.canvas.width / cols;
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.38)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 0; c <= cols; c++) {
      ctx.moveTo(c * cell, 0); ctx.lineTo(c * cell, this.canvas.height);
    }
    for (let r = 0; r <= rows; r++) {
      ctx.moveTo(0, r * cell); ctx.lineTo(this.canvas.width, r * cell);
    }
    ctx.stroke();
  }

  redraw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (let i = 0; i < this.tiles.length; i++) {
      if (this.tiles[i] && this.colors[this.tiles[i]]) this.paintTile(i);
    }
    this.drawGrid();
    this.texture.needsUpdate = true;
  }

  drawMinimap(canvas, players, selfId, trails) {
    const ctx = canvas.getContext('2d');
    const { cols, rows, worldWidth, worldDepth, tileSize } = this.config;
    const sx = canvas.width / cols;
    const sy = canvas.height / rows;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
    bg.addColorStop(0, 'rgba(20,50,66,.92)');
    bg.addColorStop(1, 'rgba(8,26,40,.92)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < this.tiles.length; i++) {
      const owner = this.tiles[i];
      if (!owner || !this.colors[owner]) continue;
      ctx.fillStyle = this.colors[owner];
      ctx.globalAlpha = 0.8;
      ctx.fillRect((i % cols) * sx, Math.floor(i / cols) * sy, sx + 0.5, sy + 0.5);
    }
    ctx.globalAlpha = 1;

    for (const trail of trails || []) {
      const pts = trail.pts;
      if (!pts || pts.length < 2) continue;
      ctx.strokeStyle = this.colors[trail.id] || '#ffffff';
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      pts.forEach(([x, z], i) => {
        const px = (x + worldWidth / 2) / tileSize * sx;
        const py = (z + worldDepth / 2) / tileSize * sy;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    for (const player of players || []) {
      const px = (player.x + worldWidth / 2) / tileSize * sx;
      const py = (player.z + worldDepth / 2) / tileSize * sy;
      ctx.fillStyle = this.colors[player.id] || player.color;
      ctx.beginPath(); ctx.arc(px, py, player.id === selfId ? 4.5 : 3, 0, Math.PI * 2); ctx.fill();
      if (player.id === selfId) {
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }
}
