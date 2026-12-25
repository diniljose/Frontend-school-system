import {
  AfterViewInit, Component, ElementRef, Input, NgZone, OnDestroy, QueryList, ViewChild, ViewChildren, computed, inject, signal,
} from '@angular/core';
import { CommonModule, NgTemplateOutlet } from '@angular/common';
import { IconComponent } from '../../shared/components/icon.component';
import { HeroShowcaseComponent } from './hero-showcase.component';
import type { ArchiveScene } from './three/archive-scene';

/** A scroll-driven walk through the product: the hero (its own component) → paper files becoming one overview → every tool → the family's day. */

const clamp = (x: number) => Math.min(1, Math.max(0, x));
/** smoothstep: soft start and soft landing */
const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };

interface Row { a: string; b: string; c: string; warn?: boolean; student?: number }
interface Card { title: string; rows: Row[]; action: string; disabled?: boolean }

@Component({
  selector: 'app-home-tour',
  standalone: true,
  imports: [CommonModule, NgTemplateOutlet, IconComponent, HeroShowcaseComponent],
  templateUrl: './home-tour.component.html',
  styleUrls: ['./home-tour.component.scss'],
})
export class HomeTourComponent implements AfterViewInit, OnDestroy {
  @Input() brand = 'EduCore';
  @Input() title = 'Your school, in sync.';
  @Input() subtitle = '';
  @Input() trialDays = 14;
  @Input() currency = 'USD';

  private zone = inject(NgZone);
  private host = inject(ElementRef<HTMLElement>);

  @ViewChild('archiveCanvas') archiveCanvas!: ElementRef<HTMLCanvasElement>;
  @ViewChild('intro') intro!: ElementRef<HTMLElement>;
  @ViewChild('outro') outro!: ElementRef<HTMLElement>;
  @ViewChild('meter') meter!: ElementRef<HTMLElement>;
  @ViewChild('timeline') timeline!: ElementRef<HTMLElement>;
  @ViewChildren('moment') momentEls!: QueryList<ElementRef<HTMLElement>>;
  @ViewChild('phone') phone!: ElementRef<HTMLElement>;
  @ViewChild('demo') demo!: ElementRef<HTMLDialogElement>;

  // ---------- content ----------
  readonly tools = [
    { key: 'classes', short: 'Classes', icon: 'classes', explain: 'Open a class list to see who teaches each section and how many seats are free.' },
    { key: 'attendance', short: 'Attendance', icon: 'attendance', explain: 'Mark everyone present in one tap, then tap a name to correct an absence. The totals update as you go.' },
    { key: 'timetable', short: 'Timetable', icon: 'calendar', explain: 'Check the next lesson, the teacher and the room before the bell rings.' },
    { key: 'results', short: 'Results', icon: 'results', explain: 'Review Maya’s marks and publish her report card. Her family then sees it in the school day below.' },
    { key: 'fees', short: 'Fees', icon: 'fees', explain: 'Record Maya’s final payment and watch the balance change straight away.' },
    { key: 'messages', short: 'Messages', icon: 'megaphone', explain: 'Send a reminder about the class trip to all four families.' },
    { key: 'transport', short: 'Transport', icon: 'bus', explain: 'Follow the afternoon bus from the school gate to Maya’s stop.' },
    { key: 'dashboard', short: 'Dashboard', icon: 'dashboard', explain: 'Attendance, payments and results in one place. What you change in this tour shows up here.' },
  ];
  readonly moments = [
    { time: '8:05', title: 'Attendance recorded', text: 'The teacher marks Class 9A. Maya’s family can see she arrived without calling the school.', head: 'Morning attendance' },
    { time: '10:15', title: 'Fees checked', text: 'A payment shows up next to the balance, so families always know what is left to pay.', head: 'Term fees' },
    { time: '12:30', title: 'Results shared', text: 'When the teacher publishes Maya’s report, her family opens the subject marks on their phone.', head: 'Term report' },
    { time: '3:30', title: 'On the way home', text: 'At home time, families see the bus their child is on and when it reaches their stop.', head: 'Afternoon bus' },
  ];
  private readonly names = ['Maya Nair', 'Adam Ali', 'Sara Roy', 'Noah Lim'];
  private readonly route = ['School gate', 'Park Lane', 'Hill Street', 'Lake Road'];

