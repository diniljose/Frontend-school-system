import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, Input, NgZone, OnDestroy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IconComponent } from '../../shared/components/icon.component';

interface Moment { key: string; time: string; title: string; line: string; icon: string; tone: string; sky: [string, string]; sun: [number, number]; pop: string; }

/**
 * "A day at school": one pinned sky panel. As you scroll, the sky moves from morning to evening,
 * the sun travels across, and the half-phone rising from the bottom shows what happens at that hour.
 */
@Component({
  selector: 'app-home-day',
  standalone: true,
  imports: [CommonModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="day" [style.height.vh]="100 + moments.length * 62">
      <div class="pin">
        <div class="panel" [style.--s1]="m().sky[0]" [style.--s2]="m().sky[1]" [style.--tone]="m().tone">
          <span class="sun" [style.left.%]="m().sun[0]" [style.top.%]="m().sun[1]" [class.dusk]="active() === moments.length - 1" aria-hidden="true"></span>
          <svg class="hills" viewBox="0 0 1200 160" preserveAspectRatio="none" aria-hidden="true"><path d="M0 110 C 200 60, 380 90, 560 96 S 900 50, 1200 80 L1200 160 L0 160 Z" /></svg>

          <div class="txt">
            <div class="clock">
              @for (x of moments; track x.key; let i = $index) {
                <button type="button" [class.on]="i === active()" [class.past]="i < active()" (click)="jump(i)" [attr.aria-label]="x.time + ' — ' + x.title">{{ x.time }}</button>
              }
            </div>
            @for (k of [active()]; track k) {
              <div class="say">
                <h2>{{ m().title }}</h2>
                <p>{{ m().line }}</p>
              </div>
            }
          </div>

          <div class="phone-wrap" aria-hidden="true">
            @for (k of [active()]; track k) { <span class="pop">{{ m().pop }}</span> }
            <div class="phone">
              <div class="island"></div>
              <div class="screen">
                @for (x of moments; track x.key; let i = $index) {
                  <div class="view" [class.on]="i === active()">
                    @if (i === active()) { <ng-container *ngTemplateOutlet="scr; context: { $implicit: x }" /> }
                  </div>
                }
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <ng-template #scr let-m>
      <div class="s" [style.--tone]="m.tone">
        <div class="bar"><span class="ic"><app-icon [name]="m.icon" [size]="15" /></span><b>{{ m.title }}</b></div>
        @switch (m.key) {
          @case ('att') {
            <div class="big"><b>31</b><span>of 32 here</span></div>
            <div class="grid">@for (k of kids; track k.n; let j = $index) { <div class="kid" [class.away]="k.away" [style.--d]="j * .09 + 's'"><span [style.background]="'hsl(' + k.h + ' 60% 58%)'">{{ k.n[0] }}<em><app-icon [name]="k.away ? 'x' : 'check'" [size]="10" [stroke]="3.5" /></em></span><small>{{ k.n }}</small></div> }</div>
          }
          @case ('msg') {
            <div class="notes">
              <div class="nt" style="--d:.1s"><span class="ni" style="background:#22b07d"><app-icon name="check" [size]="15" [stroke]="3" /></span><div><b>Aarav reached school</b><small>8:02 · sent to Mum & Dad</small></div></div>
              <div class="nt" style="--d:.6s"><span class="ni"><app-icon name="calendar" [size]="15" /></span><div><b>Sports day on Friday 🏅</b><small>To all parents of Class 5</small></div></div>
              <div class="nt" style="--d:1.1s"><span class="ni" style="background:#6c7cf5"><app-icon name="eye" [size]="15" /></span><div><b>212 parents have read it</b><small>Remind the other 9?</small></div></div>
            </div>
          }
          @case ('marks') {
            <div class="card-rep"><span class="grade">A+</span><div><b>Riya's report card</b><small>Term 1 · 94% · Rank 3</small></div></div>
            <div class="chart">@for (h of [62, 80, 71, 94, 86]; track $index; let j = $index) { <div class="col"><i [style.--h]="h + '%'" [style.--d]="j * 0.1 + 's'"></i><small>{{ ['Ma', 'Sc', 'En', 'Art', 'Hi'][j] }}</small></div> }</div>
          }
          @case ('fees') {
            <div class="rcpt"><small>Term fee · Class 7</small><div class="amt">{{ fmt(4500) }}</div><small>Receipt #2041 · sent to parent</small><span class="stamp">PAID</span></div>
            <div class="coins">@for (c of [0, 1, 2]; track c) { <i [style.--d]="0.5 + c * 0.22 + 's'" [style.--x]="c * 46 + 'px'">{{ sym() }}</i> }</div>
          }
          @case ('bus') {
            <div class="map">
              <svg viewBox="0 0 220 150" preserveAspectRatio="none"><path class="rt" d="M14 132 C 50 122, 40 72, 92 72 S 140 28, 206 18" /></svg>
              <span class="stop" style="left:6%;top:88%"></span><span class="stop" style="left:42%;top:48%"></span><span class="stop" style="left:93.6%;top:12%"></span>
              <span class="bs"><app-icon name="bus" [size]="15" /></span>
            </div>
            <div class="eta"><b>Bus 3</b><span>32 children on board · home by 4:10</span></div>
          }
        }
      </div>
    </ng-template>
  `,
  styles: [`
    :host { display: block; }
    .day { position: relative; }
    .pin { position: sticky; top: 0; height: 100vh; display: grid; place-items: center; padding: 76px 20px 20px; box-sizing: border-box; }
    .panel { position: relative; width: 100%; max-width: 1200px; height: 100%; max-height: 720px; border-radius: 44px; overflow: hidden; isolation: isolate;
      display: grid; grid-template-columns: 1.05fr .95fr; align-items: center; transition: background 1s ease;
      background: linear-gradient(180deg, var(--s1), var(--s2)); box-shadow: 0 40px 80px -50px rgba(5,46,43,.45); }
    .sun { position: absolute; width: 90px; height: 90px; margin: -45px; border-radius: 50%; z-index: -1; background: #ffd66b;
      box-shadow: 0 0 0 20px rgba(255,214,107,.18), 0 0 90px 30px rgba(255,214,107,.45); transition: left 1.1s cubic-bezier(.3,.7,.2,1), top 1.1s cubic-bezier(.3,.7,.2,1), background 1s, box-shadow 1s; }
    .sun.dusk { background: #ff9a6b; box-shadow: 0 0 0 20px rgba(255,154,107,.2), 0 0 110px 40px rgba(255,120,90,.45); }
    .hills { position: absolute; left: 0; right: 0; bottom: 0; width: 100%; height: 26%; z-index: -1; }
    .hills path { fill: rgba(255,255,255,.35); }
    .txt { padding: 0 0 0 clamp(28px, 5vw, 72px); color: #052e2b; }
    .clock { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 26px; }
    .clock button { border: 0; cursor: pointer; padding: 8px 13px; border-radius: 999px; font: 700 13px var(--font-sans); color: rgba(5,46,43,.55); background: rgba(255,255,255,.35); transition: all .3s; }
    .clock button.past { color: rgba(5,46,43,.8); }
    .clock button.on { color: #fff; background: #052e2b; transform: scale(1.06); }
    .clock button:focus-visible { outline: 3px solid #052e2b; outline-offset: 2px; }
    .say { animation: say .6s cubic-bezier(.2,.8,.2,1) both; }
    @keyframes say { from { opacity: 0; transform: translateY(18px); filter: blur(6px); } to { opacity: 1; transform: none; filter: none; } }
    h2 { color: #052e2b; font-family: var(--font-display); font-weight: 720; font-size: clamp(36px, 4.6vw, 64px); line-height: 1; letter-spacing: -.02em; margin: 0 0 16px; max-width: 9.5em; text-wrap: balance; }
    .say p { font-size: clamp(17px, 1.5vw, 20px); line-height: 1.5; margin: 0; max-width: 24em; color: rgba(5,46,43,.75); }

    .phone-wrap { position: relative; align-self: end; height: 82%; display: flex; justify-content: center; }
    .phone-wrap::after { content: ''; position: absolute; left: -10%; right: -10%; bottom: 0; height: 26%; z-index: 5; pointer-events: none; background: linear-gradient(180deg, transparent, var(--s2) 85%); transition: background 1s; }
    .phone { position: relative; width: min(330px, 80%); height: 100%; border-radius: 52px 52px 0 0; padding: 12px 12px 0; box-sizing: border-box;
      background: linear-gradient(160deg, #22403d, #0a1c1b); box-shadow: 0 -10px 60px -20px rgba(5,46,43,.5), inset 0 0 0 2px rgba(255,255,255,.08); }
    .island { position: absolute; top: 22px; left: 50%; width: 96px; height: 28px; margin-left: -48px; border-radius: 16px; background: #050d0c; z-index: 3; }
    .screen { position: relative; height: 100%; border-radius: 42px 42px 0 0; overflow: hidden; background: #f5faf9; }
    :host-context(.dark) .screen { background: #0b2422; color: #eaf7f4; }
    .view { position: absolute; inset: 0; }
    .view.on { animation: swap .55s cubic-bezier(.2,.8,.2,1) both; }
    @keyframes swap { from { opacity: 0; transform: translateY(30px) scale(.98); } to { opacity: 1; transform: none; } }
    .pop { position: absolute; z-index: 4; left: 4%; top: 16%; padding: 10px 16px; border-radius: 18px; font: 750 15px var(--font-display); color: #052e2b; background: #fff;
      box-shadow: 0 18px 30px -14px rgba(5,46,43,.45); animation: popin .6s .35s cubic-bezier(.2,.9,.3,1.4) both, float 4s 1s ease-in-out infinite; }
    @keyframes popin { from { opacity: 0; transform: scale(.6) rotate(-6deg); } to { opacity: 1; transform: rotate(-4deg); } }
    @keyframes float { 50% { transform: rotate(-4deg) translateY(-8px); } }

    /* screens */
    .s { padding: 62px 18px 18px; display: flex; flex-direction: column; gap: 14px; }
    .bar { display: flex; align-items: center; gap: 9px; } .bar b { font-family: var(--font-display); font-size: 17px; }
    .ic { width: 30px; height: 30px; border-radius: 10px; display: grid; place-items: center; color: #fff; background: var(--tone); }
    small { font-size: 12px; opacity: .6; }
    .big { display: flex; align-items: baseline; gap: 8px; } .big b { font-family: var(--font-display); font-size: 54px; line-height: 1; color: var(--tone); } .big span { font-weight: 650; opacity: .7; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px 6px; }
    .kid { display: flex; flex-direction: column; align-items: center; gap: 5px; }
    .kid > span { position: relative; width: 50px; height: 50px; border-radius: 50%; display: grid; place-items: center; color: #fff; font-weight: 800; }
    .kid em { position: absolute; right: -3px; bottom: -3px; width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; background: #22b07d; color: #fff; border: 2px solid #f5faf9;
      transform: scale(0); animation: tick .4s calc(.3s + var(--d)) cubic-bezier(.2,.9,.3,1.6) forwards; }
    .kid.away em { background: #e5484d; } .kid.away > span { filter: grayscale(.6); opacity: .7; }
    @keyframes tick { to { transform: scale(1); } }
    .notes { display: flex; flex-direction: column; gap: 10px; }
    .nt { display: flex; gap: 11px; align-items: center; padding: 13px; border-radius: 20px; background: #fff; box-shadow: 0 8px 22px -14px rgba(5,46,43,.4); opacity: 0; transform: translateY(-18px) scale(.96);
      animation: drop .55s var(--d) cubic-bezier(.2,.9,.3,1.25) forwards; }
    :host-context(.dark) .nt { background: #12322f; }
    @keyframes drop { to { opacity: 1; transform: none; } }
    .ni { width: 36px; height: 36px; border-radius: 12px; display: grid; place-items: center; color: #fff; background: var(--tone); flex-shrink: 0; }
    .nt b { display: block; font-size: 14px; }
    .card-rep { display: flex; gap: 12px; align-items: center; padding: 14px; border-radius: 20px; background: #fff; box-shadow: 0 8px 22px -14px rgba(5,46,43,.4); }
    :host-context(.dark) .card-rep, :host-context(.dark) .rcpt { background: #12322f; }
    .grade { width: 52px; height: 52px; border-radius: 16px; display: grid; place-items: center; font: 800 21px var(--font-display); color: #fff; background: var(--tone); }
    .card-rep b { display: block; font-size: 15px; }
    .chart { display: flex; align-items: flex-end; gap: 10px; height: 190px; padding: 14px 12px 8px; border-radius: 20px; background: color-mix(in srgb, var(--tone) 9%, transparent); }
    .col { flex: 1; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 6px; }
    .col i { width: 100%; height: 0; border-radius: 10px 10px 4px 4px; background: linear-gradient(180deg, var(--tone), color-mix(in srgb, var(--tone) 35%, transparent)); animation: grow .8s calc(.2s + var(--d)) cubic-bezier(.2,.8,.2,1) forwards; }
    @keyframes grow { to { height: var(--h); } }
    .rcpt { position: relative; padding: 20px 18px; border-radius: 22px; background: #fff; box-shadow: 0 8px 22px -14px rgba(5,46,43,.4); display: flex; flex-direction: column; gap: 6px; }
    .amt { font: 800 40px var(--font-display); letter-spacing: -.02em; }
    .stamp { position: absolute; right: 14px; top: 16px; padding: 3px 10px; border: 3px solid #22b07d; color: #22b07d; border-radius: 9px; font-weight: 900; letter-spacing: .05em; opacity: 0; transform: rotate(-14deg) scale(2.2);
      animation: stamp .45s .35s cubic-bezier(.2,.9,.3,1.4) forwards; }
    @keyframes stamp { to { opacity: 1; transform: rotate(-14deg) scale(1); } }
    .coins { position: relative; height: 120px; }
    .coins i { position: absolute; top: 0; left: calc(24% + var(--x)); width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; font-style: normal; font-weight: 900; color: #7a5200;
      background: radial-gradient(circle at 35% 30%, #ffe9a8, #f2b632); box-shadow: 0 8px 16px -8px rgba(0,0,0,.45); opacity: 0; animation: coin 1.2s var(--d) cubic-bezier(.3,.6,.4,1) forwards; }
    @keyframes coin { 0% { opacity: 0; transform: translateY(-30px); } 30% { opacity: 1; } 100% { opacity: 1; transform: translateY(60px) rotate(18deg); } }
    .map { position: relative; height: 220px; border-radius: 22px; overflow: hidden; background-color: color-mix(in srgb, var(--tone) 7%, #fff);
      background-image: linear-gradient(rgba(5,46,43,.06) 1px, transparent 1px), linear-gradient(90deg, rgba(5,46,43,.06) 1px, transparent 1px); background-size: 26px 26px; }
    :host-context(.dark) .map { background-color: #12322f; }
    .map svg { position: absolute; inset: 0; width: 100%; height: 100%; }
    .rt { fill: none; stroke: var(--tone); stroke-width: 6; stroke-linecap: round; stroke-dasharray: 360; stroke-dashoffset: 360; animation: draw 1.3s .2s forwards; }
    @keyframes draw { to { stroke-dashoffset: 0; } }
    .stop { position: absolute; width: 14px; height: 14px; margin: -7px; border-radius: 50%; background: #fff; border: 4px solid var(--tone); }
    .bs { position: absolute; left: 6%; top: 88%; width: 36px; height: 28px; margin: -14px -18px; border-radius: 9px; display: grid; place-items: center; color: #fff; background: var(--tone); animation: ride 3.6s .8s ease-in-out infinite alternate; }
    @keyframes ride { 50% { left: 42%; top: 48%; } 100% { left: 93.6%; top: 12%; } }
    .eta { display: flex; flex-direction: column; gap: 2px; padding: 14px; border-radius: 18px; color: #fff; background: var(--tone); } .eta b { font: 800 19px var(--font-display); } .eta span { font-size: 13px; opacity: .9; }

    @media (max-width: 860px) {
      .pin { padding: 64px 10px 10px; }
      .panel { grid-template-columns: 1fr; grid-template-rows: auto 1fr; border-radius: 30px; max-height: none; }
      .txt { padding: 26px 22px 0; } .clock { margin-bottom: 14px; gap: 4px; } .clock button { padding: 6px 10px; font-size: 12px; }
      h2 { font-size: 30px; margin-bottom: 8px; } .say p { font-size: 15.5px; }
      .phone-wrap { height: 100%; min-height: 0; } .phone { width: min(290px, 78%); border-radius: 44px 44px 0 0; } .screen { border-radius: 34px 34px 0 0; }
      .pop { left: 2%; top: 8%; font-size: 13px; padding: 8px 12px; }
      .sun { width: 60px; height: 60px; margin: -30px; }
      .s { padding-top: 54px; gap: 10px; } .kid > span { width: 42px; height: 42px; } .big b { font-size: 42px; } .chart { height: 150px; } .map { height: 170px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .say, .view.on, .pop, .kid em, .nt, .col i, .stamp, .coins i, .rt, .bs { animation-duration: .01s !important; animation-delay: 0s !important; animation-iteration-count: 1 !important; }
      .panel, .sun { transition: none; }
    }
  `],
})
export class HomeDayComponent implements AfterViewInit, OnDestroy {
  private el = inject(ElementRef<HTMLElement>);
  private zone = inject(NgZone);
  @Input() currency = 'USD';

  readonly moments: Moment[] = [
    { key: 'att', time: '8:00', title: 'Attendance in one tap', line: 'Teachers tick the class on their phone — done before the first bell stops ringing.', icon: 'check-circle', tone: '#22b07d', sky: ['#ffe3c4', '#e3f6ef'], sun: [7, 14], pop: '✓ 31 of 32 here' },
    { key: 'msg', time: '8:05', title: 'Parents know right away', line: 'Absent, holiday or sports day — every parent hears it, and you see who read it.', icon: 'bell', tone: '#f28b5b', sky: ['#cdeffc', '#eefaf7'], sun: [26, 8], pop: '212 read it 👀' },
    { key: 'marks', time: '12:30', title: 'Marks in. Report cards out.', line: 'Type the marks once. Grades, ranks and report cards appear on their own.', icon: 'book-open', tone: '#8a5cf6', sky: ['#bfe8ff', '#f1fbfb'], sun: [48, 6], pop: 'Riya got an A+ 🎉' },
    { key: 'fees', time: '2:00', title: 'Fees without the queue', line: 'Collect, print the receipt, and always know who still has to pay.', icon: 'wallet', tone: '#0faaa1', sky: ['#ffe6c7', '#fff5e9'], sun: [70, 9], pop: '' },
    { key: 'bus', time: '3:30', title: 'Everyone gets home', line: 'Routes, stops and bus lists — every child on the right bus.', icon: 'bus', tone: '#e0578a', sky: ['#ffc6a5', '#f7d6e6'], sun: [92, 18], pop: 'Home by 4:10 🏠' },
  ];
  readonly kids = [
    { n: 'Aarav', h: 200, away: false }, { n: 'Meera', h: 330, away: false }, { n: 'Kabir', h: 30, away: true }, { n: 'Zara', h: 270, away: false },
    { n: 'Ishaan', h: 150, away: false }, { n: 'Anaya', h: 10, away: false }, { n: 'Vihaan', h: 230, away: false }, { n: 'Sara', h: 300, away: false },
  ];
  readonly active = signal(0);
  m() { return this.moments[this.active()]; }

  private raf = 0;
  private onScroll = () => { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.update(); }); };

  ngOnInit(): void { this.moments[3].pop = `+${this.fmt(4500)} received`; }

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => window.addEventListener('scroll', this.onScroll, { passive: true }));
    this.update();
  }
  ngOnDestroy(): void { window.removeEventListener('scroll', this.onScroll); if (this.raf) cancelAnimationFrame(this.raf); }

  private section(): HTMLElement | null { return (this.el.nativeElement as HTMLElement).querySelector('.day'); }

  private update(): void {
    const sec = this.section(); if (!sec) return;
    const r = sec.getBoundingClientRect();
    const total = r.height - window.innerHeight;
    const p = total > 0 ? Math.min(0.9999, Math.max(0, -r.top / total)) : 0;
    const idx = Math.floor(p * this.moments.length);
    if (idx !== this.active()) this.zone.run(() => this.active.set(idx));
  }

  /** Clicking a time on the clock scrolls to that moment. */
  jump(i: number): void {
    const sec = this.section(); if (!sec) return;
    const total = sec.offsetHeight - window.innerHeight;
    const top = sec.getBoundingClientRect().top + window.scrollY + total * ((i + 0.5) / this.moments.length);
    window.scrollTo({ top, behavior: 'smooth' });
  }

  fmt(v: number): string { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: this.currency || 'USD', maximumFractionDigits: 0 }).format(v); } catch { return `${this.currency} ${v}`; } }
  sym(): string { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: this.currency || 'USD' }).formatToParts(0).find(p => p.type === 'currency')?.value || '$'; } catch { return '$'; } }
}
