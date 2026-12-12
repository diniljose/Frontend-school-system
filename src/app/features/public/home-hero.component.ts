import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, Input, NgZone, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../../shared/components/icon.component';

/**
 * Opening scene: an illustrated school morning (night in dark mode).
 * Little speech bubbles pop out of the campus — attendance from a classroom, a fee from the office,
 * a parent's reply from a home, the bus on its way — so the product is felt, not explained.
 * Scrolling walks you "into" the school. Pointer moves the layers a little.
 */
@Component({
  selector: 'app-home-hero',
  standalone: true,
  imports: [CommonModule, RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="hero" (pointermove)="move($event)">
      <div class="sky" aria-hidden="true">
        <i class="star" *ngFor="let s of stars" [style.left.%]="s[0]" [style.top.%]="s[1]" [style.animation-delay.s]="s[2]"></i>
        <span class="orb"></span>
      </div>

      <div class="copy">
        @if (badge) { <span class="badge"><span class="dot"></span>{{ badge }}</span> }
        <h1>{{ title }}</h1>
        <p class="sub">{{ subtitle }}</p>
        <div class="ctas">
          <a class="btn-cta" routerLink="/signup"><app-icon name="rocket" [size]="18" /> Try it free for {{ trialDays }} days</a>
          <button type="button" class="btn-soft" (click)="down()"><app-icon name="play" [size]="14" /> See how it works</button>
        </div>
      </div>

      <div class="scene" aria-hidden="true">
        <svg viewBox="0 0 1440 600" preserveAspectRatio="xMidYMax slice" class="world">
          <defs>
            <linearGradient id="hh-far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="c-far1" /><stop offset="1" class="c-far2" /></linearGradient>
            <linearGradient id="hh-mid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="c-mid1" /><stop offset="1" class="c-mid2" /></linearGradient>
            <linearGradient id="hh-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="c-wall1" /><stop offset="1" class="c-wall2" /></linearGradient>
            <linearGradient id="hh-roof" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14bdb3" /><stop offset="1" stop-color="#0a827c" /></linearGradient>
            <linearGradient id="hh-win" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="c-win1" /><stop offset="1" class="c-win2" /></linearGradient>
            <filter id="hh-soft" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#052e2b" flood-opacity=".16" /></filter>
          </defs>

          <!-- clouds -->
          <g class="clouds">
            <g class="cloud c1"><ellipse cx="200" cy="90" rx="70" ry="22" /><ellipse cx="240" cy="76" rx="44" ry="28" /><ellipse cx="170" cy="80" rx="34" ry="20" /></g>
            <g class="cloud c2"><ellipse cx="760" cy="60" rx="60" ry="18" /><ellipse cx="792" cy="48" rx="36" ry="22" /></g>
            <g class="cloud c3"><ellipse cx="1260" cy="120" rx="76" ry="22" /><ellipse cx="1300" cy="104" rx="46" ry="28" /></g>
          </g>

          <!-- hills -->
          <g class="lay far"><path d="M0 330 C 180 270, 330 300, 480 320 S 820 250, 1000 290 S 1300 260, 1440 300 L1440 600 L0 600 Z" fill="url(#hh-far)" /></g>
          <g class="lay mid"><path d="M0 400 C 220 350, 420 380, 600 392 S 980 350, 1180 376 S 1380 360, 1440 370 L1440 600 L0 600 Z" fill="url(#hh-mid)" /></g>

          <g class="lay front">
            <!-- lawn + road -->
            <rect x="0" y="430" width="1440" height="170" class="lawn" />
            <rect x="0" y="508" width="1440" height="56" class="road" />
            <line x1="0" y1="536" x2="1440" y2="536" class="lane" />
            <path d="M770 430 L 830 430 L 852 508 L 748 508 Z" class="path" />

            <!-- home (left) -->
            <g class="home" filter="url(#hh-soft)">
              <rect x="150" y="360" width="130" height="80" rx="6" class="hwall" />
              <path d="M138 366 L215 310 L292 366 Z" class="hroof" />
              <rect x="170" y="384" width="30" height="28" rx="4" class="lit w-home" />
              <rect x="226" y="392" width="28" height="48" rx="4" class="hdoor" />
            </g>

            <!-- trees -->
            <g class="tree t1"><rect x="356" y="392" width="8" height="44" rx="3" class="trunk" /><circle cx="360" cy="378" r="30" class="leaf" /><circle cx="342" cy="396" r="20" class="leaf2" /></g>
            <g class="tree t2"><rect x="566" y="384" width="8" height="52" rx="3" class="trunk" /><circle cx="570" cy="364" r="38" class="leaf2" /><circle cx="592" cy="384" r="24" class="leaf" /></g>
            <g class="tree t3"><rect x="1196" y="388" width="8" height="48" rx="3" class="trunk" /><circle cx="1200" cy="370" r="34" class="leaf" /><circle cx="1220" cy="390" r="22" class="leaf2" /></g>
            <g class="tree t4"><rect x="1316" y="396" width="7" height="40" rx="3" class="trunk" /><circle cx="1320" cy="382" r="26" class="leaf2" /></g>

            <!-- school -->
            <g class="school" filter="url(#hh-soft)">
              <rect x="640" y="300" width="440" height="140" rx="8" fill="url(#hh-wall)" />
              <rect x="628" y="286" width="464" height="20" rx="8" fill="url(#hh-roof)" />
              <rect x="760" y="196" width="200" height="244" rx="8" fill="url(#hh-wall)" />
              <path d="M744 204 L860 136 L976 204 Z" fill="url(#hh-roof)" />
              <circle cx="860" cy="232" r="22" class="clock" /><path d="M860 232 L860 218 M860 232 L870 238" class="hands" />
              @for (w of winTop; track w; let i = $index) { <rect [attr.x]="w" y="326" width="38" height="42" rx="5" fill="url(#hh-win)" class="win" [style.animation-delay.s]="0.3 + i * 0.12" /> }
              @for (w of winTop; track w; let i = $index) { <rect [attr.x]="w" y="384" width="38" height="40" rx="5" fill="url(#hh-win)" class="win" [style.animation-delay.s]="0.9 + i * 0.12" /> }
              <rect x="790" y="276" width="40" height="38" rx="5" fill="url(#hh-win)" class="win" style="animation-delay:.2s" />
              <rect x="890" y="276" width="40" height="38" rx="5" fill="url(#hh-win)" class="win" style="animation-delay:.25s" />
              <path d="M832 440 L832 372 Q 860 346 888 372 L888 440 Z" class="door" />
              <rect x="818" y="436" width="84" height="8" rx="3" class="step" />
              <rect x="808" y="330" width="104" height="22" rx="6" class="plaque" />
              <text x="860" y="346" text-anchor="middle" class="plaque-t">{{ brandShort }}</text>
              <!-- flag -->
              <rect x="1116" y="210" width="4" height="230" rx="2" class="pole" />
              <path d="M1120 214 C 1140 206, 1152 226, 1176 216 L 1176 250 C 1152 260, 1140 240, 1120 248 Z" class="flag" />
            </g>

            <!-- children walking in -->
            <g class="kid k1"><circle cx="0" cy="-30" r="7" class="skin" /><rect x="-7" y="-22" width="14" height="20" rx="6" class="shirt1" /><rect x="-9" y="-24" width="7" height="14" rx="3" class="bag" /></g>
            <g class="kid k2"><circle cx="0" cy="-26" r="6" class="skin2" /><rect x="-6" y="-19" width="12" height="17" rx="5" class="shirt2" /></g>
            <g class="kid k3"><circle cx="0" cy="-30" r="7" class="skin" /><rect x="-7" y="-22" width="14" height="20" rx="6" class="shirt3" /></g>

            <!-- the bus -->
            <g class="bus">
              <rect x="0" y="-58" width="150" height="54" rx="12" class="bbody" />
              <rect x="120" y="-50" width="26" height="24" rx="5" class="bwin" />
              @for (x of [12, 40, 68, 96]; track x) { <rect [attr.x]="x" y="-50" width="22" height="20" rx="4" class="bwin" /> }
              <rect x="0" y="-22" width="150" height="6" class="bstripe" />
              <circle cx="32" cy="-4" r="11" class="wheel" /><circle cx="118" cy="-4" r="11" class="wheel" />
              <circle cx="32" cy="-4" r="4" class="hub" /><circle cx="118" cy="-4" r="4" class="hub" />
              <rect x="146" y="-20" width="6" height="8" rx="2" class="lamp" />
            </g>
          </g>

          <!-- speech bubbles -->
          @for (b of bubbles; track b.k; let i = $index) {
            <g class="bub" [class]="'bub k-' + b.k" [attr.transform]="'translate(' + b.x + ' ' + b.y + ')'" [style.animation-delay.s]="1.4 + i * 0.55">
              <g class="bub-in" [style.animation-delay.s]="2 + i * 0.7">
                <rect [attr.x]="0" y="0" [attr.width]="b.w" height="58" rx="18" class="bub-bg" />
                <path [attr.d]="b.tail" class="bub-bg" />
                <circle cx="29" cy="29" r="17" [attr.fill]="b.tone" />
                <path [attr.d]="b.icon" class="bub-ic" />
                <text x="56" y="25" class="bub-t">{{ b.t }}</text>
                <text x="56" y="44" class="bub-s">{{ b.s }}</text>
              </g>
            </g>
          }
        </svg>
      </div>

      <button type="button" class="cue" (click)="down()" aria-label="Scroll to see more"><app-icon name="chevron-down" [size]="20" /></button>
    </section>
  `,
  styles: [`
    :host { display: block; --hp: 0; --mx: 0; --my: 0;
      --ink: #052e2b; --sky1: #cdeee7; --sky2: #eef9f6; --orb: #ffc857; --orb-glow: rgba(255, 200, 87, .55);
      --c-far1: #b9e6dc; --c-far2: #d7f1ea; --c-mid1: #8fd8c8; --c-mid2: #b4e6da; --lawn: #9fdcc6; --road: #2c5552; --lane: #ffc857;
      --wall1: #ffffff; --wall2: #eef6f4; --win1: #cfeee8; --win2: #a9dfd5; --winlit: #ffe08a; --leaf: #22b07d; --leaf2: #5cc99b; --trunk: #6c5240;
      --bub: #ffffff; --bub-t: #052e2b; --bub-s: #5b7471; --cloud: #ffffff; }
    :host-context(.dark) { --ink: #eaf7f4; --sky1: #031d1b; --sky2: #0a3b37; --orb: #f3f1e4; --orb-glow: rgba(243, 241, 228, .25);
      --c-far1: #0d4a45; --c-far2: #0a3a36; --c-mid1: #0f5a53; --c-mid2: #0b443f; --lawn: #0d4c45; --road: #062624; --lane: #c9a54a;
      --wall1: #dfe9e7; --wall2: #b9cbc8; --win1: #ffd97a; --win2: #f6b94f; --leaf: #127a5a; --leaf2: #1d8f69; --trunk: #3e2f25;
      --bub: #0f3a37; --bub-t: #eaf7f4; --bub-s: #9cc2bd; --cloud: rgba(255,255,255,.08); }

    .hero { position: relative; min-height: max(680px, calc(100svh - 64px)); overflow: hidden; isolation: isolate;
      background: linear-gradient(180deg, var(--sky1), var(--sky2) 70%); display: flex; flex-direction: column; }
    .sky { position: absolute; inset: 0; z-index: -1; pointer-events: none; }
    .orb { position: absolute; right: 12%; top: 13%; width: 110px; height: 110px; border-radius: 50%; background: var(--orb);
      box-shadow: 0 0 0 26px color-mix(in srgb, var(--orb) 18%, transparent), 0 0 120px 40px var(--orb-glow);
      transform: translate(calc(var(--mx) * -10px), calc(var(--hp) * 120px + var(--my) * -6px)); }
    .star { position: absolute; width: 3px; height: 3px; border-radius: 50%; background: #fff; opacity: 0; }
    :host-context(.dark) .star { animation: twinkle 3.6s ease-in-out infinite; }
    @keyframes twinkle { 50% { opacity: .9; } }

    .copy { position: relative; z-index: 2; width: 100%; max-width: 1180px; margin: 0 auto; padding: clamp(36px, 7vh, 80px) 24px 0; box-sizing: border-box;
      transform: translateY(calc(var(--hp) * -60px)); opacity: calc(1 - var(--hp) * 1.4); }
    .badge { display: inline-flex; align-items: center; gap: 9px; padding: 8px 15px; border-radius: 999px; font-weight: 650; font-size: 14px; color: var(--ink);
      background: color-mix(in srgb, var(--bub) 70%, transparent); border: 1px solid color-mix(in srgb, var(--ink) 10%, transparent); backdrop-filter: blur(10px); }
    .badge .dot { width: 8px; height: 8px; border-radius: 50%; background: #22b07d; box-shadow: 0 0 0 4px rgba(34,176,125,.2); }
    h1 { font-family: var(--font-display); font-optical-sizing: auto; font-weight: 720; color: var(--ink); max-width: 11.5em;
      font-size: clamp(44px, 7vw, 100px); line-height: .96; letter-spacing: -.018em; margin: 22px 0 18px; text-wrap: balance;
      animation: up .9s cubic-bezier(.2,.8,.2,1) both; }
    .sub { font-size: clamp(17px, 1.5vw, 21px); line-height: 1.5; color: color-mix(in srgb, var(--ink) 72%, transparent); max-width: 34em; margin: 0 0 28px;
      animation: up .9s .12s cubic-bezier(.2,.8,.2,1) both; }
    @keyframes up { from { opacity: 0; transform: translateY(24px); } to { opacity: 1; transform: none; } }
    .ctas { display: flex; flex-wrap: wrap; gap: 12px; animation: up .9s .24s cubic-bezier(.2,.8,.2,1) both; }
    .btn-cta { display: inline-flex; align-items: center; gap: 10px; padding: 16px 26px; border-radius: 999px; font-weight: 750; font-size: 16.5px; text-decoration: none;
      color: #fff; background: #052e2b; box-shadow: 0 16px 34px -14px rgba(5,46,43,.7); transition: transform .2s, box-shadow .2s; }
    :host-context(.dark) .btn-cta { background: #ffc857; color: #052e2b; box-shadow: 0 16px 34px -14px rgba(255,200,87,.6); }
    .btn-cta:hover { transform: translateY(-2px); box-shadow: 0 22px 40px -14px rgba(5,46,43,.75); }
    .btn-soft { display: inline-flex; align-items: center; gap: 10px; padding: 16px 22px; border-radius: 999px; font-weight: 700; font-size: 16px; cursor: pointer;
      color: var(--ink); background: color-mix(in srgb, var(--bub) 60%, transparent); border: 1px solid color-mix(in srgb, var(--ink) 14%, transparent); backdrop-filter: blur(10px); }
    .btn-soft:hover { background: var(--bub); }
    .btn-cta:focus-visible, .btn-soft:focus-visible, .cue:focus-visible { outline: 3px solid #ffc857; outline-offset: 3px; }

    .scene { position: relative; flex: 1; min-height: 340px; margin-top: -40px; z-index: 1; }
    .world { position: absolute; inset: 0; width: 100%; height: 100%; transform-origin: 60% 92%; transform: scale(calc(1 + var(--hp) * .35)); }
    .lay { transition: transform .4s ease-out; }
    .far { transform: translate(calc(var(--mx) * -8px), calc(var(--hp) * 30px)); }
    .mid { transform: translate(calc(var(--mx) * -16px), calc(var(--hp) * 14px)); }
    .front { transform: translate(calc(var(--mx) * -26px), 0); }
    .c-far1 { stop-color: var(--c-far1); } .c-far2 { stop-color: var(--c-far2); } .c-mid1 { stop-color: var(--c-mid1); } .c-mid2 { stop-color: var(--c-mid2); }
    .c-wall1 { stop-color: var(--wall1); } .c-wall2 { stop-color: var(--wall2); } .c-win1 { stop-color: var(--win1); } .c-win2 { stop-color: var(--win2); }
    .lawn { fill: var(--lawn); } .road { fill: var(--road); } .lane { stroke: var(--lane); stroke-width: 4; stroke-dasharray: 26 22; opacity: .8; }
    .path { fill: color-mix(in srgb, var(--wall2) 80%, var(--lawn)); }
    .cloud { fill: var(--cloud); opacity: .9; animation: drift 60s linear infinite; } .c2 { animation-duration: 80s; } .c3 { animation-duration: 70s; animation-direction: reverse; }
    @keyframes drift { from { transform: translateX(-60px); } 50% { transform: translateX(60px); } to { transform: translateX(-60px); } }
    .hwall { fill: var(--wall1); } .hroof { fill: #f28b5b; } .hdoor { fill: #0a827c; }
    .lit { fill: var(--win2); } .w-home { animation: glow 1s 2.6s both; }
    .trunk { fill: var(--trunk); } .leaf { fill: var(--leaf); } .leaf2 { fill: var(--leaf2); }
    .tree { transform-box: fill-box; transform-origin: 50% 100%; animation: sway 6s ease-in-out infinite; } .t2 { animation-delay: -2s; } .t3 { animation-delay: -4s; }
    @keyframes sway { 50% { transform: rotate(1.6deg); } }
    .clock { fill: var(--wall1); stroke: #0a827c; stroke-width: 4; } .hands { stroke: #052e2b; stroke-width: 3; stroke-linecap: round; fill: none; }
    .win { animation: glow 1.2s both; }
    @keyframes glow { 0% { fill: var(--win2); } 40% { fill: var(--winlit); } 100% { } }
    .door { fill: #f28b5b; } .step { fill: var(--wall2); } .plaque { fill: #052e2b; } .plaque-t { fill: #fff; font: 700 13px var(--font-display); letter-spacing: .04em; }
    .pole { fill: #8aa6a2; }
    .flag { fill: #f28b5b; transform-box: fill-box; transform-origin: 0 50%; animation: wave 2.4s ease-in-out infinite; }
    @keyframes wave { 50% { transform: skewY(-4deg) scaleX(.94); } }
    .skin { fill: #c98b62; } .skin2 { fill: #8b5a3c; } .shirt1 { fill: #6c7cf5; } .shirt2 { fill: #f28b5b; } .shirt3 { fill: #ffc857; } .bag { fill: #e0578a; }
    .kid { animation: walk 9s linear infinite; }
    .k1 { --x0: 640px; } .k2 { --x0: 700px; animation-delay: -3s; } .k3 { --x0: 600px; animation-delay: -6s; }
    @keyframes walk { 0% { transform: translate(var(--x0), 470px); opacity: 0; } 10% { opacity: 1; } 70% { transform: translate(850px, 444px); opacity: 1; } 80%, 100% { transform: translate(858px, 440px); opacity: 0; } }
    .bbody { fill: #ffc857; } .bwin { fill: #cfeee8; } :host-context(.dark) .bwin { fill: #ffe08a; } .bstripe { fill: #052e2b; opacity: .85; }
    .wheel { fill: #1b2b2a; } .hub { fill: #c9d6d4; } .lamp { fill: #fff5c2; }
    .bus { animation: drive 18s linear infinite; }
    @keyframes drive { 0% { transform: translate(-220px, 556px); } 42% { transform: translate(640px, 556px); } 52% { transform: translate(640px, 556px); } 100% { transform: translate(1640px, 556px); } }

    .bub { opacity: 0; transform-box: fill-box; animation: pop .6s cubic-bezier(.2,.9,.3,1.35) forwards; }
    .bub-in { animation: bob 5s ease-in-out infinite; }
    @keyframes pop { from { opacity: 0; scale: .6; } to { opacity: 1; scale: 1; } }
    @keyframes bob { 50% { transform: translateY(-6px); } }
    .bub-bg { fill: var(--bub); filter: drop-shadow(0 12px 18px rgba(5,46,43,.18)); }
    .bub-ic { fill: none; stroke: #fff; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
    .bub-t { fill: var(--bub-t); font: 700 15px var(--font-display); } .bub-s { fill: var(--bub-s); font: 500 12.5px var(--font-sans); }

    .cue { position: absolute; left: 50%; bottom: 22px; z-index: 3; width: 44px; height: 44px; margin-left: -22px; border-radius: 50%; display: grid; place-items: center; cursor: pointer;
      background: var(--bub); color: var(--ink); border: 0; box-shadow: 0 10px 24px -10px rgba(5,46,43,.4); animation: nudge 2.2s ease-in-out infinite; }
    @keyframes nudge { 50% { transform: translateY(6px); } }

    @media (max-width: 760px) {
      .copy { text-align: left; padding-top: 28px; }
      .orb { width: 70px; height: 70px; right: 8%; top: 6%; }
      .scene { min-height: 300px; margin-top: 0; }
      .world { transform-origin: 50% 92%; }
      .front, .mid, .far { transform: none; }
      .k-mum, .k-bus { display: none; }
      .k-att { transform: translate(400px, 196px); }
      .k-fee { transform: translate(800px, 140px); }
      .cue { display: none; }
    }
    @media (prefers-reduced-motion: reduce) {
      .cloud, .tree, .flag, .kid, .bus, .bub-in, .cue, .star { animation: none !important; }
      .bub { animation-duration: .01s; animation-delay: 0s !important; }
      .bus { transform: translate(380px, 556px); }
      .kid { display: none; }
    }
  `],
})
export class HomeHeroComponent implements AfterViewInit, OnDestroy {
  private el = inject(ElementRef<HTMLElement>);
  private zone = inject(NgZone);

  @Input() title = '';
  @Input() subtitle = '';
  @Input() badge = '';
  @Input() trialDays = 14;
  @Input() currency = 'USD';
  @Input() set brand(v: string) { this.brandShort = (v || 'SCHOOL').toUpperCase().slice(0, 12); }
  brandShort = 'SCHOOL';

  readonly winTop = [664, 712, 980, 1028];
  readonly stars = Array.from({ length: 26 }, (_, i) => [(i * 37) % 100, (i * 23) % 45, (i % 7) * 0.5]);
  bubbles: { k: string; x: number; y: number; w: number; t: string; s: string; tone: string; icon: string; tail: string }[] = [];

  private raf = 0;
  private onScroll = () => { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.scroll(); }); };

  ngOnInit(): void {
    const fee = this.fmt(4500);
    const mk = (k: string, x: number, y: number, t: string, s: string, tone: string, icon: string, tailRight = false) => {
      const w = Math.max(t.length * 8.6, s.length * 6.9) + 76;
      const tx = tailRight ? w - 40 : 30;
      return { k, x, y, w, t, s, tone, icon, tail: `M${tx} 54 L${tx + 10} 72 L${tx + 22} 54 Z` };
    };
    const tick = 'M21 29 l6 6 l11 -12';
    this.bubbles = [
      mk('att', 560, 214, 'Class 5A — all here', '8:02 am · 32 of 32', '#22b07d', tick, true),
      mk('fee', 1000, 214, `Fee received · ${fee}`, 'Receipt sent to parent', '#0faaa1', 'M22 22 h14 M22 29 h14 M22 36 h9'),
      mk('mum', 90, 244, 'Got it, thank you!', "Aarav's mum · read ✓✓", '#f28b5b', 'M20 24 h18 v11 h-10 l-5 5 v-5 h-3 Z'),
      mk('bus', 1150, 300, 'Bus 3 is on its way', '4 stops · about 9 min', '#e0a106', 'M20 22 h18 v12 h-18 Z M23 38 v2 M35 38 v2'),
    ];
  }

  ngAfterViewInit(): void {
    if (typeof window === 'undefined') return;
    this.zone.runOutsideAngular(() => window.addEventListener('scroll', this.onScroll, { passive: true }));
    this.scroll();
  }
  ngOnDestroy(): void { window.removeEventListener('scroll', this.onScroll); if (this.raf) cancelAnimationFrame(this.raf); }

  private scroll(): void {
    const h = (this.el.nativeElement as HTMLElement).offsetHeight || window.innerHeight;
    const p = Math.min(1, Math.max(0, window.scrollY / h));
    (this.el.nativeElement as HTMLElement).style.setProperty('--hp', p.toFixed(3));
  }

  move(e: PointerEvent): void {
    if (e.pointerType !== 'mouse') return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const s = (this.el.nativeElement as HTMLElement).style;
    s.setProperty('--mx', (((e.clientX - r.left) / r.width) - 0.5).toFixed(3));
    s.setProperty('--my', (((e.clientY - r.top) / r.height) - 0.5).toFixed(3));
  }

  down(): void { document.getElementById('inside')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }

  private fmt(v: number): string {
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: this.currency || 'USD', maximumFractionDigits: 0 }).format(v); } catch { return `${this.currency} ${v}`; }
  }
}