  // ---------- state ----------
  readonly archiveReady = signal(false);
  readonly stage = signal(0);
  readonly detailOpen = signal(false);
  readonly active = signal(-1);
  readonly present = signal([true, false, true, true]);
  /** per tool: classes opened, -, Tuesday shown, report published, fee paid, message sent, -, - */
  readonly done = signal([false, false, false, false, false, false, false, false]);
  readonly stop = signal(0);
  readonly presentCount = computed(() => this.present().filter(Boolean).length);

  readonly card = computed<Card>(() => {
    const i = this.active(), p = this.present(), d = this.done(), stop = this.stop(), n = this.presentCount();
    const names = this.names;
    switch (i) {
      case 0: return d[0]
        ? { title: 'Class 9A · sample roster', rows: names.map((a, k) => ({ a, b: 'ID 50' + (k + 1), c: 'Enrolled' })), action: 'All classes' }
        : { title: 'Class directory', rows: ['9A', '9B', '10A', '10B'].map((c, k) => ({ a: 'Class ' + c, b: ['Ms Roy', 'Mr Ali', 'Ms Lin', 'Mr Patel'][k], c: ['4 / 24', '18 / 24', '21 / 24', '20 / 24'][k] })), action: 'View Class 9A' };
      case 1: return { title: `Attendance · ${n} of 4 present`, rows: names.map((a, k) => ({ a, b: '50' + (k + 1), c: p[k] ? 'Present' : 'Absent', student: k })), action: n === 4 ? 'All marked present' : 'Mark all present', disabled: n === 4 };
      case 2: {
        const tue = d[2];
        return { title: tue ? 'Tuesday lessons' : 'Monday lessons', action: tue ? 'Show Monday' : 'Show Tuesday',
          rows: (tue ? ['Science', 'English', 'Art', 'History'] : ['Maths', 'Music', 'English', 'Science']).map((a, k) => ({ a, b: ['08:00', '09:00', '10:15', '11:15'][k] + ' · ' + ['Ms Roy', 'Mr Ali', 'Ms Lin', 'Mr Patel'][k], c: 'Room ' + (12 + k) })) };
      }
      case 3: return { title: 'Term report · Maya Nair', action: d[3] ? 'Report published' : 'Publish report', disabled: d[3],
        rows: ['English', 'Science', 'Maths', 'Average'].map((a, k) => ({ a, b: [92, 88, 96, 92][k] + ' / 100', c: k === 3 ? (d[3] ? 'Published' : 'Draft') : ['A', 'B+', 'A+'][k], warn: k === 3 && !d[3] })) };
      case 4: return { title: d[4] ? 'Receipt issued · #0501' : `Term fees · ${this.money(50)} due`, action: d[4] ? 'Payment recorded' : `Record ${this.money(50)} payment`, disabled: d[4],
        rows: names.map((a, k) => ({ a, b: k || d[4] ? `${this.money(250)} / ${this.money(250)}` : `${this.money(200)} / ${this.money(250)}`, c: k || d[4] ? 'Paid' : `${this.money(50)} due`, warn: !k && !d[4] })) };
      case 5: return { title: 'Class trip · meet at 8 AM Friday', action: d[5] ? 'Sent to 4 families' : 'Send to families', disabled: d[5],
        rows: names.map(a => ({ a, b: 'Family', c: d[5] ? 'Sent' : 'Draft', warn: !d[5] })) };
      case 6: return { title: 'Route 04 · Blue bus', action: stop === 3 ? 'Start again' : 'Next stop',
        rows: this.route.map((a, k) => ({ a, b: ['3:30', '3:35', '3:40', '3:45'][k] + ' PM', c: k === stop ? 'Bus is here' : k < stop ? 'Passed' : 'Next', warn: k > stop })) };
      default: return { title: 'School overview', action: 'Open attendance', rows: [
        { a: 'Attendance', b: 'Class 9A', c: `${n}/4 present` },
        { a: 'Term fees', b: d[4] ? this.money(1000) : this.money(950), c: d[4] ? 'Paid' : `${this.money(50)} due`, warn: !d[4] },
        { a: 'Maya’s report', b: 'Term 1', c: d[3] ? 'Published' : 'Draft', warn: !d[3] },
        { a: 'Bus 04', b: 'At stop', c: this.route[stop] },
      ] };
    }
  });

