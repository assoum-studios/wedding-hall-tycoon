// The 3D world controller: hall + neighborhood, camera, people, day life, the live wedding night and build mode.
import * as THREE from 'three';
import type { Game } from '../core/game';
import type { Look, Plan } from '../core/types';
import { Stage, QUALITY } from './scene';
import { CameraRig } from './camera';
import { HallView, OFFICE_POS, STREET_Z, PLOT_SLOTS, cellToWorld } from './hallScene';
import { NavGrid } from './nav';
import { Person, separate } from '../characters/crowd';
import type { Anim } from '../characters/animator';
import { hallDims, footprint, canPlace, ensureLayout } from './layout';
import { ITEM_BY_ID, CFG, CONTENT } from '../core/data';
import { staffIn, managerOf, staffNeeds } from '../staff/staff';
import { randomLook } from '../characters/looks';
import { VICTOR } from '../characters/cast';
import { ownerLook } from '../progress/wardrobe';
import { Weather, weatherFor } from './weather';
import { Rng, vrand } from '../core/rng';
import type { NightSim, ActiveProblem } from '../weddings/night';
import * as Props from './props';
import { MAT } from './textures';

const DANCES: Anim[] = ['dance1', 'dance2', 'dance3', 'dance4', 'dance5'];
export interface Pick { kind: string; uid?: number; id?: string; person?: Person; }

export class World {
  stage: Stage; rig: CameraRig; view: HallView; nav!: NavGrid; people: Person[] = []; owner: Person | null = null;
  mode: 'title' | 'custom' | 'day' | 'night' | 'build' | 'meeting' | 'story' = 'title';
  onPick: (p: Pick, x: number, y: number) => void = () => {};
  night: NightDirector | null = null; build: BuildMode | null = null; extra = new THREE.Group(); autoCam = true;
  private rng = new Rng(Math.floor(Math.random() * 1e9));
  weather: Weather | null = null; private dayClock = 0; private marker: THREE.Mesh | null = null;
  /** Called when the owner reaches a spot the player tapped (night: fixes problems there). */
  onOwnerAt: ((pos: THREE.Vector3) => void) | null = null;
  constructor(public g: Game, canvas: HTMLCanvasElement) {
    this.stage = new Stage(canvas); this.stage.setQuality(g.s.settings.quality, g.s.settings);
    this.rig = new CameraRig(this.stage.camera, canvas);
    this.view = new HallView(g, this.stage.scene); this.stage.scene.add(this.extra);
    this.rig.onTap = (x, y) => this.tap(x, y);
    this.rig.onUserMove = () => { this.autoCam = false; this.lastUserMove = performance.now(); };
    this.stage.updaters.add((dt, t) => this.update(dt, t));
  }
  get hallIdx() { return this.g.s.activeHall; }
  loadHall() {
    const h = this.g.hall; ensureLayout(h); this.view.build(this.hallIdx); this.nav = new NavGrid(h);
    this.clearPeople(); this.stage.focusShadow(new THREE.Vector3(0, 0, 0), Math.max(40, hallDims(h.size).w));
  }
  rebuildInterior() { this.view.buildInterior(this.g.hall); this.nav = new NavGrid(this.g.hall); }
  clearPeople() { for (const p of this.people) p.dispose(); this.people = []; this.owner = null; this.extra.clear(); }
  addPerson(look: Look, pos: THREE.Vector3, face = 0, role = 'guest') {
    const far = this.people.length > 60; const p = new Person(look, far ? 0.7 : 1); p.role = role; p.place(pos, face); this.stage.scene.add(p.obj); this.people.push(p); return p;
  }
  removePerson(p: Person) { p.dispose(); this.people = this.people.filter((x) => x !== p); }

