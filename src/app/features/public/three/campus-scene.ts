import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * A small floating school campus built from simple shapes (no model files to download).
 * The camera glides between places; each place is where one feature lives.
 */

export interface CampusStop {
  key: string;
  /** camera position and the point it looks at */
  cam: [number, number, number];
  look: [number, number, number];
  /** where the feature card points to (undefined = follows the bus) */
  anchor?: [number, number, number];
}

export const CAMPUS_STOPS: CampusStop[] = [
  { key: 'dashboard', cam: [36, 31, 43], look: [0, 0, 0], anchor: [0, 13.6, -6] },
  { key: 'attendance', cam: [3, 15, 19], look: [-6, 3, -3], anchor: [-6.5, 4.8, -2.6] },
  { key: 'timetable', cam: [10, 14, 14], look: [0, 8, -5], anchor: [0, 10.2, -3.6] },
  { key: 'results', cam: [26, 12, 20], look: [11, 2.6, 1], anchor: [11, 7.2, 1] },
  { key: 'fees', cam: [-26, 11, 20], look: [-11.5, 2.4, 2], anchor: [-11.5, 7, 2] },
  { key: 'notices', cam: [-10, 7, 24], look: [-4.5, 2.2, 10], anchor: [-4.5, 3.9, 10] },
  { key: 'transport', cam: [18, 12, 30], look: [3, 1, 15] },
];

const C = {
  grass: 0x8fca72, grass2: 0x7dbb62, earth: 0x8a6a4c, earthDark: 0x6d5238, path: 0xeee6d3, road: 0x3c4858, line: 0xffffff,
  wall: 0xf3ede2, wall2: 0xe4dac8, roof: 0x1f4f92, trim: 0x1261d7, glass: 0x9fd1ff, door: 0x7a4f2c,
  tree: 0x3f9b5b, tree2: 0x5cb86f, trunk: 0x7b5534, bus: 0xffc12e, busDark: 0x2b3442, board: 0x2f6fd6, cork: 0xd9a96a,
  sky: 0xeaf4ff,
};

