import * as THREE from 'three';
import { PHYSICS, CityLayout } from './config.js';
import { IstanbulMap } from './map.js';
import { FlatMap } from './flatmap.js';
import { Territory } from './territory.js';
import { Avatar } from './avatar.js';

function clamp(v, min, max) { return v < min ? min : v > max ? max : v; }

export class Game {
  constructor(canvas, welcome, network) {
    this.canvas = canvas;
    this.network = network;
    this.config = welcome.server;
    this.mode = this.config.mode || '3d';
    this.self = welcome.self;
    this.city = welcome.city;
    this.counts = new Map();
    this.owners = welcome.snapshot?.owners || {};
    this.players = new Map();
    this.trails = new Map();
    this.effects = [];
    this.keys = new Set();
    this.touchEnabled = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    this.touch = { f: false, b: false, l: false, r: false, shift: false, jump: false, left: false, right: false };
    this.touchCleanup = [];
    this.running = false;
    this.time = 0;
    this.inputAccumulator = 0;
    this.fpsFrames = 0;
    this.fpsTimer = 0;
    this.minimapTimer = 0;
    this.latestSnapshot = null;

    this.local = {
      x: this.self.x ?? 0, y: 0, z: this.self.z ?? 0,
      vx: 0, vz: 0, vy: 0, onGround: true, prevJump: false,
      yaw: 0, pitch: 0.28, cameraDistance: 12
    };

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    const aspect = window.innerWidth / window.innerHeight;
    if (this.mode === '2d') {
      this.viewSize = 40;
      this.camera = new THREE.OrthographicCamera(
        -this.viewSize * aspect / 2, this.viewSize * aspect / 2,
        this.viewSize / 2, -this.viewSize / 2, 0.1, 400
      );
      this.camera.position.set(this.local.x, 160, this.local.z);
      this.camera.up.set(0, 0, -1);
      this.camera.lookAt(this.local.x, 0, this.local.z);
      this.map = new FlatMap(this.scene, this.config, this.city);
    } else {
      this.camera = new THREE.PerspectiveCamera(66, aspect, 0.1, 900);
      this.map = new IstanbulMap(this.scene, this.config, this.city);
    }
    this.territory = new Territory(this.scene, this.config);
    this.territory.setTiles(welcome.tiles);
    this.territory.setOwners(this.owners);

    const first = welcome.snapshot?.players || [];
    for (const data of first) this.upsertPlayer(data);
    for (const [id, count] of welcome.snapshot?.counts || []) this.counts.set(id, count);
    const me = first.find(p => p.id === this.self.id);
    if (me) {
      this.local.x = me.x; this.local.y = me.y; this.local.z = me.z;
      this.local.yaw = me.yaw || 0;
    }

    this.bindEvents();
    this.resize();
    this.running = true;
    this.lastFrame = performance.now();
    this.animate = this.animate.bind(this);
    this.animationId = requestAnimationFrame(this.animate);
  }