  // ---------------- Day life: staff working, owner greeting ----------------
  setupDay() {
    this.mode = 'day'; this.stage.setShift(0); this.clearPeople(); this.view.applyPlan(null); this.view.setMood(0, 0); this.stage.setDayTime(0.15); this.view.doorTarget = 0;
    const h = this.g.hall; const { d, w } = hallDims(h.size); const nav = this.nav;
    this.owner = this.addPerson(ownerLook(this.g), new THREE.Vector3(1.5, 0, d / 2 - 2), Math.PI, 'owner'); this.owner.anim = 'pose';
    const staff = staffIn(this.g, this.hallIdx).slice(0, Math.min(24, QUALITY[this.stage.quality].guests / 3));
    staff.forEach((e, i) => {
      const spot = this.randomFree(); const p = this.addPerson(e.look, spot, this.rng.range(0, 6), e.role); p.data.emp = e.id;
      this.dayChore(p, i);
    });
    // a few visitors walking on the plaza
    // Victor Crane drops by in person during the rivalry chapters to look at his competition.
    if ([3, 5, 10].includes(this.g.s.chapter) || (this.g.s.chapter > 3 && this.g.s.day % 6 === 3)) {
      const v = this.addPerson(VICTOR, new THREE.Vector3(-6, 0, STREET_Z - 6), Math.PI, 'victor'); const { d: hd } = hallDims(this.g.hall.size);
      v.walkPath([new THREE.Vector3(-3, 0, hd / 2 + 7)], 'crossed', Math.PI, () => { v.setEmote('angry', 3); setTimeout(() => { if (this.people.includes(v)) v.walkPath([new THREE.Vector3(-40, 0, STREET_Z - 6.5)], 'idle', null, () => { if (this.people.includes(v)) v.obj.visible = false; }); }, 6000); });
    }
    this.dayClock = 0; this.setWeather(this.g.s.settings.particles === false ? null : weatherFor(h.id, this.g.s.day, this.hallIdx));
    const peds = this.stage.quality === 'smooth' ? 6 : 12; for (let i = 0; i < peds; i++) { const p = this.addPerson(randomLook(this.rng), new THREE.Vector3(-60 + i * 11, 0, STREET_Z - 6.5), 0, 'visitor'); p.data.side = i % 2; this.wander(p); }
    void w;
  }
  private dayChore(p: Person, i: number) {
    const role = p.role; const nav = this.nav; const go = () => this.dayChore(p, i + 1);
    const at = (k: string) => this.nav.spots[k]?.[0];
    switch (role) {
      case 'cleaner': p.setProp('mop'); p.walkTo(nav, this.randomFree(), 'clean', null, () => setTimeout(go, 4000 + vrand() * 3000)); break;
      case 'cook': { const k = cellToWorld(this.g.hall, 2, 0); p.place(new THREE.Vector3(k.x + 1 + (i % 3), 0, k.z - 6.5), Math.PI); p.anim = 'cook'; break; }
      case 'waiter': p.setProp(i % 2 ? 'tray' : null); p.walkTo(nav, at('table') ? this.near(this.pickArr(this.nav.spots.table), 1.6) : this.randomFree(), 'idle', null, () => setTimeout(go, 2500 + vrand() * 3000)); break;
      case 'bartender': { const b = at('bar'); if (b) p.place(b.clone().add(new THREE.Vector3(0, 0, -1.6)), 0); p.anim = 'clean'; break; }
      case 'decorator': p.walkTo(nav, this.randomFree(), 'fix', null, () => setTimeout(go, 5000)); break;
      case 'sound_tech': { const dj = at('dj'); if (dj) p.walkTo(nav, dj, 'fix', Math.PI); break; }
      case 'security': { const { d } = hallDims(this.g.hall.size); p.place(new THREE.Vector3(i % 2 ? 2.4 : -2.4, 0, d / 2 - 1.2), Math.PI); p.anim = 'crossed'; break; }
      case 'host': p.walkTo(nav, this.randomFree(), 'tablet', null, () => setTimeout(go, 5000)); p.setProp('tablet'); break;
      case 'manager': p.setProp('tablet'); p.walkTo(nav, this.randomFree(), 'tablet', null, () => setTimeout(go, 6000)); break;
      case 'valet': p.place(new THREE.Vector3(4 + (i % 3) * 1.2, 0, STREET_Z - 6.5), Math.PI); p.anim = 'idle'; break;
      default: p.walkTo(nav, this.randomFree(), 'phone', null, () => setTimeout(go, 6000));
    }
  }
  private wander(p: Person) { const tgt = new THREE.Vector3(-60 + vrand() * 120, 0, (p.data.side ? STREET_Z + 7.5 : STREET_Z - 7) + vrand() * 1.2); p.walkTo(null, tgt, 'idle', null, () => setTimeout(() => { if (this.people.includes(p)) this.wander(p); }, 1500)); }
  randomFree() { for (let k = 0; k < 40; k++) { const x = Math.floor(vrand() * this.nav.w), z = Math.floor(vrand() * this.nav.d); if (this.nav.free(x, z)) return this.nav.center(x, z); } return new THREE.Vector3(0, 0, 0); }
  private pickArr<T>(a: T[]) { return a[Math.floor(vrand() * a.length)]; }
  private near(p: THREE.Vector3, r: number) { const a = vrand() * Math.PI * 2; return new THREE.Vector3(p.x + Math.cos(a) * r, 0, p.z + Math.sin(a) * r); }

