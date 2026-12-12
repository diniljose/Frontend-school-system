import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, Input, NgZone, OnDestroy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IconComponent } from '../../shared/components/icon.component';

interface Part { key: string; name: string; line: string; icon: string; tone: string; }

/**
 * "Look inside": a dark stage. The app is a stack of glass layers; as you scroll,
 * each layer lifts out of the stack, turns to face you and opens into a full, readable card.
 */
@Component({
  selector: 'app-home-explode',
  standalone: true,
  imports: [CommonModule, IconComponent],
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
              <div class="body">
                @switch (P.key) {
                  @case ('students') {
                    <div class="row-h"><b>Class 5A</b><small>32 students · Ms. Rao</small></div>
                    <div class="faces">@for (f of faces; track f.n; let j = $index) { <div class="face" [style.animation-delay.s]="0.25 + j * 0.07"><span [style.background]="'hsl(' + f.h + ' 62% 58%)'">{{ f.n[0] }}</span><small>{{ f.n }}</small></div> }</div>
                  }
                  @case ('attendance') {
                    <div class="att">
                      <div class="ring"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.5" class="rb" /><circle cx="18" cy="18" r="15.5" class="rf" /></svg><b>31<small>/32</small></b></div>
                      <ul>@for (f of faces.slice(0, 4); track f.n; let j = $index) { <li [style.--d]="j * .15 + 's'"><span [style.background]="'hsl(' + f.h + ' 62% 58%)'">{{ f.n[0] }}</span>{{ f.n }}<em [class.no]="j === 2">{{ j === 2 ? 'Away' : 'Here' }}</em></li> }</ul>
                    </div>
                  }
                  @case ('timetable') {
                    <div class="tt">
                      @for (d of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']; track d) { <small class="dh">{{ d }}</small> }
                      @for (c of tt; track $index; let j = $index) { <span class="slot" [style.--h]="c.h" [style.--d]="j * .03 + 's'">{{ c.s }}</span> }
                    </div>
                  }
                  @case ('exams') {
                    <div class="rep">
                      <div class="rep-top"><div><b>Riya Sharma</b><small>Term 1 report · Rank 3 of 32</small></div><span class="grade">A+</span></div>
                      @for (m of marks; track m.s; let j = $index) { <div class="mk"><span>{{ m.s }}</span><i><u [style.--w]="m.v + '%'" [style.--d]="j * .1 + 's'"></u></i><b>{{ m.v }}</b></div> }
                    </div>
                  }
                  @case ('fees') {
                    <div class="fee">
                      <div class="rcpt"><small>Term fee · Class 7</small><b>{{ fmt(4500) }}</b><small>Paid by Aarav's dad · 2:04 pm</small><span class="stamp">PAID</span></div>
                      <div class="month"><div><small>Collected this month</small><b>{{ fmt(320000) }}</b></div><i><u></u></i><small>80% of {{ fmt(400000) }}</small></div>
                    </div>
                  }
                  @case ('messages') {
                    <div class="chat">
                      <div class="m in">Sports day is on Friday. Please send white shoes 👟</div>
                      <div class="m out">Thank you! He's so excited ✓✓</div>
                      <div class="seen"><span>Read by 212 of 221 parents</span><i><u></u></i></div>
                    </div>
                  }
                  @case ('transport') {
                    <div class="route">
                      <svg viewBox="0 0 300 150" preserveAspectRatio="none"><path class="rt" d="M16 128 C 70 120, 70 70, 130 72 S 200 26, 284 18" /></svg>
                      <span class="st" style="left:5%;top:85%"></span><span class="st" style="left:43%;top:48%"></span><span class="st" style="left:94.6%;top:12%"></span>
                      <span class="bs"><app-icon name="bus" [size]="15" /></span>
                      <div class="eta"><b>9 min</b><small>to Green Park stop</small></div>
                    </div>
                  }
                  @case ('screen') {
                    <div class="dash">
                      <div class="tile t1"><small>Here today</small><b>96%</b></div>
                      <div class="tile t2"><small>Fees today</small><b>{{ fmt(12400) }}</b></div>
                      <div class="tile t3"><small>Notice read</small><b>212</b></div>
                      <svg viewBox="0 0 300 70" preserveAspectRatio="none" class="spark"><path d="M0 60 C 40 52, 60 30, 100 36 S 170 14, 210 22 S 270 6, 300 10" /></svg>
                    </div>
                  }
                }
              </div>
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

    .card { position: absolute; right: 0; top: 50%; width: min(460px, 92%); margin-top: -175px; height: 350px; box-sizing: border-box; border-radius: 28px; overflow: hidden; z-index: 3;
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
    .body { padding: 6px 18px 18px; }
    small { color: color-mix(in srgb, currentColor 55%, transparent); font-size: 12px; }

    .row-h { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 12px; } .row-h b { font-size: 16px; }
    .faces { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px 8px; }
    .face { display: flex; flex-direction: column; align-items: center; gap: 5px; animation: rise .5s both; }
    .face span { width: 52px; height: 52px; border-radius: 50%; display: grid; place-items: center; color: #fff; font-weight: 800; font-size: 19px; box-shadow: 0 8px 16px -8px rgba(0,0,0,.4); }
    @keyframes rise { from { opacity: 0; transform: translateY(10px) scale(.9); } to { opacity: 1; transform: none; } }

    .att { display: grid; grid-template-columns: 130px 1fr; gap: 16px; align-items: center; padding-top: 8px; }
    .ring { position: relative; aspect-ratio: 1; display: grid; place-items: center; }
    .ring svg { position: absolute; inset: 0; transform: rotate(-90deg); } .ring circle { fill: none; stroke-width: 3.2; } .rb { stroke: color-mix(in srgb, currentColor 12%, transparent); }
    .rf { stroke: var(--tone); stroke-linecap: round; stroke-dasharray: 97.4; stroke-dashoffset: 97.4; animation: ring 1.2s .5s cubic-bezier(.2,.8,.2,1) forwards; }
    @keyframes ring { to { stroke-dashoffset: 3; } }
    .ring b { font-family: var(--font-display); font-size: 32px; } .ring b small { font-size: 15px; }
    .att ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
    .att li { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 14px; background: color-mix(in srgb, currentColor 5%, transparent); font-weight: 650; font-size: 14px; animation: rise .45s calc(.4s + var(--d)) both; }
    .att li span { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; color: #fff; font-size: 13px; }
    .att em { margin-left: auto; font-style: normal; font-size: 12px; font-weight: 800; padding: 4px 10px; border-radius: 999px; color: #fff; background: #22b07d; }
    .att em.no { background: #e5484d; }

    .tt { display: grid; grid-template-columns: repeat(5, 1fr); gap: 7px; padding-top: 6px; }
    .dh { text-align: center; font-weight: 700; }
    .slot { height: 46px; border-radius: 12px; display: grid; place-items: center; font-weight: 750; font-size: 12.5px; color: hsl(var(--h) 55% 28%); background: hsl(var(--h) 80% 86%); animation: rise .4s calc(.3s + var(--d)) both; }
    :host-context(.dark) .slot { color: hsl(var(--h) 70% 85%); background: hsl(var(--h) 45% 26%); }

    .rep-top { display: flex; justify-content: space-between; align-items: center; margin: 4px 0 14px; } .rep-top b { display: block; font-size: 17px; }
    .grade { width: 58px; height: 58px; border-radius: 18px; display: grid; place-items: center; font-family: var(--font-display); font-size: 24px; font-weight: 800; color: #fff; background: var(--tone); box-shadow: 0 12px 24px -10px var(--tone); animation: rise .5s .6s both; }
    .mk { display: grid; grid-template-columns: 70px 1fr 30px; align-items: center; gap: 10px; font-size: 13.5px; font-weight: 600; margin-bottom: 11px; }
    .mk i { height: 10px; border-radius: 6px; background: color-mix(in srgb, currentColor 8%, transparent); overflow: hidden; }
    .mk u { display: block; height: 100%; width: 0; border-radius: 6px; background: linear-gradient(90deg, color-mix(in srgb, var(--tone) 60%, #fff), var(--tone)); animation: fill .9s calc(.4s + var(--d)) cubic-bezier(.2,.8,.2,1) forwards; }
    @keyframes fill { to { width: var(--w); } }
    .mk b { text-align: right; }

    .fee { display: grid; gap: 14px; padding-top: 4px; }
    .rcpt { position: relative; padding: 16px 18px; border-radius: 18px; border: 1.5px dashed color-mix(in srgb, currentColor 18%, transparent); display: flex; flex-direction: column; gap: 4px; }
    .rcpt b { font-family: var(--font-display); font-size: 38px; letter-spacing: -.02em; }
    .stamp { position: absolute; right: 18px; top: 26px; padding: 4px 12px; border: 3px solid #22b07d; color: #22b07d; border-radius: 10px; font-weight: 900; letter-spacing: .06em; opacity: 0; transform: rotate(-12deg) scale(2.2); animation: stamp .5s .6s cubic-bezier(.2,.9,.3,1.4) forwards; }
    @keyframes stamp { to { opacity: 1; transform: rotate(-12deg) scale(1); } }
    .month { display: grid; gap: 6px; } .month div { display: flex; justify-content: space-between; align-items: baseline; } .month b { font-size: 17px; }
    .month i { height: 12px; border-radius: 8px; background: color-mix(in srgb, currentColor 8%, transparent); overflow: hidden; } .month u { display: block; height: 100%; width: 0; background: var(--tone); border-radius: 8px; animation: fill 1.1s .5s forwards; --w: 80%; }

    .chat { display: flex; flex-direction: column; gap: 10px; padding-top: 6px; }
    .m { max-width: 80%; padding: 12px 15px; border-radius: 20px; font-size: 14.5px; line-height: 1.4; font-weight: 550; animation: rise .45s both; }
    .m.in { background: color-mix(in srgb, currentColor 6%, transparent); border-bottom-left-radius: 6px; animation-delay: .3s; }
    .m.out { align-self: flex-end; color: #fff; background: var(--tone); border-bottom-right-radius: 6px; animation-delay: 1s; }
    .seen { margin-top: 10px; display: grid; gap: 6px; font-size: 13px; font-weight: 650; animation: rise .4s 1.4s both; }
    .seen i { height: 8px; border-radius: 6px; background: color-mix(in srgb, currentColor 8%, transparent); overflow: hidden; } .seen u { display: block; height: 100%; width: 0; background: var(--tone); animation: fill 1s 1.5s forwards; --w: 96%; }

    .route { position: relative; height: 270px; border-radius: 20px; overflow: hidden; margin-top: 4px;
      background-color: color-mix(in srgb, var(--tone) 6%, transparent);
      background-image: linear-gradient(color-mix(in srgb, currentColor 7%, transparent) 1px, transparent 1px), linear-gradient(90deg, color-mix(in srgb, currentColor 7%, transparent) 1px, transparent 1px); background-size: 30px 30px; }
    .route svg { position: absolute; inset: 0; width: 100%; height: 100%; }
    .rt { fill: none; stroke: var(--tone); stroke-width: 6; stroke-linecap: round; stroke-dasharray: 420; stroke-dashoffset: 420; animation: draw 1.4s .3s forwards; }
    @keyframes draw { to { stroke-dashoffset: 0; } }
    .st { position: absolute; width: 16px; height: 16px; margin: -8px; border-radius: 50%; background: #fff; border: 4px solid var(--tone); }
    .bs { position: absolute; width: 38px; height: 30px; margin: -15px -19px; border-radius: 10px; display: grid; place-items: center; color: #fff; background: var(--tone); box-shadow: 0 10px 18px -8px var(--tone); animation: ride 4s 1s ease-in-out infinite alternate; left: 5%; top: 85%; }
    @keyframes ride { 50% { left: 43%; top: 48%; } 100% { left: 94.6%; top: 12%; } }
    .eta { position: absolute; left: 14px; top: 14px; padding: 10px 14px; border-radius: 14px; background: #fff; color: #052e2b; box-shadow: 0 10px 20px -12px rgba(0,0,0,.4); }
    .eta b { display: block; font-family: var(--font-display); font-size: 22px; } .eta small { color: #5b7471; }

    .dash { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; padding-top: 6px; }
    .tile { padding: 14px; border-radius: 18px; display: flex; flex-direction: column; gap: 6px; animation: rise .45s both; }
    .tile b { font-family: var(--font-display); font-size: 22px; }
    .t1 { background: color-mix(in srgb, #22b07d 14%, transparent); } .t2 { background: color-mix(in srgb, #0faaa1 14%, transparent); animation-delay: .1s; } .t3 { background: color-mix(in srgb, #f28b5b 16%, transparent); animation-delay: .2s; }
    .spark { grid-column: 1 / -1; width: 100%; height: 130px; } .spark path { fill: none; stroke: var(--tone); stroke-width: 4; stroke-linecap: round; stroke-dasharray: 400; stroke-dashoffset: 400; animation: draw 1.4s .3s forwards; }

    @media (max-width: 900px) {
      .xp { height: 560vh; }
      .pin { grid-template-columns: 1fr; grid-template-rows: auto 1fr; align-items: start; padding-top: 70px; gap: 6px; }
      h2 { font-size: 36px; } .line { font-size: 16px; margin: 10px 0 0; min-height: 0; } .toc { display: none; }
      .stage { height: 100%; min-height: 380px; }
      .stack { left: 50%; top: 22%; margin-left: -115px; transform: rotateX(calc(var(--tilt) * 58deg)) rotateZ(calc(var(--tilt) * -40deg)) scale(calc(1 - var(--tilt) * .35)); }
      .card { right: 50%; margin-right: min(-170px, -46%); top: auto; bottom: 4%; margin-top: 0; width: min(340px, 92%); height: 330px; transform-origin: 50% 100%; }
      .body { padding: 4px 14px 14px; } .faces { gap: 8px 4px; } .face span { width: 44px; height: 44px; }
      .att { grid-template-columns: 96px 1fr; } .route { height: 240px; } .rcpt b { font-size: 30px; }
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
  readonly faces = [
    { n: 'Aarav', h: 200 }, { n: 'Meera', h: 330 }, { n: 'Kabir', h: 30 }, { n: 'Zara', h: 270 },
    { n: 'Ishaan', h: 150 }, { n: 'Anaya', h: 10 }, { n: 'Vihaan', h: 230 }, { n: 'Sara', h: 300 },
  ];
  readonly tt = (() => {
    const subj = [{ s: 'Maths', h: 200 }, { s: 'English', h: 30 }, { s: 'Science', h: 150 }, { s: 'Art', h: 330 }, { s: 'Sport', h: 100 }, { s: 'Hindi', h: 270 }];
    return Array.from({ length: 20 }, (_, i) => subj[(i * 7 + Math.floor(i / 5)) % subj.length]);
  })();
  readonly marks = [{ s: 'Maths', v: 96 }, { s: 'Science', v: 91 }, { s: 'English', v: 88 }, { s: 'Art', v: 99 }];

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

  fmt(v: number): string {
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: this.currency || 'USD', notation: v >= 100000 ? 'compact' : 'standard', maximumFractionDigits: v >= 100000 ? 1 : 0 }).format(v); }
    catch { return `${this.currency} ${v}`; }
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
