/* Sunucu ve tarayici tarafindan ortak kullanilan sabitler. */
(function (root, factory) {
  const value = factory();
  if (typeof module === 'object' && module.exports) module.exports = value;
  else root.GameConfig = value;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Şehir haritası: 250 x 250 kare (kare), kare başına 1 birim.
  const SERVERS = {
    1: { id: 1, name: 'SERVER 1', label: 'Sehir - 2D Ustten', mode: '2d', cols: 250, rows: 250, tileSize: 1 },
    2: { id: 2, name: 'SERVER 2', label: 'Sehir - 3D Normal', mode: '3d', cols: 250, rows: 250, tileSize: 1 }
  };

  const COLORS = [
    '#ff4d6d', '#4dc9ff', '#ffd166', '#6ee7a8', '#b48cff', '#ff8f4d',
    '#4dffd2', '#ff6fd8', '#a8e04d', '#5d8bff', '#ffab5e', '#f5f5f5'
  ];

  const PHYSICS = {
    tickMs: 50,
    snapshotMs: 100,
    walkSpeed: 9,
    sprintSpeed: 16,
    gravity: 26,
    jumpVelocity: 10,
    playerRadius: 1.1,
    eyeHeight: 1.7
  };

  const CAPTURE = {
    startTiles: 5,
    // Küçük şekiller de kapanabilsin: eşikler düşürüldü.
    minTrailPoints: 5,
    minPerimeter: 5,
    minArea: 2,
    maxTrailPoints: 600,
    sampleDistance: 0.5,
    cooldownMs: 700,
    trailHitRadius: 1.2,
    respawnInvulnMs: 1200
  };

  // Yilan govdesi: 2D sunucuda kisa (en fazla 3 top), 3D sunucuda uzayabilir.
  const AVATAR = {
    1: { minSegments: 0, maxSegments: 0, tilesPerSegment: 10 },
    2: { minSegments: 5, maxSegments: 26, tilesPerSegment: 10 }
  };

  function getServer(id) {
    const server = SERVERS[id];
    if (!server) return null;
    const worldWidth = server.cols * server.tileSize;
    const worldDepth = server.rows * server.tileSize;
    return Object.assign({}, server, { worldWidth, worldDepth, totalTiles: server.cols * server.rows });
  }

  return { SERVERS, COLORS, PHYSICS, CAPTURE, AVATAR, getServer };
});