  setWeather(kind: 'rain' | 'snow' | 'sand' | null) {
    if (this.weather?.kind === kind) return; this.weather?.dispose(); this.weather = null;
    if (kind) { this.weather = new Weather(kind, this.stage.quality === 'smooth' ? 0.5 : 1); this.stage.scene.add(this.weather.obj); }
  }
  /** The owner walks (or runs, if far) to a spot; a ring marks where. */
  walkOwner(pt: THREE.Vector3, then?: () => void) {
    const o = this.owner; if (!o) return;
    if (!this.marker) { this.marker = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.5, 28), new THREE.MeshBasicMaterial({ color: '#ffd24a', transparent: true, depthWrite: false })); this.marker.rotation.x = -Math.PI / 2; this.stage.scene.add(this.marker); }
    this.marker.position.set(pt.x, 0.05, pt.z); this.marker.visible = true; (this.marker.material as THREE.MeshBasicMaterial).opacity = 1;
    const far = o.pos.distanceTo(pt) > 7; o.setProp(null);
    o.walkTo(this.nav, pt, 'pose', null, () => { if (this.marker) this.marker.visible = false; o.setEmote('happy', 1.5); then?.(); this.onOwnerAt?.(pt.clone()); this.ownerArrived(pt); }, far);
  }
  private ownerArrived(pt: THREE.Vector3) {
    if (this.mode !== 'day') return;
    // A quick pep talk: staff close to the owner get a small morale boost (once per day each).
    let n = 0;
    for (const p of this.people) if (p.data.emp && !p.data.pepped && p.pos.distanceTo(pt) < 3.5) { const e = this.g.s.staff.find((x) => x.id === p.data.emp); if (e) { e.morale = Math.min(100, e.morale + 3); p.data.pepped = true; p.setEmote('heart', 2); n++; } }
    if (n) this.g.toast(n === 1 ? '💬 +3 ❤' : `💬 ×${n} +3 ❤`, 'good');
  }
  /** Black cinema bars for a few seconds during big moments. */
  cinema(secs = 5) { document.body.classList.add('cinema'); clearTimeout((this as any)._cin); (this as any)._cin = setTimeout(() => document.body.classList.remove('cinema'), secs * 1000); }

  // ---------------- Camera presets ----------------
  /** Management view: an angled 3/4 look into the hall (walls facing the camera fade away). */
  viewHall(snap = false) { this.presentation = false; const { d } = hallDims(this.g.hall.size); this.rig.flyTo(new THREE.Vector3(0, 0, d * 0.08), Math.max(28, d * 1.4), 0.82, 0.5); if (snap) this.rig.snap(); }
  /** Presentation view: lower and closer, slowly circling the hall to show it off. */
  presentation = false; private lastUserMove = 0;
  togglePresentation() {
    if (this.presentation) { this.viewHall(); return; }
    this.presentation = true; const { d } = hallDims(this.g.hall.size); this.rig.flyTo(new THREE.Vector3(0, 1.2, 0), Math.max(16, d * 0.85), 0.36, this.rig.yaw);
  }
  viewNeighborhood() { this.rig.flyTo(new THREE.Vector3(0, 0, 0), 190, 1.05, 0.3); }
  viewEntrance(snap = false) { const { d } = hallDims(this.g.hall.size); this.rig.flyTo(new THREE.Vector3(0, 2, d / 2 + 14), 16, 0.18, 0); if (snap) this.rig.snap(); }

  // ---------------- Picking ----------------
  private ray = new THREE.Raycaster();
  tap(x: number, y: number) {
    const r = this.stage.canvas.getBoundingClientRect(); const v = new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(v, this.stage.camera);
    if (this.build) { this.build.tap(this.ray); return; }
    // people first
    let best: Person | null = null; let bestD = Infinity;
    for (const p of this.people) { const c = p.pos.clone().setY(1); const d = this.ray.ray.distanceToPoint(c); if (d < 0.6 && d < bestD) { bestD = d; best = p; } }
    if (best && this.rig.dist < 70) { this.rig.flyTo(best.pos.clone(), Math.min(this.rig.dist, 14)); this.onPick({ kind: 'person', person: best }, x, y); return; }
    const hits = this.ray.intersectObjects(this.view.pickables, false).filter((h) => h.object.visible !== false || true);
    // Inside the hall, tapping the floor sends the owner walking there.
    if (this.owner && (this.mode === 'night' || (this.mode === 'day' && this.rig.interior)) && (this.mode === 'night' || !hits.some((h) => (h.object as any).pick?.kind === 'item'))) {
      const pt = new THREE.Vector3();
      if (this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), pt)) { const c = this.nav.cellOf(pt); if (c.x >= 0 && c.z >= 0 && c.x < this.nav.w && c.z < this.nav.d && this.nav.free(c.x, c.z)) { this.walkOwner(pt); return; } }
    }
    const interiorFirst = this.rig.interior ? hits.find((h) => (h.object as any).pick?.kind === 'item') : null;
    const hit = interiorFirst ?? hits.find((h) => (h.object as any).pick?.kind !== 'item' || this.rig.interior);
    if (!hit) return;
    const pk = (hit.object as any).pick as Pick; const wp = new THREE.Vector3(); hit.object.getWorldPosition(wp);
    if (pk.kind === 'plot' || pk.kind === 'office') this.rig.flyTo(wp.setY(0), 40);
    else if (pk.kind === 'hall' && !this.rig.interior) this.viewHall();
    else if (pk.kind === 'item') this.rig.flyTo(wp.setY(0), Math.min(this.rig.dist, 22));
    this.onPick(pk, x, y);
  }
  screenPos(p: THREE.Vector3) { const v = p.clone().project(this.stage.camera); const r = this.stage.canvas.getBoundingClientRect(); return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height, visible: v.z < 1 && v.z > -1 }; }

  update(dt: number, t: number) {
    this.rig.update(dt);
    const interior = this.mode === 'night' || this.mode === 'build' || this.rig.interior;
    this.view.update(dt, t, this.stage.camera, interior && this.mode !== 'title' && this.mode !== 'custom' && this.mode !== 'story');
    this.night?.update(dt, t);
    const cam = this.stage.camera.position; const lodBase = this.stage.quality === 'smooth' ? 2 : 1;
    for (const p of this.people) { const d = p.pos.distanceTo(cam); p.update(dt, t, d > 45 ? 3 * lodBase : d > 25 ? 2 * lodBase : lodBase); }
    if (this.mode === 'night' || this.mode === 'day') separate(this.people, this.nav, dt);
    // Day view: a slow day -> evening -> day loop (5 minutes) with lights coming on at dusk.
    if (this.mode === 'day') {
      this.dayClock += dt; const k = (this.dayClock % 300) / 300; const wet = this.weather && this.weather.kind !== 'sand' ? 0.1 : 0;
      const dT = 0.08 + wet + 0.5 * (0.5 - 0.5 * Math.cos(k * Math.PI * 2));
      if (Math.abs(dT - this.stage.dayT) > 0.003) { this.stage.setDayTime(dT); this.view.setMood(Math.max(0, (dT - 0.38) / 0.62), 0); }
    }
    if (this.presentation && this.mode === 'day' && performance.now() - this.lastUserMove > 6000) this.rig.goal.yaw += dt * 0.06;
    if (this.weather) { this.weather.obj.visible = this.mode === 'day' && !this.rig.interior; /* the hall is a roofless cut-away: no rain on the dance floor */ if (this.weather.obj.visible) this.weather.update(dt, t, this.rig.target); }
    if (this.marker?.visible) { const m = this.marker.material as THREE.MeshBasicMaterial; m.opacity = 0.6 + Math.sin(t * 6) * 0.4; }
  }

  // ---------------- Owner customization stage (matches the reference image) ----------------
  setupCustomization(male: Look, female: Look) {
    this.mode = 'custom'; this.clearPeople(); this.stage.setShift(window.innerHeight > window.innerWidth ? 0.15 : 0); this.stage.setDayTime(0.12); this.view.setMood(0, 0);
    const { d } = hallDims(this.g.hall.size); const z = d / 2 + 9;
    const m = this.addPerson(male, new THREE.Vector3(-0.75, 0, z), 0.15, 'owner'); m.anim = 'crossed';
    const f = this.addPerson(female, new THREE.Vector3(0.75, 0, z), -0.15, 'owner'); f.anim = 'pose';
    const portrait = window.innerHeight > window.innerWidth;
    this.rig.flyTo(new THREE.Vector3(portrait ? 0 : 1.7, 0.95, z), portrait ? 6.2 : 5.2, 0.1, 0); this.rig.snap(); this.rig.locked = true;
    return { m, f };
  }
  /** Small turnaround renders (front/side/back) and face portraits for the customization screen. */
  renderThumb(look: Look, opts: { yaw?: number; face?: boolean; size?: number; anim?: Anim }): string {
    const size = opts.size ?? 128; const r = this.stage.renderer; const sc = new THREE.Scene(); sc.background = null;
    sc.add(new THREE.HemisphereLight('#ffffff', '#c8b8a0', 1.6)); const dl = new THREE.DirectionalLight('#ffffff', 2.2); dl.position.set(2, 3, 4); sc.add(dl);
    const p = new Person(look); p.place(new THREE.Vector3(), opts.yaw ?? 0); p.anim = opts.anim ?? 'idle'; p.update(0, 0.8); sc.add(p.obj);
    const H = p.c.dims.H; const cam = new THREE.PerspectiveCamera(opts.face ? 22 : 24, 1, 0.1, 50);
    if (opts.face) { cam.position.set(0, p.c.dims.headY, 1.6); cam.lookAt(0, p.c.dims.headY - 0.02, 0); } else { cam.position.set(0, H * 0.55, H * 2.35); cam.lookAt(0, H * 0.5, 0); }
    const rt = new THREE.WebGLRenderTarget(size, size, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace;
    const prevTarget = r.getRenderTarget(); const prevClear = r.getClearAlpha(); r.setClearColor(0x000000, 0); r.setRenderTarget(rt); r.clear(); r.render(sc, cam);
    const buf = new Uint8Array(size * size * 4); r.readRenderTargetPixels(rt, 0, 0, size, size, buf); r.setRenderTarget(prevTarget); r.setClearAlpha(prevClear);
    const cv = document.createElement('canvas'); cv.width = cv.height = size; const ctx = cv.getContext('2d')!; const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) img.data.set(buf.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
    ctx.putImageData(img, 0, 0); rt.dispose(); p.dispose();
    return cv.toDataURL('image/png');
  }
  capturePhoto(): string {
    this.stage.frame(); const src = this.stage.renderer.domElement; const cv = document.createElement('canvas'); const W = 360; cv.width = W; cv.height = Math.round(W * (src.height / src.width));
    try { cv.getContext('2d')!.drawImage(src, 0, 0, cv.width, cv.height); return cv.toDataURL('image/jpeg', 0.72); } catch { return ''; }
  }

  // ---------------- Meeting scene at the reception desk ----------------
  setupMeeting(groom: Look, bride: Look) {
    this.mode = 'meeting'; this.clearPeople(); this.stage.setShift(window.innerHeight > window.innerWidth ? 0.24 : 0.12); this.stage.setDayTime(0.15);
    // A private office room away from the street, so nothing blocks the view.
    const base = new THREE.Vector3(0, 0, -250);
    const room = new THREE.Group(); room.position.copy(base);
    room.add(Props.mesh(new THREE.BoxGeometry(12, 0.1, 10), MAT.wood, 0, 0.05, 0));
    room.add(Props.mesh(new THREE.BoxGeometry(12, 5, 0.3), MAT.wallTint, 0, 2.5, -3.5));
    for (const sx of [-1, 1]) room.add(Props.mesh(new THREE.BoxGeometry(0.3, 5, 10), MAT.wallTint, sx * 6, 2.5, 0.5));
    room.add(Props.mesh(new THREE.BoxGeometry(12, 0.3, 0.35), MAT.gold, 0, 4.9, -3.3)); room.add(Props.mesh(new THREE.BoxGeometry(12, 0.15, 0.32), MAT.gold, 0, 1.0, -3.3));
    const win = Props.mesh(new THREE.BoxGeometry(2.4, 2.2, 0.05), new THREE.MeshStandardMaterial({ color: '#bfe3ff', emissive: '#9fd0ff', emissiveIntensity: 0.6 }), 3.2, 2.6, -3.32); room.add(win);
    room.add(Props.mesh(new THREE.TorusGeometry(1.2, 0.08, 6, 16, Math.PI), MAT.gold, 3.2, 3.7, -3.3));
    const shelf = new THREE.Group(); shelf.position.set(-3.6, 0, -3.1); shelf.add(Props.mesh(new THREE.BoxGeometry(2.2, 2.6, 0.5), MAT.wood, 0, 1.3, 0));
    for (let r = 0; r < 3; r++) for (let i = 0; i < 7; i++) shelf.add(Props.mesh(new THREE.BoxGeometry(0.18, 0.5, 0.35), [MAT.red, MAT.leafDark, MAT.goldSoft, MAT.dark][(i + r) % 4], -0.85 + i * 0.27, 0.55 + r * 0.8, 0.1));
    room.add(shelf);
    const frame = Props.mesh(new THREE.BoxGeometry(1.1, 1.3, 0.06), MAT.gold, -0.2, 3.2, -3.3); room.add(frame);
    room.add(Props.mesh(new THREE.BoxGeometry(0.9, 1.1, 0.02), MAT.roseRed, -0.2, 3.2, -3.26));
    for (const x of [-5, 5]) { const pl = Props.plant(); pl.scale.setScalar(1.4); pl.position.set(x, 0, -2.6); room.add(pl); }
    const rug = Props.mesh(new THREE.BoxGeometry(5, 0.02, 3.6), MAT.carpet, 0, 0.11, 0.2); room.add(rug);
    const lamp = new THREE.PointLight('#ffe2b0', 12, 14, 1.5); lamp.position.set(0, 3.8, 0.5); room.add(lamp);
    this.extra.add(room);
    const desk = new THREE.Group(); desk.position.copy(base);
    desk.add(Props.mesh(new THREE.BoxGeometry(2.6, 0.9, 1.0), MAT.wood, 0, 0.45, 0)); desk.add(Props.mesh(new THREE.BoxGeometry(2.8, 0.06, 1.2), MAT.marble, 0, 0.93, 0)); desk.add(Props.mesh(new THREE.BoxGeometry(2.62, 0.08, 1.02), MAT.gold, 0, 0.1, 0));
    const vase = Props.plant(); vase.scale.setScalar(0.5); vase.position.set(-1.0, 0.95, 0); desk.add(vase);
    const rose = Props.roseBush(); rose.scale.setScalar(0.35); rose.position.set(1.0, 0.95, 0); desk.add(rose);
    const lap = Props.mesh(new THREE.BoxGeometry(0.35, 0.02, 0.25), MAT.dark, 0, 0.97, -0.25); desk.add(lap);
    for (const x of [-0.55, 0.55]) { const c = Props.chair(false); c.position.set(x, 0, 1.15); c.rotation.y = Math.PI; desk.add(c); }
    const oc = Props.chair(false); oc.position.set(0, 0, -1.0); desk.add(oc);
    const bg = Props.mesh(new THREE.BoxGeometry(6, 3.5, 0.2), MAT.creamLight, 0, 1.75, -2.2); desk.add(bg);
    desk.add(Props.mesh(new THREE.TorusGeometry(0.32, 0.06, 8, 20), MAT.gold, -0.22, 2.5, -2.05)); desk.add(Props.mesh(new THREE.TorusGeometry(0.32, 0.06, 8, 20), MAT.gold, 0.22, 2.5, -2.05));
    this.extra.add(desk);
    const o = this.addPerson(ownerLook(this.g), base.clone().add(new THREE.Vector3(0, 0, -1.0)), 0, 'owner'); o.anim = 'sitTalk';
    const gp = this.addPerson(groom, base.clone().add(new THREE.Vector3(-0.55, 0, 1.15)), Math.PI, 'guest'); gp.anim = 'sitTalk';
    const bp = this.addPerson(bride, base.clone().add(new THREE.Vector3(0.55, 0, 1.15)), Math.PI, 'guest'); bp.anim = 'sit';
    // Three-quarter side view: the couple and the owner face each other across the desk, both seen in profile.
    const portrait = window.innerHeight > window.innerWidth;
    this.rig.flyTo(base.clone().add(new THREE.Vector3(0.0, 0.9, 0.1)), portrait ? 6.4 : 5.0, 0.3, 1.2, true); this.rig.snap(); this.rig.locked = true;
    return { groom: gp, bride: bp, owner: o };
  }
  endMeeting() { this.extra.clear(); this.rig.locked = false; this.setupDay(); this.viewHall(true); }

  startNight(sim: NightSim) { this.stage.setShift(0); this.clearPeople(); this.mode = 'night'; this.night = new NightDirector(this, sim); }
  endNight() { this.night?.dispose(); this.night = null; this.setupDay(); }
  startBuild() { this.mode = 'build'; this.clearPeople(); this.build = new BuildMode(this); this.rig.topDown = true; const { w, d } = hallDims(this.g.hall.size);
    // Fit the whole floor on screen (portrait phones are narrow), leaving room for the item bar at the bottom.
    const cam = this.stage.camera; const vh = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2); const hh = vh * cam.aspect;
    const dist = Math.max((w / 2 + 1) / hh, (d / 2 + 1) / (vh * 0.72)); this.stage.setShift(0.14);
    this.rig.flyTo(new THREE.Vector3(0, 0, 0), dist, 1.5, 0); }
  endBuild() { this.stage.setShift(0); this.build?.dispose(); this.build = null; this.rig.topDown = false; this.rebuildInterior(); this.setupDay(); this.viewHall(); }
}