  bindEvents() {
    this._onResize = () => this.resize();
    this._onKeyDown = (event) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
      this.keys.add(event.code);
    };
    this._onKeyUp = (event) => this.keys.delete(event.code);
    this._onMouseMove = (event) => {
      if (this.mode === '2d' || document.pointerLockElement !== this.canvas) return;
      this.local.yaw -= event.movementX * 0.0026;
      this.local.pitch = clamp(this.local.pitch - event.movementY * 0.0022, -0.45, 1.1);
    };
    this._onWheel = (event) => {
      if (this.mode === '2d') {
        this.viewSize = clamp(this.viewSize + Math.sign(event.deltaY) * 4, 14, 150);
      } else {
        this.local.cameraDistance = clamp(this.local.cameraDistance + Math.sign(event.deltaY) * 1.2, 7, 22);
      }
    };
    window.addEventListener('resize', this._onResize);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('mousemove', this._onMouseMove);
    this.canvas.addEventListener('wheel', this._onWheel, { passive: true });
    this.bindTouch();
  }

  bindTouch() {
    const controls = document.getElementById('touch-controls');
    if (!controls || !this.touchEnabled) return;
    controls.classList.remove('hidden');

    const on = (target, type, handler) => {
      target.addEventListener(type, handler);
      this.touchCleanup.push(() => target.removeEventListener(type, handler));
    };

    const joy = document.getElementById('joystick');
    const knob = document.getElementById('joystick-knob');
    const runBtn = document.getElementById('touch-run');
    const jumpBtn = document.getElementById('touch-jump');
    const turnLeftBtn = document.getElementById('touch-left');
    const turnRightBtn = document.getElementById('touch-right');
    const turnRow = document.getElementById('touch-turn');
    if (this.mode === '2d') turnRow?.classList.add('hidden');

    const updateJoy = (event) => {
      const rect = joy.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const max = rect.width * 0.36;
      let dx = event.clientX - cx;
      let dy = event.clientY - cy;
      const len = Math.hypot(dx, dy);
      if (len > max) { dx = dx / len * max; dy = dy / len * max; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.touch.f = dy < -max * 0.25;
      this.touch.b = dy > max * 0.25;
      this.touch.l = dx < -max * 0.25;
      this.touch.r = dx > max * 0.25;
    };
    const endJoy = () => {
      this.touch.f = this.touch.b = this.touch.l = this.touch.r = false;
      knob.style.transform = 'translate(0px, 0px)';
    };

    on(joy, 'pointerdown', (event) => {
      event.preventDefault();
      joy.setPointerCapture(event.pointerId);
      updateJoy(event);
    });
    on(joy, 'pointermove', (event) => {
      if (joy.hasPointerCapture(event.pointerId)) updateJoy(event);
    });
    on(joy, 'pointerup', endJoy);
    on(joy, 'pointercancel', endJoy);

    const hold = (button, key) => {
      on(button, 'pointerdown', (event) => {
        event.preventDefault();
        this.touch[key] = true;
        button.classList.add('on');
      });
      for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
        on(button, type, () => {
          this.touch[key] = false;
          button.classList.remove('on');
        });
      }
    };
    hold(runBtn, 'shift');
    hold(jumpBtn, 'jump');
    hold(turnLeftBtn, 'left');
    hold(turnRightBtn, 'right');

    let look = null;
    on(this.canvas, 'pointerdown', (event) => {
      if (!this.touchEnabled || this.mode === '2d' || event.pointerType !== 'touch') return;
      look = { id: event.pointerId, x: event.clientX, y: event.clientY };
      this.canvas.setPointerCapture(event.pointerId);
    });
    on(this.canvas, 'pointermove', (event) => {
      if (!look || event.pointerId !== look.id) return;
      const dx = event.clientX - look.x;
      const dy = event.clientY - look.y;
      look.x = event.clientX;
      look.y = event.clientY;
      this.local.yaw -= dx * 0.004;
      this.local.pitch = clamp(this.local.pitch - dy * 0.0035, -0.45, 1.1);
    });
    const endLook = (event) => {
      if (look && event.pointerId === look.id) look = null;
    };
    on(this.canvas, 'pointerup', endLook);
    on(this.canvas, 'pointercancel', endLook);
  }

  resize() {
    const width = window.innerWidth, height = window.innerHeight;
    const aspect = width / height;
    if (this.mode === '2d') {
      this.camera.left = -this.viewSize * aspect / 2;
      this.camera.right = this.viewSize * aspect / 2;
      this.camera.top = this.viewSize / 2;
      this.camera.bottom = -this.viewSize / 2;
    } else {
      this.camera.aspect = aspect;
    }
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  readInput() {
    return {
      f: this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touch.f,
      b: this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touch.b,
      l: this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touch.l,
      r: this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touch.r,
      shift: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touch.shift,
      jump: this.keys.has('Space') || this.touch.jump,
      yaw: this.mode === '2d' ? 0 : this.local.yaw
    };
  }

  stepLocal(dt, input) {
    const maxSpeed = input.shift ? PHYSICS.sprintSpeed : PHYSICS.walkSpeed;
    let fx = 0, fz = 0;
    if (input.f) { fx += -Math.sin(input.yaw); fz += -Math.cos(input.yaw); }
    if (input.b) { fx += Math.sin(input.yaw); fz += Math.cos(input.yaw); }
    if (input.l) { fx += -Math.cos(input.yaw); fz += Math.sin(input.yaw); }
    if (input.r) { fx += Math.cos(input.yaw); fz += -Math.sin(input.yaw); }
    const len = Math.hypot(fx, fz);
    if (len > 0) { fx /= len; fz /= len; }
    const accel = 1 - Math.exp(-14 * dt);
    this.local.vx += (fx * maxSpeed - this.local.vx) * accel;
    this.local.vz += (fz * maxSpeed - this.local.vz) * accel;
    const nextX = clamp(this.local.x + this.local.vx * dt, -this.config.worldWidth / 2 + PHYSICS.playerRadius, this.config.worldWidth / 2 - PHYSICS.playerRadius);
    const nextZ = clamp(this.local.z + this.local.vz * dt, -this.config.worldDepth / 2 + PHYSICS.playerRadius, this.config.worldDepth / 2 - PHYSICS.playerRadius);
    const resolved = CityLayout.resolveCollision(nextX, nextZ, PHYSICS.playerRadius, this.city?.buildings || []);
    this.local.x = clamp(resolved.x, -this.config.worldWidth / 2 + PHYSICS.playerRadius, this.config.worldWidth / 2 - PHYSICS.playerRadius);
    this.local.z = clamp(resolved.z, -this.config.worldDepth / 2 + PHYSICS.playerRadius, this.config.worldDepth / 2 - PHYSICS.playerRadius);
    if (Math.abs(this.local.x - nextX) > 0.0001) this.local.vx = 0;
    if (Math.abs(this.local.z - nextZ) > 0.0001) this.local.vz = 0;
    if (input.jump && !this.local.prevJump && this.local.onGround) {
      this.local.vy = PHYSICS.jumpVelocity;
      this.local.onGround = false;
    }
    this.local.prevJump = input.jump;
    this.local.vy -= PHYSICS.gravity * dt;
    this.local.y += this.local.vy * dt;
    if (this.local.y <= 0) { this.local.y = 0; this.local.vy = 0; this.local.onGround = true; }
  }

  upsertPlayer(data, tiles) {
    let avatar = this.players.get(data.id);
    if (!avatar) {
      avatar = new Avatar(this.scene, data, this.config.id);
      avatar.isSelf = data.id === this.self.id;
      this.players.set(data.id, avatar);
    } else {
      avatar.setState(data, tiles);
    }
    if (typeof tiles === 'number') avatar.setSize(tiles);
    if (avatar.isSelf) {
      avatar.group.position.set(this.local.x, this.local.y, this.local.z);
      const speed = Math.hypot(this.local.vx, this.local.vz);
      avatar.moving = speed > 0.6 && this.local.onGround;
      avatar.sprinting = avatar.moving && speed > PHYSICS.walkSpeed * 0.8;
      avatar.heading = speed > 0.4 ? Math.atan2(this.local.vx, this.local.vz) : this.local.yaw;
      avatar.grounded = this.local.onGround;
    }
    return avatar;
  }

  onSnapshot(snapshot) {
    this.latestSnapshot = snapshot;
    this.owners = snapshot.owners || this.owners;
    this.territory.setOwners(this.owners);
    for (const [id, count] of snapshot.counts || []) this.counts.set(id, count);
    const dataById = new Map();
    for (const data of snapshot.players) {
      dataById.set(data.id, data);
      this.upsertPlayer(data, this.counts.get(data.id) || 0);
    }
    for (const [id, avatar] of this.players) {
      if (!dataById.has(id)) { avatar.dispose(); this.players.delete(id); this.clearTrail(id); }
    }
    const me = dataById.get(this.self.id);
    if (me) {
      const dx = me.x - this.local.x, dy = me.y - this.local.y, dz = me.z - this.local.z;
      const distance = Math.hypot(dx, dy, dz);
      if (distance > 1.1) {
        const factor = distance > 6 ? 0.85 : 0.32;
        this.local.x += dx * factor;
        this.local.z += dz * factor;
        if (Math.abs(dy) > 0.8) { this.local.y = me.y; this.local.vy = 0; }
      }
    }
    this.updateTrails(snapshot.trails || []);
    this.onStats?.(this.counts.get(this.self.id) || 0);
  }

  updateTrails(trails) {
    const active = new Set();
    const maxPoints = 600;
    const halfWidth = 0.3; // kalın iz

    for (const trail of trails) {
      active.add(trail.id);
      let mesh = this.trails.get(trail.id);
      if (!mesh) {
        const material = new THREE.MeshBasicMaterial({
          color: this.owners[trail.id]?.color || '#ffffff',
          transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false
        });
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array((maxPoints - 1) * 18), 3));
        geometry.setDrawRange(0, 0);
        mesh = new THREE.Mesh(geometry, material);
        mesh.frustumCulled = false;
        mesh.renderOrder = 4;
        this.scene.add(mesh);
        this.trails.set(trail.id, mesh);
      }
      const color = this.owners[trail.id]?.color;
      if (color && mesh.material.color.getHexString() !== String(color).replace('#', '').toLowerCase()) {
        mesh.material.color.set(color);
      }

      const pts = trail.pts;
      const count = Math.min(pts.length, maxPoints);
      const array = mesh.geometry.attributes.position.array;
      let v = 0;
      for (let i = 0; i < count - 1; i++) {
        const x1 = pts[i][0], z1 = pts[i][1];
        const x2 = pts[i + 1][0], z2 = pts[i + 1][1];
        const len = Math.hypot(x2 - x1, z2 - z1) || 1;
        const nx = -(z2 - z1) / len * halfWidth;
        const nz = (x2 - x1) / len * halfWidth;
        const y = 0.72;
        const quad = [
          [x1 + nx, y, z1 + nz], [x1 - nx, y, z1 - nz], [x2 + nx, y, z2 + nz],
          [x1 - nx, y, z1 - nz], [x2 - nx, y, z2 - nz], [x2 + nx, y, z2 + nz]
        ];
        for (const p of quad) {
          array[v++] = p[0]; array[v++] = p[1]; array[v++] = p[2];
        }
      }
      mesh.geometry.setDrawRange(0, v / 3);
      mesh.geometry.attributes.position.needsUpdate = true;
    }

    for (const [id, mesh] of this.trails) {
      if (!active.has(id)) this.clearTrail(id);
    }
  }

  clearTrail(id) {
    const line = this.trails.get(id);
    if (!line) return;
    this.scene.remove(line);
    line.geometry.dispose();
    line.material.dispose();
    this.trails.delete(id);
  }

  onCapture(event) {
    this.territory.applyCapture(event.playerId, event.tiles, event.color);
    if (event.playerId === this.self.id && event.count > 0) {
      this.sparkBurst(this.local.x, this.local.z, event.color);
    }
  }

  onWipe(event) {
    this.territory.clearTiles(event.tiles || []);
    this.clearTrail(event.playerId);
  }

  onDeath(event) {
    this.clearTrail(event.victimId);
    this.sparkBurst(event.x, event.z, '#ff4d6d');
    if (event.victimId === this.self.id) {
      this.local.x = event.x;
      this.local.y = 0;
      this.local.z = event.z;
      this.local.vx = this.local.vz = this.local.vy = 0;
      this.local.onGround = true;
    }
  }

  sparkBurst(x, z, color) {
    const count = 90;
    const positions = new Float32Array(count * 3);
    const velocities = [];
    for (let i = 0; i < count; i++) {
      positions[i * 3] = x; positions[i * 3 + 1] = 1; positions[i * 3 + 2] = z;
      const angle = Math.random() * Math.PI * 2;
      const speed = 4 + Math.random() * 9;
      velocities.push(new THREE.Vector3(Math.cos(angle) * speed, 4 + Math.random() * 8, Math.sin(angle) * speed));
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({ color, size: 0.55, transparent: true, opacity: 1, depthWrite: false });
    const points = new THREE.Points(geometry, material);
    this.scene.add(points);
    this.effects.push({ points, velocities, life: 0 });
  }

  updateCamera(dt) {
    if (this.mode === '2d') {
      const factor = 1 - Math.exp(-10 * dt);
      this.camera.position.x += (this.local.x - this.camera.position.x) * factor;
      this.camera.position.z += (this.local.z - this.camera.position.z) * factor;
      this.camera.position.y = 160;
      this.camera.up.set(0, 0, -1);
      this.camera.lookAt(this.camera.position.x, 0, this.camera.position.z);
      return;
    }
    const yaw = this.local.yaw;
    const pitch = this.local.pitch;
    const distance = this.local.cameraDistance;
    const target = new THREE.Vector3(this.local.x, this.local.y + 2.1, this.local.z);
    const desired = new THREE.Vector3(
      this.local.x + Math.sin(yaw) * distance,
      this.local.y + 3.2 + pitch * distance * 0.75,
      this.local.z + Math.cos(yaw) * distance
    );
    const factor = 1 - Math.exp(-9 * dt);
    this.camera.position.lerp(desired, factor);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(target.x, target.y + pitch * 1.5, target.z);
  }

  animate(now) {
    if (!this.running) return;
    this.animationId = requestAnimationFrame(this.animate);
    // 80 FPS üstü gereksiz GPU yükü: kareleri sınırla.
    if (now - this.lastFrame < 1000 / 80 - 1) return;
    const dt = Math.min((now - this.lastFrame) / 1000, 0.05);
    this.lastFrame = now;
    this.time += dt;

    // 3D'de dokunmatik SOL/SAĞ ile kamerayı döndür.
    if (this.mode !== '2d') {
      if (this.touch.left) this.local.yaw += 1.9 * dt;
      if (this.touch.right) this.local.yaw -= 1.9 * dt;
    }
    const input = this.readInput();
    this.stepLocal(dt, input);
    this.inputAccumulator += dt;
    if (this.inputAccumulator >= 0.05) {
      this.inputAccumulator = 0;
      this.network.sendInput(input);
    }

    this.map.update(dt);
    for (const [id, avatar] of this.players) {
      if (!avatar.isSelf) avatar.update(dt, this.time, true);
      else {
        const speed = Math.hypot(this.local.vx, this.local.vz);
        avatar.group.position.set(this.local.x, this.local.y, this.local.z);
        avatar.moving = speed > 0.6 && this.local.onGround;
        avatar.sprinting = avatar.moving && speed > PHYSICS.walkSpeed * 0.8;
        avatar.grounded = this.local.onGround;
        avatar.heading = speed > 0.4 ? Math.atan2(this.local.vx, this.local.vz) : this.local.yaw;
        avatar.update(dt, this.time, false);
      }
    }

    for (let i = this.effects.length - 1; i >= 0; i--) {
      const effect = this.effects[i];
      effect.life += dt;
      const array = effect.points.geometry.attributes.position.array;
      for (let j = 0; j < effect.velocities.length; j++) {
        const velocity = effect.velocities[j];
        array[j * 3] += velocity.x * dt;
        array[j * 3 + 1] += velocity.y * dt;
        array[j * 3 + 2] += velocity.z * dt;
        velocity.y -= 18 * dt;
      }
      effect.points.geometry.attributes.position.needsUpdate = true;
      effect.points.material.opacity = Math.max(0, 1 - effect.life / 1.1);
      if (effect.life > 1.1) {
        this.scene.remove(effect.points);
        effect.points.geometry.dispose();
        effect.points.material.dispose();
        this.effects.splice(i, 1);
      }
    }

    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);

    this.fpsFrames++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 0.5) {
      this.onFps?.(Math.round(this.fpsFrames / this.fpsTimer));
      this.fpsFrames = 0; this.fpsTimer = 0;
    }
    this.minimapTimer += dt;
    if (this.minimapTimer >= 0.35 && this.latestSnapshot) {
      this.minimapTimer = 0;
      this.onMinimap?.(this.territory, this.latestSnapshot.players, this.self.id, this.latestSnapshot.trails);
    }

  }

  dispose() {
    this.running = false;
    cancelAnimationFrame(this.animationId);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('mousemove', this._onMouseMove);
    this.canvas.removeEventListener('wheel', this._onWheel);
    for (const cleanup of this.touchCleanup) cleanup();
    this.touchCleanup = [];
    document.getElementById('touch-controls')?.classList.add('hidden');
    for (const avatar of this.players.values()) avatar.dispose();
    for (const id of Array.from(this.trails.keys())) this.clearTrail(id);
    this.scene.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.material) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          if (material.map) material.map.dispose();
          material.dispose();
        }
      }
    });
    this.renderer.dispose();
  }
}
