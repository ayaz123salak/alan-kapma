/* Sunucu (çarpışma) ve istemci (3D bina) tarafından ortak kullanılan şehir planı. */
(function (root, factory) {
  const value = factory();
  if (typeof module === 'object' && module.exports) module.exports = value;
  else root.CityLayout = value;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function random(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, min, max) { return v < min ? min : v > max ? max : v; }

  function generateCity(config) {
    const rand = random(90210 + config.id * 1777);
    const width = config.worldWidth;
    const depth = config.worldDepth;
    const roadStep = 25;

    // 100 x 150 dunya: 4 dikey + 6 yatay yol, 15 genis ada.
    const roadXs = [];
    const roadZs = [];
    for (let x = -width / 2 + roadStep / 2; x < width / 2; x += roadStep) roadXs.push(x);
    for (let z = -depth / 2 + roadStep / 2; z < depth / 2; z += roadStep) roadZs.push(z);

    // Magazalar kendi adalarini kaplar; geri kalan 11 adaTek ev alir.
    const stores = [
      { name: 'AVM', x: -25, z: -25, w: 18, d: 14, h: 15, color: '#1b7f8c', sign: '#37d6c3' },
      { name: 'ŞOK', x: 25, z: 0, w: 14, d: 10, h: 8, color: '#e63946', sign: '#ffffff' },
      { name: 'A101', x: 0, z: 25, w: 12, d: 9, h: 7, color: '#2f6db5', sign: '#ffd166' },
      { name: 'BİM', x: -25, z: 50, w: 13, d: 9, h: 7, color: '#d92b2b', sign: '#ffd166' }
    ];

    const buildings = stores.map((store, i) => Object.assign({ type: 'store', id: i }, store));
    const palette = ['#f1e4cf', '#e8d3ba', '#d9b99d', '#cfa389', '#efe9dd', '#c9b7a3', '#dfc8ab'];

    for (let xi = 0; xi < roadXs.length - 1; xi++) {
      for (let zi = 0; zi < roadZs.length - 1; zi++) {
        const plotX = roadXs[xi] + roadStep / 2;
        const plotZ = roadZs[zi] + roadStep / 2;
        const reserved = stores.some(s => Math.abs(s.x - plotX) < 2 && Math.abs(s.z - plotZ) < 2);
        if (reserved) continue;
        const w = 11 + rand() * 4;
        const d = 11 + rand() * 4;
        const h = 6 + Math.pow(rand(), 1.7) * 20;
        buildings.push({
          type: 'building',
          x: clamp(plotX + (rand() - 0.5) * 1.5, -width / 2 + w / 2 + 1, width / 2 - w / 2 - 1),
          z: clamp(plotZ + (rand() - 0.5) * 1.5, -depth / 2 + d / 2 + 1, depth / 2 - d / 2 - 1),
          w, d, h,
          color: palette[Math.floor(rand() * palette.length)]
        });
      }
    }
    return { buildings, roadXs, roadZs };
  }

  function resolveCollision(x, z, radius, buildings) {
    let nx = x, nz = z;
    for (let pass = 0; pass < 2; pass++) {
      for (const b of buildings) {
        const minX = b.x - b.w / 2, maxX = b.x + b.w / 2;
        const minZ = b.z - b.d / 2, maxZ = b.z + b.d / 2;
        const closestX = clamp(nx, minX, maxX);
        const closestZ = clamp(nz, minZ, maxZ);
        const dx = nx - closestX, dz = nz - closestZ;
        const distanceSquared = dx * dx + dz * dz;
        if (distanceSquared >= radius * radius) continue;
        if (distanceSquared > 1e-8) {
          const distance = Math.sqrt(distanceSquared);
          const push = radius - distance;
          nx += dx / distance * push;
          nz += dz / distance * push;
        } else {
          const left = nx - minX, right = maxX - nx;
          const near = nz - minZ, far = maxZ - nz;
          const minimum = Math.min(left, right, near, far);
          if (minimum === left) nx = minX - radius;
          else if (minimum === right) nx = maxX + radius;
          else if (minimum === near) nz = minZ - radius;
          else nz = maxZ + radius;
        }
      }
    }
    return { x: nx, z: nz };
  }

  return { generateCity, resolveCollision };
});
