import * as THREE from 'three';
import { GameConfig } from './config.js';

function labelSprite(name, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(6,20,33,0.82)';
  ctx.beginPath();
  ctx.roundRect(8, 22, 496, 76, 26);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(60, 60, 18, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 42px Montserrat, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(name).slice(0, 16), 96, 62, 380);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
  sprite.scale.set(5.2, 1.3, 1);
  sprite.position.y = 2.6;
  sprite.renderOrder = 10;
  return sprite;
}

export class Avatar {
  constructor(scene, data, serverId = 2) {
    this.scene = scene;
    this.id = data.id;
    this.name = data.name;
    this.color = data.color;
    this.group = new THREE.Group();
    this.target = new THREE.Vector3(data.x, data.y, data.z);
    this.heading = (data.heading || 0) + Math.PI;
    this.isSelf = false;
    this.moving = false;
    this.sprinting = false;
    this.grounded = true;
    const growth = (GameConfig.AVATAR && GameConfig.AVATAR[serverId]) || { minSegments: 5, maxSegments: 26, tilesPerSegment: 10 };
    this.minSegments = growth.minSegments;
    this.maxSegments = growth.maxSegments;
    this.tilesPerSegment = growth.tilesPerSegment;
    this.segmentCount = this.minSegments;
    this.path = [];
    this.time = 0;

    const skin = new THREE.MeshStandardMaterial({ color: data.color, roughness: 0.45, metalness: 0.12 });
    const stripe = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55, transparent: true, opacity: 0.55 });
    const eyeWhite = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 });
    const pupil = new THREE.MeshStandardMaterial({ color: '#0d1b26', roughness: 0.4 });
    const tongueMaterial = new THREE.MeshStandardMaterial({ color: '#ff5b73', roughness: 0.7 });

    this.headGroup = new THREE.Group();
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.92, 16, 12), skin);
    head.scale.set(1, 0.86, 1.28);
    this.headGroup.add(head);

    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), skin);
    snout.position.set(0, -0.18, -0.92);
    snout.scale.set(1, 0.65, 1.1);
    this.headGroup.add(snout);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), eyeWhite);
      eye.position.set(side * 0.48, 0.42, -0.55);
      this.headGroup.add(eye);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), pupil);
      dot.position.set(side * 0.5, 0.44, -0.79);
      this.headGroup.add(dot);
    }
    this.tongue = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.8), tongueMaterial);
    this.tongue.position.set(0, -0.3, -1.55);
    this.headGroup.add(this.tongue);

    this.headGroup.position.y = 1.05;
    this.group.add(this.headGroup);

    this.segments = [];
    const segmentGeometry = new THREE.SphereGeometry(1, 12, 10);
    for (let i = 0; i < this.maxSegments; i++) {
      const segment = new THREE.Mesh(segmentGeometry, i % 4 === 3 ? stripe : skin);
      const scale = 0.82 - i * 0.017;
      segment.scale.set(scale, scale * 0.85, scale);
      segment.visible = false;
      this.segments.push(segment);
      this.group.add(segment);
    }

    this.label = labelSprite(data.name, data.color);
    this.group.add(this.label);
    this.group.position.set(data.x, data.y, data.z);
    this.path.push(this.group.position.clone());
    scene.add(this.group);
  }

  setSize(tiles) {
    this.segmentCount = Math.max(
      this.minSegments,
      Math.min(this.maxSegments, this.minSegments + Math.floor(tiles / this.tilesPerSegment))
    );
  }

  setState(data, tiles) {
    this.target.set(data.x, data.y, data.z);
    this.moving = !!data.moving;
    this.sprinting = !!data.sprinting;
    this.grounded = !!data.grounded;
    let delta = (data.heading || 0) + Math.PI - this.heading;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    this.heading += delta;
    if (typeof tiles === 'number') this.setSize(tiles);
    if (data.color && data.color !== this.color) {
      this.color = data.color;
      this.group.remove(this.label);
      this.label.material.map.dispose();
      this.label.material.dispose();
      this.label = labelSprite(this.name, this.color);
      this.group.add(this.label);
    }
  }

  update(dt, time, remote) {
    this.time = time;
    if (remote) {
      this.group.position.lerp(this.target, 1 - Math.exp(-12 * dt));
    }
    const head = this.group.position;
    const last = this.path[0];
    if (!last || last.distanceToSquared(head) > 0.12) {
      this.path.unshift(head.clone());
      if (this.path.length > 180) this.path.length = 180;
    }

    let delta = this.heading - this.headGroup.rotation.y;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    this.headGroup.rotation.y += delta * (1 - Math.exp(-14 * dt));
    this.headGroup.position.y = 1.05 + (this.grounded ? Math.sin(time * 3.2) * 0.05 : 0.18);
    this.tongue.scale.z = 0.7 + Math.abs(Math.sin(time * 5)) * 0.8;

    for (let i = 0; i < this.segments.length; i++) {
      const segment = this.segments[i];
      if (i >= this.segmentCount) { segment.visible = false; continue; }
      const index = Math.min((i + 1) * 4, this.path.length - 1);
      const point = this.path[index] || head;
      segment.visible = true;
      segment.position.set(
        point.x - head.x + Math.sin(time * 3 + i * 0.6) * 0.08,
        point.y + 0.95 - head.y,
        point.z - head.z
      );
    }
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (child.material.map) child.material.map.dispose();
        child.material.dispose();
      }
    });
  }
}
