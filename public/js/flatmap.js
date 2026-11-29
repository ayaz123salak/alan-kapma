import * as THREE from 'three';

/* SERVER 1 icin ustten, dz perspektifsiz 2D sehir gorunumu. */
export class FlatMap {
  constructor(scene, config, city) {
    this.config = config;
    this.city = city;
    this.scale = 8;
    const canvas = document.createElement('canvas');
    canvas.width = config.cols * this.scale;
    canvas.height = config.rows * this.scale;
    const ctx = canvas.getContext('2d');
    const s = this.scale;
    const toX = (x) => (x + config.worldWidth / 2) * s;
    const toY = (z) => (z + config.worldDepth / 2) * s;

    ctx.fillStyle = '#aeb9a3';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const parks = [
      { x: -30, z: -55, w: 16, d: 16 }, { x: 30, z: 45, w: 16, d: 16 },
      { x: -10, z: 25, w: 16, d: 16 }, { x: 10, z: -55, w: 16, d: 16 }
    ];
    ctx.fillStyle = '#6f9d72';
    for (const p of parks) ctx.fillRect(toX(p.x - p.w / 2), toY(p.z - p.d / 2), p.w * s, p.d * s);

    ctx.fillStyle = '#414b52';
    for (const x of city.roadXs) ctx.fillRect(toX(x - 3), 0, 6 * s, canvas.height);
    for (const z of city.roadZs) ctx.fillRect(0, toY(z - 3), canvas.width, 6 * s);

    ctx.fillStyle = 'rgba(243,232,201,.65)';
    for (const x of city.roadXs) {
      for (let z = -config.worldDepth / 2; z < config.worldDepth / 2; z += 7) {
        ctx.fillRect(toX(x - 0.14), toY(z), 0.28 * s, 3.2 * s);
      }
    }
    for (const z of city.roadZs) {
      for (let x = -config.worldWidth / 2; x < config.worldWidth / 2; x += 7) {
        ctx.fillRect(toX(x), toY(z - 0.14), 3.2 * s, 0.28 * s);
      }
    }

    for (const b of city.buildings) {
      const bx = toX(b.x - b.w / 2), by = toY(b.z - b.d / 2);
      const bw = b.w * s, bd = b.d * s;
      ctx.fillStyle = '#5a5249';
      ctx.fillRect(bx + 4, by + 4, bw, bd);
      if (b.type === 'store') {
        ctx.fillStyle = b.color;
        ctx.fillRect(bx, by, bw, bd);
        ctx.fillStyle = 'rgba(255,255,255,.85)';
        ctx.fillRect(bx, by, bw, 9);
        ctx.fillStyle = '#0b1b28';
        ctx.font = '900 34px Montserrat, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.name, bx + bw / 2, by + bd / 2 + 6, bw - 6);
      } else {
        ctx.fillStyle = b.color;
        ctx.fillRect(bx, by, bw, bd);
        ctx.strokeStyle = 'rgba(255,255,255,.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx + 1, by + 1, bw - 2, bd - 2);
      }
    }

    ctx.fillStyle = '#3f6d49';
    for (let i = 0; i < 40; i++) {
      const x = ((i * 37) % (config.worldWidth - 10)) - config.worldWidth / 2 + 5;
      const z = ((i * 61) % (config.worldDepth - 10)) - config.worldDepth / 2 + 5;
      const blocked = city.buildings.some(b => Math.abs(b.x - x) < b.w / 2 + 1 && Math.abs(b.z - z) < b.d / 2 + 1);
      if (blocked) continue;
      ctx.beginPath();
      ctx.arc(toX(x), toY(z), 6, 0, Math.PI * 2);
      ctx.fill();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(config.worldWidth, config.worldDepth),
      new THREE.MeshBasicMaterial({ map: texture })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.02;
    scene.add(mesh);
    this.mesh = mesh;
  }

  update() { /* 2D harita statik */ }
}