  // ---------- engine ----------
  private reduce = false;
  private lowPower = false;
  private frame = 0;
  private last = 0;
  private playback = 0;
  private disposed = false;
  private archP = 0;
  private drawnArch = -1;
  private archiveScene?: ArchiveScene;
  private seen = { archive: false };
  private io?: IntersectionObserver;
  private m = { vw: 0, vh: 0, mobile: false, aTop: 0, aRun: 1, tTop: 0, tH: 0, momentTops: [] as number[], archW: 0, archH: 0 };
  private ro?: ResizeObserver;
  private stopEvents = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
  private readonly onScroll = () => this.schedule();
  private readonly onStop = () => this.stopPlayback();
  private readonly onResize = () => { this.measure(); this.schedule(); };
  private readonly onVisibility = () => { this.last = 0; this.schedule(); };
  ngAfterViewInit(): void {
    this.reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const nav = navigator as Navigator & { deviceMemory?: number };
    this.lowPower = (nav.hardwareConcurrency || 8) <= 4 || (nav.deviceMemory || 8) <= 4 || matchMedia('(max-width: 700px)').matches;
    this.zone.runOutsideAngular(() => {
      addEventListener('scroll', this.onScroll, { passive: true });
      addEventListener('resize', this.onResize);
      document.addEventListener('visibilitychange', this.onVisibility);
      this.stopEvents.forEach(e => addEventListener(e, this.onStop, { passive: true }));
      this.ro = new ResizeObserver(this.onResize);
      this.ro.observe(this.host.nativeElement);
      // only draw a 3D scene while it is on screen
      this.io = new IntersectionObserver(es => {
        for (const e of es) {
          if (e.target.id === 'inside') this.seen.archive = e.isIntersecting;
        }
        this.schedule();
      }, { rootMargin: '200px 0px' });
      const root = this.host.nativeElement as HTMLElement;
      this.io.observe(root.querySelector('#inside')!);
      this.measure();
      this.update(performance.now());
    });
    this.loadScenes();
  }

  /** three.js is only downloaded for this page, after the text is already showing */
  private async loadScenes(): Promise<void> {
    if (!this.webgl()) return;                          // no 3D: the still pictures stay
    try {
      const { ArchiveScene } = await import('./three/archive-scene');
      if (this.disposed) return;
      this.zone.runOutsideAngular(() => {
        this.archiveScene = new ArchiveScene(this.archiveCanvas.nativeElement, { lowPower: this.lowPower });
        this.measure();
        this.drawnArch = -1;
        this.update(performance.now());
      });
      // let the first frame paint before fading the canvas in
      requestAnimationFrame(() => this.archiveReady.set(true));
    } catch { /* keep the still pictures */ }
  }

  private webgl(): boolean {
    try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
  }

  ngOnDestroy(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.stopPlayback();
    removeEventListener('scroll', this.onScroll);
    removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.stopEvents.forEach(e => removeEventListener(e, this.onStop));
    this.ro?.disconnect();
    this.io?.disconnect();
    this.archiveScene?.dispose();
  }