export class CampusScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.5, 400);
  private clock = new THREE.Clock();
  private bus!: THREE.Group;
  private busCurve!: THREE.CatmullRomCurve3;
  private kids: { mesh: THREE.Object3D; curve: THREE.Curve<THREE.Vector3>; speed: number; t: number }[] = [];
  private clockHand!: THREE.Object3D;
  private flag!: THREE.Mesh;
  private progress = 0;
  private beacons: { ring: THREE.Mesh; beam: THREE.Mesh; stop: number }[] = [];
  private activeStop = 0;
  private pointer = new THREE.Vector2();
  private pointerSmooth = new THREE.Vector2();
  private tmpV = new THREE.Vector3();
  private tmpL = new THREE.Vector3();
  private w = 1;
  private h = 1;
  /** extra framing: the campus sits to the right of the text on wide screens */
  shiftX = 0;
  /** where each feature card should point, in canvas pixels (updated every frame) */
  readonly anchors: { x: number; y: number; visible: boolean }[] = CAMPUS_STOPS.map(() => ({ x: 0, y: 0, visible: false }));

  constructor(private canvas: HTMLCanvasElement, opts: { lowPower: boolean }) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !opts.lowPower, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, opts.lowPower ? 1.25 : 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.shadowMap.enabled = !opts.lowPower;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.fog = new THREE.Fog(C.sky, 120, 260);
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.2;
    pm.dispose();
    this.build();
  }

  // ---------- building the campus ----------
  private mat(color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
    return new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0, ...extra });
  }
  private box(w: number, h: number, d: number, color: number | THREE.Material, x = 0, y = 0, z = 0, parent: THREE.Object3D = this.scene) {
    const small = Math.min(w, h, d);
    // soft edges on anything big enough to notice: it reads as a crafted model instead of raw boxes
    const geo = small > 0.3 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(0.18, small * 0.22)) : new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Mesh(geo, typeof color === 'number' ? this.mat(color) : color);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  private build(): void {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0xe6f2ff, 0x8fc77f, 1.05));
    const sun = new THREE.DirectionalLight(0xfff4e0, 2.6);
    sun.position.set(-18, 34, 22);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 90 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    s.add(sun);
    const fill = new THREE.DirectionalLight(0xbfdcff, 0.7);
    fill.position.set(20, 10, -10);
    s.add(fill);

    // the floating island
    const island = new THREE.Mesh(new THREE.CylinderGeometry(25, 23.5, 1.6, 64), this.mat(C.grass));
    island.position.y = -0.8; island.receiveShadow = true; s.add(island);
    const cliff = new THREE.Mesh(new THREE.CylinderGeometry(23.4, 17, 5, 48, 1, true), this.mat(C.earth, { side: THREE.DoubleSide }));
    cliff.position.y = -4.1; s.add(cliff);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(17, 7, 40), this.mat(C.earthDark));
    tip.rotation.x = Math.PI; tip.position.y = -10.1; s.add(tip);

    // paths and the road
    const pathMat = this.mat(C.path);
    const flat = (w: number, d: number, x: number, z: number, m: THREE.Material, ry = 0, y = 0.02) => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
      p.rotation.set(-Math.PI / 2, 0, ry); p.position.set(x, y, z); p.receiveShadow = true; s.add(p); return p;
    };
    flat(3.2, 13, 0, 6.5, pathMat);                // gate to main door
    flat(26, 3, 0, 3.6, pathMat);                  // between the buildings
    this.busCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-22, 0, 16), new THREE.Vector3(-8, 0, 15.6), new THREE.Vector3(0, 0, 15.2), new THREE.Vector3(8, 0, 15.6),
      new THREE.Vector3(16, 0, 14.5), new THREE.Vector3(21, 0, 9), new THREE.Vector3(22, 0, 0), new THREE.Vector3(19.5, 0, -10),
      new THREE.Vector3(10, 0, -18), new THREE.Vector3(-4, 0, -19.5), new THREE.Vector3(-16, 0, -14), new THREE.Vector3(-21.5, 0, -2),
      new THREE.Vector3(-21.5, 0, 9),
    ].map(v => v.multiplyScalar(0.92)), true, 'catmullrom', 0.5);
    const roadGeo = new THREE.TubeGeometry(this.busCurve, 220, 1.6, 2, true);
    roadGeo.scale(1, 0.02, 1);
    const road = new THREE.Mesh(roadGeo, this.mat(C.road, { roughness: 0.95 }));
    road.position.y = 0.03; road.receiveShadow = true; s.add(road);
    for (let i = 0; i < 70; i++) {                 // dashed middle line
      const t = i / 70, p = this.busCurve.getPointAt(t), tg = this.busCurve.getTangentAt(t);
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.8), this.mat(C.line, { emissive: 0x333333 }));
      dash.rotation.x = -Math.PI / 2; dash.rotation.z = -Math.atan2(tg.x, tg.z) + Math.PI; dash.position.set(p.x, 0.07, p.z); s.add(dash);
    }

    // main school with a clock tower
    const main = new THREE.Group(); main.position.set(0, 0, -6); s.add(main);
    this.box(20, 5.2, 6, C.wall, 0, 2.6, 0, main);
    this.box(20.6, 0.5, 6.6, C.trim, 0, 5.45, 0, main);
    this.box(20, 0.25, 6.2, C.wall2, 0, 2.7, 0, main);
    this.windows(main, 20, [1.4, 3.9], 3.05, 8);
    this.box(3.2, 3.4, 1, C.wall, 0, 1.7, 3.3, main);                           // porch
    this.box(1.6, 2.4, 0.2, C.door, 0, 1.2, 3.85, main);
    this.box(3.8, 0.35, 1.6, C.trim, 0, 3.55, 3.3, main);
    // tower
    this.box(4.2, 5.5, 4.2, C.wall, 0, 8, 0, main);
    this.box(4.8, 0.4, 4.8, C.trim, 0, 10.9, 0, main);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 2.8, 4), this.mat(C.roof));
    roof.rotation.y = Math.PI / 4; roof.position.set(0, 12.5, 0); roof.castShadow = true; main.add(roof);
    const face = new THREE.Mesh(new THREE.CircleGeometry(1.35, 40), this.mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.25 }));
    face.position.set(0, 8.4, 2.12); main.add(face);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.12, 8, 40), this.mat(C.trim));
    ring.position.copy(face.position); main.add(ring);
    for (let i = 0; i < 12; i++) {
      const tick = this.box(0.08, 0.28, 0.05, 0x1d2b40, 0, 0, 0, main);
      const a = (i / 12) * Math.PI * 2; tick.position.set(Math.sin(a) * 1.1, 8.4 + Math.cos(a) * 1.1, 2.15); tick.rotation.z = -a; tick.castShadow = false;
    }
    const hand = new THREE.Group(); hand.position.set(0, 8.4, 2.18); main.add(hand);
    const h1 = this.box(0.12, 0.95, 0.04, 0x1d2b40, 0, 0.42, 0, hand); h1.castShadow = false;
    const hour = new THREE.Group(); hour.position.copy(hand.position); hour.rotation.z = -2.1; main.add(hour);
    const h2 = this.box(0.14, 0.6, 0.04, 0x1d2b40, 0, 0.26, 0, hour); h2.castShadow = false;
    this.clockHand = hand;
    // flag
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 6, 8), this.mat(0xcfd8e3, { metalness: 0.4, roughness: 0.4 }));
    pole.position.set(4.6, 3, 9); pole.castShadow = true; s.add(pole);
    this.flag = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.1, 12, 4), this.mat(C.trim, { side: THREE.DoubleSide }));
    this.flag.position.set(5.5, 5.3, 9); this.flag.castShadow = true; s.add(this.flag);

    // office (fees) and library (results)
    this.house(-11.5, 2, 7, 4.2, 6, 0x2e9a6b, 'office');
    this.house(11, 1, 7.5, 4.6, 6.5, 0x8a5cf6, 'library');

    // gate and the notice board
    this.box(0.7, 3, 0.7, C.wall2, -2.4, 1.5, 12.4); this.box(0.7, 3, 0.7, C.wall2, 2.4, 1.5, 12.4);
    this.box(5.6, 0.55, 0.8, C.trim, 0, 3.2, 12.4);
    for (const x of [-13, -9, -5.5, 5.5, 9, 13]) this.box(3.2, 0.9, 0.35, C.wall2, x, 0.45, 12.4);   // low wall
    const board = new THREE.Group(); board.position.set(-4.5, 0, 10); board.rotation.y = 0.25; s.add(board);
    this.box(0.18, 2.4, 0.18, C.trunk, -1.3, 1.2, 0, board); this.box(0.18, 2.4, 0.18, C.trunk, 1.3, 1.2, 0, board);
    this.box(3, 1.8, 0.2, C.cork, 0, 2.4, 0, board);
    const notes = [0xffffff, 0xffe08a, 0xbfe3ff, 0xffc9b5];
    notes.forEach((n, i) => { const p = this.box(0.55, 0.62, 0.04, n, -0.9 + i * 0.6, 2.45 + (i % 2) * 0.18, 0.12, board); p.rotation.z = (i - 1.5) * 0.08; p.castShadow = false; });

    // a sports court behind the school
    const court = new THREE.Mesh(new THREE.PlaneGeometry(11, 5.6), this.mat(0x4f9bd9));
    court.rotation.x = -Math.PI / 2; court.position.set(0, 0.05, -12.6); court.receiveShadow = true; s.add(court);
    const courtLine = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.25, 40), this.mat(0xffffff));
    courtLine.rotation.x = -Math.PI / 2; courtLine.position.set(0, 0.07, -12.6); s.add(courtLine);
    for (const x of [-5.1, 5.1]) { this.box(0.14, 2.6, 0.14, 0xdfe6ee, x, 1.3, -12.6); this.box(0.1, 0.8, 1.2, 0xffffff, x * 0.97, 2.6, -12.6); }

    // trees
    const spots: [number, number, number][] = [[-17, 6, 1.1], [-16, -6, 1.3], [-13, -12, 1], [-6, -13, 1.2], [16, 7, 1.2], [17, -3, 1], [4, -14, 1.1], [-18, 13, 0.9], [17, 13, 0.9],
      [-7, 8, 0.8], [7, 8, 0.8], [-9, -16.5, 0.8], [8, -16.5, 0.9], [-15.5, 1, 0.9], [15.5, 0, 0.85], [0, 21, 1], [-9, 21, 0.9], [9, 21.5, 1.1]];
    spots.forEach(([x, z, k], i) => this.tree(x, z, k, i));

    // the bus
    this.bus = new THREE.Group(); s.add(this.bus);
    const body = this.box(2.2, 1.9, 5, C.bus, 0, 1.25, 0, this.bus);
    (body.material as THREE.MeshStandardMaterial).roughness = 0.5;
    this.box(2.25, 0.18, 5.05, C.busDark, 0, 0.42, 0, this.bus);
    this.box(2.26, 0.7, 4.2, new THREE.MeshStandardMaterial({ color: 0x23344d, roughness: 0.15, metalness: 0.3 }), 0, 1.6, -0.25, this.bus);
    this.box(2, 0.65, 0.06, new THREE.MeshStandardMaterial({ color: 0x23344d, roughness: 0.1 }), 0, 1.6, 2.52, this.bus);
    for (const [x, z] of [[-1.05, 1.6], [1.05, 1.6], [-1.05, -1.6], [1.05, -1.6]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.32, 16), this.mat(0x1e2530));
      w.rotation.z = Math.PI / 2; w.position.set(x, 0.42, z); w.castShadow = true; this.bus.add(w);
    }
    const lampMat = this.mat(0xfff1c2, { emissive: 0xffe6a0, emissiveIntensity: 0.8 });
    this.box(0.35, 0.2, 0.05, lampMat, -0.7, 0.75, 2.52, this.bus).castShadow = false;
    this.box(0.35, 0.2, 0.05, lampMat, 0.7, 0.75, 2.52, this.bus).castShadow = false;

    // a glowing ring and a beam of light where each feature lives
    const beamGeo = new THREE.CylinderGeometry(0.9, 0.9, 14, 24, 1, true);
    beamGeo.translate(0, 7, 0);
    CAMPUS_STOPS.forEach((st, k) => {
      if (!st.anchor || st.key === 'dashboard') return;
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.45, 48), new THREE.MeshBasicMaterial({ color: 0x3aa0ff, transparent: true, opacity: 0.0, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(st.anchor[0], 0.09, st.anchor[2] + (st.key === 'attendance' || st.key === 'timetable' ? 3.6 : st.key === 'notices' ? 1.4 : 4.6));
      const beam = new THREE.Mesh(beamGeo, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uColor: { value: new THREE.Color(0x4fb0ff) }, uOpacity: { value: 0 } },
        vertexShader: 'varying float vY; void main(){ vY = position.y / 14.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 uColor; uniform float uOpacity; varying float vY; void main(){ gl_FragColor = vec4(uColor, uOpacity * pow(1.0 - vY, 2.2) * 0.55); }',
      }));
      beam.position.copy(ring.position);
      this.scene.add(ring, beam);
      this.beacons.push({ ring, beam, stop: k });
    });

    // students walking around
    const tops = [0x1261d7, 0xf28b5b, 0x22b07d, 0x8a5cf6, 0xffb547, 0xe2557a];
    const walks: THREE.Curve<THREE.Vector3>[] = [
      new THREE.LineCurve3(new THREE.Vector3(-0.8, 0, 12), new THREE.Vector3(-0.8, 0, 0.8)),
      new THREE.LineCurve3(new THREE.Vector3(0.8, 0, 1), new THREE.Vector3(0.8, 0, 11.5)),
      new THREE.LineCurve3(new THREE.Vector3(-11, 0, 3.4), new THREE.Vector3(10, 0, 3.4)),
      new THREE.LineCurve3(new THREE.Vector3(9.5, 0, 4.1), new THREE.Vector3(-10, 0, 4.1)),
      new THREE.EllipseCurve(11, -9.5, 5.85, 3.9, 0, Math.PI * 2, false, 0) as unknown as THREE.Curve<THREE.Vector3>,
    ];
    for (let i = 0; i < 12; i++) {
      const kid = new THREE.Group();
      const top = this.box(0.42, 0.55, 0.3, tops[i % tops.length], 0, 0.62, 0, kid);
      const legs = this.box(0.36, 0.38, 0.26, 0x23344d, 0, 0.19, 0, kid);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), this.mat([0xc98b62, 0x8b5a3c, 0xe0a47c][i % 3]));
      head.position.y = 1.1; head.castShadow = true; kid.add(head);
      top.castShadow = legs.castShadow = true;
      kid.scale.setScalar(1.15);
      s.add(kid);
      const curve = walks[i % walks.length];
      this.kids.push({ mesh: kid, curve, speed: 0.018 + (i % 4) * 0.006, t: (i * 0.173) % 1 });
    }
  }

  private windows(parent: THREE.Object3D, width: number, rows: number[], z: number, perRow: number) {
    const glass = new THREE.MeshStandardMaterial({ color: C.glass, roughness: 0.15, metalness: 0.2, emissive: 0x3c7bd1, emissiveIntensity: 0.12 });
    const frame = this.mat(0xffffff);
    for (const y of rows) for (let i = 0; i < perRow; i++) {
      const x = -width / 2 + (i + 0.5) * (width / perRow);
      if (Math.abs(x) < 2 && y < 3) continue;           // the porch
      this.box(1.5, 1.35, 0.1, frame, x, y, z - 0.03, parent).castShadow = false;
      this.box(1.25, 1.1, 0.12, glass, x, y, z, parent).castShadow = false;
    }
  }

  private house(x: number, z: number, w: number, h: number, d: number, accent: number, kind: 'office' | 'library') {
    const g = new THREE.Group(); g.position.set(x, 0, z); this.scene.add(g);
    this.box(w, h, d, C.wall, 0, h / 2, 0, g);
    // a pitched roof: a triangle pushed along the building's length
    const tri = new THREE.Shape();
    tri.moveTo(-d / 2 - 0.45, 0); tri.lineTo(d / 2 + 0.45, 0); tri.lineTo(0, 1.9); tri.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(tri, { depth: w + 0.6, bevelEnabled: false });
    roofGeo.translate(0, 0, -(w + 0.6) / 2);
    const roof = new THREE.Mesh(roofGeo, this.mat(C.roof));
    roof.rotation.y = Math.PI / 2; roof.position.y = h + 0.15; roof.castShadow = true; g.add(roof);
    this.box(w + 0.3, 0.35, d + 0.3, accent, 0, h, 0, g);
    this.box(1.3, 2.2, 0.15, C.door, 0, 1.1, d / 2 + 0.05, g);
    const glass = new THREE.MeshStandardMaterial({ color: C.glass, roughness: 0.15, emissive: 0x3c7bd1, emissiveIntensity: 0.12 });
    for (const wx of [-w / 2 + 1.4, w / 2 - 1.4]) this.box(1.5, 1.3, 0.12, glass, wx, 2.2, d / 2 + 0.05, g).castShadow = false;
    // a sign over the door
    this.box(3, 0.6, 0.12, accent, 0, 3.2, d / 2 + 0.08, g).castShadow = false;
    if (kind === 'library') {
      for (let i = 0; i < 4; i++) this.box(0.3, 2.2, 0.3, 0xffffff, -2.7 + i * 1.8, 1.1, d / 2 + 0.6, g);   // columns
    } else {
      this.box(1.6, 0.9, 0.9, 0xe9e1d2, w / 2 + 0.9, 0.45, 1, g);                                      // a bench
    }
  }

  private tree(x: number, z: number, k: number, i: number) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(k); this.scene.add(g);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 1.6, 6), this.mat(C.trunk));
    trunk.position.y = 0.8; trunk.castShadow = true; g.add(trunk);
    const round = i % 3 !== 0;
    const crown = round
      ? new THREE.Mesh(new THREE.IcosahedronGeometry(1.35, 0), this.mat(i % 2 ? C.tree : C.tree2))
      : new THREE.Mesh(new THREE.ConeGeometry(1.2, 3, 7), this.mat(C.tree));
    crown.position.y = round ? 2.5 : 2.9; crown.castShadow = true; g.add(crown);
  }

  // ---------- running ----------
  resize(w: number, h: number): void {
    this.w = Math.max(1, w); this.h = Math.max(1, h);
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
  }

  /** 0 … (stops − 1): fractional values blend between two places */
  setProgress(p: number): void { this.progress = Math.max(0, Math.min(CAMPUS_STOPS.length - 1, p)); }
  setPointer(x: number, y: number): void { this.pointer.set(x, y); }
  /** which feature is shown: its place glows */
  setActive(i: number): void { this.activeStop = i; }

  /** Draws one frame. dt in seconds. */
  render(dt: number, animate: boolean): void {
    const t = this.clock.getElapsedTime();
    if (animate) {
      this.clockHand.rotation.z = -t * 0.35;
      const pos = this.flag.geometry.attributes['position'] as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) + 0.9;
        pos.setZ(i, Math.sin(x * 2.6 - t * 4) * 0.12 * x);
      }
      pos.needsUpdate = true;
      for (const k of this.kids) {
        k.t = (k.t + k.speed * dt) % 1;
        const tt = k.t < 0.5 ? k.t * 2 : 2 - k.t * 2;     // walk there and back
        const p2 = k.curve.getPoint(tt) as THREE.Vector3 | THREE.Vector2;
        const p = (p2 as THREE.Vector3).z !== undefined ? (p2 as THREE.Vector3) : new THREE.Vector3((p2 as THREE.Vector2).x, 0, (p2 as THREE.Vector2).y);
        const nextRaw = k.curve.getPoint(Math.min(1, tt + 0.01)) as any;
        const n = nextRaw.z !== undefined ? nextRaw : { x: nextRaw.x, z: nextRaw.y };
        k.mesh.position.set(p.x, Math.abs(Math.sin(t * 9 + k.t * 40)) * 0.06, p.z);
        const dir = k.t < 0.5 ? 1 : -1;
        k.mesh.rotation.y = Math.atan2((n.x - p.x) * dir, (n.z - p.z) * dir);
      }
    }
    for (const b of this.beacons) {
      const on = b.stop === this.activeStop || this.activeStop === 0;
      const target = on ? (this.activeStop === 0 ? 0.55 : 1) : 0.12;
      const m = b.ring.material as THREE.MeshBasicMaterial, u = (b.beam.material as THREE.ShaderMaterial).uniforms['uOpacity'];
      m.opacity += (target * 0.9 - m.opacity) * Math.min(1, dt * 5);
      u.value += ((on ? target : 0) - u.value) * Math.min(1, dt * 5);
      const pulse = 1 + 0.18 * Math.sin(t * 3 + b.stop);
      b.ring.scale.setScalar(on ? pulse : 1);
    }
    const busT = (t * 0.018) % 1;
    const bp = this.busCurve.getPointAt(busT), bt = this.busCurve.getTangentAt(busT);
    this.bus.position.copy(bp);
    this.bus.rotation.y = Math.atan2(bt.x, bt.z);

    // camera: blend between the two nearest stops
    const i = Math.floor(this.progress), f = this.progress - i;
    const a = CAMPUS_STOPS[i], b = CAMPUS_STOPS[Math.min(i + 1, CAMPUS_STOPS.length - 1)];
    const e = f * f * (3 - 2 * f);
    // the transport stop follows the bus from outside the island, looking in
    const out = Math.hypot(bp.x, bp.z) || 1, ox = bp.x / out, oz = bp.z / out;
    const follow = (s: CampusStop, which: 'cam' | 'look'): [number, number, number] =>
      s.key !== 'transport' ? s[which] : which === 'cam' ? [bp.x + ox * 14 - oz * 6, 9, bp.z + oz * 14 + ox * 6] : [bp.x * 0.85, 1, bp.z * 0.85];
    // feature stops are pulled back a little so the place is seen with its surroundings
    const away = (s: CampusStop, c: [number, number, number], l: [number, number, number]): [number, number, number] =>
      s.key === 'dashboard' ? c : [l[0] + (c[0] - l[0]) * 1.4, l[1] + (c[1] - l[1]) * 1.4, l[2] + (c[2] - l[2]) * 1.4];
    const la = follow(a, 'look'), lb = follow(b, 'look');
    const ca = away(a, follow(a, 'cam'), la), cb = away(b, follow(b, 'cam'), lb);
    // a gentle rise between places, so the camera arcs instead of sliding through buildings
    const lift = Math.sin(Math.PI * e) * 6;
    this.tmpV.set(ca[0] + (cb[0] - ca[0]) * e, ca[1] + (cb[1] - ca[1]) * e + lift, ca[2] + (cb[2] - ca[2]) * e);
    this.tmpL.set(la[0] + (lb[0] - la[0]) * e, la[1] + (lb[1] - la[1]) * e, la[2] + (lb[2] - la[2]) * e);
    this.pointerSmooth.lerp(this.pointer, Math.min(1, dt * 4));
    this.tmpV.x += this.pointerSmooth.x * 1.6;
    this.tmpV.y += this.pointerSmooth.y * 1.0;
    const aspect = this.w / this.h;
    if (aspect < 1.25) this.tmpV.sub(this.tmpL).multiplyScalar(Math.pow(1.25 / aspect, 0.85)).add(this.tmpL);   // tall phones: step back
    this.camera.position.copy(this.tmpV);
    this.camera.lookAt(this.tmpL);
    // shift the picture sideways without moving the camera (keeps text space on the left)
    this.camera.setViewOffset(this.w, this.h, -this.shiftX * this.w, 0, this.w, this.h);

    this.renderer.render(this.scene, this.camera);

    // feature card anchors in canvas pixels
    CAMPUS_STOPS.forEach((s, k) => {
      const v = s.anchor ? this.tmpV.set(...s.anchor) : this.tmpV.set(bp.x, 3.4, bp.z);
      v.project(this.camera);
      const r = this.anchors[k];
      r.x = (v.x * 0.5 + 0.5) * this.w;
      r.y = (-v.y * 0.5 + 0.5) * this.h;
      r.visible = v.z < 1;
    });
  }

  dispose(): void {
    this.scene.traverse(o => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach(x => x.dispose()); else mat?.dispose();
    });
    this.renderer.dispose();
  }
}
