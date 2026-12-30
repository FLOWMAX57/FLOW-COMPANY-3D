import * as THREE from 'three';
import { mat, textTexture } from './building.js';
import { CORR, FH, LIFT_X, room, doorX } from './layout.js';

const box = (w, h, d, color, y = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color)); m.position.y = y; return m;
};

export function makePerson(color, { skin = 0x9c6644, name } = {}) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const limb = (x, y, w, len, c) => {
    const pivot = new THREE.Group(); pivot.position.set(x, y, 0);
    pivot.add(box(w, len, w, c, -len / 2)); body.add(pivot); return pivot;
  };
  const legs = [-0.15, 0.15].map(x => limb(x, 0.82, 0.2, 0.82, 0x252a36));
  const arms = [-0.39, 0.39].map(x => limb(x, 1.45, 0.16, 0.68, color));
  body.add(box(0.6, 0.7, 0.34, color, 1.17), box(0.12, 0.36, 0.02, 0xf4f4f0, 1.34));
  body.children.at(-1).position.z = 0.18;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), mat(skin)); head.position.y = 1.8;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.255, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2.1), mat(0x1c1512)); hair.position.y = 1.83;
  body.add(head, hair);
  for (const x of [-0.08, 0.08]) { const eye = box(0.045, 0.045, 0.02, 0x151515, 1.82); eye.position.set(x, 1.82, 0.232); body.add(eye); }
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.45, 16), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.25, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.04; root.add(shadow);
  let tag = null;
  if (name) {
    const tex = textTexture([name, ''], { w: 320, h: 112, size: 36, bg: '#101826' });
    tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
    tag.scale.set(1.7, 0.595, 1); tag.position.y = 2.55; tag.renderOrder = 10; root.add(tag);
  }
  let phase = 0;
  return {
    root, tag,
    setTag(label, color) { tag?.material.map.userData.draw([name, label], color); },
    pose(dt, mode, t) {
      phase += dt * 9;
      const swing = mode === 'walk' ? Math.sin(phase) * 0.6 : 0;
      const sit = mode === 'sit' || mode === 'type';
      body.position.y = sit ? -0.22 : 0;
      legs.forEach((l, i) => l.rotation.x = sit ? -Math.PI / 2 : (i ? -swing : swing));
      arms.forEach((a, i) => a.rotation.x = mode === 'type' ? -1.15 + Math.sin(t * 14 + i * 3) * 0.1 : sit ? -0.4 : (i ? swing : -swing));
    }
  };
}

// مسار: غرفة -> باب -> ممر -> (مصعد) -> ممر -> باب -> الوجهة
export function route(from, to) {
  const path = [];
  const floor = from.floor;
  if (from.roomId && from.roomId === to.roomId) return [{ x: to.x, z: to.z, floor: to.floor }];
  if (from.roomId) {
    const r = room(from.roomId), dx = doorX(r);
    const zIn = r.side * (CORR + 0.9);
    // الالتفاف حول المكتب/الطاولة من جانب الغرفة قبل الوصول للباب.
    const aisle = r.type === 'meeting' ? -5 : dx + 1.8;
    if (Math.abs(from.z) > 4) path.push({ x: aisle, z: from.z, floor }, { x: aisle, z: zIn, floor });
    path.push({ x: dx, z: zIn, floor }, { x: dx, z: 0, floor });
  }
  if (floor !== to.floor) path.push({ x: LIFT_X, z: 0, floor }, { x: LIFT_X, z: 0, floor: to.floor, lift: true });
  const r = room(to.roomId), dx = doorX(r), zIn = r.side * (CORR + 0.9);
  const aisle = r.type === 'meeting' ? -5 : dx + 1.8;
  path.push({ x: dx, z: 0, floor: to.floor }, { x: dx, z: zIn, floor: to.floor });
  if (Math.abs(to.z) > 4) path.push({ x: aisle, z: zIn, floor: to.floor }, { x: aisle, z: to.z, floor: to.floor });
  path.push({ x: to.x, z: to.z, floor: to.floor });
  return path;
}

export class Npc {
  constructor(scene, id, persona, home) {
    this.id = id; this.person = makePerson(persona.color, { name: persona.name });
    scene.add(this.person.root);
    this.floor = home.floor; this.roomId = home.roomId; this.target = home; this.path = []; this.wait = 0;
    this.person.root.position.set(home.x, home.floor * FH, home.z);
    this.person.root.rotation.y = home.face;
  }
  get pos() { return this.person.root.position; }
  goTo(target) {
    if (target.roomId === this.target.roomId && target.x === this.target.x && target.z === this.target.z) return;
    // إن كان في منتصف الطريق فهو في الممر أو داخل غرفة حسب موقعه الحالي.
    let roomId = this.roomId;
    if (this.path.length) roomId = Math.abs(this.pos.z) <= CORR ? null : this.nearRoom();
    this.path = route({ roomId, floor: this.floor, x: this.pos.x, z: this.pos.z }, target);
    this.target = target;
  }
  nearRoom() {
    const side = Math.sign(this.pos.z);
    for (const id of [this.target.roomId, this.roomId]) {
      const r = room(id);
      if (r.floor === this.floor && r.side === side && this.pos.x > r.x0 && this.pos.x < r.x1) return id;
    }
    return null;
  }
  update(dt, t, working) {
    const p = this.path[0];
    let mode;
    if (this.wait > 0) { this.wait -= dt; mode = 'stand'; }
    else if (p) {
      if (p.lift) { this.floor = p.floor; this.pos.y = p.floor * FH; this.wait = 0.8; this.path.shift(); }
      else {
        const dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz), step = 4.5 * dt;
        if (d <= step) {
          this.pos.x = p.x; this.pos.z = p.z; this.path.shift();
          if (!this.path.length) { this.roomId = this.target.roomId; this.person.root.rotation.y = this.target.face; }
        } else {
          this.pos.x += dx / d * step; this.pos.z += dz / d * step;
          this.person.root.rotation.y = Math.atan2(dx, dz);
        }
      }
      mode = 'walk';
    } else mode = this.target.roomId === 'boss' ? 'stand' : working ? 'type' : 'sit';
    this.person.pose(dt, mode, t);
  }
}