  /** Layout is read once here (and on resize), never while scrolling. */
  private measure(): void {
    const root = this.host.nativeElement as HTMLElement;
    const top = (el: Element) => el.getBoundingClientRect().top + scrollY;
    const arch = root.querySelector('#inside') as HTMLElement, ap = arch.querySelector('.pin') as HTMLElement;
    const tl = this.timeline.nativeElement;
    const mobile = matchMedia('(max-width: 850px), (orientation: portrait)').matches;
    this.m = {
      vw: innerWidth, vh: innerHeight, mobile,
      aTop: top(arch), aRun: Math.max(1, arch.offsetHeight - ap.offsetHeight),
      tTop: top(tl), tH: tl.offsetHeight,
      momentTops: this.momentEls.map(e => top((e.nativeElement.firstElementChild as HTMLElement) || e.nativeElement)),
      archW: ap.clientWidth, archH: ap.clientHeight,
    };
    // on wide screens the picture sits to the right of the text
    if (this.archiveScene) { this.archiveScene.resize(this.m.archW, this.m.archH); this.archiveScene.shiftX = mobile ? 0 : 0.21; }
    this.drawnArch = -1;
  }

  private schedule(): void {
    if (!this.frame && !this.disposed) this.frame = requestAnimationFrame(t => this.update(t));
  }

  /** Follows the scroll position with a short, frame-rate independent glide so big wheel steps still look smooth. */
  private follow(cur: number, goal: number, dt: number): number {
    if (this.reduce) return goal;
    const next = cur + (goal - cur) * (1 - Math.exp(-dt / 90));
    return Math.abs(goal - next) < 0.0004 ? goal : next;
  }

  private update(now: number): void {
    this.frame = 0;
    if (this.disposed || document.hidden) return;
    const dt = Math.min(64, this.last ? now - this.last : 16);
    this.last = now;
    const y = scrollY, m = this.m;
    let again = false;

    // 2. files to EduCore: drawn only when the scroll position changes
    if (this.seen.archive) {
      const goal = clamp((y - m.aTop) / m.aRun);
      this.archP = this.follow(this.archP, goal, dt);
      if (this.archP !== goal) again = true;
      if (this.archP !== this.drawnArch) { this.archive(this.archP); this.drawnArch = this.archP; }
    }
    // 3. family day
    if (y > m.tTop - m.vh && y < m.tTop + m.tH) this.day(y);

    if (again) this.schedule(); else this.last = 0;
  }

  private archive(progress: number): void {
    const sc = this.archiveScene;
    const p = this.reduce ? (progress > 0.5 ? 1 : 0) : progress;
    if (sc) {
      sc.setProgress(p); sc.render();
      (this.archiveCanvas.nativeElement.parentElement as HTMLElement).style.setProperty('--fade', sc.background() + 'ee');
    }
    const end = clamp((p - 0.62) / 0.16);
    const intro = this.intro.nativeElement, outro = this.outro.nativeElement;
    intro.style.opacity = String(1 - clamp((p - 0.38) / 0.12));
    outro.style.opacity = String(end);
    intro.style.visibility = p > 0.5 ? 'hidden' : 'visible';
    outro.style.visibility = end <= 0 ? 'hidden' : 'visible';
    (outro as any).inert = end < 0.75;
    this.meter.nativeElement.style.transform = `scaleX(${progress})`;
  }

  private day(y: number): void {
    const m = this.m, rel = m.tTop - y;
    const idx = Math.min(3, Math.max(0, Math.floor((m.vh * 0.5 - rel) / (m.tH / 4))));
    if (idx !== this.stage()) { this.stage.set(idx); this.detailOpen.set(false); }
    if (!m.mobile) return;
    // phones: the phone sits at the top, so each text fades out before it slides under it
    const phoneBottom = m.vh * 0.11 + this.phone.nativeElement.offsetHeight;
    this.momentEls.forEach((ref, i) => {
      const t = m.momentTops[i] - y;
      ref.nativeElement.style.opacity = String(clamp((t - phoneBottom) / (m.vh * 0.14)));
    });
    const left = m.tTop + m.tH - y - phoneBottom;
    this.phone.nativeElement.style.opacity = String(clamp(left / (m.vh * 0.25)));
  }

