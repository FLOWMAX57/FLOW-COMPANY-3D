import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { FLOORS, FH, HALF_W, HALF_D, CORR, DOOR, doorX, desk, seat, room as roomOf } from './layout.js';

const mats = new Map();
export const mat = (color, opts) => {
  const k = color + JSON.stringify(opts || {});
  if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color, ...opts }));
  return mats.get(k);
};
export function textTexture(lines, { w = 512, h = 128, bg = '#14213d', fg = '#fff', size = 52 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.draw = (ls, color = fg) => {
    const g = c.getContext('2d');
    g.clearRect(0, 0, w, h); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
    g.font = `bold ${size}px system-ui, sans-serif`;
    ls.forEach((l, i) => g.fillText(l, w / 2, h * (i + 0.5) / ls.length, w - 20));
    tex.needsUpdate = true;
  };
  tex.userData.draw(lines);
  return tex;
}

// يجمع كل الأجسام الثابتة حسب الخامة لتقليل أوامر الرسم.
class Batch {
  constructor() { this.parts = new Map(); }
  add(geo, material, x, y, z, ry = 0) {
    if (ry) geo.rotateY(ry);
    geo.translate(x, y, z);
    if (!this.parts.has(material)) this.parts.set(material, []);
    this.parts.get(material).push(geo);
  }
  box(material, w, h, d, x, y, z) { this.add(new THREE.BoxGeometry(w, h, d), material, x, y, z); }
  build(group) {
    for (const [m, geos] of this.parts) {
      group.add(new THREE.Mesh(mergeGeometries(geos), m));
      geos.forEach(g => g.dispose());
    }
  }
}

export function buildBuilding(scene) {
  const wall = mat(0xe8e4dc), trim = mat(0x2b3448), wood = mat(0x9a6b43), dark = mat(0x22252d),
    metal = mat(0x9aa4b2), leaf = mat(0x3f8f55), pot = mat(0xb5654a), white = mat(0xf4f4f0),
    fabric = mat(0x425a85), glow = mat(0x6fd3ff, { emissive: 0x2a7fa8 }),
    glass = mat(0x9fd8ee, { transparent: true, opacity: 0.2, depthWrite: false });
  const floorColors = [0xcdbfa8, 0x8fa3b8, 0xc4ad9a, 0x8c6f56];
  const floors = [], interact = [], doors = [], screens = {};
  const shell = new THREE.Group(); scene.add(shell);

  FLOORS.forEach((def, f) => {
    const group = new THREE.Group(), y = f * FH, colliders = [], b = new Batch();
    group.position.y = y; scene.add(group);
    const solid = (x0, x1, z0, z1) => colliders.push({ x0, x1, z0, z1 });
    const block = (m, w, h, d, x, z, by = 0) => { b.box(m, w, h, d, x, by + h / 2, z); solid(x - w / 2, x + w / 2, z - d / 2, z + d / 2); };
    const sign = (text, w, x, sy, z, ry = 0) => {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: textTexture([text]) }));
      s.position.set(x, sy, z); s.rotation.y = ry; group.add(s);
    };
    // جدار داخلي: قاعدة مصمتة وزجاج أعلاها حتى لا يحجب الكاميرا.
    const partition = (x0, x1, z0, z1) => {
      const w = Math.max(x1 - x0, 0.18), d = Math.max(z1 - z0, 0.18), x = (x0 + x1) / 2, z = (z0 + z1) / 2;
      b.box(wall, w, 0.9, d, x, 0.45, z); b.box(glass, w * 0.98, 1.6, d * 0.5, x, 1.7, z); b.box(trim, w, 0.08, d, x, 2.54, z);
      solid(x - w / 2, x + w / 2, z - d / 2, z + d / 2);
    };

    b.box(mat(floorColors[f]), HALF_W * 2, 0.3, HALF_D * 2, 0, -0.15, 0);
    b.box(mat(0x394866), HALF_W * 2 - 0.4, 0.02, CORR * 2 - 0.6, 0, 0.01, 0);
    // الجدران الخارجية
    for (const s of [-1, 1]) {
      b.box(wall, HALF_W * 2, 0.9, 0.3, 0, 0.45, s * HALF_D);
      b.box(glass, HALF_W * 2, 2.2, 0.06, 0, 2, s * HALF_D);
      b.box(wall, 0.3, 0.9, HALF_D * 2, s * HALF_W, 0.45, 0);
      b.box(glass, 0.06, 2.2, HALF_D * 2, s * HALF_W, 2, 0);
      for (let x = -HALF_W; x <= HALF_W; x += 5) b.box(trim, 0.22, 3.2, 0.34, x, 1.6, s * HALF_D);
      solid(-HALF_W - 1, HALF_W + 1, s * HALF_D - 0.3, s * HALF_D + 0.3);
      solid(s * HALF_W - 0.3, s * HALF_W + 0.3, -HALF_D, HALF_D);
    }
    // المصعد
    b.box(metal, 0.25, 3.2, CORR * 2, -HALF_W + 0.4, 1.6, 0);
    for (const s of [-1, 1]) { block(metal, 3, 3, 0.2, -18.2, s * 1.7); b.box(metal, 0.1, 2.8, 0.8, -16.7, 1.4, s * 1.3); }
    b.box(metal, 2.4, 0.04, 2.6, -18.2, 0.03, 0);
    sign('المصعد', 2.4, -16.6, 3.3, 0, Math.PI / 2);
    interact.push({ type: 'lift', floor: f, x: -17.6, z: 0, r: 2.2, label: 'استخدام المصعد' });
    sign(def.name, 5, HALF_W - 0.4, 2.4, 0, -Math.PI / 2);

    for (const r of def.rooms) {
      const s = r.side, dx = doorX(r), near = s * CORR, far = s * HALF_D, cz = s * (CORR + HALF_D) / 2;
      partition(r.x0, dx - DOOR / 2, near - 0.09, near + 0.09);
      partition(dx + DOOR / 2, r.x1, near - 0.09, near + 0.09);
      for (const x of [r.x0, r.x1]) if (Math.abs(x) < HALF_W) partition(x - 0.09, x + 0.09, Math.min(near, far), Math.max(near, far));
      for (const e of [-1, 1]) b.box(trim, 0.14, 2.9, 0.26, dx + e * (DOOR / 2 + 0.07), 1.45, near);
      sign(r.label, 2.6, dx, 3.15, near - s * 0.02, s > 0 ? Math.PI : 0);
      const leafs = [-1, 1].map(e => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(DOOR / 2, 2.5, 0.07), glass);
        m.position.set(dx + e * DOOR / 4, 1.25, near); m.userData = { home: m.position.x, dir: e }; group.add(m); return m;
      });
      doors.push({ floor: f, x: dx, z: near, leafs, open: 0 });

      const chair = (x, z, ry) => {
        const seatG = new THREE.BoxGeometry(0.62, 0.1, 0.62), back = new THREE.BoxGeometry(0.62, 0.75, 0.1);
        back.translate(0, 0.4, -0.3);
        for (const g of [seatG, back]) { g.rotateY(ry); b.add(g, fabric, x, 0.52, z); }
        b.box(metal, 0.1, 0.5, 0.1, x, 0.25, z);
      };
      const plant = (x, z) => { block(pot, 0.6, 0.55, 0.6, x, z); b.add(new THREE.IcosahedronGeometry(0.55, 0), leaf, x, 1.05, z); };
      // مكتب عمل: الجالس عند (x,z) وينظر نحو face (±1 على محور z).
      const workDesk = (x, z, face, screenId) => {
        const tz = z + face * 0.85;
        block(wood, 2, 0.09, 0.9, x, tz, 0.74);
        for (const e of [-0.92, 0.92]) b.box(dark, 0.08, 0.74, 0.8, x + e, 0.37, tz);
        b.box(dark, 0.08, 0.3, 0.08, x, 0.98, tz + face * 0.2);
        b.box(dark, 1, 0.58, 0.06, x, 1.34, tz + face * 0.2);
        b.box(white, 0.6, 0.03, 0.22, x, 0.85, tz - face * 0.15);
        const tex = screenId ? textTexture([''], { w: 256, h: 144, bg: '#08131f', size: 30 }) : null;
        const front = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.5), tex ? new THREE.MeshBasicMaterial({ map: tex }) : glow);
        front.position.set(x, 1.34, tz + face * 0.165); front.rotation.y = face > 0 ? Math.PI : 0; group.add(front);
        if (tex) screens[screenId] = tex;
        chair(x, z, face > 0 ? 0 : Math.PI);
      };

      if (r.type === 'office') {
        const d = desk(r.owner);
        workDesk(d.x, d.z, -s, r.owner);
        block(wood, 0.6, 2.2, 3, r.x0 + 0.55, cz + s * 1.5);
        for (let i = 0; i < 9; i++) b.box(mat([0x6d8cc0, 0xc8553d, 0xe0b84f][i % 3]), 0.1, 0.45, 0.22, r.x0 + 0.9, 1.5 - 0.6 * (i % 2), cz + s * 1.5 - 1.2 + i * 0.3);
        plant(r.x1 - 0.9, s * 10.9);
        interact.push({ type: 'computer', agent: r.owner, floor: f, x: d.x, z: d.z - s * 2.1, r: 1.7, label: 'كمبيوتر ' + r.label });
      } else if (r.type === 'open') {
        for (let x = r.x0 + 3; x <= r.x1 - 2.5; x += 4.2) for (const z of [5.4, 8.8]) workDesk(x, s * z, -s);
        plant(r.x1 - 0.8, s * 11);
      } else if (r.type === 'boss') {
        block(dark, 4, 0.95, 1.5, dx, -8);
        b.box(wood, 4.3, 0.1, 1.7, dx, 1, -8);
        b.box(glow, 1, 0.6, 0.06, dx + 0.8, 1.4, -8);
        chair(dx, -9.4, 0);
        for (const e of [-6, 6]) plant(dx + e, -11);
        sign('FLOW COMPANY', 6, dx, 2.2, -11.7);
        interact.push({ type: 'boss', floor: f, x: dx, z: -6.3, r: 2, label: 'لوحة المدير التنفيذي' });
      } else if (r.type === 'meeting') {
        block(wood, 8, 0.1, 2, 1, 7, 0.76); b.box(dark, 6, 0.76, 0.5, 1, 0.38, 7);
        for (let i = 0; i < 4; i++) { const p = seat(i); chair(p.x, p.z, p.face); }
        block(dark, 0.2, 1.9, 4, r.x1 - 0.6, 7, 0.5);
        const tex = textTexture(['قاعة الاجتماعات'], { w: 512, h: 256, size: 44 });
        const tv = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.7), new THREE.MeshBasicMaterial({ map: tex }));
        tv.position.set(r.x1 - 0.72, 1.45, 7); tv.rotation.y = -Math.PI / 2; group.add(tv); screens.meeting = tex;
        plant(r.x0 + 0.9, 11);
        interact.push({ type: 'meeting', floor: f, x: -5, z: 7, r: 2.2, label: 'عقد اجتماع' });
      } else if (r.type === 'lobby') {
        block(white, 5, 1.1, 1.1, -4, -8); b.box(wood, 5.3, 0.1, 1.3, -4, 1.15, -8);
        sign('FLOW COMPANY', 8, -4, 2.3, -11.7);
        for (const x of [-12, 4]) { plant(x, -10.5); plant(x, -3.6); }
      } else if (r.type === 'lounge') {
        for (const x of [-9, 1]) {
          block(fabric, 4, 0.55, 1.2, x, 10); b.box(fabric, 4, 0.7, 0.3, x, 0.9, 10.6);
          block(wood, 1.8, 0.45, 1, x, 7.6); plant(x + 3, 10.6);
        }
      } else if (r.type === 'cafe') {
        block(dark, 6, 1.1, 0.9, 14, 11); b.box(white, 6.2, 0.1, 1.1, 14, 1.15, 11);
        for (const x of [10, 14, 17.5]) { block(white, 1.3, 0.08, 1.3, x, 6.5, 0.76); b.box(metal, 0.12, 0.76, 0.12, x, 0.38, 6.5); chair(x, 5.4, 0); chair(x, 7.6, Math.PI); }
      } else if (r.type === 'servers') {
        for (let x = r.x0 + 2; x < r.x1 - 1; x += 2.4) {
          block(dark, 1.3, 2.3, 1, x, 9.5);
          for (let i = 0; i < 6; i++) b.box(i % 3 ? glow : mat(0x66e08a, { emissive: 0x1f7a3d }), 0.9, 0.05, 0.02, x, 0.5 + i * 0.3, 8.98);
        }
      }
    }
    b.build(group);
    floors.push({ group, colliders });
  });

  // غلاف خارجي يظهر في وضع "المبنى من الخارج" فقط.
  const top = FLOORS.length * FH;
  const sb = new Batch();
  sb.box(mat(0x2b3448), HALF_W * 2 + 0.8, 0.5, HALF_D * 2 + 0.8, 0, top, 0);
  for (let f = 1; f < FLOORS.length; f++) for (const s of [-1, 1]) sb.box(mat(0x2b3448), HALF_W * 2 + 0.6, 0.45, 0.4, 0, f * FH - 0.2, s * (HALF_D + 0.15));
  for (let x = -HALF_W; x <= HALF_W; x += 10) for (const s of [-1, 1]) sb.box(mat(0xe8e4dc), 0.5, top, 0.5, x, top / 2, s * (HALF_D + 0.25));
  sb.build(shell);
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), new THREE.MeshBasicMaterial({ map: textTexture(['FLOW COMPANY'], { size: 68 }), side: THREE.DoubleSide }));
  logo.position.set(0, top + 2.3, HALF_D); shell.add(logo);
  shell.visible = false;

  // الأرض المحيطة
  const g = new Batch();
  g.box(mat(0x6f8f62), 160, 0.2, 140, 0, -0.5, 0);
  g.box(mat(0x3a3f4a), 160, 0.05, 9, 0, -0.37, 22);
  for (let i = 0; i < 22; i++) {
    const x = -55 + i * 5.2, z = i % 2 ? 30 : -22;
    g.box(mat(0x7a5236), 0.4, 1.6, 0.4, x, 0.4, z);
    g.add(new THREE.ConeGeometry(1.4, 2.8, 7), mat(0x3f8f55), x, 2.4, z);
  }
  g.build(scene);
  return { floors, shell, interact, doors, screens };
}