// ======================================================================================
// The live wedding night: guests arrive, grand entrance, dinner, dancing, farewell.
// ======================================================================================
export class NightDirector {
  guests: Person[] = []; staff: Person[] = []; bride!: Person; groom!: Person; manager: Person | null = null;
  phase = ''; t = 0; problemsShown = new Map<number, THREE.Vector3>(); photoTaken = false; seatsFor = new Map<Person, { pos: THREE.Vector3; face: number }>();
  dayT = 0.15; private rng = new Rng(7);
  constructor(public w: World, public sim: NightSim) {
    const g = w.g; const h = g.hall; const b = sim.b; const r = b.req; const nav = w.nav; const { d } = hallDims(h.size);
    w.view.applyPlan(b.plan); w.view.doorTarget = 1; w.stage.setDayTime(0.2);
    // The couple, dressed for the wedding theme.
    const groomLook: Look = { ...r.look.g, dress: 'groom', acc: [] }; const brideLook: Look = { ...r.look.b, dress: 'bride', hair: 0, acc: ['earrings', 'necklace'] };
    this.groom = w.addPerson(groomLook, new THREE.Vector3(-0.6, 0, STREET_Z - 8), Math.PI, 'groom'); this.bride = w.addPerson(brideLook, new THREE.Vector3(0.6, 0, STREET_Z - 8), Math.PI, 'bride');
    this.bride.setProp('bouquet'); this.groom.anim = 'idle'; this.bride.anim = 'idle';
    // The couple arrives in a white limousine that pulls up at the curb (its own parking lane, clear of traffic).
    this.groom.obj.visible = false; this.bride.obj.visible = false;
    this.limo = Props.car('#f7f7f7', true); this.limo.rotation.y = Math.PI / 2; this.limo.position.set(-90, 0, STREET_Z - 3.6); w.stage.scene.add(this.limo);
    // Owner greets at the door.
    w.owner = w.addPerson(ownerLook(g), new THREE.Vector3(3, 0, d / 2 - 1.5), Math.PI, 'owner'); w.owner.anim = 'pose';
    // Staff
    const cap = QUALITY[w.stage.quality].guests;
    for (const e of staffIn(g, h === g.s.halls[b.hall] ? b.hall : g.s.activeHall).slice(0, Math.max(6, Math.round(cap / 4)))) {
      const p = w.addPerson(e.look, w.randomFree(), 0, e.role); p.data.emp = e.id; this.staff.push(p);
      if (e.role === 'manager' && managerOf(g, b.hall)?.id === e.id) { this.manager = p; p.setProp('tablet'); }
    }
    this.placeStaff();
    // Guests (a visible sample if the wedding is huge).
    const n = Math.min(r.guests, cap, nav.seats.length); const seats = w['rng'].shuffle([...nav.seats]);
    for (let i = 0; i < n; i++) {
      const look = randomLook(this.rng); const s = seats[i];
      const { d: hd } = hallDims(h.size); const start = new THREE.Vector3(-3 + vrand() * 6, 0, hd / 2 + 4 + vrand() * 5);
      const p = w.addPerson(look, start, Math.PI, 'guest'); p.anim = 'idle'; this.guests.push(p); this.seatsFor.set(p, { pos: s.pos, face: s.face }); p.data.delay = (i / n) * sim.phaseTimes[0].end * 0.45;
    }
  }
  private placeStaff() {
    const w = this.w; const nav = w.nav;
    for (const p of this.staff) {
      switch (p.role) {
        case 'cook': { const k = cellToWorld(w.g.hall, 2, 0); p.place(new THREE.Vector3(k.x + 1 + vrand() * 3, 0, k.z - 6.5), Math.PI); p.anim = 'cook'; break; }
        case 'bartender': { const b = nav.spots.bar?.[0]; if (b) p.place(b.clone().add(new THREE.Vector3(0, 0, -1.6)), 0); p.anim = 'idle'; break; }
        case 'security': { const { d } = hallDims(w.g.hall.size); p.place(new THREE.Vector3(vrand() < 0.5 ? 2.6 : -2.6, 0, d / 2 - 1), Math.PI); p.anim = 'crossed'; break; }
        case 'sound_tech': { const dj = nav.spots.dj?.[0]; if (dj) p.place(dj, Math.PI); p.anim = 'fix'; break; }
        case 'valet': p.place(new THREE.Vector3(5 + vrand() * 4, 0, STREET_Z - 6.5), Math.PI); p.anim = 'idle'; break;
        case 'host': { const { d } = hallDims(w.g.hall.size); p.place(new THREE.Vector3(-3, 0, d / 2 - 2), Math.PI); p.anim = 'wave'; break; }
        default: p.place(w.randomFree(), 0);
      }
    }
  }
  private waiterLoop(p: Person) {
    const w = this.w; if (!w.people.includes(p) || this.phase === 'farewell') return;
    const kitchen = cellToWorld(w.g.hall, 1, 1).add(new THREE.Vector3(0.5, 0, 0.5)); const tables = w.nav.spots.table ?? [];
    const tgt = tables.length ? tables[Math.floor(vrand() * tables.length)] : w.randomFree();
    p.setProp('tray'); p.walkTo(w.nav, tgt.clone().add(new THREE.Vector3(1.6 * (vrand() < 0.5 ? 1 : -1), 0, 0)), 'idle', null, () => { p.setProp(null); setTimeout(() => p.walkTo(w.nav, kitchen, 'idle', null, () => setTimeout(() => this.waiterLoop(p), 600)), 900); });
  }
  limo: THREE.Object3D | null = null; limoState = 0;
  private updateLimo(dt: number) {
    const l = this.limo; if (!l) return; const sim = this.sim; const arriveEnd = sim.phaseTimes[0].end;
    if (this.limoState === 0) { const k = Math.min(1, sim.t / (arriveEnd * 0.85)); const ease = 1 - Math.pow(1 - k, 3); l.position.x = -90 + ease * 88;
      if (k >= 1) { this.limoState = 1; this.groom.obj.visible = true; this.bride.obj.visible = true; this.groom.place(new THREE.Vector3(-0.6, 0, STREET_Z - 6), Math.PI); this.bride.place(new THREE.Vector3(0.6, 0, STREET_Z - 6), Math.PI); this.groom.anim = 'wave'; this.w.view.fx.emit('petals', new THREE.Vector3(0, 0, STREET_Z - 7), 60, 2.5); } }
    else if (this.limoState === 1 && sim.phase !== 'arrive') { this.limoState = 2; }
    else if (this.limoState === 2) { l.position.x += dt * 12; if (l.position.x > 100) { l.removeFromParent(); this.limo = null; } }
  }
  update(dt: number, t: number) {
    const sim = this.sim; const w = this.w; this.t = sim.t; this.updateLimo(dt);
    const ph = sim.phase;
    if (ph !== this.phase) { this.phase = ph; this.enterPhase(ph); }
    // Arrivals are staggered.
    if (ph === 'arrive') for (const p of this.guests) if (p.data.delay != null && sim.t >= p.data.delay) { const s = this.seatsFor.get(p)!; delete p.data.delay; this.walkInto(p, s.pos, 'sit', s.face); }
    // Day turns to sunset then night.
    const prog = sim.t / sim.duration; this.dayT = Math.min(1, 0.2 + prog * 1.3); w.stage.setDayTime(this.dayT);
    w.view.setMood(Math.max(0, (this.dayT - 0.45) / 0.55), ph === 'dancing' ? 1 : ph === 'farewell' ? 0.4 : 0);
    const act = sim.problems.filter((p) => p.state === 'active').map((p) => p.id);
    w.view.flicker = act.includes('power_cut') ? 2 : act.includes('flickering_lights') ? 1 : 0;
    // Problems: the manager walks over and fixes them.
    for (const p of sim.problems) {
      if (p.state === 'active' && !this.problemsShown.has(p.uid)) { this.problemsShown.set(p.uid, this.problemSpot(p)); }
      if (p.manager && this.manager && !this.manager.data.busy && p.state === 'active') {
        const spot = this.problemsShown.get(p.uid)!; this.manager.data.busy = p.uid; this.manager.setProp(null);
        this.manager.walkTo(w.nav, spot, 'fix', null, () => { setTimeout(() => { if (this.manager) { this.manager.data.busy = 0; this.manager.anim = 'tablet'; this.manager.setProp('tablet'); } }, 1600); }, true);
      }
    }
    // Reactions: emotes and speech bubbles that match happiness.
    if (vrand() < dt * 0.9 && this.guests.length) {
      const p = this.guests[Math.floor(vrand() * this.guests.length)]; const mood = this.mood();
      p.setEmote(mood > 70 ? (vrand() < 0.5 ? 'heart' : 'star') : mood > 45 ? 'happy' : vrand() < 0.5 ? 'angry' : 'sad');
      if (w.g.s.settings.bubbles && vrand() < 0.4) { const pool = CONTENT.bubbles[mood > 70 ? 'happy' : mood > 45 ? 'neutral' : 'sad']; p.bubble = { text: JSON.stringify(pool[Math.floor(vrand() * pool.length)]), t: 2.6 }; }
      p.expr = mood > 70 ? 'excited' : mood > 45 ? 'happy' : mood > 30 ? 'worried' : 'angry';
    }
    // The wedding photo, taken during the dancing.
    if (ph === 'dancing' && !this.photoTaken && sim.phaseProgress() > 0.35) { this.photoTaken = true; const pos = this.groom.pos.clone(); w.rig.flyTo(pos, 9, 0.35); setTimeout(() => { sim.photo = w.capturePhoto(); }, 900); }
    // Cinematic close-ups when the first dance, the cake or the bouquet toss begins.
    for (const m of sim.moments) if (m.state === 'open' && !this.shot.has(m.id) && (m.id === 'first_dance' || m.id === 'cake' || m.id === 'bouquet')) {
      this.shot.add(m.id); if (!(w.autoCam && w.g.s.settings.autoCamera)) continue;
      const mid = this.groom.pos.clone().add(this.bride.pos).multiplyScalar(0.5).setY(1.1);
      w.cinema(5); w.rig.flyTo(mid, m.id === 'bouquet' ? 9 : 5.5, m.id === 'cake' ? 0.3 : 0.2, (m.id === 'first_dance' ? 0.6 : -0.4));
      setTimeout(() => { if (w.night === this && w.autoCam) w.viewHall(); }, 5500);
    }
    if (w.autoCam && w.g.s.settings.autoCamera) this.autoCamera(t);
  }
  private shot = new Set<string>();
  mood() { return Math.max(0, Math.min(100, 70 + this.sim.delta * 2)); }
  private problemSpot(p: ActiveProblem) {
    const nav = this.w.nav; const list = nav.spots.table ?? []; const base = list.length ? list[p.spot % list.length] : this.w.randomFree();
    return base.clone().add(new THREE.Vector3(1.6, 0, 0));
  }
  problemWorldPos(uid: number) { return this.problemsShown.get(uid) ?? null; }
  private walkInto(p: Person, to: THREE.Vector3, then: Anim, face: number | null) {
    const { d } = hallDims(this.w.g.hall.size);
    const outside = [new THREE.Vector3((vrand() - 0.5) * 2, 0, d / 2 + 2), new THREE.Vector3((vrand() - 0.5) * 1.5, 0, d / 2 + 0.6)];
    p.walkPath(outside, 'walk', null, () => { p.walkTo(this.w.nav, to, then, face); p.speed = 1.8; }); p.speed = 1.8;
  }
  private enterPhase(ph: string) {
    const w = this.w; const nav = w.nav; const { d } = hallDims(w.g.hall.size);
    const head = nav.spots.head?.[0]; const dance = nav.spots.dance?.[0] ?? new THREE.Vector3(0, 0, 0);
    switch (ph) {
      case 'entrance': {
        w.view.fx.emit('petals', new THREE.Vector3(0, 0, d / 2 - 2), 180, 2.5); w.view.fx.emit('petals', dance.clone(), 120, 2.5);
        // Guests stand and clap while the couple walks the aisle.
        for (const p of this.guests) if (!p.moving) { p.anim = 'clap'; p.expr = 'excited'; }
        const aisleEnd = dance.clone();
        for (const [p, off] of [[this.groom, -0.35], [this.bride, 0.35]] as const) { p.walkPath([new THREE.Vector3(off, 0, STREET_Z - 12), new THREE.Vector3(off, 0, d / 2 + 2), new THREE.Vector3(off, 0, d / 2 - 1)], 'walk', null, () => p.walkTo(nav, aisleEnd.clone().add(new THREE.Vector3(off, 0, 0)), 'wave', Math.PI)); p.speed = 0.9; }
        // Cinematic: a low shot at the door as the couple walks in, then it follows them up the aisle.
        if (w.g.s.settings.autoCamera && w.autoCam) { w.cinema(7); w.rig.flyTo(new THREE.Vector3(0, 1.2, d / 2 - 2), 8, 0.16, 0); setTimeout(() => { if (w.night === this && w.autoCam) w.rig.flyTo(new THREE.Vector3(0, 1, (d / 2 - 2 + aisleEnd.z) / 2), 11, 0.3, 0); }, 3500); }
        break;
      }
      case 'dinner': {
        for (const p of this.guests) { const s = this.seatsFor.get(p); if (s && !p.moving) { p.place(s.pos, s.face); p.anim = vrand() < 0.6 ? 'eat' : 'sitTalk'; } else if (s) { p.walkTo(nav, s.pos, 'eat', s.face); } }
        const ht = head ?? dance; for (const [p, off] of [[this.groom, -0.45], [this.bride, 0.45]] as const) p.walkTo(nav, ht.clone().add(new THREE.Vector3(off, 0, -1.4)), 'sitTalk', 0);
        for (const s of this.staff.filter((x) => x.role === 'waiter')) setTimeout(() => this.waiterLoop(s), vrand() * 3000);
        break;
      }
      case 'dancing': {
        w.view.fx.emit('confetti', dance.clone(), 200, 3.5);
        const cells = nav.danceCells.length ? nav.danceCells : [dance];
        this.groom.walkTo(nav, dance.clone().add(new THREE.Vector3(-0.28, 0, 0)), 'slowdance', Math.PI / 2); this.bride.walkTo(nav, dance.clone().add(new THREE.Vector3(0.28, 0, 0)), 'slowdance', -Math.PI / 2);
        this.guests.forEach((p, i) => { if (i % 3 === 2) return; const c = cells[Math.floor(vrand() * cells.length)]; const tgt = c.clone().add(new THREE.Vector3((vrand() - 0.5) * 0.6, 0, (vrand() - 0.5) * 0.6)); if (tgt.distanceTo(dance) < 1.2) tgt.add(new THREE.Vector3(1.5, 0, 1.5)); p.walkTo(nav, tgt, DANCES[i % 5], vrand() * 6); });
        for (const s of this.staff.filter((x) => x.role === 'sound_tech')) s.anim = 'dance4';
        break;
      }
      case 'farewell': {
        for (let k = 0; k < 6; k++) setTimeout(() => { if (this.w.night === this) this.w.view.fx.emit('sparkle', new THREE.Vector3((k % 2 ? 2.6 : -2.6), 1.6, d / 2 + 3 + k * 1.5), 40, 0.2); }, 1500 + k * 450);
        w.view.doorTarget = 1;
        // Guests line the exit for the sparkler send-off, then leave.
        this.guests.forEach((p, i) => { const side = i % 2 ? 1 : -1; const row = Math.floor(i / 2); const z = d / 2 + 3 + (row % 12) * 1.1; p.walkTo(nav, new THREE.Vector3(side * 0.3, 0, d / 2 - 0.5), 'walk', null, () => p.walkPath([new THREE.Vector3(side * 2.6, 0, z)], 'cheer', side > 0 ? -Math.PI / 2 : Math.PI / 2)); });
        for (const p of [this.groom, this.bride]) p.walkTo(nav, new THREE.Vector3(p === this.groom ? -0.3 : 0.3, 0, d / 2 - 0.4), 'walk', null, () => p.walkPath([new THREE.Vector3(p === this.groom ? -0.3 : 0.3, 0, STREET_Z - 8)], 'wave', 0));
        setTimeout(() => w.view.launchFireworks(), 2500);
        if (w.g.s.settings.autoCamera) w.rig.flyTo(new THREE.Vector3(0, 2, d / 2 + 10), 22, 0.35, 0);
        break;
      }
    }
  }
  private camT = 0;
  private autoCamera(t: number) {
    // Gentle orbit around the action; never fights the player (disabled once they touch the camera).
    this.camT += 0.016; const { d } = hallDims(this.w.g.hall.size);
    if (this.phase === 'dinner' || this.phase === 'dancing') this.w.rig.goal.yaw = Math.sin(t * 0.05) * 0.5;
    void d;
  }
  /** Perfect night: slow-motion confetti and a close-up of the couple. */
  celebrate() { const p = this.groom.pos.clone().add(this.bride.pos).multiplyScalar(0.5); this.w.rig.flyTo(p.setY(1), 4.5, 0.2); }
  /** Confetti and sparkles when the player nails a special moment. */
  momentFx() { const p = this.groom.pos.clone().add(this.bride.pos).multiplyScalar(0.5); this.w.view.fx.emit('confetti', p, 140, 2.5); this.w.view.fx.emit('sparkle', p.clone().setY(1.6), 50, 0.2); }
  dispose() { this.w.view.doorTarget = 0; this.w.view.flicker = 0; this.limo?.removeFromParent(); this.limo = null; }
}

