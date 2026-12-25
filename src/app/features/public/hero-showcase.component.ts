import {
  AfterViewInit, Component, ElementRef, Input, NgZone, OnDestroy, ViewChild, ViewEncapsulation, inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * Home page hero, from the owner's EduCore hero design: Maya's student ID card opens into her school day
 * (bus, attendance, fees, results, events on a phone), and the last step shows the school office on a laptop.
 *
 * The section is tall and its inside stays pinned while you scroll through it; each scroll step is one stop.
 * Past the last stop the page scrolls on normally. All data is made up.
 * The inner parts are drawn by code, so the styles are global and every rule sits under `.hs`.
 */

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
const ease = (a: number, b: number, v: number) => smooth((v - a) / (b - a));
const rad = Math.PI / 180;
const LAST = 7;                                       // stops: 0 card · 1 school day · 2-6 features · 7 office

const ICONS: Record<string, string> = {
  chevron: 'M9 4l8 8-8 8', seal: 'M7 3.7H4v3.4L1.7 10l1 3.5L2 17l3.6 1.1L8 21l4-1 3.5 1 3-3 3.4-.8-.9-3.5 1-3.5-2.5-3V4H16l-4-2ZM7 11.7l3.5 3.5 6-6.3',
  forward: 'M5 12h14m-6-6 6 6-6 6', down: 'M12 3v18m-7-7 7 7 7-7', up: 'M12 21V3m-7 7 7-7 7 7',
  play: 'M6 3L21 12 6 21Z', pause: 'M5 4h4v16H5ZM15 4h4v16h-4Z', replay: 'M3 12a9 9 0 1 1 3 7M3 4v8h8',
  bus: 'M4 17V6q0-3 8-3t8 3v11q0 2-2 2H6q-2 0-2-2ZM4 7h16M4 13h16M7 16h1m8 0h1M6 19v2m12-2v2', tick: 'M5 12l4 4 10-10',
  check: 'M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9M9 11l3 3 9-10', money: 'M5 21V3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2ZM9 9h6m-6 4h4',
  chart: 'M4 4v16h17M9 15v-4m5 4V6m5 9V9', cal: 'M4 7q0-2 2-2h12q2 0 2 2v12q0 2-2 2H6q-2 0-2-2ZM8 3v4m8-4v4M4 10h16m-12 5h1m4 0h1',
  school: 'M3 21h18M5 21V10l7-5 7 5v11M10 21v-5h4v5M10 11h4', people: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21v-1a7 7 0 0 1 14 0v1M16 3.5a4 4 0 0 1 0 7.5M22 21v-1a7 7 0 0 0-4-6.3',
};
function icon(key: string, cs = ''): string {
  const solid = key === 'play' || key === 'pause';
  return `<svg aria-hidden="true" class="ico ${cs}" viewBox="0 0 24 24" fill="${solid ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS[key]}"/></svg>`;
}
const MARK = '<svg class="logo" viewBox="0 0 36 30" fill="currentColor" aria-hidden="true"><path d="M0 8 18 0 36 8 18 16Z"/><path d="m0 15 5-2.3 13 5.7 13-5.7 5 2.3-18 8Z" opacity=".85"/><path d="m0 22 5-2.3 13 5.7 13-5.7 5 2.3-18 8Z" opacity=".72"/></svg>';

/** A drawn student, not a photo. */
function avatar(view: string): string {
  return `<svg viewBox="${view}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs><linearGradient id="hsAvBg-${view.length}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#dce8f7"/><stop offset="1" stop-color="#bcd2ee"/></linearGradient></defs>
<rect x="-50" y="-50" width="300" height="340" fill="url(#hsAvBg-${view.length})"/>
<path d="M46 170 C40 110 50 52 100 50 C150 52 160 110 154 170 Z" fill="#2b1e18"/>
<rect x="87" y="138" width="26" height="34" rx="6" fill="#c98e69"/>
<path d="M22 236 C26 190 56 170 100 168 C144 170 174 190 178 236 Z" fill="#22305a"/>
<path d="M80 170 L100 210 L120 170 L111 166 L100 186 L89 166 Z" fill="#fff"/>
<path d="M89 166 L100 186 L111 166" fill="none" stroke="#dfe5ee" stroke-width="2"/>
<ellipse cx="61" cy="110" rx="6" ry="9" fill="#cf946e"/><ellipse cx="139" cy="110" rx="6" ry="9" fill="#cf946e"/>
<ellipse cx="100" cy="106" rx="39" ry="46" fill="#d9a17b"/>
<path d="M60 104 C58 66 80 54 100 54 C124 54 144 68 140 104 C134 84 116 76 98 78 C84 80 70 88 60 104 Z" fill="#2b1e18"/>
<ellipse cx="85" cy="110" rx="3.6" ry="4.2" fill="#2b1e18"/><ellipse cx="115" cy="110" rx="3.6" ry="4.2" fill="#2b1e18"/>
<path d="M79 100 Q85 97 91 100 M109 100 Q115 97 121 100" stroke="#2b1e18" stroke-width="2.4" fill="none" stroke-linecap="round"/>
<path d="M89 128 Q100 137 111 128" stroke="#8b4536" stroke-width="3" fill="none" stroke-linecap="round"/>
<ellipse cx="76" cy="123" rx="7" ry="4" fill="#e98f7a" opacity=".35"/><ellipse cx="124" cy="123" rx="7" ry="4" fill="#e98f7a" opacity=".35"/>
</svg>`;
}

const ROUTE = '<div class="mapbox"><svg viewBox="0 0 280 142" preserveAspectRatio="none" fill="none" aria-hidden="true"><path d="M0 90L45 75L61 142H0M199 0H280L277 50L218 46Z" fill="#bbe6bb"/><path stroke="#fff" stroke-width="7" d="M62 -3L70 40L-1 60M143 -4L148 143M270 -3L248 94L277 151M92 144L29 -5M-2 114L203 102L221 149M-2 16L286 82M193 -8L155 141M8 144L18 -5M0 77L116 45L122 0M87 140L86 93L209 72L222 -5M147 126L281 111"/><path d="M26 107L100 107Q114 107 114 93V63Q114 51 130 51L236 51" stroke="#007aff" stroke-width="5" stroke-linecap="round"/><circle cx="26" cy="107" r="6" fill="#1455ff" stroke="white" stroke-width="3"/><circle cx="236" cy="51" r="7" fill="#0b936b" stroke="white" stroke-width="3"/></svg><div class="bus">' + icon('bus') + '</div></div>';

/** name, icon, card style, card value, card line, heading, text */
const FEATURES: [string, string, string, string, string, string, string][] = [
  ['Transport', 'bus', 'map', 'Bus 12', ROUTE, 'Follow the<br>school bus.', 'See where Maya boards Bus 12 and when she’s due at school.'],
  ['Attendance', 'check', 'attend', 'Class 7A', '27 of 28 present', 'Mark the<br>morning roll.', 'Mark Maya present with one tap and watch the class total update.'],
  ['Fees', 'money', 'fees', 'Term 2', 'Paid in full', 'Find a receipt<br>in seconds.', 'Check Maya’s balance and open her receipt for the second term.'],
  ['Results', 'chart', 'grades', '94%', 'Maths', 'See progress<br>over time.', 'Maya’s maths score rose from 88% to 94%. Compare her last five assessments.'],
  ['Events', 'cal', 'events', '8:30 AM', 'Sports Day', 'Keep families<br>in the loop.', 'Find the meeting point for Sports Day and add it to Maya’s calendar.'],
  ['School office', 'school', 'office', '', '', 'Run the whole<br>school office.', 'Admissions, classes, promotions, staff and year-by-year reports, all in one place.'],
];
const DESKTOP = [[280, 252, -5, 1.02], [1150, 226, 5, 1.03], [1150, 562, -4, .99], [275, 552, 4, 1.03], [701, 623, -3, .95]];
const COMPACT = [[103, 211, -7, .62], [298, 238, 6, .60], [105, 551, 6, .61], [299, 538, -6, .61], [209, 685, -2, .58]];
/** Play: [seconds, stop] */
const BEATS = [[0, 0], [1.75, 0], [4.65, 1], [6.8, 1], [9.1, 2], [11.3, 2], [12.15, 3], [15.1, 3], [16.0, 4], [18.05, 4], [18.95, 5], [21.05, 5], [21.95, 6], [24.8, 6], [25.7, 7], [28.6, 7]];
const PLAY_END = 28.6;

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

@Component({
  selector: 'app-hero-showcase',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './hero-showcase.component.html',
  styleUrls: ['./hero-showcase.component.scss'],
  encapsulation: ViewEncapsulation.None,
})
export class HeroShowcaseComponent implements AfterViewInit, OnDestroy {
  @Input() brand = 'EduCore';
  @Input() title = 'Your school, in sync.';
  @Input() subtitle = '';
  @Input() trialDays = 14;
  @Input() currency = 'USD';

  @ViewChild('root') rootRef!: ElementRef<HTMLElement>;
  @ViewChild('pin') pinRef!: ElementRef<HTMLElement>;
  @ViewChild('art') artRef!: ElementRef<HTMLElement>;

  private zone = inject(NgZone);

  readonly years: [string, number][] = [['2022', 72], ['2023', 77], ['2024', 83], ['2025', 89], ['2026', 96]];
  titleTop(): string { return this.split()[0]; }
  titleEnd(): string { return this.split()[1]; }
  private split(): [string, string] {
    const t = (this.title || 'Your school, in sync.').trim();
    const stop = t.indexOf('. ');                         // as in Platform settings: the part after the first full stop
    if (stop > 0) return [t.slice(0, stop + 1), t.slice(stop + 2).trim()];
    const i = t.lastIndexOf(',');
    if (i > 0) return [t.slice(0, i + 1), t.slice(i + 1).trim()];
    const w = t.split(' ');
    return w.length > 2 ? [w.slice(0, -2).join(' '), w.slice(-2).join(' ')] : [t, ''];
  }

  // ---------- state (plain fields: everything below runs outside Angular) ----------
  private root!: HTMLElement;
  private q = <T extends Element = HTMLElement>(s: string) => this.root.querySelector(s) as unknown as T;
  private qa = (s: string) => Array.from(this.root.querySelectorAll(s)) as HTMLElement[];
  private cards: HTMLElement[] = [];
  private dots: HTMLElement[] = [];
  private flags = [false, false, false, false, false, false];
  private feature = -1;
  private playing = false;
  private mobile = false;
  private zoom = 1;
  private unit = 1;
  private top = 0;
  private cur = 0;
  private goal = 0;
  private act = -1;
  private lastTime = 0;
  private auto = 0;
  private jumpTo: { a: number; b: number; direct: number | null; start: number; dur: number } | null = null;
  private pose = 0;
  private mouseX = 0; private mouseY = 0; private dx = 0; private dy = 0;
  private reduce = false;
  private snapTimer: ReturnType<typeof setTimeout> | undefined;
  private pausedAt: number | null = null;
  private scrollOrigin: number | null = null;
  private demoMark = false;
  private rendered = -1;
  private lastSize = 0;
  private raf = 0;
  private visible = true;
  private disposed = false;
  private io?: IntersectionObserver;
  private ro?: ResizeObserver;

  ngAfterViewInit(): void {
    this.root = this.rootRef.nativeElement;
    this.reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.zone.runOutsideAngular(() => {
      this.build();
      this.layout();
      this.cur = this.goal = this.progressFromScroll();
      this.playLabel();
      this.frame(this.cur, 0);
      addEventListener('scroll', this.onScroll, { passive: true });
      addEventListener('resize', this.onResize);
      addEventListener('pointermove', this.onPointer, { passive: true });
      addEventListener('wheel', this.onUserScroll, { passive: true });
      addEventListener('touchmove', this.onUserScroll, { passive: true });
      addEventListener('keydown', this.onKey);
      document.addEventListener('visibilitychange', this.wake);
      this.root.addEventListener('click', this.onClick);
      this.io = new IntersectionObserver(es => { this.visible = es[0].isIntersecting; this.wake(); });
      this.io.observe(this.root);
      this.ro = new ResizeObserver(() => this.onResize());
      this.ro.observe(this.pinRef.nativeElement);
      this.wake();
    });
  }

  ngOnDestroy(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    clearTimeout(this.snapTimer);
    removeEventListener('scroll', this.onScroll);
    removeEventListener('resize', this.onResize);
    removeEventListener('pointermove', this.onPointer);
    removeEventListener('wheel', this.onUserScroll);
    removeEventListener('touchmove', this.onUserScroll);
    removeEventListener('keydown', this.onKey);
    document.removeEventListener('visibilitychange', this.wake);
    this.root?.removeEventListener('click', this.onClick);
    this.io?.disconnect();
    this.ro?.disconnect();
  }

  // ---------- money ----------
  private fmt?: { cur: string; f: Intl.NumberFormat | null };
  private money(v: number): string {
    const cur = this.currency || 'USD';
    if (this.fmt?.cur !== cur) {
      let f: Intl.NumberFormat | null = null;
      try { f = new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, maximumFractionDigits: 0 }); } catch { /* unknown code */ }
      this.fmt = { cur, f };
    }
    return esc(this.fmt.f ? this.fmt.f.format(v) : `${cur} ${v}`);
  }

  // ---------- build the parts drawn by code ----------
  private build(): void {
    this.qa('[data-mark]').forEach(el => el.insertAdjacentHTML('afterbegin', MARK));
    this.q('[data-avatar="card"]').innerHTML = avatar('16 20 168 198');
    this.q('[data-avatar="face"]').innerHTML = avatar('44 44 112 112');
    this.qa('#laptop aside span[data-ico]').forEach(el => el.insertAdjacentHTML('afterbegin', icon(el.dataset['ico']!)));
    const cardsBox = this.q('#cards');
    this.cards = FEATURES.slice(0, 5).map(([name, ic, cs, val, sub], i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'mini ' + cs;
      el.dataset['go'] = String(i + 2);
      el.setAttribute('aria-label', 'Explore ' + name);
      el.innerHTML = '<span class="minihd">' + icon(ic) + name + icon('chevron', 'arrow') + '</span><strong><span>' + val + '</span></strong>'
        + (i === 0 ? sub : '<small>' + sub + '</small>')
        + (i === 3 ? '<span class="spark"><i style="height:42%"></i><i style="height:70%"></i><i style="height:65%"></i><i style="height:100%"></i></span>' : '');
      if (i === 1) el.insertAdjacentHTML('beforeend', '<span class="gauge">' + icon('tick') + '</span>');
      if (i === 2) el.insertAdjacentHTML('beforeend', icon('seal', 'stamp'));
      if (i === 4) el.insertAdjacentHTML('beforeend', '<span class="dateicon"><span>FEB</span>18</span>');
      cardsBox.append(el);
      return el;
    });
    const names = ['Start', 'School day', ...FEATURES.map(f => f[0])];
    this.q('.navdots').innerHTML = names.map((n, i) => `<button type="button" aria-label="${n}" title="${n}" data-go="${i}"></button>`).join('');
    this.dots = this.qa('.navdots button');
    this.office();
  }

  private grid(rows: (string | undefined)[][]): string {
    return rows.map(([n, v, cs]) => '<div class="row"><span>' + n + '</span><b class="' + (cs || '') + '">' + v + '</b></div>').join('');
  }

  /** the phone screen for features 0-4 */
  private screen(i: number): void {
    const on = this.flags[i], a = this.q('#action'), view = this.q('#view');
    const pad = (label: string, value: string) => '<div class="label">' + label + '</div><div class="strong">' + value + '</div>';
    let body = '', label = '', note = '';
    if (i === 0) {
      body = on ? pad('Route B · Morning trip', 'Bus 12') + this.grid([['Oak Street', '7:12 AM'], ['Maya’s stop', '7:24 AM'], ['Park Avenue', '7:31 AM'], ['School gate', '7:45 AM', 'green']])
        : ROUTE + this.grid([['Morning route', 'Bus 12 · B'], ['School gate', '7:45 AM']]);
      label = on ? 'Show route map' : 'View stops'; note = 'Morning pickup · Main entrance';
    }
    if (i === 1) {
      body = '<div class="center"><div class="bigcheck ' + (on ? '' : 'pending') + '">' + icon(on ? 'tick' : 'check') + '</div>' + pad('Morning register', on ? 'Maya is present' : 'Check in Maya') + '</div>'
        + this.grid([['Class 7A', on ? '28 of 28 present' : '27 of 28 present'], ['Check-in', on ? '7:48 AM' : 'Pending', on ? 'green' : '']]);
      label = on ? 'Undo check-in' : 'Mark present'; note = on ? 'Attendance recorded for Maya.' : 'Maya is the last student on today’s roll.';
    }
    if (i === 2) {
      body = '<div class="label">' + (on ? 'Receipt EC-1024' : 'School fees · Term 2') + '</div><div class="receipt">' + this.money(1200) + '<em>Paid</em></div>'
        + this.grid(on ? [['Student', 'Maya Thomas'], ['Tuition', this.money(1000)], ['Transport', this.money(200)], ['Payment', 'Card']]
          : [['Received', '8 February'], ['Payment', 'Card'], ['Balance', this.money(0), 'green']]);
      label = on ? 'Back to fees' : 'View receipt'; note = 'Payment recorded · School office';
    }
    if (i === 3) {
      body = on ? pad('Maths · This year', 'Assessments') + this.grid([['September', '78%'], ['October', '83%'], ['November', '85%'], ['January', '88%'], ['February', '94%', 'green']])
        : '<div class="label">Mathematics</div><div class="receipt">94%<em>+6 pts</em></div><div class="chart">' + [78, 83, 85, 88, 94].map(v => '<i style="height:' + v + '%"></i>').join('') + '</div>' + this.grid([['Sep', 'Feb']]);
      label = on ? 'Show chart' : 'Compare scores';
    }
    if (i === 4) {
      body = '<div class="date"><small>18 February</small><strong>Sports Day</strong><small>School grounds</small></div>'
        + this.grid([['Starts', '8:30 AM'], ['Meet at', 'Gate 2'], ['Calendar', on ? 'Added' : 'Not added', on ? 'green' : '']]);
      label = on ? 'Remove from calendar' : 'Add to calendar'; note = on ? 'Saved to Maya’s sample calendar.' : 'Bring a water bottle and your team shirt.';
    }
    view.innerHTML = '<h3>' + FEATURES[i][0] + '</h3><div class="data">' + body + '</div><p class="note">' + note + '</p>';
    const tickBtn = on && (i === 1 || i === 4);
    a.classList.toggle('done', tickBtn);
    a.innerHTML = (tickBtn ? icon('tick') : '') + label + (i === 1 || i === 4 ? '' : icon('forward'));
    if (i === 1) {
      const c = this.cards[1];
      (c.querySelector('.gauge') as HTMLElement).style.setProperty('--progress', on ? '100%' : '96.43%');
      c.querySelector('strong')!.innerHTML = on ? icon('tick') + 'Present' : 'Class 7A';
      c.querySelector('small')!.textContent = on ? '28 of 28 present' : '27 of 28 present';
    }
    if (i === 4) this.cards[4].querySelector('small')!.textContent = on ? 'Sports Day · Added' : 'Sports Day';
  }

  /** the laptop screen */
  private office(): void {
    const on = this.flags[5], b = this.q('#officeAct'), adm = this.q('#offAdmit');
    adm.textContent = on ? 'All approved' : '6 to review';
    adm.classList.toggle('green', on);
    this.q('#offStudents').textContent = on ? '1,246' : '1,240';
    b.classList.toggle('done', on);
    b.textContent = on ? 'Undo approvals' : 'Approve 6 admissions';
  }

  private showFeature(i: number): void {
    if (this.feature === i) return;
    this.feature = i;
    const f = FEATURES[i];
    this.q('.cap').innerHTML = icon(f[1]) + f[0];
    this.q('#words h2').innerHTML = f[5];
    this.q('#words p').textContent = f[6];
    this.q('#words').classList.toggle('office', i === 5);
    this.q('#steps').innerHTML = FEATURES.map((el, j) => '<button type="button" class="step ' + (i === j ? 'chosen' : '') + '" data-go="' + (j + 2) + '" aria-label="' + el[0] + '" title="' + el[0] + '" aria-pressed="' + (i === j) + '">' + icon(el[1]) + (i === j ? '<b>' + el[0] + '</b>' : '') + '</button>').join('');
    if (i < 5) this.screen(i);
  }

  // ---------- size and scroll ----------
  private layout(): void {
    const pin = this.pinRef.nativeElement, art = this.artRef.nativeElement;
    const w = pin.clientWidth, h = pin.clientHeight;
    this.mobile = w / h < 1.02;
    art.classList.toggle('mob', this.mobile);
    this.zoom = this.mobile ? Math.min(w / 410, h / 800, 1.36) : Math.min(w / 1440, h / 820);
    art.style.transform = 'translate(-50%,-50%) scale(' + this.zoom + ')';
    // a long title from Platform settings gets smaller instead of running into the ID card
    const h1 = this.q('#copy h1');
    h1.style.fontSize = '';
    const room = this.mobile ? 392 : 640, wide = h1.offsetWidth;
    if (wide > room) h1.style.fontSize = (parseFloat(getComputedStyle(h1).fontSize) * room / wide) + 'px';
    this.unit = Math.max(h * 0.81, 440);
    this.root.style.height = (this.unit * LAST + h) + 'px';
    this.top = this.root.getBoundingClientRect().top + scrollY;
  }

  /** the hero's place on the page can move after start-up (header, fonts, images), so it is read again each time */
  private measureTop(): void { this.top = this.root.getBoundingClientRect().top + scrollY; }
  private progressFromScroll(): number { this.measureTop(); return clamp((scrollY - this.top) / this.unit, 0, LAST); }
  private scrollToP(p: number): void { if (!this.playing && !this.jumpTo) this.measureTop(); scrollTo({ top: this.top + p * this.unit, behavior: 'instant' as ScrollBehavior }); }
  /** true while the pinned picture fills the screen */
  private pinned(): boolean { this.measureTop(); return scrollY >= this.top - 2 && scrollY <= this.top + LAST * this.unit + 2; }

  private readonly onResize = () => {
    const v = this.goal, inside = this.pinned();
    this.layout();
    // keep the same stop in view (phones resize when the address bar hides, so only on real width changes there)
    if (inside && v > 0 && v < LAST && (this.lastSize !== innerWidth || !this.mobile)) { this.scrollToP(v); this.lastSize = innerWidth; }
    this.frame(this.cur, this.pose);
  };

  private readonly onScroll = () => {
    if (this.playing || this.jumpTo) return;
    const p = this.progressFromScroll();
    if (Math.abs(p - this.goal) < 0.002) return;
    this.pausedAt = null;
    if (this.scrollOrigin === null) this.scrollOrigin = this.goal;
    this.goal = p;
    this.wake();
    clearTimeout(this.snapTimer);
    // when the reader stops between two stops, settle on the nearer one (leaning the way they were going)
    this.snapTimer = setTimeout(() => {
      const delta = this.goal - (this.scrollOrigin ?? this.goal);
      this.scrollOrigin = null;
      if (this.jumpTo || this.playing || this.pausedAt != null) return;
      if (this.goal <= 0 || this.goal >= LAST) return;           // before or after the hero: leave the page alone
      let target = Math.round(this.goal);
      if (Math.abs(this.goal - target) < 0.015) return;
      if (Math.abs(delta) * this.unit >= 68 && Math.round(this.goal - delta) === target) target = clamp(target + Math.sign(delta), 0, LAST);
      this.go(target);
    }, 290);
  };

  private readonly onUserScroll = () => { if (this.playing || this.jumpTo) this.stop(); };
  private readonly onPointer = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && !this.reduce) { this.mouseX = e.clientX / innerWidth - 0.5; this.mouseY = e.clientY / innerHeight - 0.5; }
  };

  private readonly onKey = (e: KeyboardEvent) => {
    if (e.altKey || e.metaKey || e.ctrlKey || !this.pinned()) return;
    const t = e.target as HTMLElement;
    if (t.closest('input, textarea, select, [contenteditable], dialog')) return;
    const fwd = ['ArrowRight', 'ArrowDown', 'PageDown'].includes(e.key), back = ['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key);
    if (fwd && this.act < LAST) { e.preventDefault(); this.go(this.act + 1); }
    else if (back && this.act > 0) { e.preventDefault(); this.go(this.act - 1); }
  };

  private readonly onClick = (ev: MouseEvent) => {
    const el = ev.target as HTMLElement;
    if (el.closest('#play')) { this.toggle(); return; }
    if (el.closest('#next')) { this.act === LAST ? this.leave() : this.go(this.act + 1); return; }
    if (el.closest('#action')) { this.stop(); this.go(this.feature + 2); this.flags[this.feature] = !this.flags[this.feature]; this.screen(this.feature); return; }
    if (el.closest('#officeAct')) { this.stop(); this.flags[5] = !this.flags[5]; this.office(); return; }
    const g = el.closest('[data-go]') as HTMLElement | null;
    if (g) this.go(+g.dataset['go']!, g.classList.contains('mini'));
  };

  // ---------- moving between stops ----------
  private stop(): void {
    this.scrollOrigin = null; clearTimeout(this.snapTimer);
    this.playing = false; this.jumpTo = null; this.playLabel();
  }

  private go(to: number, direct = false): void {
    this.pausedAt = null; this.stop();
    to = clamp(to, 0, LAST);
    if (Math.abs(to - this.cur) < 0.002) { this.cur = this.goal = to; this.scrollToP(to); this.frame(this.cur, this.pose); return; }
    if (this.reduce) { this.goal = this.cur = to; this.scrollToP(to); this.frame(this.cur, this.pose); this.playLabel(); return; }
    this.measureTop();
    this.jumpTo = { a: this.cur, b: to, direct: direct ? to - 2 : null, start: performance.now(), dur: direct ? 1080 : clamp(Math.abs(to - this.cur) * 950, 540, 1750) };
    this.wake();
  }

  /** from the last stop: glide on to the next part of the page */
  private leave(): void {
    this.stop();
    const from = scrollY, to = this.top + LAST * this.unit + this.pinRef.nativeElement.clientHeight, start = performance.now();
    const step = (now: number) => {
      const z = clamp((now - start) / 900);
      scrollTo({ top: mix(from, to, smooth(z)), behavior: 'instant' as ScrollBehavior });
      if (z < 1 && !this.disposed) requestAnimationFrame(step);
    };
    if (this.reduce) scrollTo({ top: to, behavior: 'instant' as ScrollBehavior }); else requestAnimationFrame(step);
  }

  private sequence(sec: number): number {
    let i = 1;
    while (i < BEATS.length - 1 && sec > BEATS[i][0]) i++;
    const [a, b] = BEATS[i - 1], [c, d] = BEATS[i];
    return mix(b, d, smooth((sec - a) / (c - a)));
  }

  private playLabel(): void {
    const play = this.q('#play');
    if (play) play.innerHTML = this.playing ? icon('pause') + 'Pause' : icon('play') + (this.act === LAST ? 'Replay' : 'Play');
  }

  private toggle(): void {
    this.scrollOrigin = null; clearTimeout(this.snapTimer);
    if (this.playing) { this.pausedAt = this.auto; this.stop(); return; }
    this.jumpTo = null;
    if (this.pausedAt != null) { this.auto = this.pausedAt; this.pausedAt = null; this.playing = true; this.playLabel(); this.wake(); return; }
    if (this.act === LAST) {
      this.cur = this.goal = 0; this.auto = 0; this.flags.fill(false);
      this.screen(1); this.screen(4); this.office(); if (this.feature < 5) this.screen(this.feature);
    } else {
      this.measureTop(); this.auto = 0;
      if (this.cur > 0.02) while (this.auto < PLAY_END && this.sequence(this.auto) < this.cur - 0.004) this.auto += 0.02;
    }
    this.playing = true; this.playLabel(); this.wake();
  }

  // ---------- drawing ----------
  private readonly wake = () => {
    if (!this.raf && !this.disposed && this.visible && !document.hidden) {
      this.lastTime = 0;
      this.raf = requestAnimationFrame(this.animate);
    }
  };

  private readonly animate = (now: number) => {
    this.raf = 0;
    if (this.disposed || document.hidden) return;
    const dt = this.lastTime ? clamp(now - this.lastTime, 0, 66) : 16;
    this.lastTime = now; this.pose += dt;
    this.dx += (this.mouseX - this.dx) * 0.09; this.dy += (this.mouseY - this.dy) * 0.09;
    if (this.playing) {
      this.auto += dt / 1000;
      this.cur = this.goal = this.reduce ? Math.round(this.sequence(this.auto)) : this.sequence(this.auto);
      if (this.auto < 11.4) this.demoMark = false;
      if (this.auto >= 13.45 && !this.demoMark && this.feature === 1) { this.demoMark = true; this.flags[1] = true; this.screen(1); }
      this.scrollToP(this.cur);
      if (this.auto >= PLAY_END) this.stop();
    } else if (this.jumpTo) {
      const j = this.jumpTo, z = (now - j.start) / j.dur;
      this.cur = this.goal = mix(j.a, j.direct != null ? 2 : j.b, smooth(z));
      if (z >= 1) this.cur = this.goal = j.b;
      this.scrollToP(this.cur);
      if (z >= 1) { this.jumpTo = null; this.playLabel(); }
    } else if (this.reduce) {
      this.cur = Math.round(this.goal);
    } else {
      this.cur += (this.goal - this.cur) * (1 - Math.exp(-dt / 82));
      if (Math.abs(this.goal - this.cur) < 0.0003) this.cur = this.goal;
    }
    const idle = !this.reduce && (this.cur < 2.5 || Math.abs(this.cur - 2) < 0.6);   // card sway, bus on the map
    if (this.playing || this.jumpTo || this.cur !== this.rendered || idle) { this.frame(this.cur, this.pose); this.rendered = this.cur; }
    if (this.playing || this.jumpTo || this.cur !== this.goal || idle) this.raf = requestAnimationFrame(this.animate);
  };

  private style(el: HTMLElement, opacity: number, tr: string, active = false): void {
    el.style.opacity = String(clamp(opacity));
    el.style.visibility = opacity < 0.001 ? 'hidden' : 'visible';
    el.style.transform = tr;
    el.style.pointerEvents = active ? 'auto' : 'none';
    (el as HTMLElement & { inert: boolean }).inert = !active;
  }

  private place(x: number, y: number, z: number, s: number, r = 0, rx = 0, ry = 0): string {
    return 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-50%) perspective(1500px) translateZ(' + z + 'px) rotateZ(' + r + 'deg) rotateX(' + rx + 'deg) rotateY(' + ry + 'deg) scale(' + s + ')';
  }

  private frame(p: number, time: number): void {
    const m = this.mobile, idle = this.reduce ? 0 : 1, q = this.q, style = this.style.bind(this), place = this.place;
    const t = ease(0.015, 0.68, p), fade = ease(0.04, 0.43, p), reveal = ease(0.64, 0.97, p), gather = ease(1.08, 1.71, p), open = ease(1.44, 1.98, p), full = ease(1.43, 1.89, p);
    const cx = m ? 205 : 720, cy = m ? 392 : 398;
    q('#wash').style.opacity = String(ease(0.06, 0.7, p));
    q('#bloom').style.clipPath = 'circle(' + (full * 76) + '% at 50% 50%)';
    this.root.classList.toggle('dark', p > 1.76);
    style(q('#copy'), 1 - fade, 'translate3d(0,' + (-fade * 85) + 'px,0) scale(' + (1 - 0.035 * fade) + ')', p < 0.36);
    style(q('#shadow'), 1 - t, 'scaleX(' + (1 - 0.42 * t) + ')');

    // the ID card swings gently, then flies to the middle
    const drift = Math.sin(time * 0.00145) * idle, sw = Math.sin(time * 0.00097) * idle, dx = this.dx, dy = this.dy;
    const bx = m ? 208 : 1046, by = m ? 464 : 264;
    const s0 = m ? 0.53 : 1.018, startX = bx + sw * 5 + dx * 7, startY = by + drift * 5 + dy * 4, rot = (-4 + sw * 1.25 + dx * 1.4) * (1 - t);
    const size = s0 * (1 - 0.44 * t), x = mix(startX, cx, t), y = mix(startY, cy - 182 * size, t) + Math.sin(Math.PI * t) * (m ? 22 : -42);
    const badge = q('#badgePos');
    style(badge, 1 - ease(0.40, 0.66, p), 'translate3d(' + (x - 292) + 'px,' + y + 'px,0) perspective(1450px) rotateZ(' + rot + 'deg) rotateY(' + (-13 + dx * 4 + 40 * t) + 'deg) rotateX(' + (9 - dy * 4 - 27 * t) + 'deg) scale(' + size + ')');
    badge.style.setProperty('--gleam', (Math.sin(time * 0.00065) * 75 * idle + 140 * t) + '%');
    const strapAlpha = 1 - ease(0.12, 0.41, p);
    q('#band').style.opacity = q('.clasp').style.opacity = String(strapAlpha);
    if (strapAlpha > 0.001) {
      const atX = x + Math.sin(rot * rad) * size * 61, atY = y - 59 * size;
      const d = m
        ? 'M' + atX + ' ' + atY + ' C ' + (atX + 5) + ' ' + (atY - 64) + ' ' + (atX + 126) + ' ' + (atY - 6) + ' ' + (atX + 169) + ' ' + (atY - 75) + ' S ' + (atX + 154) + ' ' + (atY - 227) + ' ' + (atX + 550) + ' ' + (atY - 315)
        : 'M' + atX + ' ' + atY + ' C ' + (atX + 6) + ' ' + (atY - 166) + ' ' + (atX + 201 + 18 * sw) + ' ' + (atY + 24) + ' ' + (atX + 321) + ' ' + (atY - 122) + ' S ' + (atX + 350) + ' ' + (atY - 342) + ' ' + (atX + 860) + ' ' + (atY - 483);
      for (const a of ['seam', 'strap', 'thread']) { const el = q('#' + a); el.setAttribute('d', d); el.setAttribute('stroke-width', String((a === 'seam' ? 65 : 62) * size)); }
    }

    // "Maya's school day": the five cards fan out, then gather into the phone
    const fanOp = ease(0.655, 0.89, p) * (1 - ease(1.1, 1.32, p));
    style(q('#fanTitle'), fanOp, place(cx, cy - (m ? 3 : 16), 0, (0.57 + 0.43 * reveal + Math.sin((1 - reveal) * Math.PI) * 0.17) * (1 - 0.53 * gather)));
    const positions = m ? COMPACT : DESKTOP;
    this.cards.forEach((c, i) => {
      const [tx, ty, ang, scale] = positions[i], u = ease(0.285 + 0.041 * i, 0.89 + 0.023 * i, p), v = ease(1.06 + 0.029 * (4 - i), 1.58 + 0.025 * (4 - i), p), a = 1 - u, b = 1 - v;
      const h = mix(mix(x, tx, u), cx, v) + Math.sin(u * Math.PI) * ((i % 2 ? 1 : -1) * (m ? 28 : 95)) + b * u * (Math.sin(time / 1500 + i) * 4 * idle + dx * 6);
      const k = mix(mix(y + 182 * size, ty, u), cy, v) + Math.sin(u * Math.PI) * (i < 2 ? -60 : 31) + b * u * (Math.sin(time / 1070 + i * 1.7) * 6 * idle + dy * 4);
      const alpha = ease(0.32 + 0.042 * i, 0.5 + 0.035 * i, p) * (1 - ease(1.52, 1.76, p));
      const s = scale * (0.59 + u * 0.41) * (1 - v * 0.49);
      style(c, alpha, place(h, k, -135 * a + u * b * (i === 0 ? 25 : 0), s, mix((i - 2) * 17, ang, u) * b, 48 * a - 28 * v, (i % 2 ? 55 : -55) * a + v * 42), p > 0.74 && p < 1.3);
    });

    // features on the phone, then the school office on the laptop
    const pos = this.jumpTo?.direct != null ? this.jumpTo.direct : clamp(p - 2, 0, 5), i = Math.round(pos), qq = pos - i;
    this.showFeature(i);
    const fx = mix(cx, m ? 205 : 1060, open), fy = mix(cy, m ? 473 : 422, open), fz = m ? 0.747 : 0.912;
    const alive = p > 1.78, toOffice = ease(6.1, 6.55, p), laptop = ease(6.3, 6.8, p);
    style(q('#slab'), ease(1.51, 1.85, p) * (1 - toOffice), place(fx, fy + toOffice * 40, 0, fz * (0.45 + 0.55 * open) * (1 - 0.08 * toOffice), -10 * (1 - open), 35 * (1 - open), -67 * (1 - open) + 5 * qq), alive && p < 6.4);
    style(q('#laptop'), laptop, place(m ? 205 : 1040, (m ? 500 : 430) + (1 - laptop) * 50, 0, (m ? 0.62 : 1) * (0.94 + 0.06 * laptop), 0, (1 - laptop) * 14), p > 6.6);
    style(q('#description'), ease(1.68, 1.95, p), 'translateY(' + ((1 - open) * 46) + 'px)', alive);
    const flip = 1 - ease(0.08, 0.50, Math.abs(qq)), words = q('#words'), view = q('#view');
    words.style.transform = 'translateY(' + (-52 * qq) + 'px)'; words.style.opacity = String(flip);
    view.style.opacity = String(0.15 + 0.85 * flip); view.style.transform = 'translateY(' + (-92 * qq) + 'px)';
    q('#action').style.opacity = String(0.3 + 0.7 * flip);

    const n = p < 0.51 ? 0 : p < 1.58 ? 1 : i + 2;
    if (n !== this.act) {
      this.act = n;
      if (!this.playing) this.playLabel();
      this.dots.forEach((d, j) => { d.classList.toggle('active', j === n); if (j === n) d.setAttribute('aria-current', 'step'); else d.removeAttribute('aria-current'); });
      const label = n === 0 ? 'Scroll to discover' : n === 1 ? 'See the school day' : n === LAST ? 'Keep scrolling' : FEATURES[n - 1][0];
      q('#next').innerHTML = icon('down') + '<span>' + label + '</span>';
      q('#next').setAttribute('aria-label', label);
    }
    // the bus moves along its route
    if (i === 0 || p < 1.98) {
      const u = this.reduce ? 0.91 : (time % 4400) / 4400, d = smooth(u) * 265;
      const xx = d < 88 ? 26 + d : d < 144 ? 114 : 114 + (d - 144), yy = d < 88 ? 107 : d < 144 ? 107 - (d - 88) : 51;
      this.qa('.bus').forEach(e => { e.style.left = (xx / 280 * 100) + '%'; e.style.top = (yy / 142 * 100) + '%'; });
    }
    if (i === 3) this.qa('.chart i').forEach((e, j) => { e.style.transform = 'scaleY(' + (0.14 + 0.86 * ease(4.48 + j * 0.045, 4.81 + j * 0.045, p)) + ')'; });
  }
}
