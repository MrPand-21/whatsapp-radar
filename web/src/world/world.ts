import {
  ACESFilmicToneMapping, AdditiveBlending, Color, DirectionalLight, Fog, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, NormalBlending,
  Object3D, PerspectiveCamera, PMREMGenerator, Raycaster, Scene as Stage, SphereGeometry, Vector2, Vector3, WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { aloneScene, type Blip, RINGS, type Scene, type Tone } from "./layout";
import { bubble, dial, disc, glossy, many, poolMaterial, stem } from "./things";

/** Follows a goal without ever jumping, even when the goal changes on the way. */
class Spring {
  speed = 0;
  goal: number;
  constructor(public value: number) { this.goal = value; }
  step(dt: number, pull: number) {
    this.speed += (pull * pull * (this.goal - this.value) - 2 * pull * this.speed) * dt;
    this.value += this.speed * dt;
    if (Math.abs(this.goal - this.value) < 4e-4 && Math.abs(this.speed) < 2e-3) this.end();
    return this.speed !== 0 || this.value !== this.goal;
  }
  end() { this.value = this.goal; this.speed = 0; }
}

const NIGHT = {
  paper: "#0d0e0e", ink: "#8fa39a", signal: "#2fc489", me: "#2fbf86", stem: "#4a5550", quiet: "#1c2120",
  tones: { waiting: "#f2a65a", later: "#7f9fb0", calm: "#5d6563", off: "#1d2020" } as Record<Tone, string>, theirs: "#e9e4da",
};
const DAY: typeof NIGHT = {
  paper: "#f6f6f4", ink: "#6d7772", signal: "#12a06c", me: "#17a673", stem: "#b9beb9", quiet: "#ecedea",
  tones: { waiting: "#f09a45", later: "#a9c3d1", calm: "#e2e3df", off: "#d2d3cf" }, theirs: "#b4bcb6",
};

const MOST = 480, BEADS = 16;
const HEIGHT = 1.35;

export interface Frame { left: number; top: number; width: number; height: number }
export interface Label { key: string; x: number; y: number }
interface Body { blip: Blip; x: Spring; z: Spring; size: Spring; lit: number; color: Color; goal: Color; born: number; gone: boolean }

/** The radar: me in the middle, everybody else as far away as our last message. */
export function createWorld(canvas: HTMLCanvasElement, force: boolean) {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: !force });
  } catch {
    return null;
  }
  renderer.toneMapping = ACESFilmicToneMapping;
  const stage = new Stage();
  const room = new PMREMGenerator(renderer);
  stage.environment = room.fromScene(new RoomEnvironment(), 0.03).texture;
  room.dispose();
  const paper = new Color();
  stage.background = paper;
  stage.fog = new Fog(paper, 30, 60);
  const camera = new PerspectiveCamera(30, 1, 0.5, 400);
  const sun = new DirectionalLight("#ffffff", 1.6);
  const sky = new HemisphereLight("#ffffff", "#7d8a84", 0.6);
  stage.add(sun, sun.target, sky);

  const ground = dial();
  const theirs = glossy(), mine = glossy();
  const bodies = many(bubble(false), theirs.material, MOST * 2);
  const beads = [many(bubble(false, false), theirs.material, BEADS + 1), many(bubble(true, false), mine.material, BEADS + 1)];
  const stems = many(stem(), new MeshBasicMaterial({ transparent: true, opacity: 0.7 }), MOST + 1);
  const pools = many(disc(), poolMaterial(), MOST + 2);
  pools.renderOrder = -1;
  const me = new Mesh(bubble(true, false), mine.material.clone());
  me.material.vertexColors = false;
  me.material.envMapIntensity = 0.9;
  const dots = [0, 1, 2].map(() => new Mesh(new SphereGeometry(0.11, 20, 14), new MeshBasicMaterial({ color: "#ffffff" })));
  stage.add(ground.mesh, pools, stems, bodies, ...beads, me, ...dots);

  let look = NIGHT, night = true;
  let scene: Scene = aloneScene;
  let size: [number, number] = [1, 1];
  let hole: Frame | null = null;
  let still = false, busy = false, typing = 0;
  let time = 0, threadAt = -10, flown = -10, first = true;
  let from = "";
  const all = new Map<string, Body>();
  let shown: Body[] = [];
  const shot = { x: new Spring(0), z: new Spring(0), yaw: new Spring(0.6), pitch: new Spring(0.5), far: new Spring(30), ax: new Spring(0.5), ay: new Spring(0.5) };
  const lean = [new Spring(0), new Spring(0)];
  const sweeping = new Spring(0);
  const mySize = new Spring(1.25);
  const pings: { x: number; z: number; at: number; power: number; speed: number }[] = [];
  const spot = new Object3D();
  const v = new Vector3();
  const tint = new Color();

  /** Beside the chosen chat the others step back. Behind charts only the dial stays. */
  const pose = (b: Body) => {
    const back = scene.kind === "person" && b.blip.id !== scene.chosen ? (night ? 0.86 : 0.62) : 0;
    b.goal.set(look.tones[b.blip.tone]).lerp(tint.set(look.quiet), back);
    if (!b.gone) b.size.goal = scene.quiet ? 0 : b.blip.size * (back ? 0.8 : 1);
  };

  const paint = (dark: boolean) => {
    [look, night] = [dark ? NIGHT : DAY, dark];
    paper.set(look.paper);
    const u = ground.uniforms;
    // The dial writes screen colors itself.
    for (const [name, hex] of [["paper", look.paper], ["ink", look.ink], ["signal", look.signal]] as const) u[name].value.set(hex).convertLinearToSRGB();
    u.night.value = dark ? 1 : 0;
    theirs.glow.value = dark ? 0.3 : 0.06;
    mine.glow.value = dark ? 0.3 : 0.06;
    renderer.toneMappingExposure = dark ? 0.95 : 1.12;
    stage.environmentIntensity = dark ? 0.42 : 1;
    sun.intensity = dark ? 1.1 : 1.9;
    sky.intensity = dark ? 0.25 : 0.9;
    me.material.color.set(look.me);
    me.material.emissive.set(look.me).multiplyScalar(dark ? 0.32 : 0.05);
    const pool = pools.material as ReturnType<typeof poolMaterial>;
    pool.blending = dark ? AdditiveBlending : NormalBlending;
    pool.uniforms.strength.value = dark ? 0.42 : 0.2;
    pool.needsUpdate = true;
    for (const b of all.values()) pose(b);
  };

  const ping = (x: number, z: number, power: number, speed = 11) => {
    if (still) return;
    pings.push({ x, z, at: time, power, speed });
    if (pings.length > 4) pings.shift();
  };

  /** Puts what matters into the opening between the panels. */
  const aim = () => {
    const [w, h] = size;
    const box = hole ?? { left: 0, top: 0, width: w, height: h };
    const one = all.get(scene.chosen)?.blip;
    const reach = one ? Math.hypot(one.x, one.z) : 0;
    const person = scene.kind === "person" && one;
    // A tall opening is looked into from higher up.
    const pitch = person ? MathUtils.clamp(0.2 + (0.42 * box.height) / box.width, 0.42, 0.85) : scene.kind === "alone" ? 0.38 : 0.62;
    const wide = person ? reach * 0.95 + 5 : scene.kind === "alone" ? 16 : 34;
    const tall = person ? (reach * 0.8 + 4) * Math.sin(pitch) + 2.4 : scene.kind === "alone" ? 9 : 18;
    const perUnit = Math.min(box.width / wide, box.height / tall);
    shot.far.goal = MathUtils.clamp(h / (2 * Math.tan(MathUtils.degToRad(camera.fov / 2)) * perUnit), 9, 170);
    shot.x.goal = person ? one.x / 2 : 0;
    shot.z.goal = person ? one.z / 2 : 0;
    shot.pitch.goal = pitch;
    // Seen across the line between us: they stand on the left and I on the right, as in a chat.
    let yaw = person ? Math.atan2(one.z, one.x) - Math.PI / 2 + 0.4 : scene.kind === "alone" ? 0.6 : 0.9;
    while (yaw - shot.yaw.value > Math.PI) yaw -= Math.PI * 2;
    while (yaw - shot.yaw.value < -Math.PI) yaw += Math.PI * 2;
    shot.yaw.goal = yaw;
    shot.ax.goal = (box.left + box.width / 2) / w;
    shot.ay.goal = (box.top + box.height * (person ? 0.56 : 0.5)) / h;
    if (first) for (const s of Object.values(shot)) s.end();
  };

  const set = (next: Scene) => {
    if (next === scene) return;
    const known = new Set(next.blips.map((b) => b.id));
    for (const b of all.values()) if (!known.has(b.blip.id)) [b.gone, b.size.goal] = [true, 0];
    const fresh = [...known].filter((id) => !all.has(id)).length > 8;
    for (const blip of next.blips) {
      const old = all.get(blip.id);
      if (old) {
        [old.blip, old.gone] = [blip, false];
        [old.x.goal, old.z.goal] = [blip.x, blip.z];
      } else {
        const color = new Color(look.tones[blip.tone]);
        const body: Body = { blip, x: new Spring(blip.x), z: new Spring(blip.z), size: new Spring(0), lit: 0, color, goal: color.clone(), gone: false, born: time + (fresh ? 0.15 + Math.hypot(blip.x, blip.z) / 15 : 0) };
        all.set(blip.id, body);
      }
    }
    shown = [...all.values()].slice(0, MOST);
    // Everybody appears as the first ping reaches them.
    if (fresh) ping(0, 0, 1, 15);
    if (next.chosen !== from) [from, threadAt] = [next.chosen, time];
    scene = next;
    for (const b of all.values()) pose(b);
    aim();
    if (known.size) first = false;
  };

  const between = (one: Body, t: number) => {
    const reach = Math.hypot(one.x.value, one.z.value);
    const [a, b] = [1.05 / reach, 1 - 1.05 / reach];
    const s = a + (b - a) * t;
    return v.set(one.x.value * s, HEIGHT * 0.95 + Math.sin(Math.PI * t) * (0.5 + reach * 0.13), one.z.value * s);
  };

  const step = (dt: number) => {
    time += dt;
    let moving = false;
    const go = (s: Spring, pull: number) => { if (still) s.end(); else moving = s.step(dt, pull) || moving; };
    for (const s of Object.values(shot)) go(s, 3.1);
    for (const s of lean) go(s, 4);
    sweeping.goal = busy ? 1 : 0;
    go(sweeping, 3);
    mySize.goal = scene.quiet ? 0 : 1.25;
    go(mySize, 6);

    const u = ground.uniforms;
    if (sweeping.value > 0.01) {
      if (!still) u.sweep.value = (u.sweep.value + dt * 1.5) % (Math.PI * 2);
      moving = moving || !still;
    }
    u.sweeping.value = Math.max(0, sweeping.value);
    for (let i = pings.length - 1; i >= 0; i--) if (time - pings[i].at > 2.4) pings.splice(i, 1);
    u.pings.value.forEach((p, i) => {
      const one = pings[i];
      if (!one) return void p.set(0, 0, 0, 0);
      const t = time - one.at;
      p.set(one.x, one.z, t * one.speed, one.power * Math.exp(-t * 1.5) * (1 - t / 2.4));
    });
    moving = moving || pings.length > 0;

    const [w, h] = size;
    const yaw = shot.yaw.value - lean[0].value * 0.07, pitch = shot.pitch.value + lean[1].value * 0.035, far = shot.far.value;
    camera.aspect = w / h;
    camera.setViewOffset(w, h, (0.5 - shot.ax.value) * w, (0.5 - shot.ay.value) * h, w, h);
    camera.position.set(shot.x.value + Math.cos(yaw) * Math.cos(pitch) * far, 0.9 + Math.sin(pitch) * far, shot.z.value + Math.sin(yaw) * Math.cos(pitch) * far);
    camera.lookAt(shot.x.value, 0.9, shot.z.value);
    camera.updateMatrixWorld();
    (stage.fog as Fog).near = far + 9;
    (stage.fog as Fog).far = far + 42;
    u.seen.value = far + 40;
    sun.position.set(camera.position.x + Math.sin(yaw) * 14, 26, camera.position.z - Math.cos(yaw) * 14);
    const facing = Math.PI / 2 - yaw;

    let [n, s, p] = [0, 0, 0];
    const put = (mesh: typeof bodies, i: number, x: number, y: number, z: number, sx: number, sy = sx, sz = sx, turn = facing, tip = 0) => {
      spot.position.set(x, y, z);
      spot.rotation.set(tip, turn, 0, "YXZ");
      spot.scale.set(sx, sy, sz);
      spot.updateMatrix();
      mesh.setMatrixAt(i, spot.matrix);
    };
    for (const b of shown) {
      if (still || time >= b.born) {
        go(b.x, 4);
        go(b.z, 4);
        go(b.size, 7);
      } else moving = true;
      if (b.gone && b.size.value <= 0.01) {
        all.delete(b.blip.id);
        continue;
      }
      if (b.size.value <= 0.01) continue;
      const near = Math.abs(b.color.r - b.goal.r) + Math.abs(b.color.g - b.goal.g) + Math.abs(b.color.b - b.goal.b);
      if (near > 0.004 && !still) { b.color.lerp(b.goal, Math.min(1, dt * 5)); moving = true; } else b.color.copy(b.goal);
      // Lit for a moment as the sweep or a ping passes.
      const angle = Math.atan2(b.z.value, b.x.value);
      const behind = MathUtils.euclideanModulo(u.sweep.value - angle, Math.PI * 2);
      let lit = u.sweeping.value * Math.exp(-behind * 3);
      for (const q of pings) lit += q.power * Math.exp(-((Math.hypot(b.x.value - q.x, b.z.value - q.z) - (time - q.at) * q.speed) ** 2) * 0.6) * Math.exp(-(time - q.at));
      const off = b.blip.tone === "off", chosen = b.blip.id === scene.chosen;
      const size = Math.max(0, b.size.value) * (off ? 0.6 : 1) * (chosen ? 1.18 : 1) * (1 + Math.min(1, lit) * 0.12);
      const high = off ? 0.3 : HEIGHT * (0.72 + size * 0.28) + Math.min(1, lit) * 0.18;
      tint.copy(b.color).multiplyScalar(1 + lit * 0.7);
      if (b.blip.group && !off && n < MOST * 2 - 1) {
        // A group is a bubble with another one behind it.
        put(bodies, n, b.x.value - Math.cos(yaw) * 0.42 - Math.sin(yaw) * -0.3 * size, high + 0.24 * size, b.z.value - Math.sin(yaw) * 0.42 - Math.cos(yaw) * 0.3 * size, size * 0.8);
        bodies.setColorAt(n++, tint.clone().multiplyScalar(0.6));
      }
      put(bodies, n, b.x.value, high, b.z.value, size, size, size, facing, off ? -1.2 : 0);
      bodies.setColorAt(n++, tint);
      if (!off) {
        put(stems, s, b.x.value - Math.sin(yaw) * 0.8 * size, 0, b.z.value + Math.cos(yaw) * 0.8 * size, 1, Math.max(0.01, high - 0.84 * size), 1, 0);
        stems.setColorAt(s++, tint.set(look.stem));
      }
      put(pools, p, b.x.value, 0.012, b.z.value, size * (chosen ? 2.6 : night ? 1.7 : 1.15), 1, size * (chosen ? 2.6 : night ? 1.7 : 1.15), 0);
      pools.setColorAt(p++, night ? tint.copy(b.color).multiplyScalar((b.blip.tone === "waiting" ? 0.5 : 0.14) + lit * 0.5) : tint.set("#26332c"));
    }

    const breath = scene.kind === "alone" && !still ? Math.sin(time * 1.6) * 0.04 : 0;
    if (breath) moving = true;
    me.position.set(0, HEIGHT + 0.12 + breath, 0);
    me.rotation.y = facing;
    me.scale.setScalar(Math.max(0.001, mySize.value));
    const under = (night ? 3.4 : 1.7) * Math.max(0, mySize.value / 1.25);
    put(pools, p, 0, 0.012, 0, under, 1, under, 0);
    pools.setColorAt(p++, night ? tint.set(look.me).multiplyScalar(0.55) : tint.set("#26332c"));
    const talks = time < typing;
    dots.forEach((d, i) => {
      const hop = talks && !still ? Math.max(0, Math.sin(time * 7 - i * 0.9)) * 0.12 : 0;
      const side = (i - 1) * 0.36;
      d.position.set(Math.cos(yaw) * 0.32 + Math.sin(yaw) * side, HEIGHT + 0.14 + hop + breath, Math.sin(yaw) * 0.32 - Math.cos(yaw) * side);
      d.scale.setScalar(Math.max(0.001, mySize.value / 1.25));
    });
    moving = moving || talks;

    // The chosen chat's messages stand on the line between us. Mine come from me, theirs from them.
    const count = [0, 0];
    const one = scene.kind === "person" ? all.get(scene.chosen) : undefined;
    if (one) {
      const reach = Math.hypot(one.x.value, one.z.value);
      const fit = Math.min(scene.thread.length, Math.max(3, Math.floor((reach - 1.6) / 0.62)));
      const thread = scene.thread.slice(-fit);
      thread.forEach((isMine, i) => {
        const goal = (i + 0.5) / fit;
        const t = still ? 1 : MathUtils.clamp((time - threadAt - 0.25 - i * 0.05) / 0.7, 0, 1);
        if (t < 1) moving = true;
        if (t <= 0) return;
        const eased = 1 - (1 - t) ** 4;
        const at = between(one, isMine ? goal * eased : 1 - (1 - goal) * eased);
        const which = isMine ? 1 : 0;
        put(beads[which], count[which], at.x, at.y, at.z, 0.26 * Math.min(1, t * 3));
        beads[which].setColorAt(count[which]++, tint.set(isMine ? look.me : look.theirs));
      });
      // A reply flies over and lands.
      const t = (time - flown) / 1.15;
      if (t >= 0 && t < 1) {
        moving = true;
        const at = between(one, t * t * (3 - 2 * t));
        put(beads[1], count[1], at.x, at.y + Math.sin(Math.PI * t) * 0.9, at.z, 0.62 - t * 0.2);
        beads[1].setColorAt(count[1]++, tint.set(look.me));
        if (t + dt / 1.15 >= 1) ping(one.x.value, one.z.value, 1.2, 9);
      }
    }
    for (const [mesh, k] of [[bodies, n], [stems, s], [pools, p], [beads[0], count[0]], [beads[1], count[1]]] as const) {
      mesh.count = k;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    if (shown.some((b) => b.gone)) shown = [...all.values()].slice(0, MOST);
    renderer.render(stage, camera);
    return moving;
  };

  const project = (x: number, y: number, z: number) => {
    v.set(x, y, z).project(camera);
    return { x: (v.x / 2 + 0.5) * size[0], y: (0.5 - v.y / 2) * size[1], front: v.z < 1 };
  };
  const ray = new Raycaster();
  const cursor = new Vector2();

  return {
    step, set, paint, ping,
    resize(w: number, h: number, ratio: number, opening: Frame | null) {
      const same = w === size[0] && h === size[1];
      [size, hole] = [[w, h], opening];
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      aim();
      // A window being dragged larger should not make the camera fly.
      if (!same) for (const s of Object.values(shot)) s.end();
    },
    open(opening: Frame | null) { hole = opening; aim(); },
    mode(calm: boolean, working: boolean) { [still, busy] = [calm, working]; },
    type() { typing = time + 1.4; },
    fly() { if (still) return; flown = time; },
    settle() { const b = all.get(scene.chosen); if (b) ping(b.x.value, b.z.value, 1, 10); },
    lean(x: number, y: number) { [lean[0].goal, lean[1].goal] = [x, y]; },
    /** Who is under the pointer. */
    at(x: number, y: number): Blip | null {
      cursor.set((x / size[0]) * 2 - 1, 1 - (y / size[1]) * 2);
      ray.setFromCamera(cursor, camera);
      const { origin: o, direction: d } = ray.ray;
      const t = -o.y / d.y;
      ground.uniforms.pointer.value.set(o.x + d.x * t, o.z + d.z * t);
      let best: Blip | null = null, least = 1;
      for (const b of shown) {
        if (b.size.value < 0.05) continue;
        const c = project(b.x.value, HEIGHT, b.z.value);
        const side = project(b.x.value - Math.sin(shot.yaw.value) * 0.9, HEIGHT, b.z.value + Math.cos(shot.yaw.value) * 0.9);
        const wide = Math.max(9, Math.hypot(side.x - c.x, side.y - c.y) * b.size.value);
        const far = Math.hypot((x - c.x) / wide, (y - c.y) / wide);
        if (c.front && far < least) [best, least] = [b.blip, far];
      }
      return best;
    },
    away() { ground.uniforms.pointer.value.set(999, 999); },
    /** Where names belong: over a person, and on each ring where it can be seen. */
    over(id: string): Label | null {
      const b = all.get(id);
      if (!b) return null;
      const c = project(b.x.value, HEIGHT + 1.05 * b.size.value, b.z.value);
      return c.front ? { key: id, x: c.x, y: c.y } : null;
    },
    rings(free: (x: number, y: number) => boolean): Label[] {
      const out: Label[] = [];
      for (const { name, radius } of RINGS) {
        let best: (Label & { room: number }) | null = null;
        for (let i = 0; i < 90; i++) {
          const a = (i / 90) * Math.PI * 2;
          const [gx, gz] = [Math.cos(a) * radius, Math.sin(a) * radius];
          const c = project(gx, 0, gz);
          if (!c.front || c.x < 40 || c.y < 70 || c.x > size[0] - 40 || c.y > size[1] - 14) continue;
          if (!free(c.x - 34, c.y) || !free(c.x + 34, c.y) || !free(c.x, c.y - 10) || !free(c.x, c.y + 10)) continue;
          const room = Math.min(120, ...out.map((o) => Math.hypot(o.x - c.x, o.y - c.y)),
            ...shown.map((b) => { const q = project(b.x.value, 0.7, b.z.value); return Math.hypot(q.x - c.x, q.y - c.y); }));
          if (!best || room > best.room) best = { key: name, x: c.x, y: c.y, room };
        }
        if (best && best.room > 34) out.push(best);
      }
      return out;
    },
    end() {
      stage.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as MeshBasicMaterial).dispose(); } });
      stage.environment?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
export type World = NonNullable<ReturnType<typeof createWorld>>;