// ======================================================================================
// Build mode: place, move, rotate and remove items on the grid, with undo and a top-down view.
// ======================================================================================
export class BuildMode {
  /** item chosen in the bar (to place) or placed item chosen on the floor (to move) */
  selectedItem: string | null = null; selectedUid: number | null = null; rot = 0;
  freeSpots = 0; grid: THREE.LineSegments; spots: THREE.InstancedMesh | null = null; selBox: THREE.Mesh | null = null;
  onChange: () => void = () => {}; onPlace: (it: { id: string; x: number; z: number; rot: number }) => void = () => {}; onMove: (uid: number, x: number, z: number) => void = () => {};
  constructor(public w: World) {
    const h = w.g.hall; const { w: W, d: D } = hallDims(h.size);
    const pts: number[] = []; for (let x = 0; x <= W; x++) pts.push(x - W / 2, 0.05, -D / 2, x - W / 2, 0.05, D / 2); for (let z = 0; z <= D; z++) pts.push(-W / 2, 0.05, z - D / 2, W / 2, 0.05, z - D / 2);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.grid = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#3b6fd8', transparent: true, opacity: 0.3 })); w.extra.add(this.grid);
  }
  /** Footprint of the active item when its centre is on cell (cx, cz). */
  placementAt(cx: number, cz: number) {
    const h = this.w.g.hall; let id = this.selectedItem; let rot = this.rot; let skip = -1;
    if (!id && this.selectedUid != null) { const it = h.layout.find((i) => i.uid === this.selectedUid); if (!it) return null; id = it.id; rot = it.rot; skip = it.uid; }
    if (!id) return null; const def = ITEM_BY_ID[id]; const fw = rot % 2 ? def.d : def.w, fd = rot % 2 ? def.w : def.d;
    return { it: { id, x: cx - Math.floor((fw - 1) / 2), z: cz - Math.floor((fd - 1) / 2), rot }, skip };
  }
  /** Colours every floor cell: green = the item fits with its centre here, red = it does not. */
  refreshSpots() {
    if (this.spots) { this.w.extra.remove(this.spots); this.spots.dispose(); this.spots = null; }
    if (this.selBox) { this.w.extra.remove(this.selBox); this.selBox = null; }
    const h = this.w.g.hall; const { w: W, d: D } = hallDims(h.size);
    if (this.selectedUid != null) { const it = h.layout.find((i) => i.uid === this.selectedUid); if (it) { const f = footprint(it); const c = cellToWorld(h, it.x, it.z).add(new THREE.Vector3(f.w / 2, 0, f.d / 2)); this.selBox = new THREE.Mesh(new THREE.BoxGeometry(f.w + 0.1, 1.4, f.d + 0.1), new THREE.MeshBasicMaterial({ color: '#f2c94c', transparent: true, opacity: 0.35, depthWrite: false })); this.selBox.position.set(c.x, 0.7, c.z); this.w.extra.add(this.selBox); } }
    if (!this.selectedItem && this.selectedUid == null) return;
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.86, 0.86).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false }), W * D);
    const m = new THREE.Matrix4(); const green = new THREE.Color('#2ecc55'), red = new THREE.Color('#b0503a'); let i = 0; this.freeSpots = 0;
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      const p = this.placementAt(x, z); const ok = !!p && canPlace(h, { uid: -1, ...p.it }, p.skip);
      m.makeTranslation(x - W / 2 + 0.5, 1.25, z - D / 2 + 0.5); mesh.setMatrixAt(i, m); mesh.setColorAt(i, ok ? green : red); if (ok) this.freeSpots++; i++;
    }
    mesh.renderOrder = 5; this.spots = mesh; this.w.extra.add(mesh);
  }
  cellAt(ray: THREE.Raycaster) { const p = new THREE.Vector3(); ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.25), p); const { w, d } = hallDims(this.w.g.hall.size); return { x: Math.floor(p.x + w / 2), z: Math.floor(p.z + d / 2) }; }
  tap(ray: THREE.Raycaster) {
    const c = this.cellAt(ray); const h = this.w.g.hall; const { w: W, d: D } = hallDims(h.size);
    if (c.x < 0 || c.z < 0 || c.x >= W || c.z >= D) return;
    if (this.selectedItem) { const p = this.placementAt(c.x, c.z); if (p) this.onPlace(p.it); return; }
    if (this.selectedUid != null) {
      // tapping the selected item again keeps it; tapping another item selects that one; tapping floor moves it
      const hit = this.itemAt(c.x, c.z);
      if (hit && hit !== this.selectedUid) { this.selectedUid = hit; this.refreshSpots(); this.onChange(); return; }
      if (hit === this.selectedUid) return;
      const p = this.placementAt(c.x, c.z); if (p) this.onMove(this.selectedUid, p.it.x, p.it.z); return;
    }
    const hit = this.itemAt(c.x, c.z); if (hit != null) { this.selectedUid = hit; this.refreshSpots(); this.onChange(); }
  }
  itemAt(x: number, z: number) { for (const it of this.w.g.hall.layout) { const f = footprint(it); if (x >= it.x && x < it.x + f.w && z >= it.z && z < it.z + f.d) return it.uid; } return null; }
  dispose() { this.w.extra.remove(this.grid); if (this.spots) this.w.extra.remove(this.spots); if (this.selBox) this.w.extra.remove(this.selBox); }
}
export { PLOT_SLOTS, CFG, staffNeeds };
