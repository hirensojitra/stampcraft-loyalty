import * as THREE from "three";
import { fitFont } from "./standee-kit";
import { SHOW_H, SHOW_W, segmentAt, type Segment, type ShowData, type ShowLayer, type ShowPlan } from "./draw-show-scene";

/**
 * The 3D part of the draw show: a lottery drum that spins while each ticket rolls, the winning
 * ticket flying out back first (shop logo and draw name), then flipping to its number, with 3D
 * confetti. Prize #1 gets a gold ticket, #2 silver, #3 bronze and the rest paper.
 *
 * Like the flat show, every frame is a pure function of time, so the live show, the frame-by-frame
 * reel and Play again all look the same. Text stays in the flat layer drawn on top (Gujarati shapes
 * correctly there); this layer only draws pictures. Loaded only when the draw show opens.
 */

interface TicketStyle {
  tag: string;
  paper: boolean;
  stops: [string, string, string, string];
  ink: string;
  line: string;
  body: { color: number; metalness: number; roughness: number };
  face: { metalness: number; roughness: number };
  glow: number;
  confetti: number;
}

const STYLES: TicketStyle[] = [
  { tag: "GOLD", paper: false, stops: ["#f8d36a", "#efa92e", "#ffe8a6", "#cf8216"], ink: "#542600", line: "rgba(110,52,0,.55)", body: { color: 0xffbe45, metalness: 1, roughness: 0.22 }, face: { metalness: 0.3, roughness: 0.35 }, glow: 0xffd27a, confetti: 460 },
  { tag: "SILVER", paper: false, stops: ["#f4f6fa", "#aeb6c3", "#ffffff", "#858fa0"], ink: "#26303e", line: "rgba(40,50,70,.5)", body: { color: 0xf2f5fa, metalness: 1, roughness: 0.15 }, face: { metalness: 0.3, roughness: 0.3 }, glow: 0xdfe8ff, confetti: 360 },
  { tag: "BRONZE", paper: false, stops: ["#f0b27a", "#b5622c", "#ffd0a0", "#874316"], ink: "#3a1804", line: "rgba(70,30,5,.55)", body: { color: 0xcd7f45, metalness: 1, roughness: 0.3 }, face: { metalness: 0.3, roughness: 0.38 }, glow: 0xffb070, confetti: 280 },
  { tag: "", paper: true, stops: ["#fbf4e2", "#f0e3c2", "#fffaf0", "#e6d6af"], ink: "#8a1c1c", line: "rgba(150,30,30,.75)", body: { color: 0xf1e4c4, metalness: 0, roughness: 0.9 }, face: { metalness: 0, roughness: 0.85 }, glow: 0xfff0d0, confetti: 200 },
];
/** Prize #1 gold, #2 silver, #3 bronze, the rest paper. */
const styleIndex = (rank: number) => (rank >= 1 && rank <= 3 ? rank - 1 : 3);

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const easeOut = (x: number) => 1 - (1 - clamp01(x)) ** 3;
const easeIn = (x: number) => clamp01(x) ** 3;
const easeInOut = (x: number) => {
  const c = clamp01(x);
  return c < 0.5 ? 4 * c * c * c : 1 - (-2 * c + 2) ** 3 / 2;
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

// Camera framing: at z = 0 one world unit is about 248 px of the 1080 x 1920 frame, so the
// 3.3-unit ticket is as wide as the flat ticket (820 px) and sits where it did.
const FOV = 40.4;
const CAM_Z = 10.5;
const UNIT = SHOW_H / (2 * CAM_Z * Math.tan(((FOV / 2) * Math.PI) / 180));
const worldY = (px: number) => (SHOW_H / 2 - px) / UNIT;
const TICKET_Y = worldY(SHOW_H * 0.52 - 40);
const INTRO = { y: worldY(SHOW_H * 0.52 + 330), z: 0, s: 0.62 };
const STAGE = { y: worldY(SHOW_H * 0.52 + 20), z: -1.5, s: 0.95 };
const AWAY = { y: -2.6, z: -4.5, s: 0.95 };
const BELOW = { y: -4.2, z: -1.5, s: 0.95 };

const TW = 3.3;
const TH = 1.65;
const DRUM_R = 1.2;
const DRUM_L = 2.4;
const IDLE_SPIN = 0.35;

function ticketShape(w: number, h: number, r: number, n: number) {
  const s = new THREE.Shape();
  const x0 = -w / 2, x1 = w / 2, y0 = -h / 2, y1 = h / 2;
  s.moveTo(x0 + r, y0);
  s.lineTo(x1 - r, y0);
  s.quadraticCurveTo(x1, y0, x1, y0 + r);
  s.lineTo(x1, -n);
  s.absarc(x1, 0, n, -Math.PI / 2, Math.PI / 2, true);
  s.lineTo(x1, y1 - r);
  s.quadraticCurveTo(x1, y1, x1 - r, y1);
  s.lineTo(x0 + r, y1);
  s.quadraticCurveTo(x0, y1, x0, y1 - r);
  s.lineTo(x0, n);
  s.absarc(x0, 0, n, Math.PI / 2, -Math.PI / 2, true);
  s.lineTo(x0, y0 + r);
  s.quadraticCurveTo(x0, y0, x0 + r, y0);
  return s;
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.textAlign = "center";
  g.textBaseline = "middle";
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function ticketBase(g: CanvasRenderingContext2D, st: TicketStyle) {
  const grd = g.createLinearGradient(0, 0, 1024, 512);
  [0, 0.42, 0.52, 1].forEach((k, i) => grd.addColorStop(k, st.stops[i]!));
  g.fillStyle = grd;
  g.fillRect(0, 0, 1024, 512);
  if (st.paper) {
    const r = seeded(5);
    for (let i = 0; i < 5000; i++) {
      g.fillStyle = `rgba(120,90,40,${r() * 0.09})`;
      g.fillRect(r() * 1024, r() * 512, 2, 2);
    }
  }
  g.strokeStyle = st.line;
  g.lineWidth = 7;
  g.strokeRect(34, 34, 956, 444);
  g.lineWidth = 2.5;
  g.strokeRect(52, 52, 920, 408);
}

/** The shop logo, or the shop's first letter on its colour when there is no logo. */
function logoBadge(g: CanvasRenderingContext2D, data: ShowData, st: TicketStyle, x: number, y: number, size: number) {
  g.save();
  g.beginPath();
  g.roundRect(x, y, size, size, size * 0.22);
  g.fillStyle = data.logo ? "#ffffff" : data.accent;
  g.fill();
  let drawn = false;
  if (data.logo) {
    try {
      g.clip();
      const s = Math.max(size / data.logo.width, size / data.logo.height);
      g.drawImage(data.logo, x + size / 2 - (data.logo.width * s) / 2, y + size / 2 - (data.logo.height * s) / 2, data.logo.width * s, data.logo.height * s);
      drawn = true;
    } catch {
      drawn = false;
    }
  }
  g.restore();
  if (!drawn) {
    g.fillStyle = "#ffffff";
    const letter = Array.from(data.shopName.trim())[0] ?? "★";
    fitFont(g, letter, 800, size * 0.62, data.fonts.text, size * 0.8);
    g.fillText(letter, x + size / 2, y + size / 2 + size * 0.04);
  }
  g.strokeStyle = st.ink;
  g.globalAlpha = 0.5;
  g.lineWidth = 6;
  g.beginPath();
  g.roundRect(x - 12, y - 12, size + 24, size + 24, size * 0.26);
  g.stroke();
  g.globalAlpha = 1;
}

/** Back of the ticket: shop logo, draw name and shop name. */
function backTexture(data: ShowData, st: TicketStyle) {
  return canvasTexture(1024, 512, (g) => {
    ticketBase(g, st);
    logoBadge(g, data, st, 130, 136, 240);
    g.strokeStyle = st.line;
    g.lineWidth = 5;
    g.setLineDash([16, 12]);
    g.beginPath();
    g.moveTo(430, 70);
    g.lineTo(430, 442);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = st.ink;
    fitFont(g, data.title, 800, 76, data.fonts.text, 500);
    g.fillText(data.title, 700, 205);
    g.globalAlpha = 0.85;
    fitFont(g, data.shopName, 600, 46, data.fonts.text, 480);
    g.fillText(data.shopName, 700, 298);
    g.globalAlpha = 0.6;
    fitFont(g, data.labels.luckyDraw, 700, 32, data.fonts.text, 420);
    g.fillText(data.labels.luckyDraw, 700, 385);
    g.globalAlpha = 1;
  });
}

/** Front of the ticket: the winning number. */
function frontTexture(data: ShowData, st: TicketStyle, ticketNo: number) {
  return canvasTexture(1024, 512, (g) => {
    ticketBase(g, st);
    g.strokeStyle = st.line;
    g.lineWidth = 6;
    g.setLineDash([20, 14]);
    g.beginPath();
    g.moveTo(256, 52);
    g.lineTo(256, 460);
    g.stroke();
    g.setLineDash([]);
    g.save();
    g.translate(150, 256);
    g.rotate(-Math.PI / 2);
    g.fillStyle = st.ink;
    fitFont(g, data.labels.ticket, 700, 52, data.fonts.text, 380);
    g.fillText(data.labels.ticket, 0, 0);
    g.restore();
    g.fillStyle = st.ink;
    const text = `#${ticketNo}`;
    fitFont(g, text, 400, 250, data.fonts.display, 640);
    g.fillText(text, 636, 268);
    if (st.tag) {
      g.globalAlpha = 0.75;
      g.font = "bold 34px Arial, sans-serif";
      g.fillText(st.tag, 880, 96);
      g.globalAlpha = 1;
    }
  });
}

function spriteTexture(draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface Show3D {
  layer: ShowLayer;
  dispose: () => void;
}

/**
 * Builds the 3D layer for a show. `scale` sets how many pixels it renders (1 = the full 1080 x 1920
 * for the reel; less for the live show on a phone). Returns null where WebGL is not available.
 */
export function createShow3D(data: ShowData, plan: ShowPlan, scale = 1): Show3D | null {
  let renderer: THREE.WebGLRenderer;
  const canvas = document.createElement("canvas");
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  renderer.setPixelRatio(1);
  renderer.setSize(Math.round(SHOW_W * scale), Math.round(SHOW_H * scale), false);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, SHOW_W / SHOW_H, 0.1, 100);
  camera.position.set(0, 0, CAM_Z);
  camera.lookAt(0, 0, 0);

  // Studio reflections for the metal, made in code.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x1c0e06);
  const panel = (w: number, h: number, x: number, y: number, z: number, c: number, k: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    env.add(m);
  };
  panel(7, 2, 0, 5, 3, 0xfff1cc, 3.2);
  panel(2, 7, -5, 0, 2.5, 0xffc766, 2.2);
  panel(2, 7, 5, 1, 2.5, 0xffffff, 2.6);
  panel(9, 9, 0, 0, -6, 0x5a2400, 1);
  const envMap = pmrem.fromScene(env, 0.04).texture;
  scene.environment = envMap;
  env.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
  pmrem.dispose();
  const key = new THREE.DirectionalLight(0xfff0d0, 1.1);
  scene.add(key, new THREE.AmbientLight(0xfff0e0, 0.9));

  // ── Drum on a stand ──
  const brass = new THREE.MeshStandardMaterial({ color: 0xe0b050, metalness: 1, roughness: 0.28, transparent: true });
  const lacquer = new THREE.MeshStandardMaterial({ color: new THREE.Color(data.accent).multiplyScalar(0.7), metalness: 0.4, roughness: 0.45, transparent: true });
  const glass = new THREE.MeshStandardMaterial({ color: 0xfff4dc, roughness: 0.1, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide });
  const rig = new THREE.Group();
  const drum = new THREE.Group();
  rig.add(drum);
  scene.add(rig);
  for (const x of [-DRUM_L / 2, 0, DRUM_L / 2]) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(DRUM_R, x === 0 ? 0.025 : 0.055, 12, 72), brass);
    m.rotation.y = Math.PI / 2;
    m.position.x = x;
    drum.add(m);
  }
  const rodGeo = new THREE.CylinderGeometry(0.02, 0.02, DRUM_L, 8);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const m = new THREE.Mesh(rodGeo, brass);
    m.rotation.z = Math.PI / 2;
    m.position.set(0, Math.cos(a) * DRUM_R, Math.sin(a) * DRUM_R);
    drum.add(m);
  }
  const spokeGeo = new THREE.CylinderGeometry(0.022, 0.022, DRUM_R * 2, 8);
  for (const x of [-DRUM_L / 2, DRUM_L / 2]) {
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(spokeGeo, brass);
      m.rotation.x = (i / 3) * Math.PI;
      m.position.x = x;
      drum.add(m);
    }
  }
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(DRUM_R * 0.98, DRUM_R * 0.98, DRUM_L, 48, 1, true), glass);
  shell.rotation.z = Math.PI / 2;
  drum.add(shell);
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, DRUM_L + 0.9, 12), brass);
  axle.rotation.z = Math.PI / 2;
  rig.add(axle);
  const hubGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.12, 20);
  const legGeo = new THREE.BoxGeometry(0.09, 2.05, 0.09);
  for (const sx of [-1, 1]) {
    const hub = new THREE.Mesh(hubGeo, brass);
    hub.rotation.z = Math.PI / 2;
    hub.position.x = sx * (DRUM_L / 2 + 0.4);
    rig.add(hub);
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, lacquer);
      leg.position.set(sx * (DRUM_L / 2 + 0.4), -0.97, sz * 0.33);
      leg.rotation.x = sz * 0.34;
      rig.add(leg);
    }
  }
  const base = new THREE.Mesh(new THREE.BoxGeometry(DRUM_L + 1.3, 0.14, 1.3), lacquer);
  base.position.y = -1.98;
  rig.add(base);

  // Small tickets tumbling inside the drum.
  const NT = 90;
  const tr = seeded(11);
  const mini = Array.from({ length: NT }, () => ({ x: (tr() - 0.5) * (DRUM_L - 0.3), spread: (tr() - 0.5) * 2, r: 0.25 + tr() * 0.85, layer: tr(), k: 0.4 + tr() * 0.6, ph: tr() * 6.28, ph2: tr() * 6.28 }));
  const miniMat = new THREE.MeshStandardMaterial({ metalness: 0.55, roughness: 0.35, transparent: true });
  const miniMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.15, 0.012), miniMat, NT);
  const miniCols = [0xffc24d, 0xdfe4ec, 0xcd7f45, 0xf1e4c4];
  for (let i = 0; i < NT; i++) miniMesh.setColorAt(i, new THREE.Color(miniCols[i % 4]!));
  rig.add(miniMesh);

  // ── Ticket ──
  const shape = ticketShape(TW, TH, 0.14, 0.22);
  const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 4, curveSegments: 24 });
  bodyGeo.center();
  const faceGeo = (back: boolean) => {
    const g = new THREE.ShapeGeometry(shape, 24);
    const uv = g.attributes.uv!;
    const p = g.attributes.position!;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) + TW / 2) / TW, (p.getY(i) + TH / 2) / TH);
    if (back) g.rotateY(Math.PI);
    g.translate(0, 0, back ? -0.0712 : 0.0712);
    return g;
  };
  const bodyMats = STYLES.map((st) => new THREE.MeshStandardMaterial(st.body));
  const backMats: (THREE.MeshStandardMaterial | null)[] = STYLES.map(() => null);
  const frontMats: (THREE.MeshStandardMaterial | null)[] = data.reveals.map(() => null);
  const ticket = new THREE.Group();
  const body = new THREE.Mesh(bodyGeo, bodyMats[0]!);
  const front = new THREE.Mesh(faceGeo(false));
  const back = new THREE.Mesh(faceGeo(true));
  ticket.add(body, front, back);
  scene.add(ticket);
  // Textures are made on first use, after the show's fonts have loaded.
  const useTicket = (i: number) => {
    const r = data.reveals[i]!;
    const si = styleIndex(r.rank);
    const st = STYLES[si]!;
    body.material = bodyMats[si]!;
    backMats[si] ??= new THREE.MeshStandardMaterial({ map: backTexture(data, st), ...st.face });
    frontMats[i] ??= new THREE.MeshStandardMaterial({ map: frontTexture(data, st, r.ticketNo), ...st.face });
    back.material = backMats[si]!;
    front.material = frontMats[i]!;
    return st;
  };

  // ── Glow, rays and confetti ──
  const glowTex = spriteTexture((g) => {
    const r = g.createRadialGradient(256, 256, 0, 256, 256, 256);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(0.35, "rgba(255,255,255,.4)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 512, 512);
  });
  const raysTex = spriteTexture((g) => {
    g.translate(256, 256);
    for (let i = 0; i < 18; i++) {
      g.rotate((Math.PI * 2) / 18);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(256, -26);
      g.lineTo(256, 26);
      g.closePath();
      const r = g.createLinearGradient(0, 0, 256, 0);
      r.addColorStop(0, "rgba(255,255,255,.9)");
      r.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = r;
      g.fill();
    }
  });
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  scene.add(glow);
  const rays = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: raysTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  scene.add(rays);
  const NC = 640;
  const cr = seeded(42);
  const bits = Array.from({ length: NC }, () => {
    const a = cr() * Math.PI * 2;
    const sp = 2.5 + cr() * 6.5;
    return { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.8 + 3, vz: (cr() - 0.3) * 5, sx: cr() * 9 + 2, sy: cr() * 9 + 2, sz: cr() * 6, ph: cr() * 6.28, d: cr() * 0.2 };
  });
  const confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.17), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, metalness: 0.35, roughness: 0.4 }), NC);
  confetti.frustumCulled = false;
  const palette = [0xff4d6d, 0xffd23f, 0x3ec1d3, 0x7bd389, 0xb388ff, 0xffffff, 0xff9f1c];
  for (let i = 0; i < NC; i++) confetti.setColorAt(i, new THREE.Color(palette[i % palette.length]!));
  scene.add(confetti);
  const dummy = new THREE.Object3D();

  // ── Timing taken from the show plan ──
  const rolls = plan.segments.filter((s) => s.kind === "roll");
  const spinEnd = (s: Segment) => s.start + (s.end - s.start) * 0.68;
  const flyEnd = (s: Segment) => s.start + (s.end - s.start) * 0.86;
  const flipStart = (s: Segment) => Math.max(flyEnd(s), s.end - 0.25);
  const FLIP = 0.37;
  const lastIndex = data.reveals.length - 1;
  /** Total drum angle: a slow idle turn, plus slow-fast-slow spins while each ticket rolls. */
  const drumAngle = (t: number) => {
    let a = t * IDLE_SPIN;
    for (const s of rolls) {
      const len = spinEnd(s) - s.start;
      const turns = Math.max(2.5, len * 1.3) * (s.i === lastIndex ? 1.4 : 1);
      a += turns * Math.PI * 2 * easeInOut((t - s.start) / len);
    }
    return a;
  };
  /** Where the drum is and how solid: low in the opening, centre stage while rolling, then away. */
  const drumPlace = (seg: Segment, t: number) => {
    const u = t - seg.start;
    if (seg.kind === "intro") return { ...INTRO, o: easeOut((u - 1.2) / 0.6) };
    if (seg.kind === "card") {
      if (seg.i !== 0) return { ...BELOW, o: 0 };
      const k = easeOut(u / 0.45);
      return { y: lerp(INTRO.y, BELOW.y, k), z: lerp(INTRO.z, BELOW.z, k), s: lerp(INTRO.s, BELOW.s, k), o: 1 - k };
    }
    if (seg.kind === "roll") {
      const k = easeOut(u / 0.5);
      const b = easeInOut((t - spinEnd(seg)) / ((seg.end - spinEnd(seg)) + 0.3));
      const y = lerp(lerp(BELOW.y, STAGE.y, k), AWAY.y, b);
      const z = lerp(lerp(BELOW.z, STAGE.z, k), AWAY.z, b);
      return { y, z, s: STAGE.s, o: k * lerp(1, 0.35, b) };
    }
    if (seg.kind === "reveal") return { ...AWAY, o: 0.35 * (1 - easeOut(u / 0.5)) };
    return { ...AWAY, o: 0 };
  };

  const layer: ShowLayer = (t) => {
    const seg = segmentAt(plan, t);
    const u = t - seg.start;

    // Drum
    const place = drumPlace(seg, t);
    rig.visible = place.o > 0.01;
    const angle = drumAngle(t);
    if (rig.visible) {
      rig.position.set(0, place.y, place.z);
      rig.scale.setScalar(place.s);
      brass.opacity = lacquer.opacity = miniMat.opacity = place.o;
      glass.opacity = 0.07 * place.o;
      const w = (drumAngle(t + 0.01) - drumAngle(t - 0.01)) / 0.02;
      const speed = clamp01((w - IDLE_SPIN) / 7);
      let settle = 0;
      if (seg.kind === "roll" && t > spinEnd(seg)) settle = Math.sin((t - spinEnd(seg)) * 9) * 0.05 * Math.exp(-(t - spinEnd(seg)) * 3);
      drum.rotation.x = angle + settle;
      const flying = seg.kind === "roll" && t > spinEnd(seg);
      for (let i = 0; i < NT; i++) {
        const b = mini[i]!;
        const ang = -Math.PI / 2 + b.spread * (0.75 + 2.4 * speed) + angle * 0.5 * b.k + Math.sin(t * 3 + b.ph) * 0.15 * speed;
        const r = lerp(1.08 - b.layer * 0.3, b.r, speed);
        dummy.position.set(b.x, Math.sin(ang) * r, Math.cos(ang) * r);
        dummy.rotation.set(b.ph + angle * b.k, b.ph2 + t * speed * 4, b.ph * 0.5);
        dummy.scale.setScalar(i === 0 && flying ? 0 : 1);
        dummy.updateMatrix();
        miniMesh.setMatrixAt(i, dummy.matrix);
      }
      miniMesh.instanceMatrix.needsUpdate = true;
    }

    // Ticket: which winner it belongs to, and where it is.
    let shown = -1;
    let reveal = -1;
    ticket.visible = false;
    if (seg.kind === "roll" && t >= spinEnd(seg)) shown = seg.i;
    else if (seg.kind === "reveal") shown = reveal = seg.i;
    else if (seg.kind === "card" && seg.i > 0 && u < 0.5) shown = seg.i - 1;
    else if (seg.kind === "finale" && u < 0.5) shown = lastIndex;
    let st = STYLES[3]!;
    if (shown >= 0) {
      st = useTicket(shown);
      ticket.visible = true;
      const roll = rolls.find((s) => s.i === shown)!;
      const fs = flipStart(roll);
      let x = 0, y = TICKET_Y, z = 0, rx = 0, ry = 0, rz = 0, s = 1;
      if (t < flyEnd(roll)) {
        // Out of the drum, turning, back first.
        const p = easeOut((t - spinEnd(roll)) / (flyEnd(roll) - spinEnd(roll)));
        const from = drumPlace(roll, spinEnd(roll));
        y = lerp(from.y, TICKET_Y, p) + Math.sin(p * Math.PI) * 0.9;
        z = lerp(from.z, 0, p);
        // Spins flat (in its own plane) so the number never shows before the flip.
        rz = (1 - p) * Math.PI * 4;
        ry = Math.PI + Math.sin(p * Math.PI) * 0.35;
        rx = Math.sin(p * Math.PI * 2) * 0.2;
        s = lerp(0.2, 1, p);
      } else if (t < fs) {
        // Hovering with the logo and draw name showing, trembling more and more.
        const h = t - flyEnd(roll);
        const tremble = clamp01(h / Math.max(0.2, fs - flyEnd(roll))) ** 2;
        ry = Math.PI + Math.sin(h * 1.5) * 0.14;
        x = Math.sin(t * 47) * 0.02 * tremble;
        rz = Math.sin(t * 39) * 0.03 * tremble;
      } else {
        // Flip to the number, then settle.
        const q = easeInOut((t - fs) / FLIP);
        const after = t - (fs + FLIP);
        ry = Math.PI + Math.PI * q + (after > 0 ? Math.sin(after * 7) * 0.25 * Math.exp(-after * 2.6) + Math.sin(after * 1.1) * 0.06 : 0);
        z = Math.sin(q * Math.PI) * 0.7;
        if (reveal >= 0) s = 1 + 0.1 * Math.sin(Math.min(1, u / 0.35) * Math.PI);
      }
      if (seg.kind === "card" || seg.kind === "finale") {
        // Leaves as the next part starts.
        const e = easeIn(u / 0.45);
        y += e * 2.5;
        z -= e * 2;
        s *= 1 - e;
        rz += e * 0.6;
      }
      ticket.position.set(x, y + Math.sin(t * 1.7) * 0.04, z);
      ticket.rotation.set(rx + 0.06 * Math.sin(t * 0.9), ry, rz);
      ticket.scale.setScalar(Math.max(0.0001, s));
    }

    // Light and confetti at the reveal, matched to the ticket.
    key.position.set(Math.sin(t * 0.8) * 5, 3.5, 5);
    const r = reveal >= 0 ? data.reveals[reveal]! : null;
    const ru = r ? u : -1;
    const burst = ru > 0 ? Math.exp(-ru * 1.4) : 0;
    const on = clamp01(ru / 0.3);
    const hover = shown >= 0 && seg.kind === "roll" ? 0.22 : 0;
    glow.visible = rays.visible = shown >= 0;
    if (glow.visible) {
      glow.material.color.setHex(st.glow);
      glow.material.opacity = hover + 0.95 * burst + 0.2 * on;
      glow.scale.setScalar(4.5 + 5.5 * burst);
      glow.position.set(0, ticket.position.y, -0.4);
      rays.material.color.setHex(st.glow);
      rays.material.opacity = 0.38 * on * (seg.kind === "reveal" ? 1 : 0);
      rays.scale.setScalar(9 + 2 * burst);
      rays.rotation.z = t * 0.15;
      rays.position.set(0, TICKET_Y, -2);
    }
    const count = r ? Math.min(NC, Math.round(st.confetti * (reveal === lastIndex ? 1.3 : 1))) : 0;
    confetti.visible = count > 0;
    if (confetti.visible) {
      confetti.count = count;
      const off = (reveal * 97) % NC;
      for (let i = 0; i < count; i++) {
        const b = bits[(i + off) % NC]!;
        const q = ru - b.d;
        if (q <= 0) dummy.scale.setScalar(0);
        else {
          const k = (1 - Math.exp(-1.6 * q)) / 1.6;
          dummy.position.set(b.vx * k + Math.sin(q * 3 + b.ph) * 0.25, TICKET_Y + b.vy * k - 1.25 * q, b.vz * k + 0.6);
          dummy.rotation.set(q * b.sx, q * b.sy, q * b.sz + b.ph);
          dummy.scale.setScalar(1);
        }
        dummy.updateMatrix();
        confetti.setMatrixAt(i, dummy.matrix);
      }
      confetti.instanceMatrix.needsUpdate = true;
    }

    if (!rig.visible && !ticket.visible && !confetti.visible) return null;
    camera.position.set(Math.sin(t * 0.45) * 0.12, Math.sin(t * 0.33) * 0.05, CAM_Z);
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    return canvas;
  };

  const dispose = () => {
    const seen = new Set<unknown>();
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Sprite || o instanceof THREE.InstancedMesh) {
        if (!seen.has(o.geometry)) {
          seen.add(o.geometry);
          o.geometry.dispose();
        }
      }
    });
    for (const m of [brass, lacquer, glass, miniMat, ...bodyMats, ...backMats, ...frontMats, glow.material, rays.material, confetti.material as THREE.Material]) {
      if (!m) continue;
      if ("map" in m && m.map instanceof THREE.Texture) m.map.dispose();
      m.dispose();
    }
    envMap.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };

  return { layer, dispose };
}
