import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration } from 'chart.js';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { IconComponent } from '../../shared/components/icon.component';
import { PersonAvatarComponent } from '../../shared/components/person-avatar.component';
import { brandAlpha, brandColor, accentColor, cssVar } from '../../core/theme/brand-colors';

/**
 * Student assessment: one page a parent, teacher or student understands at a glance.
 * Results over time, subjects against the class, skill areas, career paths and what to do next.
 */
@Component({
  selector: 'app-student-insights-page',
  standalone: true,
  imports: [CommonModule, RouterLink, BaseChartDirective, IconComponent, PersonAvatarComponent],
  template: `
    <div class="page">
      <div class="crumbs no-print">
        <a routerLink="/students" [queryParams]="{ open: id }"><app-icon name="chevron-left" [size]="15" /> Students</a>
        @if (d()?.summary) { <button type="button" class="btn btn-ghost btn-sm" (click)="print()"><app-icon name="download" [size]="15" /> Print or save as PDF</button> }
      </div>

      @if (loading()) {
        <div class="sk hero"></div><div class="grid2"><div class="sk"></div><div class="sk"></div></div>
      } @else if (error()) {
        <div class="empty"><app-icon name="alert" [size]="30" /><h3>The assessment didn’t load</h3><p>{{ error() }}</p><button class="btn btn-primary" (click)="load()">Try again</button></div>
      } @else if (d()) {
        @let D = d();
        <header class="hero">
          <app-person-avatar [name]="D.student.name" [photo]="D.student.photo" [size]="64" />
          <div class="ht">
            <p class="eyebrow">Progress and career assessment</p>
            <h1>{{ D.student.name }}</h1>
            <p class="cls">{{ D.student.className }}{{ D.student.section ? ' · Section ' + D.student.section : '' }}</p>
          </div>
          @if (D.summary) { <p class="headline">{{ D.summary.headline }}</p> }
        </header>

        @if (D.data.level === 'none') {
          <div class="empty"><app-icon name="results" [size]="34" /><h3>No results yet</h3><p>{{ D.data.message }}</p>
            @if (D.attendance) { <p class="muted">Attendance so far: <b>{{ D.attendance.percent }}%</b> of {{ D.attendance.days }} days.</p> }
          </div>
        } @else {
          <p class="note" [class.early]="D.data.level === 'early'"><app-icon name="info" [size]="15" /> {{ D.data.message }}</p>

          <!-- one-look tiles -->
          <section class="tiles">
            <div class="tile">
              <small>Latest result</small>
              <b class="big" [attr.data-l]="tone(D.summary.latest)">{{ D.summary.latest }}%</b>
              <span>{{ D.summary.latestExam }}
                @if (D.summary.change !== null) { <em [class.up]="D.summary.change > 0" [class.down]="D.summary.change < 0">{{ D.summary.change > 0 ? '▲' : D.summary.change < 0 ? '▼' : '=' }} {{ abs(D.summary.change) }}</em> }
              </span>
            </div>
            <div class="tile">
              <small>In the class</small>
              @if (D.summary.standing; as S) { <b class="big">{{ S.rank }}<sup>{{ ord(S.rank) }}</sup></b><span>of {{ S.size }} · {{ S.label }}</span> }
              @else { <b class="big muted">–</b><span>No class comparison</span> }
            </div>
            <div class="tile">
              <small>Compared with class average</small>
              @if (D.summary.vsClass !== null) { <b class="big" [class.up]="D.summary.vsClass >= 0" [class.down]="D.summary.vsClass < 0">{{ D.summary.vsClass > 0 ? '+' : '' }}{{ D.summary.vsClass }}</b><span>class average {{ D.summary.classAvg }}%</span> }
              @else { <b class="big muted">–</b><span>Not available</span> }
            </div>
            <div class="tile">
              <small>Attendance</small>
              @if (D.attendance; as A) { <b class="big" [attr.data-l]="A.percent >= 90 ? 'good' : A.percent >= 75 ? 'mid' : 'low'">{{ A.percent }}%</b><span>{{ A.label }} · {{ A.absent }} {{ A.absent === 1 ? 'day' : 'days' }} absent</span> }
              @else { <b class="big muted">–</b><span>Not recorded</span> }
            </div>
            <div class="tile">
              <small>Subjects passed</small>
              <b class="big" [attr.data-l]="D.summary.passed === D.summary.total ? 'good' : 'low'">{{ D.summary.passed }}/{{ D.summary.total }}</b>
              <span>pass mark {{ D.passMark }}%</span>
            </div>
          </section>

          <div class="grid2">
            <section class="card">
              <h2>Results over time</h2>
              <p class="sub">{{ D.student.firstName }} (line) against the class average (dotted).@if (D.forecast) { The last point is the expected next result. }</p>
              <div class="chart"><canvas baseChart type="line" [data]="lineData()" [options]="lineOpts"></canvas></div>
              @if (D.forecast; as F) {
                <p class="fc"><app-icon name="trending-up" [size]="15" /> If things continue the same way, the next result is likely between <b>{{ F.low | number:'1.0-0' }}%</b> and <b>{{ F.high | number:'1.0-0' }}%</b>.</p>
              }
            </section>

            <section class="card">
              <h2>Skill areas</h2>
              <p class="sub">Average of recent results in each area.</p>
              @if (D.domains.length >= 3) {
                <div class="chart"><canvas baseChart type="radar" [data]="radarData()" [options]="radarOpts"></canvas></div>
              } @else {
                <div class="dlist">@for (x of D.domains; track x.key) { <div class="drow"><span>{{ x.label }}</span><div class="bar"><i [style.width.%]="x.score"></i></div><b>{{ x.score }}%</b></div> }</div>
              }
            </section>
          </div>

          <section class="card">
            <div class="sh"><h2>Subjects</h2>
              <span class="legend"><i class="lg-me"></i> {{ D.student.firstName }} (recent) <i class="lg-cl"></i> class average <i class="lg-pass"></i> pass mark</span></div>
            <div class="subs">
              @for (s of D.subjects; track s.id) {
                <button type="button" class="srow" [attr.data-s]="s.status" (click)="openSub.set(openSub() === s.id ? '' : s.id)" [attr.aria-expanded]="openSub() === s.id">
                  <span class="sn"><b>{{ s.name }}</b><small>{{ statusText[s.status] }}</small></span>
                  <span class="track">
                    <i class="fill" [style.width.%]="s.recent"></i>
                    @if (s.classAvg !== null) { <i class="cl" [style.left.%]="s.classAvg" [title]="'Class average ' + s.classAvg + '%'"></i> }
                    <i class="pass" [style.left.%]="D.passMark"></i>
                  </span>
                  <span class="sv"><b>{{ s.recent }}%</b>
                    <small [class.up]="s.trend === 'up'" [class.down]="s.trend === 'down'">{{ trendText[s.trend] }}</small></span>
                </button>
                @if (openSub() === s.id) {
                  <div class="sdet">
                    <p>{{ s.note }} Best {{ s.best }}%, lowest {{ s.lowest }}%, over {{ s.exams }} {{ s.exams === 1 ? 'exam' : 'exams' }}.@if (s.vsClass !== null && !s.note.includes('class average')) { Latest is {{ abs(s.vsClass) }} marks {{ s.vsClass >= 0 ? 'above' : 'below' }} the class average. }</p>
                    <div class="mini"><canvas baseChart type="line" [data]="subData(s)" [options]="miniOpts"></canvas></div>
                  </div>
                }
              }
            </div>
          </section>

          <section class="card">
            <h2>Career paths that fit</h2>
            <p class="sub">Worked out from {{ D.student.firstName }}’s marks: how strong the related subjects are, and how they compare with {{ D.student.firstName }}’s other subjects. Interests and talents matter just as much, so use this to start a conversation.</p>
            <div class="careers">
              @for (c of D.careers; track c.key; let i = $index) {
                <article class="cc" [class.first]="i === 0">
                  <div class="ch"><span class="ci"><app-icon [name]="c.icon" [size]="18" /></span><h3>{{ c.title }}</h3></div>
                  <div class="fit"><div class="fb"><i [style.width.%]="c.fit"></i></div><b>{{ c.fit }}</b></div>
                  <span class="lvl" [attr.data-l]="c.fit >= 78 ? 'strong' : c.fit >= 65 ? 'good' : 'maybe'">{{ c.level }}</span>
                  @if (c.why.length) { <p class="why">Because of {{ c.why.join(', ') }}</p> }
                  <div class="paths">@for (p of c.paths; track p) { <span>{{ p }}</span> }</div>
                  <p class="study"><app-icon name="book-open" [size]="14" /> {{ c.study }}</p>
                </article>
              } @empty { <p class="muted">Not enough subjects yet to suggest career paths.</p> }
            </div>
          </section>

          <div class="grid2">
            <section class="card">
              <h2>What to do next</h2>
              @for (g of actionGroups(); track g.who) {
                <div class="ag"><span class="who" [attr.data-w]="g.who"><app-icon [name]="g.icon" [size]="15" /> {{ g.label }}</span>
                  <ul>@for (a of g.items; track a) { <li>{{ a }}</li> }</ul></div>
              }
            </section>
            <section class="card">
              <h2>Things to know</h2>
              @if (D.risks.length) {
                <ul class="risks">@for (r of D.risks; track r.text) { <li [attr.data-l]="r.level"><app-icon name="alert" [size]="15" /> {{ r.text }}</li> }</ul>
              }
              <ul class="habits">
                @for (h of D.habits; track h.text) { <li [attr.data-t]="h.tone"><app-icon [name]="h.icon" [size]="15" /> {{ h.text }}</li> }
                @if (D.summary.consistency; as C) { <li data-t="info"><app-icon name="trending-up" [size]="15" /> Consistency: {{ C.label }} (results move about {{ C.spread }} marks between exams).</li> }
              </ul>
              @if (!D.risks.length && !D.habits.length) { <p class="muted">Nothing worrying. Keep going.</p> }
            </section>
          </div>
        }

        <!-- year by year: every academic year with data, oldest first -->
        @if (D.years?.rows?.length) {
          <section class="card yby">
            <div class="sh"><h2>Year by year</h2><span class="muted small">{{ D.years.rows.length }} year{{ D.years.rows.length === 1 ? '' : 's' }}</span></div>
            <p class="sub">{{ D.years.summary }}</p>
            @if (yearChart().labels?.length! > 1) {
              <div class="chart short"><canvas baseChart type="bar" [data]="yearChart()" [options]="barOpts"></canvas></div>
            }
            <div class="ytable" role="region" aria-label="Year by year" tabindex="0">
              <table>
                <thead><tr><th>Year</th><th>Class</th><th>Average</th><th>vs class</th><th>Change</th><th>Rank</th><th>Attendance</th><th>Best</th><th>Needs work</th><th>Result</th></tr></thead>
                <tbody>
                  @for (y of D.years.rows; track y.yearId) {
                    <tr [class.now]="y.stage === 'current'">
                      <th scope="row">{{ y.year }}@if (y.stage === 'current') { <span class="tag">This year</span> } @else if (y.stage === 'next') { <span class="tag ghost">Next year</span> }</th>
                      <td>{{ y.className ? y.className + (y.section ? ' ' + y.section : '') : '–' }}</td>
                      <td>@if (y.average !== null) { <b [attr.data-l]="tone(y.average)">{{ y.average }}%</b> <small class="muted">{{ y.exams }} exam{{ y.exams === 1 ? '' : 's' }}</small> } @else { <span class="muted">No results</span> }</td>
                      <td>@if (y.vsClass !== null) { <span [class.up]="y.vsClass >= 0" [class.down]="y.vsClass < 0">{{ y.vsClass > 0 ? '+' : '' }}{{ y.vsClass }}</span> } @else { – }</td>
                      <td>@if (y.change !== null) { <span [class.up]="y.change > 0" [class.down]="y.change < 0">{{ y.change > 0 ? '▲' : y.change < 0 ? '▼' : '=' }} {{ abs(y.change) }}</span> } @else { – }</td>
                      <td>@if (y.rank) { {{ y.rank.rank }}<sup>{{ ord(y.rank.rank) }}</sup> of {{ y.rank.size }} } @else { – }</td>
                      <td>@if (y.attendance !== null) { <span [attr.data-l]="y.attendance >= 90 ? 'good' : y.attendance >= 75 ? 'mid' : 'low'">{{ y.attendance }}%</span> } @else { – }</td>
                      <td>@if (y.best) { {{ y.best.name }} <small class="muted">{{ y.best.average }}%</small> } @else { – }</td>
                      <td>@if (y.weakest) { {{ y.weakest.name }} <small class="muted">{{ y.weakest.average }}%</small> } @else { – }</td>
                      <td>{{ y.outcome || '–' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            @if (yearsWithMarks() > 1 && D.years.bySubject.length) {
              <h3 class="h3">Each subject, year by year</h3>
              <div class="ytable" role="region" aria-label="Subjects year by year" tabindex="0">
                <table class="subj">
                  <thead><tr><th>Subject</th>@for (y of D.years.rows; track y.yearId) { <th>{{ y.year }}</th> }<th>Change</th></tr></thead>
                  <tbody>
                    @for (s of D.years.bySubject; track s.subject) {
                      <tr><th scope="row">{{ s.subject }}</th>
                        @for (v of s.values; track $index) { <td>@if (v !== null) { <span class="cell" [attr.data-l]="tone(v)">{{ v }}%</span> } @else { <span class="muted">–</span> }</td> }
                        <td>@if (subjChange(s.values); as c) { <span [class.up]="c.v > 0" [class.down]="c.v < 0">{{ c.v > 0 ? '+' : '' }}{{ c.v }}</span> } @else { – }</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </section>
        }
      }
    </div>
  `,
  styles: [`
    .yby .sh { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
    .chart.short { height: 220px; }
    .ytable { overflow-x: auto; margin-top: 12px; border: 1px solid var(--border-light); border-radius: 14px; }
    .ytable table { width: 100%; border-collapse: collapse; font-size: 13.5px; min-width: 760px; }
    .ytable .subj { min-width: 420px; }
    .ytable th, .ytable td { padding: 10px 12px; text-align: left; border-bottom: 1px solid var(--border-light); white-space: nowrap; }
    .ytable thead th { font-size: 12px; color: var(--text-muted); font-weight: 700; background: var(--bg-muted); }
    .ytable tbody tr:last-child th, .ytable tbody tr:last-child td { border-bottom: 0; }
    .ytable tr.now { background: color-mix(in srgb, var(--brand) 5%, transparent); }
    .ytable .tag { margin-left: 6px; font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: var(--brand); color: var(--on-brand); }
    .ytable .tag.ghost { background: var(--brand-soft); color: var(--brand); }
    .ytable [data-l='good'] { color: var(--success-base); } .ytable [data-l='mid'] { color: var(--warning-base); } .ytable [data-l='low'] { color: var(--danger-base); }
    .ytable .cell { font-weight: 700; }
    .ytable td small { margin-left: 6px; }
    .ytable .up { color: var(--success-base); font-weight: 700; } .ytable .down { color: var(--danger-base); font-weight: 700; }
    .h3 { margin: 18px 0 0; font-size: 15px; }
    .small { font-size: 12.5px; }

    .page { display: flex; flex-direction: column; gap: 16px; max-width: 1200px; }
    .crumbs { display: flex; justify-content: space-between; align-items: center; } .crumbs a { display: inline-flex; align-items: center; gap: 4px; color: var(--brand); font-weight: 700; text-decoration: none; font-size: 14px; }
    .hero { display: flex; flex-wrap: wrap; align-items: center; gap: 16px 18px; padding: 22px; border-radius: 22px; background: linear-gradient(135deg, color-mix(in srgb, var(--brand) 12%, var(--bg-surface-solid)), var(--bg-surface-solid)); border: 1px solid var(--border-light); }
    .ht { min-width: 0; } .eyebrow { margin: 0; font-size: 13px; font-weight: 700; color: var(--brand); }
    h1 { margin: 2px 0 0; font-size: clamp(22px, 3vw, 30px); letter-spacing: -.02em; } .cls { margin: 2px 0 0; color: var(--text-muted); }
    .headline { flex: 1 1 320px; margin: 0; font-size: clamp(17px, 2vw, 21px); font-weight: 700; line-height: 1.35; font-family: var(--font-display, inherit); color: var(--text-primary); }
    .note { display: flex; gap: 8px; align-items: center; margin: 0; font-size: 13.5px; color: var(--text-muted); } .note.early { color: var(--warning-base); font-weight: 600; }
    .tiles { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
    .tile { display: flex; flex-direction: column; gap: 2px; padding: 14px 16px; border-radius: 18px; background: var(--bg-surface-solid); border: 1px solid var(--border-light); min-width: 0; }
    .tile small { font-size: 12.5px; color: var(--text-muted); font-weight: 650; } .tile span { font-size: 12.5px; color: var(--text-secondary); }
    .big { font-size: 30px; line-height: 1.1; font-weight: 800; font-family: var(--font-display, inherit); letter-spacing: -.02em; } .big sup { font-size: 14px; }
    [data-l="good"].big { color: var(--success-base); } [data-l="mid"].big { color: var(--warning-base); } [data-l="low"].big { color: var(--danger-base); }
    em { font-style: normal; font-weight: 800; margin-left: 4px; } .up { color: var(--success-base); } .down { color: var(--danger-base); } .muted { color: var(--text-muted); }
    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    .card { padding: 18px; border-radius: 20px; background: var(--bg-surface-solid); border: 1px solid var(--border-light); min-width: 0; }
    .card h2 { margin: 0; font-size: 17px; } .sub { margin: 4px 0 12px; color: var(--text-muted); font-size: 13px; }
    .sh { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
    .chart { position: relative; height: 260px; } .mini { position: relative; height: 140px; }
    .fc { margin: 10px 0 0; font-size: 13.5px; color: var(--text-secondary); } .fc app-icon { color: var(--brand); vertical-align: -3px; margin-right: 4px; }
    .legend { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-muted); flex-wrap: wrap; }
    .legend i { display: inline-block; width: 14px; height: 8px; border-radius: 4px; } .lg-me { background: var(--brand); } .lg-cl { width: 3px !important; height: 14px !important; background: var(--text-primary); } .lg-pass { width: 2px !important; height: 14px !important; background: var(--danger-base); }
    .subs { display: flex; flex-direction: column; }
    .srow { display: grid; grid-template-columns: 170px 1fr 92px; gap: 14px; align-items: center; padding: 10px 4px; border: 0; border-bottom: 1px solid var(--border-light); background: none; font: inherit; color: inherit; text-align: left; cursor: pointer; }
    .srow:hover { background: color-mix(in srgb, var(--brand) 4%, transparent); } .srow:focus-visible { outline: 2px solid var(--brand); }
    .sn { min-width: 0; } .sn b { display: block; font-size: 14px; } .sn small { font-size: 12px; font-weight: 700; }
    .srow[data-s="strength"] .sn small { color: var(--success-base); } .srow[data-s="good"] .sn small { color: var(--text-muted); } .srow[data-s="watch"] .sn small { color: var(--warning-base); } .srow[data-s="support"] .sn small { color: var(--danger-base); }
    .track { position: relative; height: 14px; border-radius: 7px; background: var(--bg-muted); }
    .track .fill { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 7px; background: var(--brand); }
    .srow[data-s="strength"] .fill { background: var(--success-base); } .srow[data-s="watch"] .fill { background: var(--warning-base); } .srow[data-s="support"] .fill { background: var(--danger-base); }
    .track .cl { position: absolute; top: -4px; bottom: -4px; width: 3px; margin-left: -1px; border-radius: 2px; background: var(--text-primary); }
    .track .pass { position: absolute; top: -4px; bottom: -4px; width: 2px; background: var(--danger-base); opacity: .55; }
    .sv { text-align: right; } .sv b { display: block; font-size: 16px; } .sv small { font-size: 12px; color: var(--text-muted); font-weight: 650; }
    .sdet { padding: 8px 4px 14px; border-bottom: 1px solid var(--border-light); } .sdet p { margin: 0 0 8px; font-size: 13.5px; color: var(--text-secondary); }
    .dlist { display: flex; flex-direction: column; gap: 10px; } .drow { display: grid; grid-template-columns: 130px 1fr 54px; gap: 10px; align-items: center; font-size: 13.5px; }
    .bar { height: 10px; border-radius: 5px; background: var(--bg-muted); } .bar i { display: block; height: 100%; border-radius: 5px; background: var(--brand); }
    .careers { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 12px; }
    .cc { display: flex; flex-direction: column; gap: 8px; padding: 16px; border-radius: 18px; border: 1px solid var(--border-light); }
    .cc.first { border-color: color-mix(in srgb, var(--brand) 50%, var(--border-light)); background: color-mix(in srgb, var(--brand) 5%, transparent); }
    .ch { display: flex; align-items: center; gap: 10px; } .ch h3 { margin: 0; font-size: 15px; line-height: 1.25; }
    .ci { width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; background: var(--brand-soft); color: var(--brand); flex-shrink: 0; }
    .fit { display: flex; align-items: center; gap: 10px; } .fb { flex: 1; height: 10px; border-radius: 5px; background: var(--bg-muted); } .fb i { display: block; height: 100%; border-radius: 5px; background: linear-gradient(90deg, var(--brand), var(--brand-2)); }
    .fit b { font-size: 18px; min-width: 30px; text-align: right; }
    .lvl { align-self: flex-start; font-size: 12px; font-weight: 800; padding: 2px 10px; border-radius: 999px; background: var(--bg-muted); color: var(--text-secondary); }
    .lvl[data-l="strong"] { background: color-mix(in srgb, var(--success-base) 15%, transparent); color: var(--success-base); } .lvl[data-l="good"] { background: var(--brand-soft); color: var(--brand); }
    .why { margin: 0; font-size: 13px; color: var(--text-secondary); }
    .paths { display: flex; flex-wrap: wrap; gap: 5px; } .paths span { font-size: 12px; font-weight: 650; padding: 3px 9px; border-radius: 999px; background: var(--bg-muted); }
    .study { display: flex; gap: 6px; align-items: flex-start; margin: auto 0 0; font-size: 12.5px; color: var(--text-muted); }
    .ag { margin-top: 12px; } .who { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 800; padding: 3px 10px; border-radius: 999px; background: var(--bg-muted); }
    .who[data-w="Student"] { background: var(--brand-soft); color: var(--brand); } .who[data-w="Parent"] { background: color-mix(in srgb, var(--brand-2) 16%, transparent); }
    .ag ul, .risks, .habits { margin: 8px 0 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 6px; }
    .ag li { font-size: 14px; padding-left: 14px; position: relative; } .ag li::before { content: ''; position: absolute; left: 2px; top: 8px; width: 5px; height: 5px; border-radius: 50%; background: var(--text-muted); }
    .risks li, .habits li { display: flex; gap: 8px; align-items: flex-start; font-size: 13.5px; padding: 8px 10px; border-radius: 12px; background: var(--bg-muted); }
    .risks li app-icon, .habits li app-icon { flex-shrink: 0; margin-top: 1px; }
    .risks li[data-l="high"] { background: color-mix(in srgb, var(--danger-base) 10%, transparent); } .risks li[data-l="high"] app-icon { color: var(--danger-base); }
    .risks li[data-l="medium"] { background: color-mix(in srgb, var(--warning-base) 10%, transparent); } .risks li[data-l="medium"] app-icon { color: var(--warning-base); }
    .habits li[data-t="good"] app-icon { color: var(--success-base); } .habits li[data-t="warn"] app-icon { color: var(--warning-base); } .habits li[data-t="info"] app-icon { color: var(--brand); }
    .empty { text-align: center; padding: 50px 20px; color: var(--text-muted); border-radius: 20px; border: 1px dashed var(--border-color); } .empty h3 { color: var(--text-primary); margin: 12px 0 4px; }
    .sk { height: 260px; border-radius: 20px; background: var(--bg-muted); animation: pulse 1.2s ease-in-out infinite alternate; } .sk.hero { height: 120px; } @keyframes pulse { to { opacity: .5; } }
    @media (max-width: 1100px) { .tiles { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
    @media (max-width: 800px) { .grid2 { grid-template-columns: 1fr; } .srow { grid-template-columns: 110px 1fr 70px; gap: 10px; } }
    @media (max-width: 520px) { .tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } .big { font-size: 24px; } .chart { height: 220px; } .legend { display: none; } }
    @media print { .no-print { display: none !important; } .card, .tile, .hero { break-inside: avoid; box-shadow: none; } .page { max-width: none; } }
  `],
})
export class StudentInsightsPageComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  readonly d = signal<any>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly openSub = signal('');
  id = '';
  readonly statusText: Record<string, string> = { strength: 'Strength', good: 'Doing fine', watch: 'Keep an eye on', support: 'Needs help' };
  readonly trendText: Record<string, string> = { up: '▲ improving', down: '▼ dropping', steady: 'steady', new: 'too early' };

  private grid = () => cssVar('--border-light', 'rgba(0,0,0,.08)');
  private ink = () => cssVar('--text-muted', '#6b7280');
  lineOpts: ChartConfiguration<'line'>['options'] = {};
  miniOpts: ChartConfiguration<'line'>['options'] = {};
  radarOpts: ChartConfiguration<'radar'>['options'] = {};
  barOpts: ChartConfiguration<'bar'>['options'] = {};
  /** student's yearly average (bars) against the class average (line) */
  readonly yearChart = computed<ChartConfiguration<'bar'>['data']>(() => {
    const rows = ((this.d()?.years?.rows || []) as any[]).filter(r => r.average !== null);
    return {
      labels: rows.map(r => r.year),
      datasets: [
        { type: 'bar', label: this.d()?.student?.firstName || 'Student', data: rows.map(r => r.average), backgroundColor: brandAlpha(0.75), borderRadius: 8, maxBarThickness: 56 } as any,
        { type: 'line', label: 'Class average', data: rows.map(r => r.classAverage), borderColor: this.ink(), borderDash: [4, 4], pointRadius: 3, fill: false } as any,
      ],
    };
  });
  readonly yearsWithMarks = computed(() => ((this.d()?.years?.rows || []) as any[]).filter(r => r.average !== null).length);
  subjChange(values: (number | null)[]): { v: number } | null {
    const v = values.filter((x): x is number => x !== null);
    return v.length >= 2 ? { v: Math.round((v[v.length - 1] - v[0]) * 10) / 10 } : null;
  }

  ngOnInit(): void {
    this.id = this.route.snapshot.paramMap.get('id') || this.route.snapshot.paramMap.get('studentId') || '';
    const scale = { min: 0, max: 100, ticks: { color: this.ink(), stepSize: 25, callback: (v: any) => v + '%' }, grid: { color: this.grid() } };
    this.lineOpts = {
      responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${c.parsed.y}%` } } },
      scales: { y: scale, x: { ticks: { color: this.ink(), maxRotation: 0, autoSkip: true }, grid: { display: false } } },
    };
    this.miniOpts = { ...this.lineOpts, scales: { y: { ...scale, ticks: { ...scale.ticks, stepSize: 50 } }, x: { ticks: { color: this.ink(), maxRotation: 0, autoSkip: true }, grid: { display: false } } } };
    this.barOpts = {
      responsive: true, maintainAspectRatio: false, plugins: { legend: { display: true, labels: { color: this.ink(), boxWidth: 12 } }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${c.parsed.y}%` } } },
      scales: { y: scale, x: { ticks: { color: this.ink() }, grid: { display: false } } },
    };
    this.radarOpts = {
      responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.parsed.r}%` } } },
      scales: { r: { min: 0, max: 100, ticks: { display: false, stepSize: 25 }, grid: { color: this.grid() }, angleLines: { color: this.grid() }, pointLabels: { color: cssVar('--text-secondary', '#374151'), font: { size: 12, weight: 600 } } } },
    };
    this.load();
  }

  load(): void {
    this.loading.set(true); this.error.set('');
    this.api.get<any>(`/insights/student/${this.id}`).subscribe({
      next: (r: any) => { this.d.set(r?.data ?? r); this.loading.set(false); },
      error: (e) => { this.error.set(e?.status === 404 ? 'This student was not found.' : e?.status === 403 ? 'You don’t have permission to see this student’s results.' : 'Please check your connection and try again.'); this.loading.set(false); },
    });
  }

  readonly lineData = computed<ChartConfiguration<'line'>['data']>(() => {
    const D = this.d(); if (!D?.timeline) return { labels: [], datasets: [] };
    const t = D.timeline as any[];
    const labels = t.map(x => x.name);
    const me = t.map(x => x.pct), cls = t.map(x => x.classAvg);
    const f = D.forecast;
    const fc: (number | null)[] = t.map(() => null);
    if (f) { labels.push('Next (expected)'); me.push(null); cls.push(null); fc[t.length - 1] = t[t.length - 1].pct; fc.push(Math.round(f.next)); }
    const brand = brandColor();
    return {
      labels,
      datasets: [
        { label: this.d().student.firstName, data: me, borderColor: brand, backgroundColor: brandAlpha(0.12), fill: true, tension: 0.3, pointRadius: 4, pointBackgroundColor: brand, spanGaps: false },
        { label: 'Class average', data: cls, borderColor: this.ink(), borderDash: [4, 4], pointRadius: 0, tension: 0.3, fill: false },
        ...(f ? [{ label: 'Expected', data: fc, borderColor: accentColor(), borderDash: [6, 4], pointRadius: [0, ...fc.slice(1).map(v => (v == null ? 0 : 4))] as any, pointBackgroundColor: accentColor(), fill: false }] : []),
      ],
    };
  });

  readonly radarData = computed<ChartConfiguration<'radar'>['data']>(() => {
    const D = this.d(); if (!D?.domains) return { labels: [], datasets: [] };
    return { labels: D.domains.map((x: any) => x.label), datasets: [{ label: 'Score', data: D.domains.map((x: any) => x.score), borderColor: brandColor(), backgroundColor: brandAlpha(0.2), pointBackgroundColor: brandColor(), pointRadius: 3 }] };
  });

  subData(s: any): ChartConfiguration<'line'>['data'] {
    return {
      labels: s.history.map((h: any) => h.name),
      datasets: [
        { label: s.name, data: s.history.map((h: any) => h.pct), borderColor: brandColor(), backgroundColor: brandAlpha(0.1), fill: true, tension: 0.3, pointRadius: 3 },
        { label: 'Class average', data: s.history.map((h: any) => h.classAvg), borderColor: this.ink(), borderDash: [4, 4], pointRadius: 0, tension: 0.3 },
      ],
    };
  }

  readonly actionGroups = computed(() => {
    const A: any[] = this.d()?.actions || [];
    // a student reading their own page: "For you" / "For your parents"
    const self = this.auth.userRole() === 'student';
    const meta: Record<string, { label: string; icon: string }> = { Student: { label: self ? 'For you' : 'For the student', icon: 'students' }, Teacher: { label: self ? 'For your teachers' : 'For teachers', icon: 'teacher' }, Parent: { label: self ? 'For your parents' : 'For parents', icon: 'users' } };
    return ['Student', 'Teacher', 'Parent'].map(w => ({ who: w, ...meta[w], items: A.filter(a => a.who === w).map(a => a.text) })).filter(g => g.items.length);
  });

  tone(p: number) { return p >= 70 ? 'good' : p >= 50 ? 'mid' : 'low'; }
  abs(n: number) { return Math.abs(n); }
  ord(n: number) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return s[(v - 20) % 10] || s[v] || s[0]; }
  print() { window.print(); }
}
