import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, Input, NgZone, OnDestroy, inject, signal } from '@angular/core';
import { HomeCardVisualComponent, HomePartKey } from './home-card-visual.component';
import { IconComponent } from '../../shared/components/icon.component';

interface Part { key: HomePartKey; name: string; line: string; icon: string; tone: string; }

/**
 * "Look inside": a dark stage. The app is a stack of glass layers; as you scroll,
 * each layer lifts out of the stack, turns to face you and opens into a full, readable card.
 */
@Component({
  selector: 'app-home-explode',
  standalone: true,
  imports: [IconComponent, HomeCardVisualComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="xp">
      <div class="pin">
        <div class="glow" [style.--tone]="cur().tone" aria-hidden="true"></div>

        <div class="cap">
          <h2>{{ active() < 0 ? 'Open it up.' : cur().name }}</h2>
          <p class="line">{{ active() < 0 ? 'Eight parts. One app. Scroll and watch them come out one by one.' : cur().line }}</p>
          <ol class="toc">
            @for (p of parts; track p.key; let i = $index) {
              <li [class.on]="i === active()" [class.done]="i < active()" [style.--tone]="p.tone"><span><app-icon [name]="p.icon" [size]="15" /></span>{{ p.name }}</li>
            }
          </ol>
        </div>

        <div class="stage" aria-hidden="true">
          <div class="stack">
            @for (p of parts; track p.key; let i = $index) {
              <div class="plate" [style.--i]="i" [style.--tone]="p.tone" [class.out]="i === active()" [class.gone]="i < active()">
                <span class="pi"><app-icon [name]="p.icon" [size]="34" /></span>
              </div>
            }
          </div>

          @for (k of shown(); track k) {
            @let P = parts[k];
            <article class="card" [style.--tone]="P.tone" [attr.data-k]="P.key">
              <header><span class="ci"><app-icon [name]="P.icon" [size]="17" /></span><b>{{ P.name }}</b><span class="live"><i></i> Live</span></header>
              <app-home-card-visual [part]="P.key" [currency]="currency" />
            </article>
          }
        </div>
      </div>
    </section>
  `,
  styles: [`
    :host { display: block; --tilt: 0; --ex: 0; }
    .xp { position: relative; height: 520vh; background: #052e2b; color: #eaf7f4; }
    :host-context(.dark) .xp { background: #031a18; }
    .pin { position: sticky; top: 0; height: 100vh; overflow: hidden; display: grid; grid-template-columns: minmax(300px, .8fr) 1.2fr; gap: 24px; align-items: center;
      max-width: 1240px; margin: 0 auto; padding: 72px 28px 28px; box-sizing: border-box; }
    .glow { position: absolute; inset: 0; pointer-events: none; transition: background .8s;
      background: radial-gradient(520px 420px at 70% 55%, color-mix(in srgb, var(--tone) 34%, transparent), transparent 70%), radial-gradient(600px 400px at 10% 100%, rgba(15,170,161,.18), transparent 70%); }
    .pin::before { content: ''; position: absolute; inset: 0; pointer-events: none; opacity: .35;
      background-image: radial-gradient(rgba(155,231,216,.22) 1px, transparent 1px); background-size: 28px 28px;
      mask-image: radial-gradient(ellipse at 65% 50%, #000 10%, transparent 70%); -webkit-mask-image: radial-gradient(ellipse at 65% 50%, #000 10%, transparent 70%); }
    .cap { position: relative; z-index: 2; }
    h2 { font-family: var(--font-display); font-weight: 720; font-size: clamp(40px, 5.2vw, 72px); line-height: .98; letter-spacing: -.02em; margin: 0; color: #fff; }
    .line { font-size: clamp(17px, 1.5vw, 20px); line-height: 1.5; color: #b9d8d3; margin: 16px 0 28px; max-width: 26em; min-height: 3em; }
    .toc { list-style: none; padding: 0; margin: 0; display: grid; gap: 4px; }
    .toc li { display: flex; align-items: center; gap: 12px; padding: 7px 10px; border-radius: 12px; font-weight: 600; font-size: 15px; color: rgba(234,247,244,.42); transition: all .35s; }
    .toc li span { width: 28px; height: 28px; border-radius: 9px; display: grid; place-items: center; background: rgba(255,255,255,.06); transition: all .35s; }
    .toc li.done { color: rgba(234,247,244,.7); }
    .toc li.on { color: #fff; background: rgba(255,255,255,.07); transform: translateX(6px); }
    .toc li.on span { background: var(--tone); color: #fff; box-shadow: 0 6px 18px -6px var(--tone); }

    .stage { position: relative; height: min(76vh, 640px); perspective: 1800px; }
    .stack { position: absolute; left: 4%; top: 50%; width: 230px; height: 160px; margin-top: -40px; transform-style: preserve-3d;
      transform: rotateX(calc(var(--tilt) * 58deg)) rotateZ(calc(var(--tilt) * -40deg)) scale(calc(1.3 - var(--tilt) * .3)); }
    .plate { position: absolute; inset: 0; border-radius: 22px; display: grid; place-items: center; transform-style: preserve-3d;
      transform: translateZ(calc(var(--ex) * (var(--i) - 3.5) * 34px)); transition: transform .7s cubic-bezier(.2,.8,.2,1), opacity .5s;
      background: linear-gradient(145deg, color-mix(in srgb, var(--tone) 70%, #fff 10%), color-mix(in srgb, var(--tone) 55%, #052e2b));
      border: 1px solid rgba(255,255,255,.28); box-shadow: inset 0 1px 0 rgba(255,255,255,.35), 0 18px 30px -16px rgba(0,0,0,.6); }
    .pi { color: rgba(255,255,255,.92); filter: drop-shadow(0 4px 6px rgba(0,0,0,.25)); }
    .plate.gone { opacity: .55; }
    .plate.out { transform: translateZ(calc(var(--ex) * (var(--i) - 3.5) * 34px + 160px)) translate(120px, -40px); opacity: 0; }

    .card { display: flex; flex-direction: column; position: absolute; right: 0; top: 50%; width: min(460px, 92%); margin-top: -175px; height: 350px; box-sizing: border-box; border-radius: 28px; overflow: hidden; z-index: 3;
      background: #fbfefd; color: #052e2b; box-shadow: 0 50px 80px -30px rgba(0,0,0,.65), 0 0 0 1px rgba(255,255,255,.4), 0 0 70px -10px color-mix(in srgb, var(--tone) 55%, transparent);
      transform-origin: 0% 100%; animation: emerge .85s cubic-bezier(.2,.85,.25,1) both; }
    @keyframes emerge {
      0% { opacity: 0; transform: translate3d(-300px, 120px, -400px) rotateX(58deg) rotateZ(-38deg) scale(.4); }
      55% { opacity: 1; }
      100% { opacity: 1; transform: translate3d(0, 0, 0) rotateY(-7deg) rotateX(3deg); }
    }
    :host-context(.dark) .card { background: #0d2f2c; color: #eaf7f4; }
    .card header { display: flex; align-items: center; gap: 10px; padding: 16px 18px; background: linear-gradient(90deg, color-mix(in srgb, var(--tone) 16%, transparent), transparent); }
    .card header b { flex: 1; font-family: var(--font-display); font-size: 17px; font-weight: 700; }
    .ci { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; color: #fff; background: var(--tone); }
    .live { display: inline-flex; gap: 6px; align-items: center; font-size: 12px; font-weight: 700; color: #22b07d; } .live i { width: 7px; height: 7px; border-radius: 50%; background: #22b07d; animation: blink 1.6s infinite; }
    @keyframes blink { 50% { opacity: .3; } }

    @media (max-width: 900px) {
      .xp { height: 560vh; }
      .pin { grid-template-columns: 1fr; grid-template-rows: auto 1fr; align-items: start; padding-top: 70px; gap: 6px; }
      h2 { font-size: 36px; } .line { font-size: 16px; margin: 10px 0 0; min-height: 0; } .toc { display: none; }
      .stage { height: 100%; min-height: 380px; }
      .stack { left: 50%; top: 22%; margin-left: -115px; transform: rotateX(calc(var(--tilt) * 58deg)) rotateZ(calc(var(--tilt) * -40deg)) scale(calc(1 - var(--tilt) * .35)); }
      .card { left: 0; margin-inline: auto; top: auto; bottom: 4%; margin-top: 0; width: min(340px, 92%); height: 330px; transform-origin: 50% 100%; }
    }
    @media (prefers-reduced-motion: reduce) {
      .card, .card * { animation-duration: .01s !important; animation-delay: 0s !important; }
    }
  `],
})
export class HomeExplodeComponent implements AfterViewInit, OnDestroy {
  private el = inject(ElementRef<HTMLElement>);
  private zone = inject(NgZone);
  @Input() currency = 'USD';

  readonly parts: Part[] = [
    { key: 'students', name: 'Students & classes', line: 'Every child, class and teacher in one tidy place.', icon: 'students', tone: '#6c7cf5' },
    { key: 'attendance', name: 'Attendance', line: 'Tap, tap, done. The whole class in seconds — parents of absent children hear right away.', icon: 'check-circle', tone: '#22b07d' },
    { key: 'timetable', name: 'Timetable', line: 'A clash-free week for every class and teacher, built in minutes.', icon: 'calendar', tone: '#e99a2c' },
    { key: 'exams', name: 'Exams & results', line: 'Type the marks once. Grades, ranks and report cards appear on their own.', icon: 'book-open', tone: '#8a5cf6' },
    { key: 'fees', name: 'Fees', line: 'Collect, print the receipt, and always know who still has to pay.', icon: 'wallet', tone: '#0faaa1' },
    { key: 'messages', name: 'Messages', line: 'Reach every parent, one class or one child — and see who read it.', icon: 'bell', tone: '#f28b5b' },
    { key: 'transport', name: 'Transport', line: 'Routes, stops and bus lists. Every child on the right bus.', icon: 'bus', tone: '#e0578a' },
    { key: 'screen', name: 'Your dashboard', line: 'All of it comes together on one calm screen — on a phone or a laptop.', icon: 'monitor', tone: '#14bdb3' },
  ];
  readonly active = signal(-1);
  readonly shown = signal<number[]>([]);
  cur() { return this.parts[Math.max(0, this.active())]; }

  private raf = 0;
  private onScroll = () => { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.update(); }); };

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      window.addEventListener('scroll', this.onScroll, { passive: true });
      window.addEventListener('resize', this.onScroll, { passive: true });
    });
    this.update();
  }
  ngOnDestroy(): void {
    window.removeEventListener('scroll', this.onScroll); window.removeEventListener('resize', this.onScroll);
    if (this.raf) cancelAnimationFrame(this.raf);
  }

  private update(): void {
    const sec = (this.el.nativeElement as HTMLElement).querySelector('.xp') as HTMLElement | null;
    if (!sec) return;
    const r = sec.getBoundingClientRect();
    const total = r.height - window.innerHeight;
    const p = total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 0;
    const ease = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c < .5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2; };
    const s = (this.el.nativeElement as HTMLElement).style;
    s.setProperty('--tilt', ease(p / 0.1).toFixed(4));
    s.setProperty('--ex', ease((p - 0.05) / 0.12).toFixed(4));
    const start = 0.16, span = 0.8;
    const idx = p < start ? -1 : Math.min(this.parts.length - 1, Math.floor(((p - start) / span) * this.parts.length));
    if (idx !== this.active()) this.zone.run(() => { this.active.set(idx); this.shown.set(idx < 0 ? [] : [idx]); });
  }
}
