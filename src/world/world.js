// طبقة العرض: تقرأ الحالة من Company/AgentSystem ولا تقرر شيئاً بنفسها.
import * as THREE from 'three';
import { buildBuilding } from './building.js';
import { makePerson, Npc } from './characters.js';
import { createControls } from './controls.js';
import { FH, FLOORS, desk, seat, visitSpot } from './layout.js';
import { PERSONAS, IDS } from '../game/personas.js';

const COLORS = { idle: '#cfd8e3', working: '#7dffa8', queued: '#ffd166', meeting: '#8ecbff', approval: '#ff9f6e' };

export function createWorld({ canvas, joy, knob, company, onPrompt, onInteract, onFloor }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: devicePixelRatio < 2, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9cc7e8);
  scene.fog = new THREE.Fog(0x9cc7e8, 70, 160);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 300);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x6b6257, 2));
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.4); sun.position.set(20, 40, 25); scene.add(sun);

  const building = buildBuilding(scene);
  const npcs = IDS.map(id => new Npc(scene, id, PERSONAS[id], desk(id)));
  const player = makePerson(0x111827);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.65, 24), new THREE.MeshBasicMaterial({ color: 0xffd166 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; player.root.add(ring);
  scene.add(player.root);
  const me = { floor: 0, x: -4, z: 0.5 };
  const controls = createControls(canvas, joy, knob);
  // الشاشة العمودية تحتاج كاميرا أبعد وأعلى.
  if (innerHeight > innerWidth) { controls.dist = 14; controls.pitch = 1.0; }
  let overview = false, near = null, visit = {}, paused = false;

  const resize = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize();

  function refresh() {
    const meet = company.activeMeeting();
    IDS.forEach((id, i) => {
      const s = company.status(id), npc = npcs[i];
      npc.person.setTag(s.label, COLORS[s.code]);
      npc.working = s.working;
      // الوجهة تتبع الحالة الحقيقية: اجتماع، تنفيذ، تسليم تقرير، أو مكتبه.
      if (meet?.ids.includes(id)) npc.goTo(seat(i));
      else if (s.working || s.queued) { delete visit[id]; npc.goTo(desk(id)); }
      else if (s.code === 'approval' || visit[id] > performance.now()) npc.goTo(visitSpot(i));
      else npc.goTo(desk(id));
      building.screens[id]?.userData.draw([PERSONAS[id].title.split('(')[0], s.label, s.task ? s.task.description.slice(0, 24) : ''], COLORS[s.code]);
    });
    building.screens.meeting?.userData.draw(meet ? ['اجتماع جارٍ', meet.topic.slice(0, 30), `${Object.keys(meet.notes).length}/${meet.ids.length} مساهمات`] : ['قاعة الاجتماعات', 'متاحة']);
  }

  const collide = (x, z) => building.floors[me.floor].colliders.some(c => x + 0.35 > c.x0 && x - 0.35 < c.x1 && z + 0.35 > c.z0 && z - 0.35 < c.z1);

  function setFloor(f) {
    me.floor = f; me.x = -13; me.z = 0; controls.yaw = 0;
    onFloor(f, FLOORS[f].name);
  }

  function findNear() {
    let best = null, bd = Infinity;
    npcs.forEach(n => {
      if (n.floor !== me.floor) return;
      const d = Math.hypot(n.pos.x - me.x, n.pos.z - me.z);
      if (d < 2.4 && d < bd) { bd = d; best = { type: 'agent', agent: n.id, label: 'تحدث مع ' + PERSONAS[n.id].name }; }
    });
    if (best) return best;
    for (const it of building.interact) {
      if (it.floor !== me.floor) continue;
      const d = Math.hypot(it.x - me.x, it.z - me.z);
      if (d < it.r && d < bd) { bd = d; best = it; }
    }
    return best;
  }

  const act = () => { if (near && !paused && !overview) onInteract(near); };
  controls.onAct = act;
  const camTarget = new THREE.Vector3(), clock = new THREE.Clock();
  let t = 0, moving = false;

  function frame() {
    const dt = Math.min(clock.getDelta(), 0.1); t += dt;
    const inp = controls.read();
    const x = paused || overview ? 0 : inp.x, y = paused || overview ? 0 : inp.y;
    moving = Math.hypot(x, y) > 0.08;
    if (moving) {
      const s = Math.sin(controls.yaw), c = Math.cos(controls.yaw), speed = 6 * dt;
      const mx = (x * c + y * s) * speed, mz = (-x * s + y * c) * speed;
      if (!collide(me.x + mx, me.z)) me.x += mx;
      if (!collide(me.x, me.z + mz)) me.z += mz;
      player.root.rotation.y = Math.atan2(mx, mz);
    }
    player.root.position.set(me.x, me.floor * FH, me.z);
    player.pose(dt, moving ? 'walk' : 'stand', t);

    for (const n of npcs) {
      n.update(dt, t, n.working);
      n.person.root.visible = overview || n.floor === me.floor;
    }
    for (const d of building.doors) {
      const someone = (d.floor === me.floor && Math.hypot(me.x - d.x, me.z - d.z) < 2.2) ||
        npcs.some(n => n.floor === d.floor && Math.hypot(n.pos.x - d.x, n.pos.z - d.z) < 2.2);
      d.open += ((someone ? 1 : 0) - d.open) * Math.min(1, dt * 8);
      for (const l of d.leafs) l.position.x = l.userData.home + l.userData.dir * d.open * 1.1;
    }
    building.floors.forEach((f, i) => f.group.visible = overview || i === me.floor);
    building.shell.visible = overview;
    player.root.visible = !overview;

    if (overview) {
      const a = controls.yaw, far = Math.max(52, 52 / camera.aspect);
      camera.position.set(Math.sin(a) * far, 24 + far * 0.2, Math.cos(a) * far);
      camera.lookAt(0, 7, 0);
    } else {
      camTarget.set(me.x, me.floor * FH + 1.3, me.z);
      const h = Math.cos(controls.pitch) * controls.dist;
      camera.position.set(me.x + Math.sin(controls.yaw) * h, camTarget.y + Math.sin(controls.pitch) * controls.dist, me.z + Math.cos(controls.yaw) * h);
      camera.lookAt(camTarget);
    }
    const n = paused || overview ? null : findNear();
    if (n?.label !== near?.label) onPrompt(n?.label || null);
    near = n;
    renderer.render(scene, camera);
  }

  refresh(); onFloor(0, FLOORS[0].name);
  renderer.setAnimationLoop(frame);
  const timer = setInterval(refresh, 700);
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());

  return {
    refresh, setFloor, act,
    get floor() { return me.floor; },
    set paused(v) { paused = v; },
    toggleOverview() { overview = !overview; return overview; },
    reportDone(id) { visit[id] = performance.now() + 14000; refresh(); },
    debug: { me, npcs, renderer, controls },
    dispose() { clearInterval(timer); renderer.setAnimationLoop(null); }
  };
}
