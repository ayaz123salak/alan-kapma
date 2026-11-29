import * as THREE from 'three';

function seededRandom(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function windowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 128, 256);
  const rand = seededRandom(42);
  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 5; col++) {
      const lit = rand();
      ctx.fillStyle = lit > 0.62 ? '#ffd9a0' : lit > 0.3 ? '#8aa2ad' : '#5a7180';
      ctx.fillRect(10 + col * 23, 14 + row * 24, 13, 13);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 3);
  return texture;
}

function signTexture(name, background, foreground) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 512, 160);
  ctx.fillStyle = foreground;
  ctx.fillRect(0, 130, 512, 30);
  ctx.font = '900 96px Montserrat, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, 256, 76, 470);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class IstanbulMap {
  constructor(scene, config, city) {
    this.scene = scene;
    this.config = config;
    this.city = city;
    this.rand = seededRandom(1337 + config.id * 7919);
    this.time = 0;
    this.buildSky();
    this.buildLights();
    this.buildGround();
    this.buildRoads();
    this.buildBuildings();
    this.buildNature();
    this.buildBirds();
    this.tryPhotoBackdrop();
  }

  buildSky() {
    const geometry = new THREE.SphereGeometry(600, 32, 20);
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#1d4a73') },
        midColor: { value: new THREE.Color('#95b7c9') },
        horizonColor: { value: new THREE.Color('#ffc795') },
        sunColor: { value: new THREE.Color('#ffe6b8') }
      },
      vertexShader: `
        varying vec3 vPos;
        void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: `
        uniform vec3 topColor; uniform vec3 midColor; uniform vec3 horizonColor; uniform vec3 sunColor;
        varying vec3 vPos;
        void main() {
          vec3 dir = normalize(vPos);
          float h = clamp(dir.y, -1.0, 1.0);
          vec3 col = mix(horizonColor, midColor, smoothstep(-0.05, 0.35, h));
          col = mix(col, topColor, smoothstep(0.25, 0.95, h));
          vec3 sunDir = normalize(vec3(-0.65, 0.22, -0.72));
          float sun = pow(max(dot(dir, sunDir), 0.0), 100.0);
          col += sunColor * sun;
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.scene.add(new THREE.Mesh(geometry, material));
    this.scene.fog = new THREE.Fog('#b9cdd6', 140, 480);
  }

  buildLights() {
    this.scene.add(new THREE.HemisphereLight('#ffe0bb', '#4c6270', 2.0));
    const sun = new THREE.DirectionalLight('#ffd9ad', 2.0);
    sun.position.set(-60, 90, -50);
    this.scene.add(sun);
    this.scene.add(new THREE.AmbientLight('#a9c8d8', 0.4));
  }

  buildGround() {
    const { worldWidth, worldDepth } = this.config;
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(worldWidth + 40, worldDepth + 40),
      new THREE.MeshStandardMaterial({ color: '#b9bda8', roughness: 1 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.08;
    this.scene.add(ground);

    const parkMaterial = new THREE.MeshStandardMaterial({ color: '#7fa77a', roughness: 1 });
    const parks = [
      { x: -30, z: -55, w: 16, d: 16 }, { x: 30, z: 45, w: 16, d: 16 },
      { x: -10, z: 25, w: 16, d: 16 }, { x: 10, z: -55, w: 16, d: 16 }
    ];
    for (const park of parks) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(park.w, park.d), parkMaterial);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(park.x, 0.01, park.z);
      this.scene.add(mesh);
    }
  }

  buildRoads() {
    const { worldWidth, worldDepth } = this.config;
    const asphalt = new THREE.MeshStandardMaterial({ color: '#414b52', roughness: 0.95 });
    const lineMaterial = new THREE.MeshBasicMaterial({ color: '#f3e8c9' });
    const roadWidth = 6;
    for (const x of this.city.roadXs) {
      const road = new THREE.Mesh(new THREE.BoxGeometry(roadWidth, 0.06, worldDepth + 30), asphalt);
      road.position.set(x, 0.04, 0);
      this.scene.add(road);
    }
    for (const z of this.city.roadZs) {
      const road = new THREE.Mesh(new THREE.BoxGeometry(worldWidth + 30, 0.06, roadWidth), asphalt);
      road.position.set(0, 0.04, z);
      this.scene.add(road);
    }

    const dashes = [];
    for (const x of this.city.roadXs) {
      for (let z = -worldDepth / 2; z < worldDepth / 2; z += 7) dashes.push([x, z, 0.28, 3.2]);
    }
    for (const z of this.city.roadZs) {
      for (let x = -worldWidth / 2; x < worldWidth / 2; x += 7) dashes.push([x, z, 3.2, 0.28]);
    }
    const instanced = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.02, 1), lineMaterial, dashes.length);
    const dummy = new THREE.Object3D();
    dashes.forEach(([x, z, w, d], i) => {
      dummy.position.set(x, 0.1, z);
      dummy.scale.set(w, 1, d);
      dummy.updateMatrix();
      instanced.setMatrixAt(i, dummy.matrix);
    });
    instanced.instanceMatrix.needsUpdate = true;
    this.scene.add(instanced);
  }

  buildBuildings() {
    const ordinary = this.city.buildings.filter(b => b.type === 'building');
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshStandardMaterial({ map: windowTexture(), roughness: 0.84, metalness: 0.03 });
    const buildings = new THREE.InstancedMesh(geometry, material, ordinary.length);
    const roofs = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ color: '#8e6f61', roughness: 1 }), ordinary.length);
    const dummy = new THREE.Object3D();
    ordinary.forEach((b, i) => {
      dummy.position.set(b.x, b.h / 2 + 0.08, b.z);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      buildings.setMatrixAt(i, dummy.matrix);
      buildings.setColorAt(i, new THREE.Color(b.color));
      dummy.position.set(b.x, b.h + 0.25, b.z);
      dummy.scale.set(b.w + 0.3, 0.4, b.d + 0.3);
      dummy.updateMatrix();
      roofs.setMatrixAt(i, dummy.matrix);
    });
    buildings.instanceMatrix.needsUpdate = roofs.instanceMatrix.needsUpdate = true;
    if (buildings.instanceColor) buildings.instanceColor.needsUpdate = true;
    this.scene.add(buildings, roofs);

    for (const store of this.city.buildings.filter(b => b.type === 'store')) {
      const group = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(store.w, store.h, store.d),
        new THREE.MeshStandardMaterial({ color: store.color, roughness: 0.72 })
      );
      body.position.y = store.h / 2;
      group.add(body);
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(store.w + 0.4, 0.6, store.d + 0.4),
        new THREE.MeshStandardMaterial({ color: '#e9e6df', roughness: 0.9 })
      );
      roof.position.y = store.h + 0.3;
      group.add(roof);
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.min(store.w * 0.82, 16), store.h * 0.42),
        new THREE.MeshBasicMaterial({ map: signTexture(store.name, store.sign, store.color), side: THREE.DoubleSide })
      );
      sign.position.set(0, store.h * 0.68, -store.d / 2 - 0.06);
      group.add(sign);
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(store.w * 0.9, 0.25, 1.6),
        new THREE.MeshStandardMaterial({ color: store.sign, roughness: 0.7 })
      );
      awning.position.set(0, store.h * 0.42, -store.d / 2 - 0.8);
      group.add(awning);
      group.position.set(store.x, 0.08, store.z);
      this.scene.add(group);
    }
  }

  buildNature() {
    const rand = this.rand;
    const count = 40;
    const trunkMaterial = new THREE.MeshStandardMaterial({ color: '#6b513c', roughness: 1 });
    const leafMaterial = new THREE.MeshStandardMaterial({ color: '#5d8b62', roughness: 1 });
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.24, 0.34, 2.2, 6), trunkMaterial, count);
    const leaves = new THREE.InstancedMesh(new THREE.ConeGeometry(1.5, 4.5, 7), leafMaterial, count);
    const dummy = new THREE.Object3D();
    let placed = 0;
    for (let i = 0; i < count * 5 && placed < count; i++) {
      const x = (rand() - 0.5) * (this.config.worldWidth - 8);
      const z = (rand() - 0.5) * (this.config.worldDepth - 8);
      const overlap = this.city.buildings.some(b =>
        Math.abs(b.x - x) < b.w / 2 + 1.5 && Math.abs(b.z - z) < b.d / 2 + 1.5
      );
      const onRoad = this.city.roadXs.some(rx => Math.abs(rx - x) < 4.5) || this.city.roadZs.some(rz => Math.abs(rz - z) < 4.5);
      if (overlap || onRoad) continue;
      dummy.position.set(x, 1.1, z);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.setScalar(0.8 + rand() * 0.5);
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);
      dummy.position.set(x, 4.1, z);
      dummy.updateMatrix();
      leaves.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    trunks.count = leaves.count = placed;
    trunks.instanceMatrix.needsUpdate = leaves.instanceMatrix.needsUpdate = true;
    this.scene.add(trunks, leaves);
  }

  buildBirds() {
    const material = new THREE.MeshBasicMaterial({ color: '#fdfdf6', side: THREE.DoubleSide });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([
      -1.2, 0, 0, 0, 0.2, 0, 0, 0.2, 0,
      0, 0.2, 0, 1.2, 0, 0, 0, 0.2, 0
    ], 3));
    this.birds = [];
    for (let i = 0; i < 5; i++) {
      const bird = new THREE.Mesh(geometry, material);
      bird.userData = { phase: this.rand() * Math.PI * 2, radius: 16 + this.rand() * 24, height: 22 + this.rand() * 16, speed: 0.25 + this.rand() * 0.2 };
      this.scene.add(bird);
      this.birds.push(bird);
    }
  }

  tryPhotoBackdrop() {
    fetch('/asset-status').then(response => response.json()).then(status => {
      if (!status.photo) return;
      new THREE.TextureLoader().load('/assets/istanbul.jpg', texture => {
        const image = texture.image;
        if (!image || !image.width) return;
        texture.colorSpace = THREE.SRGBColorSpace;
        const width = this.config.worldWidth * 2;
        const height = width * (image.height / image.width);
        const panel = new THREE.Mesh(
          new THREE.PlaneGeometry(width, height),
          new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
        );
        panel.position.set(0, height * 0.42 - 6, -this.config.worldDepth);
        panel.renderOrder = -1;
        this.scene.add(panel);
      });
    }).catch(() => { /* fotoğraf yok: prosedürel gökyüzü kullanılır */ });
  }

  update(dt) {
    this.time += dt;
    for (const bird of this.birds || []) {
      const data = bird.userData;
      const angle = this.time * data.speed + data.phase;
      bird.position.set(Math.cos(angle) * data.radius, data.height + Math.sin(this.time * 1.4 + data.phase), Math.sin(angle) * data.radius - 10);
      bird.rotation.y = -angle;
      bird.rotation.z = Math.sin(this.time * 4 + data.phase) * 0.18;
    }
  }
}
