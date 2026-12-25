import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * The old school office turns into the new one.
 * A warm shelf of box files and registers; the pages fly out into a laptop and the whole room
 * changes from lamp-lit paper to a calm digital night, ending on a live school overview.
 * Everything is driven by one number (scroll progress 0…1), so scrolling back plays it backwards.
 */

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
const span = (p: number, a: number, b: number) => ease((p - a) / (b - a));

const WARM_BG = new THREE.Color(0xf1e2c4), COOL_BG = new THREE.Color(0x0b1a33);
const SHEETS = 64;

export interface ArchiveStats { students: number; present: number; fees: number; reports: number }

export class ArchiveScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
  private clock = new THREE.Clock();
  private w = 1;
  private h = 1;
  shiftX = 0;
  private p = 0;

  private shelf = new THREE.Group();
  private oldMats: THREE.MeshStandardMaterial[] = [];
  private files: { mesh: THREE.Object3D; start: number; home: THREE.Vector3 }[] = [];
  private sheets!: THREE.InstancedMesh;
  private sheetData: { from: THREE.Vector3; ctrl: THREE.Vector3; start: number; spin: number }[] = [];
  private laptop = new THREE.Group();
  private lid = new THREE.Group();
  private screenCanvas = document.createElement('canvas');
  private screenTex!: THREE.CanvasTexture;
  private screenState = '';
  private cards: { mesh: THREE.Mesh; to: THREE.Vector3; start: number }[] = [];
  private hemi!: THREE.HemisphereLight;
  private key!: THREE.SpotLight;
  private glow!: THREE.PointLight;
  private dust!: THREE.Points;
  private floor!: THREE.Mesh;
  private dummy = new THREE.Object3D();
  private target = new THREE.Vector3();
  private stats: ArchiveStats = { students: 1240, present: 1186, fees: 92, reports: 38 };

  constructor(canvas: HTMLCanvasElement, opts: { lowPower: boolean }) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !opts.lowPower, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, opts.lowPower ? 1.25 : 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = !opts.lowPower;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.background = WARM_BG.clone();
    this.scene.fog = new THREE.Fog(WARM_BG.clone(), 30, 70);
    this.build();
  }

  // ---------- textures drawn on the fly (no image downloads) ----------
  private labelTexture(title: string, year: string, tone: string): THREE.CanvasTexture {
    const c = document.createElement('canvas'); c.width = 128; c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = tone; g.fillRect(0, 0, 128, 256);
    // worn edges
    const grad = g.createLinearGradient(0, 0, 128, 0);
    grad.addColorStop(0, 'rgba(0,0,0,.25)'); grad.addColorStop(.15, 'rgba(0,0,0,0)'); grad.addColorStop(.85, 'rgba(0,0,0,0)'); grad.addColorStop(1, 'rgba(0,0,0,.25)');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 256);
    g.fillStyle = '#f3e7c9'; g.fillRect(18, 30, 92, 120);
    g.strokeStyle = 'rgba(90,60,30,.45)'; g.lineWidth = 2; g.strokeRect(18, 30, 92, 120);
    g.save(); g.translate(64, 90); g.rotate(-Math.PI / 2);
    g.fillStyle = '#3c2f22'; g.font = '600 20px Georgia, serif'; g.textAlign = 'center'; g.fillText(title, 0, -4);
    g.font = 'italic 16px Georgia, serif'; g.fillStyle = '#6b5640'; g.fillText(year, 0, 18);
    g.restore();
    g.fillStyle = '#20150d'; g.beginPath(); g.arc(64, 200, 13, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#c9b48a'; g.lineWidth = 4; g.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }

  private paperTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas'); c.width = 128; c.height = 160;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fbf4e2'; g.fillRect(0, 0, 128, 160);
    g.strokeStyle = 'rgba(80,110,160,.35)'; g.lineWidth = 1;
    for (let y = 26; y < 160; y += 11) { g.beginPath(); g.moveTo(10, y); g.lineTo(118, y); g.stroke(); }
    g.strokeStyle = 'rgba(200,70,70,.5)'; g.beginPath(); g.moveTo(22, 0); g.lineTo(22, 160); g.stroke();
    g.fillStyle = 'rgba(40,40,60,.55)';
    for (let y = 22; y < 150; y += 11) g.fillRect(28, y - 6, 30 + ((y * 37) % 60), 3);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  private cardTexture(kind: 'attendance' | 'fees' | 'report'): THREE.CanvasTexture {
    const c = document.createElement('canvas'); c.width = 420; c.height = 240;
    const g = c.getContext('2d')!;
    const r = 30;
    g.fillStyle = 'rgba(255,255,255,.96)';
    g.beginPath(); g.roundRect(4, 4, 412, 232, r); g.fill();
    g.strokeStyle = 'rgba(120,170,255,.6)'; g.lineWidth = 3; g.stroke();
    g.font = '600 26px "Inter Tight", system-ui, sans-serif'; g.fillStyle = '#5b6f8c';
    const title = { attendance: 'Attendance today', fees: 'Fees collected', report: 'Term reports' }[kind];
    g.fillText(title, 32, 56);
    g.font = '700 64px "Inter Tight", system-ui, sans-serif'; g.fillStyle = '#102442';
    g.fillText({ attendance: '96%', fees: '92%', report: '38 / 40' }[kind], 32, 140);
    const col = { attendance: '#22b07d', fees: '#1261d7', report: '#8a5cf6' }[kind];
    g.fillStyle = '#e7eef8'; g.beginPath(); g.roundRect(32, 172, 356, 18, 9); g.fill();
    g.fillStyle = col; g.beginPath(); g.roundRect(32, 172, 356 * ({ attendance: .96, fees: .92, report: .95 }[kind]), 18, 9); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }

  /** The laptop screen: first an import counter, then the school overview. */
  private drawScreen(phase: 'off' | 'import' | 'live', done: number): void {
    const state = phase + ':' + done;
    if (state === this.screenState) return;
    this.screenState = state;
    const c = this.screenCanvas, g = c.getContext('2d')!, W = c.width, H = c.height;
    const font = (w: number, s: number) => `${w} ${s}px "Inter Tight", system-ui, sans-serif`;
    if (phase === 'off') {
      const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#0c1424'); gr.addColorStop(1, '#16233a');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    } else if (phase === 'import') {
      const gr = g.createRadialGradient(W / 2, 0, 50, W / 2, H / 2, W * 0.8); gr.addColorStop(0, '#1d6ae0'); gr.addColorStop(1, '#071f4d');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.fillStyle = '#fff'; g.textAlign = 'center';
      g.font = font(700, 64); g.fillText('EduCore', W / 2, H / 2 - 40);
      g.font = font(500, 28); g.fillStyle = '#c5e8ff'; g.fillText(`Bringing in school records  ·  ${done} / ${SHEETS}`, W / 2, H / 2 + 14);
      g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.roundRect(W * 0.2, H / 2 + 50, W * 0.6, 12, 6); g.fill();
      g.fillStyle = '#62daff'; g.beginPath(); g.roundRect(W * 0.2, H / 2 + 50, W * 0.6 * done / SHEETS, 12, 6); g.fill();
      g.textAlign = 'left';
    } else {
      g.fillStyle = '#eef4fd'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#0a244c'; g.fillRect(0, 0, 210, H);
      g.fillStyle = '#fff'; g.font = font(700, 30); g.fillText('EduCore', 28, 58);
      ['Overview', 'Students', 'Attendance', 'Timetable', 'Results', 'Fees', 'Transport'].forEach((s, i) => {
        if (i === 0) { g.fillStyle = '#1967de'; g.beginPath(); g.roundRect(16, 92, 178, 44, 10); g.fill(); }
        g.fillStyle = i === 0 ? '#fff' : '#b9d2f3'; g.font = font(500, 21); g.fillText(s, 32, 121 + i * 52);
      });
      g.fillStyle = '#102442'; g.font = font(700, 34); g.fillText('School overview', 250, 66);
      g.fillStyle = '#58708f'; g.font = font(500, 20); g.fillText('Today · all classes', 250, 96);
      const tiles: [string, string, string][] = [['Students', this.stats.students.toLocaleString(), '#1561d9'], ['Present', `${this.stats.present.toLocaleString()}`, '#fff'], ['Fees paid', this.stats.fees + '%', '#fff'], ['Reports', `${this.stats.reports}/40`, '#fff']];
      tiles.forEach(([l, v, bg], i) => {
        const x = 250 + i * 190, y = 124;
        g.fillStyle = bg; g.beginPath(); g.roundRect(x, y, 172, 112, 16); g.fill();
        g.fillStyle = i ? '#58708f' : '#d6e6ff'; g.font = font(500, 20); g.fillText(l, x + 18, y + 38);
        g.fillStyle = i ? '#102442' : '#fff'; g.font = font(700, 40); g.fillText(v, x + 18, y + 88);
      });
      // attendance this week
      g.fillStyle = '#fff'; g.beginPath(); g.roundRect(250, 256, 470, 340, 16); g.fill();
      g.fillStyle = '#102442'; g.font = font(600, 22); g.fillText('Attendance this week', 274, 296);
      [0.93, 0.95, 0.91, 0.96, 0.97].forEach((v, i) => {
        const bh = 220 * v, x = 290 + i * 84;
        const gr = g.createLinearGradient(0, 560 - bh, 0, 560); gr.addColorStop(0, '#3d8cff'); gr.addColorStop(1, '#1561d9');
        g.fillStyle = gr; g.beginPath(); g.roundRect(x, 560 - bh, 48, bh, 10); g.fill();
        g.fillStyle = '#58708f'; g.font = font(500, 18); g.fillText(['Mon', 'Tue', 'Wed', 'Thu', 'Fri'][i], x + 6, 586);
      });
      // latest activity
      g.fillStyle = '#fff'; g.beginPath(); g.roundRect(740, 256, 270, 340, 16); g.fill();
      g.fillStyle = '#102442'; g.font = font(600, 22); g.fillText('Just now', 762, 296);
      [['Class 9A marked', '#22b07d'], ['Fee receipt #0501', '#1261d7'], ['Term report sent', '#8a5cf6'], ['Bus 04 on route', '#f2a93b']].forEach(([s, col], i) => {
        const y = 338 + i * 62;
        g.fillStyle = col; g.beginPath(); g.arc(774, y - 7, 8, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#304664'; g.font = font(500, 19); g.fillText(s, 792, y);
      });
    }
    this.screenTex.needsUpdate = true;
  }

  // ---------- building ----------
  private oldMat(color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, transparent: true, ...extra });
    this.oldMats.push(m);
    return m;
  }

  private build(): void {
    const s = this.scene;
    this.hemi = new THREE.HemisphereLight(0xffe7c2, 0x6b4a2e, 1.2);
    s.add(this.hemi);
    this.key = new THREE.SpotLight(0xffc98a, 220, 60, Math.PI / 5, 0.6, 1.6);
    this.key.position.set(-6, 14, 12);
    this.key.target.position.set(0, 3, 0);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    this.key.shadow.bias = -0.0005;
    s.add(this.key, this.key.target);
    this.glow = new THREE.PointLight(0x5fb4ff, 0, 18, 1.5);
    this.glow.position.set(3.2, 3, 5.5);
    s.add(this.glow);

    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: 0xd9c3a0, roughness: 1 }));
    this.floor.rotation.x = -Math.PI / 2; this.floor.receiveShadow = true; s.add(this.floor);

    // shelf
    const wood = this.oldMat(0x7a5232, { roughness: 0.7 });
    const plank = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, 0.04), wood);
      m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; this.shelf.add(m);
    };
    plank(9.4, 0.25, 2.2, 0, 0.12, 0); plank(9.4, 0.22, 2.2, 0, 2.55, 0); plank(9.4, 0.22, 2.2, 0, 5.0, 0); plank(9.6, 0.3, 2.4, 0, 7.45, 0);
    plank(0.26, 7.6, 2.2, -4.7, 3.8, 0); plank(0.26, 7.6, 2.2, 4.7, 3.8, 0); plank(9.4, 7.4, 0.12, 0, 3.75, -1.05);
    s.add(this.shelf);
    this.shelf.position.set(-0.8, 0, -2);

    const tones = ['#8b6a43', '#4f6680', '#6f7a52', '#9c5b45', '#5e5170', '#7d6b4a'];
    const titles = ['Attendance', 'Fees', 'Results', 'Admissions', 'Timetable', 'Transport', 'Receipts', 'Marks'];
    let n = 0;
    for (const y of [0.24, 2.66, 5.11]) {
      let x = -4.35;
      while (x < 4.0) {
        const w = 0.62 + ((n * 7) % 3) * 0.08;
        const tone = tones[n % tones.length];
        const year = String(1994 + ((n * 5) % 24));
        const tex = this.labelTexture(titles[n % titles.length], year, tone);
        const side = this.oldMat(new THREE.Color(tone).getHex(), { roughness: 0.9 });
        const front = this.oldMat(0xffffff, { map: tex, roughness: 0.9 });
        const box = new THREE.Mesh(new RoundedBoxGeometry(w, 2.05, 1.8, 2, 0.05), [side, side, side, side, front, side]);
        box.castShadow = box.receiveShadow = true;
        const tilt = n % 9 === 4 ? -0.12 : 0;
        box.position.set(x + w / 2, y + 1.03, 0.1); box.rotation.z = tilt;
        this.shelf.add(box);
        this.files.push({ mesh: box, start: 0.12 + ((n * 37) % 23) / 23 * 0.3, home: box.position.clone() });
        x += w + 0.06; n++;
      }
    }
    // registers and paper stacks on the floor
    const paperMat = this.oldMat(0xf4ead3);
    for (let i = 0; i < 6; i++) {
      const stack = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 1.9), paperMat);
      stack.position.set(-6.2 + (i % 2) * 0.05, 0.04 + i * 0.085, 1.6); stack.rotation.y = (i % 3) * 0.06 - 0.06;
      stack.castShadow = true; s.add(stack); this.shelf.attach(stack);
    }
    const ledger = new THREE.Mesh(new RoundedBoxGeometry(2, 0.35, 2.6, 2, 0.06), this.oldMat(0x5a3322));
    ledger.position.set(4.5, 0.18, 2.2); ledger.rotation.y = 0.4; ledger.castShadow = true; s.add(ledger); this.shelf.attach(ledger);

    // flying sheets
    const paper = this.paperTexture();
    const sheetMat = new THREE.MeshStandardMaterial({ map: paper, side: THREE.DoubleSide, roughness: 0.9, emissive: 0x2a8cff, emissiveIntensity: 0 });
    this.sheets = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.9, 1.15), sheetMat, SHEETS);
    this.sheets.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sheets.frustumCulled = false;
    s.add(this.sheets);
    for (let i = 0; i < SHEETS; i++) {
      const f = this.files[(i * 7) % this.files.length];
      const from = f.home.clone().add(this.shelf.position).add(new THREE.Vector3(0, 0.6, 1));
      this.sheetData.push({
        from, start: 0.14 + (i / SHEETS) * 0.36, spin: (i % 2 ? 1 : -1) * (1.5 + (i % 5) * 0.4),
        ctrl: new THREE.Vector3(lerp(from.x, 3, 0.5) + Math.sin(i * 2.3) * 3, 7 + Math.cos(i * 1.7) * 2.5, 3 + Math.sin(i) * 2),
      });
    }

    // laptop
    const alu = new THREE.MeshStandardMaterial({ color: 0xc9d3df, roughness: 0.32, metalness: 0.75 });
    const base = new THREE.Mesh(new RoundedBoxGeometry(5.2, 0.22, 3.5, 3, 0.1), alu);
    base.castShadow = true; this.laptop.add(base);
    const keys = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.7), new THREE.MeshStandardMaterial({ color: 0x1b2433, roughness: 0.6 }));
    keys.rotation.x = -Math.PI / 2; keys.position.set(0, 0.115, -0.45); this.laptop.add(keys);
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1), new THREE.MeshStandardMaterial({ color: 0xb6c1ce, roughness: 0.4, metalness: 0.6 }));
    pad.rotation.x = -Math.PI / 2; pad.position.set(0, 0.116, 1.05); this.laptop.add(pad);
    this.lid.position.set(0, 0.1, -1.72); this.laptop.add(this.lid);
    const lidBody = new THREE.Mesh(new RoundedBoxGeometry(5.2, 3.45, 0.14, 3, 0.07), alu);
    lidBody.position.set(0, 1.72, 0); lidBody.castShadow = true; this.lid.add(lidBody);
    const bezel = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 3.25), new THREE.MeshBasicMaterial({ color: 0x05080e }));
    bezel.position.set(0, 1.72, 0.075); this.lid.add(bezel);
    this.screenCanvas.width = 1040; this.screenCanvas.height = 640;
    this.screenTex = new THREE.CanvasTexture(this.screenCanvas);
    this.screenTex.colorSpace = THREE.SRGBColorSpace; this.screenTex.anisotropy = 8;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.75, 2.92), new THREE.MeshBasicMaterial({ map: this.screenTex, toneMapped: false }));
    screen.position.set(0, 1.74, 0.08); this.lid.add(screen);
    this.drawScreen('off', 0);
    this.laptop.position.set(2.6, 0.11, 4.4);
    s.add(this.laptop);

    // cards that come out of the screen at the end
    (['attendance', 'fees', 'report'] as const).forEach((k, i) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.2), new THREE.MeshBasicMaterial({ map: this.cardTexture(k), transparent: true, opacity: 0, toneMapped: false, depthWrite: false }));
      this.scene.add(mesh);
      this.cards.push({ mesh, start: 0.8 + i * 0.045, to: new THREE.Vector3([-1.2, 4.3, 4.6][i], [5.1, 4.9, 1.8][i], [5.2, 4.4, 5.8][i]) });
    });

    // dust in the lamp light
    const pts = new Float32Array(240 * 3);
    for (let i = 0; i < 240; i++) { pts[i * 3] = (Math.random() - 0.5) * 18; pts[i * 3 + 1] = Math.random() * 9; pts[i * 3 + 2] = (Math.random() - 0.3) * 10; }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xfff1d0, size: 0.06, transparent: true, opacity: 0.7, depthWrite: false }));
    s.add(this.dust);
  }

  // ---------- running ----------
  resize(w: number, h: number): void {
    this.w = Math.max(1, w); this.h = Math.max(1, h);
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
  }
  setProgress(p: number): void { this.p = clamp(p); }
  setStats(s: ArchiveStats): void { this.stats = s; this.screenState = ''; }

  render(): void {
    const p = this.p, t = this.clock.getElapsedTime();
    const modern = span(p, 0.5, 0.7);                        // warm paper → digital night
    const vanish = span(p, 0.5, 0.72);                       // the shelf sinks into the floor

    // colours and light
    (this.scene.background as THREE.Color).copy(WARM_BG).lerp(COOL_BG, modern);
    (this.scene.fog as THREE.Fog).color.copy(this.scene.background as THREE.Color);
    this.hemi.color.setHex(0xffe7c2).lerp(new THREE.Color(0x9cc6ff), modern);
    this.hemi.groundColor.setHex(0x6b4a2e).lerp(new THREE.Color(0x0e1e3a), modern);
    this.hemi.intensity = lerp(1.2, 0.55, modern);
    this.key.color.setHex(0xffc98a).lerp(new THREE.Color(0xcfe3ff), modern);
    this.key.intensity = lerp(220, 120, modern);
    (this.floor.material as THREE.MeshStandardMaterial).color.setHex(0xd9c3a0).lerp(new THREE.Color(0x0e2140), modern);
    this.glow.intensity = span(p, 0.3, 0.55) * 30;
    (this.dust.material as THREE.PointsMaterial).opacity = 0.7 * (1 - modern);
    this.dust.rotation.y = t * 0.02;

    // the old room fades and sinks away
    const fade = span(p, 0.6, 0.72);
    for (const m of this.oldMats) { m.opacity = 1 - fade; m.transparent = fade > 0; m.depthWrite = fade < 0.5; }
    this.shelf.visible = fade < 0.999;
    this.shelf.position.y = -vanish * 8;

    // box files lean forward as their pages are pulled out
    for (const f of this.files) {
      const k = span(p, f.start, f.start + 0.08) - span(p, f.start + 0.1, f.start + 0.2);
      f.mesh.position.z = f.home.z + k * 0.7;
      f.mesh.rotation.x = k * 0.35;
    }

    // pages fly into the laptop and turn into light
    const lidTop = this.target.set(this.laptop.position.x, this.laptop.position.y + 1.9, this.laptop.position.z - 1.6);
    let arrived = 0;
    for (let i = 0; i < SHEETS; i++) {
      const d = this.sheetData[i], k = clamp((p - d.start) / 0.14);
      if (k >= 1) arrived++;
      if (k <= 0 || k >= 1) { this.dummy.scale.setScalar(0); this.dummy.updateMatrix(); this.sheets.setMatrixAt(i, this.dummy.matrix); continue; }
      const e = ease(k), a = 1 - e;
      this.dummy.position.set(
        a * a * d.from.x + 2 * a * e * d.ctrl.x + e * e * lidTop.x,
        a * a * d.from.y + 2 * a * e * d.ctrl.y + e * e * lidTop.y,
        a * a * d.from.z + 2 * a * e * d.ctrl.z + e * e * lidTop.z);
      this.dummy.rotation.set(Math.sin(k * 3 + i) * 0.8, k * d.spin * 2, Math.cos(k * 2 + i) * 0.6);
      this.dummy.scale.setScalar(1 - span(k, 0.6, 1) * 0.92);
      this.dummy.updateMatrix();
      this.sheets.setMatrixAt(i, this.dummy.matrix);
    }
    this.sheets.instanceMatrix.needsUpdate = true;
    (this.sheets.material as THREE.MeshStandardMaterial).emissiveIntensity = span(p, 0.25, 0.55) * 1.4;

    // the laptop opens, then turns to face us as the overview appears
    const open = span(p, 0.06, 0.2), turn = span(p, 0.66, 0.86);
    this.lid.rotation.x = lerp(Math.PI / 2 - 0.04, -0.22, open);
    this.laptop.rotation.y = lerp(-0.5, -0.08, turn);
    this.laptop.position.x = lerp(2.6, 1.4, turn);
    this.laptop.position.z = lerp(4.4, 3.6, turn);
    this.laptop.scale.setScalar(lerp(1, 1.12, turn));
    this.drawScreen(open < 0.5 ? 'off' : p < 0.64 ? 'import' : 'live', Math.min(SHEETS, arrived));

    // cards float out of the screen
    for (const c of this.cards) {
      const k = span(p, c.start, c.start + 0.1);
      const m = c.mesh.material as THREE.MeshBasicMaterial;
      m.opacity = k;
      c.mesh.visible = k > 0.001;
      c.mesh.position.set(lerp(this.laptop.position.x, c.to.x, k), lerp(2.6, c.to.y, k) + Math.sin(t * 1.4 + c.start * 50) * 0.06 * k, lerp(this.laptop.position.z - 1.2, c.to.z, k));
      c.mesh.scale.setScalar(lerp(0.3, 1, k));
      c.mesh.lookAt(this.camera.position);
    }

    // camera: from the shelf to the new desk
    const cam = span(p, 0, 0.3), cam2 = span(p, 0.55, 0.9);
    this.camera.position.set(lerp(lerp(-1, 1, cam), 2.2, cam2), lerp(lerp(6.8, 6.2, cam), 5.4, cam2), lerp(lerp(22.5, 20, cam), 18.5, cam2));
    this.target.set(lerp(0.4, 2, cam2), lerp(3.4, 2.9, cam2), lerp(0.5, 3.4, cam2));
    this.fitCamera();
    this.camera.lookAt(this.target);
    this.camera.setViewOffset(this.w, this.h, -this.shiftX * this.w, 0, this.w, this.h);
    for (const c of this.cards) if (c.mesh.visible) c.mesh.lookAt(this.camera.position);   // face the camera where it is now
    this.renderer.render(this.scene, this.camera);
  }

  /** tall screens see less width: step back so the scene still fits */
  private fitCamera(): void {
    const a = this.w / this.h;
    if (a >= 1.25) return;
    const k = Math.pow(1.25 / a, 0.9);
    this.camera.position.sub(this.target).multiplyScalar(k).add(this.target);
  }

  /** current background colour, so the page around the picture can match it */
  background(): string { return '#' + (this.scene.background as THREE.Color).getHexString(); }
  modernAmount(): number { return span(this.p, 0.5, 0.7); }

  dispose(): void {
    this.scene.traverse(o => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach(x => { (x as any).map?.dispose?.(); x.dispose(); });
    });
    this.screenTex.dispose();
    this.renderer.dispose();
  }
}