  // ---------- actions ----------
  sin(i: number) { return Math.sin(i * Math.PI * 2 / 8); }
  cos(i: number) { return Math.cos(i * Math.PI * 2 / 8); }
  initials(n: string) { return n.split(' ').map(s => s[0]).join('').slice(0, 2); }

  private fmt?: { cur: string; f: Intl.NumberFormat | null };
  money(v: number): string {
    const cur = this.currency || 'USD';
    if (this.fmt?.cur !== cur) {
      let f: Intl.NumberFormat | null = null;
      try { f = new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, maximumFractionDigits: 0 }); } catch { /* unknown currency code */ }
      this.fmt = { cur, f };
    }
    return this.fmt.f ? this.fmt.f.format(v) : `${cur} ${v}`;
  }

  phoneText(i: number): string {
    const d = this.done();
    return [
      this.present()[0] ? 'Maya is present in Class 9A.' : 'Maya is marked absent in Class 9A.',
      d[4] ? `Your final ${this.money(50)} payment was recorded.` : `A payment of ${this.money(200)} has been recorded.`,
      d[3] ? 'Maya’s report is ready to view.' : 'Maya’s term report is being prepared.',
      'Maya is on Route 04.',
    ][i];
  }
  phoneDetail(i: number): string {
    const d = this.done();
    return [
      'Morning register · Room 12',
      d[4] ? `Total fee ${this.money(250)} · paid in full` : `Total fee ${this.money(250)} · ${this.money(50)} left`,
      d[3] ? 'English 92 · Science 88 · Maths 96' : 'Publish the report in Results to see the marks.',
      `Bus is at ${this.route[this.stop()]} · Maya’s stop at 3:45 PM`,
    ][i];
  }

  openTool(i: number): void {
    const n = this.tools.length;
    this.active.set(((i % n) + n) % n);
    const d = this.demo.nativeElement;
    if (!d.open) d.showModal();
  }
  backdropClose(e: MouseEvent): void { if (e.target === this.demo.nativeElement) this.demo.nativeElement.close(); }

  toggleStudent(k: number): void { this.present.update(p => p.map((v, j) => (j === k ? !v : v))); }

  act(): void {
    const i = this.active();
    if (i === 7) { this.openTool(1); return; }
    if (i === 1) { this.present.set([true, true, true, true]); return; }
    if (i === 6) { this.stop.update(s => (s + 1) % 4); return; }
    this.done.update(d => d.map((v, j) => (j === i ? !v : v)));
  }

  /** Smooth scroll that the reader can interrupt at any moment by scrolling or tapping. */
  private glide(to: number, ms: number): void {
    this.stopPlayback();
    if (this.reduce) { scrollTo({ top: to, behavior: 'instant' as ScrollBehavior }); return; }
    const from = scrollY, then = performance.now();
    this.zone.runOutsideAngular(() => {
      const tick = (now: number) => {
        const t = clamp((now - then) / ms);
        scrollTo({ top: from + (to - from) * (0.35 * t + 0.65 * ease(t)), behavior: 'instant' as ScrollBehavior });
        if (t < 1) this.playback = requestAnimationFrame(tick);
      };
      // start on the next frame so the click that started it doesn't stop it
      this.playback = requestAnimationFrame(tick);
    });
  }
  private stopPlayback(): void { cancelAnimationFrame(this.playback); this.playback = 0; }

  jump(id: string): void {
    const el = (this.host.nativeElement as HTMLElement).querySelector('#' + id) as HTMLElement | null;
    if (!el) return;
    this.glide(el.getBoundingClientRect().top + scrollY - (id === 'inside' ? 0 : 20), 900);
  }
}
