import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration } from 'chart.js';
import { ApiService } from '../../core/services/api.service';
import { IconComponent } from '../../shared/components/icon.component';
import { PersonAvatarComponent } from '../../shared/components/person-avatar.component';
import { accentColor, brandAlpha, brandColor, cssVar } from '../../core/theme/brand-colors';

/**
 * Teaching impact: how a teacher's students are doing in each class and subject,
 * how much the same students improved since the teacher took over, and how that compares with other sections.
 */
@Component({
  selector: 'app-teacher-insights-page',
  standalone: true,
  imports: [CommonModule, RouterLink, BaseChartDirective, IconComponent, PersonAvatarComponent],
  template: `
    <div class="page">
      <div class="crumbs no-print">
        <a routerLink="/teachers" [queryParams]="{ open: id }"><app-icon name="chevron-left" [size]="15" /> Teachers</a>
        @if (d()?.overall) { <button type="button" class="btn btn-ghost btn-sm" (click)="print()"><app-icon name="download" [size]="15" /> Print or save as PDF</button> }
      </div>

      @if (loading()) {
        <div class="sk hero"></div><div class="sk"></div>
      } @else if (error()) {
        <div class="empty"><app-icon name="alert" [size]="30" /><h3>The analysis didn’t load</h3><p>{{ error() }}</p><button class="btn btn-primary" (click)="load()">Try again</button></div>
      } @else if (d()) {
        @let D = d();
        <header class="hero">
          <app-person-avatar [name]="D.teacher.name" [photo]="D.teacher.photo" [size]="64" />
          <div class="ht">
            <p class="eyebrow">Teaching impact</p>
            <h1>{{ D.teacher.name }}</h1>
            <p class="cls">{{ D.teacher.designation || 'Teacher' }}{{ D.teacher.department ? ' · ' + D.teacher.department : '' }}</p>
          </div>
          @if (D.overall; as O) {
            <div class="gauge" [attr.data-l]="lvl(O.score)" role="img" [attr.aria-label]="'Score ' + O.score + ' out of 100, ' + O.level">
              <svg viewBox="0 0 120 70" aria-hidden="true"><path class="g-bg" d="M10 62 A50 50 0 0 1 110 62" /><path class="g-fg" d="M10 62 A50 50 0 0 1 110 62" [attr.stroke-dasharray]="(O.score / 100 * 157) + ' 157'" /></svg>
              <b>{{ O.score }}</b><span>{{ O.level }}</span>
            </div>
          }
        </header>

        @if (!D.overall) {
          <div class="empty"><app-icon name="results" [size]="34" /><h3>Nothing to analyse yet</h3><p>{{ D.data.message }}</p></div>
        } @else {
          <p class="note" [class.early]="D.data.level === 'early'"><app-icon name="info" [size]="15" /> {{ D.data.message }}</p>
          @let O = D.overall;
          <section class="tiles">
            <div class="tile"><small>Average mark</small><b class="big" [attr.data-l]="tone(O.average)">{{ O.average }}%</b><span>in {{ O.sections }} {{ O.sections === 1 ? 'class' : 'classes' }}</span></div>
            <div class="tile"><small>Students passing</small><b class="big" [attr.data-l]="O.passRate >= 90 ? 'good' : O.passRate >= 75 ? 'mid' : 'low'">{{ O.passRate }}%</b><span>pass mark {{ D.passMark }}%</span></div>
            <div class="tile"><small>Growth of their students</small>
              @if (O.growth !== null) { <b class="big" [class.up]="O.growth > 0" [class.down]="O.growth < 0">{{ sign(O.growth) }}</b><span>marks, same students</span> } @else { <b class="big muted">–</b><span>Needs two exams</span> }</div>
            <div class="tile"><small>Growth vs other sections</small>
              @if (O.fairGrowth !== null) { <b class="big" [class.up]="O.fairGrowth > 0" [class.down]="O.fairGrowth < 0">{{ sign(O.fairGrowth) }}</b><span>{{ O.fairGrowth >= 1 ? 'more than others' : O.fairGrowth <= -1 ? 'less than others' : 'same as others' }}</span> } @else { <b class="big muted">–</b><span>No other section to compare</span> }</div>
            <div class="tile"><small>Students taught</small><b class="big">{{ O.students }}</b><span>with exam results</span></div>
          </section>

          <section class="card">
            <h2>At a glance</h2>
            <ul class="hl">@for (h of D.highlights; track h.text) { <li [attr.data-t]="h.tone"><app-icon [name]="h.tone === 'good' ? 'check-circle' : h.tone === 'warn' ? 'alert' : 'info'" [size]="16" /> {{ h.text }}</li> }</ul>
          </section>

          @if (D.beforeAfter.length) {
            <section class="card">
              <h2>Before and after {{ D.teacher.firstName }} took over</h2>
              <p class="sub">Average of the same students: their last exam before {{ D.teacher.firstName }} started, and their latest exam with {{ D.teacher.firstName }}. Grey bars are the other sections over the same time.</p>
              <div class="chart"><canvas baseChart type="bar" [data]="baData()" [options]="barOpts"></canvas></div>
            </section>
          }

          @if (D.bySubject.length > 1) {
            <section class="card">
              <h2>By subject</h2>
              <div class="bs">@for (s of D.bySubject; track s.subject) {
                <div class="bsr"><span><b>{{ s.subject }}</b><small>{{ s.sections }} {{ s.sections === 1 ? 'class' : 'classes' }} · {{ s.students }} students</small></span>
                  <div class="bar"><i [style.width.%]="s.average"></i></div><b>{{ s.average }}%</b><span class="pill" [attr.data-l]="lvl(s.score)">{{ s.score }}</span></div>
              }</div>
            </section>
          }

          <h2 class="h2">Class by class</h2>
          <div class="slots">
            @for (s of okSlots(); track s.key) {
              <article class="card slot">
                <div class="sh">
                  <div><h3>{{ s.className }}{{ s.section ? ' ' + s.section : '' }} · {{ s.subjectName }}</h3>
                    <small>{{ s.current ? 'Teaching since ' : 'Taught ' }}{{ s.since | date:'MMM y' }}{{ !s.current && s.until ? ' to ' + (s.until | date:'MMM y') : '' }} · {{ s.students }} students · {{ s.examsWithTeacher }} {{ s.examsWithTeacher === 1 ? 'exam' : 'exams' }}</small></div>
                  <span class="score" [attr.data-l]="lvl(s.score)"><b>{{ s.score }}</b> {{ s.level }}</span>
                </div>
                <p class="story">{{ s.story }}</p>
                <div class="chart sm"><canvas baseChart type="line" [data]="slotData(s)" [options]="slotOpts(s)"></canvas></div>
                <div class="ms">
                  <div><small>Average</small><b>{{ s.average }}%</b></div>
                  <div><small>Passing</small><b>{{ s.passRate }}%</b></div>
                  <div><small>Growth</small><b [class.up]="(s.growth ?? 0) > 0" [class.down]="(s.growth ?? 0) < 0">{{ s.growth === null ? '–' : sign(s.growth) }}</b></div>
                  <div><small>vs other sections</small><b [class.up]="(s.fairGrowth ?? s.vsOthers ?? 0) > 0" [class.down]="(s.fairGrowth ?? s.vsOthers ?? 0) < 0">{{ s.fairGrowth !== null ? sign(s.fairGrowth) : s.vsOthers !== null ? sign(s.vsOthers) : '–' }}</b></div>
                </div>
                @if (s.latest) {
                  <div class="dist" [attr.aria-label]="'Marks in ' + s.latest.exam">
                    @for (b of s.distribution; track b.key) { @if (b.count) { <i [attr.data-b]="b.key" [style.flex-grow]="b.count" [title]="b.label + ': ' + b.count">{{ b.count }}</i> } }
                  </div>
                  <p class="dl">Marks in {{ s.latest.exam }}: <span data-b="fail">below pass</span> <span data-b="c">pass to 50</span> <span data-b="b">50–65</span> <span data-b="a">65–80</span> <span data-b="top">80+</span></p>
                }
                @if (s.improved.length || s.needHelp.length) {
                  <details>
                    <summary>Students to know about</summary>
                    <div class="people">
                      @if (s.improved.length) { <div><b class="up">Most improved</b>@for (p of s.improved; track p.studentId) { <a [routerLink]="['/students', p.studentId, 'analytics']">{{ p.name }} <small>{{ p.from }} → {{ p.to }}</small></a> }</div> }
                      @if (s.needHelp.length) { <div><b class="down">Below the pass mark</b>@for (p of s.needHelp; track p.studentId) { <a [routerLink]="['/students', p.studentId, 'analytics']">{{ p.name }} <small>{{ p.pct }}%</small></a> }</div> }
                      @if (s.declined.length) { <div><b>Dropped most</b>@for (p of s.declined; track p.studentId) { <a [routerLink]="['/students', p.studentId, 'analytics']">{{ p.name }} <small>{{ p.from }} → {{ p.to }}</small></a> }</div> }
                    </div>
                  </details>
                }
                @if (s.confidence === 'low') { <p class="conf"><app-icon name="info" [size]="13" /> Few results so far: a first look.</p> }
              </article>
            }
          </div>
          @if (noSlots().length) {
            <details class="card">
              <summary>{{ noSlots().length }} {{ noSlots().length === 1 ? 'class has' : 'classes have' }} no exam results with {{ D.teacher.firstName }} yet</summary>
              <ul class="plain">@for (s of noSlots(); track s.key) { <li>{{ s.label }}: {{ s.message }}</li> }</ul>
            </details>
          }
          @if (D.years?.rows?.length) {
            <section class="card yby">
              <div class="sh"><h2>Year by year</h2><span class="muted small">{{ D.years.rows.length }} year{{ D.years.rows.length === 1 ? '' : 's' }}</span></div>
              <p class="sub">{{ D.years.summary }}</p>
              @if (yearChart().labels?.length! > 1) {
                <div class="chart short"><canvas baseChart type="bar" [data]="yearChart()" [options]="barOpts"></canvas></div>
              }
              <div class="ytable" role="region" aria-label="Year by year" tabindex="0">
                <table>
                  <thead><tr><th>Year</th><th>Taught</th><th>Students</th><th>Average</th><th>Pass rate</th><th>Other teachers</th><th>Change</th></tr></thead>
                  <tbody>
                    @for (y of D.years.rows; track y.yearId) {
                      <tr [class.now]="y.stage === 'current'">
                        <th scope="row">{{ y.year }}@if (y.stage === 'current') { <span class="tag">This year</span> } @else if (y.stage === 'next') { <span class="tag ghost">Next year</span> }</th>
                        <td class="wrap">@for (t of y.taught; track t) { <span class="chip">{{ t }}</span> } @empty { <span class="muted">–</span> }</td>
                        <td>{{ y.students || '–' }}</td>
                        <td>@if (y.average !== null) { <b [attr.data-l]="tone(y.average)">{{ y.average }}%</b> <small class="muted">{{ y.results }} marks</small> } @else { <span class="muted">No results</span> }</td>
                        <td>@if (y.passRate !== null) { {{ y.passRate }}% } @else { – }</td>
                        <td>@if (y.othersAverage !== null) { {{ y.othersAverage }}% @if (y.vsOthers !== null) { <span [class.up]="y.vsOthers >= 0" [class.down]="y.vsOthers < 0">({{ y.vsOthers > 0 ? '+' : '' }}{{ y.vsOthers }})</span> } } @else { – }</td>
                        <td>@if (y.change !== null) { <span [class.up]="y.change > 0" [class.down]="y.change < 0">{{ y.change > 0 ? '▲' : y.change < 0 ? '▼' : '=' }} {{ abs(y.change) }}</span> } @else { – }</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <p class="muted small fine">“Other teachers” = students of the same subjects taught by someone else that year. Marks count for the section a student was in that year.</p>
            </section>
          }
          <details class="card">
            <summary>How the score works</summary>
            <ul class="plain">@for (m of D.method; track m) { <li>{{ m }}</li> }</ul>
          </details>
        }
      }
    </div>
  `,
  styles: [`
    .yby .sh { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
    .chart.short { height: 220px; }
    .ytable { overflow-x: auto; margin-top: 12px; border: 1px solid var(--border-light); border-radius: 14px; }
    .ytable table { width: 100%; border-collapse: collapse; font-size: 13.5px; min-width: 720px; }
    .ytable th, .ytable td { padding: 10px 12px; text-align: left; border-bottom: 1px solid var(--border-light); white-space: nowrap; vertical-align: top; }
    .ytable td.wrap { white-space: normal; max-width: 320px; }
    .ytable .chip { display: inline-block; margin: 0 4px 4px 0; padding: 2px 8px; border-radius: 999px; background: var(--bg-muted); font-size: 12px; }
    .ytable thead th { font-size: 12px; color: var(--text-muted); font-weight: 700; background: var(--bg-muted); }
    .ytable tbody tr:last-child th, .ytable tbody tr:last-child td { border-bottom: 0; }
    .ytable tr.now { background: color-mix(in srgb, var(--brand) 5%, transparent); }
    .ytable .tag { margin-left: 6px; font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: var(--brand); color: var(--on-brand); }
    .ytable .tag.ghost { background: var(--brand-soft); color: var(--brand); }
    .ytable [data-l='good'] { color: var(--success-base); } .ytable [data-l='mid'] { color: var(--warning-base); } .ytable [data-l='low'] { color: var(--danger-base); }
    .ytable td small { margin-left: 6px; }
    .ytable .up { color: var(--success-base); font-weight: 700; } .ytable .down { color: var(--danger-base); font-weight: 700; }
    .small { font-size: 12.5px; } .fine { margin: 8px 0 0; }

    .page { display: flex; flex-direction: column; gap: 16px; max-width: 1200px; }
    .crumbs { display: flex; justify-content: space-between; align-items: center; } .crumbs a { display: inline-flex; align-items: center; gap: 4px; color: var(--brand); font-weight: 700; text-decoration: none; font-size: 14px; }
    .hero { display: flex; flex-wrap: wrap; align-items: center; gap: 16px 18px; padding: 22px; border-radius: 22px; background: linear-gradient(135deg, color-mix(in srgb, var(--brand) 12%, var(--bg-surface-solid)), var(--bg-surface-solid)); border: 1px solid var(--border-light); }
    .ht { flex: 1; min-width: 0; } .eyebrow { margin: 0; font-size: 13px; font-weight: 700; color: var(--brand); }
    h1 { margin: 2px 0 0; font-size: clamp(22px, 3vw, 30px); letter-spacing: -.02em; } .cls { margin: 2px 0 0; color: var(--text-muted); }
    .gauge { position: relative; width: 150px; text-align: center; } .gauge svg { width: 150px; height: 88px; display: block; }
    .g-bg, .g-fg { fill: none; stroke-width: 12; stroke-linecap: round; } .g-bg { stroke: var(--bg-muted); } .g-fg { stroke: var(--brand); }
    .gauge[data-l="top"] .g-fg { stroke: var(--success-base); } .gauge[data-l="mid"] .g-fg { stroke: var(--warning-base); } .gauge[data-l="low"] .g-fg { stroke: var(--danger-base); }
    .gauge b { position: absolute; left: 0; right: 0; top: 34px; font-size: 32px; font-weight: 800; font-family: var(--font-display, inherit); }
    .gauge span { display: block; margin-top: -4px; font-size: 13px; font-weight: 800; color: var(--text-secondary); }
    .note { display: flex; gap: 8px; align-items: center; margin: 0; font-size: 13.5px; color: var(--text-muted); } .note.early { color: var(--warning-base); font-weight: 600; }
    .tiles { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
    .tile { display: flex; flex-direction: column; gap: 2px; padding: 14px 16px; border-radius: 18px; background: var(--bg-surface-solid); border: 1px solid var(--border-light); min-width: 0; }
    .tile small { font-size: 12.5px; color: var(--text-muted); font-weight: 650; } .tile span { font-size: 12.5px; color: var(--text-secondary); }
    .big { font-size: 30px; line-height: 1.1; font-weight: 800; font-family: var(--font-display, inherit); letter-spacing: -.02em; }
    [data-l="good"].big { color: var(--success-base); } [data-l="mid"].big { color: var(--warning-base); } [data-l="low"].big { color: var(--danger-base); }
    .up { color: var(--success-base); } .down { color: var(--danger-base); } .muted { color: var(--text-muted); }
    .card { padding: 18px; border-radius: 20px; background: var(--bg-surface-solid); border: 1px solid var(--border-light); min-width: 0; }
    .card h2, .h2 { margin: 0; font-size: 17px; } .h2 { margin-top: 4px; } .sub { margin: 4px 0 12px; color: var(--text-muted); font-size: 13px; }
    .hl { margin: 10px 0 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 6px; }
    .hl li { display: flex; gap: 8px; align-items: flex-start; font-size: 14px; padding: 9px 12px; border-radius: 12px; background: var(--bg-muted); } .hl li app-icon { flex-shrink: 0; margin-top: 1px; }
    .hl li[data-t="good"] app-icon { color: var(--success-base); } .hl li[data-t="warn"] { background: color-mix(in srgb, var(--warning-base) 10%, transparent); } .hl li[data-t="warn"] app-icon { color: var(--warning-base); } .hl li[data-t="info"] app-icon { color: var(--brand); }
    .chart { position: relative; height: 260px; } .chart.sm { height: 180px; }
    .bs { display: flex; flex-direction: column; gap: 10px; margin-top: 10px; }
    .bsr { display: grid; grid-template-columns: 200px 1fr 56px 44px; gap: 12px; align-items: center; } .bsr span b { display: block; font-size: 14px; } .bsr span small { font-size: 12px; color: var(--text-muted); }
    .bar { height: 12px; border-radius: 6px; background: var(--bg-muted); } .bar i { display: block; height: 100%; border-radius: 6px; background: var(--brand); }
    .pill, .score { font-size: 12.5px; font-weight: 800; padding: 3px 10px; border-radius: 999px; background: var(--brand-soft); color: var(--brand); text-align: center; white-space: nowrap; }
    [data-l="top"].pill, [data-l="top"].score { background: color-mix(in srgb, var(--success-base) 15%, transparent); color: var(--success-base); }
    [data-l="mid"].pill, [data-l="mid"].score { background: color-mix(in srgb, var(--warning-base) 15%, transparent); color: var(--warning-base); }
    [data-l="low"].pill, [data-l="low"].score { background: color-mix(in srgb, var(--danger-base) 13%, transparent); color: var(--danger-base); }
    .score b { font-size: 15px; }
    .slots { display: grid; grid-template-columns: repeat(auto-fill, minmax(420px, 1fr)); gap: 14px; }
    .slot { display: flex; flex-direction: column; gap: 10px; }
    .sh { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; } .sh h3 { margin: 0; font-size: 16px; } .sh small { color: var(--text-muted); font-size: 12.5px; }
    .story { margin: 0; font-size: 13.5px; color: var(--text-secondary); }
    .ms { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; } .ms div { padding: 8px 10px; border-radius: 12px; background: var(--bg-muted); } .ms small { display: block; font-size: 11.5px; color: var(--text-muted); font-weight: 650; } .ms b { font-size: 16px; }
    .dist { display: flex; height: 22px; border-radius: 8px; overflow: hidden; gap: 2px; }
    .dist i { display: grid; place-items: center; font-style: normal; font-size: 11.5px; font-weight: 800; color: #fff; min-width: 18px; }
    [data-b="fail"] { background: var(--danger-base); } [data-b="c"] { background: color-mix(in srgb, var(--warning-base) 85%, #000 0%); }
    [data-b="b"] { background: color-mix(in srgb, var(--brand) 55%, var(--bg-surface-solid)); } [data-b="a"] { background: var(--brand); } [data-b="top"] { background: var(--success-base); }
    .dl { margin: 0; font-size: 11.5px; color: var(--text-muted); display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .dl span { padding-left: 14px; position: relative; background: none !important; } .dl span::before { content: ''; position: absolute; left: 0; top: 3px; width: 10px; height: 10px; border-radius: 3px; }
    .dl span[data-b="fail"]::before { background: var(--danger-base); } .dl span[data-b="c"]::before { background: var(--warning-base); } .dl span[data-b="b"]::before { background: color-mix(in srgb, var(--brand) 55%, var(--bg-surface-solid)); } .dl span[data-b="a"]::before { background: var(--brand); } .dl span[data-b="top"]::before { background: var(--success-base); }
    details summary { cursor: pointer; font-weight: 700; color: var(--brand); font-size: 13.5px; }
    .people { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin-top: 10px; }
    .people > div { display: flex; flex-direction: column; gap: 4px; } .people b { font-size: 12.5px; } .people a { font-size: 13px; color: var(--text-primary); text-decoration: none; } .people a:hover { color: var(--brand); } .people small { color: var(--text-muted); }
    .conf { display: flex; gap: 6px; align-items: center; margin: 0; font-size: 12.5px; color: var(--warning-base); }
    .plain { margin: 10px 0 0; padding-left: 18px; font-size: 13.5px; color: var(--text-secondary); display: flex; flex-direction: column; gap: 6px; }
    .empty { text-align: center; padding: 50px 20px; color: var(--text-muted); border-radius: 20px; border: 1px dashed var(--border-color); } .empty h3 { color: var(--text-primary); margin: 12px 0 4px; }
    .sk { height: 260px; border-radius: 20px; background: var(--bg-muted); animation: pulse 1.2s ease-in-out infinite alternate; } .sk.hero { height: 120px; } @keyframes pulse { to { opacity: .5; } }
    @media (max-width: 1100px) { .tiles { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
    @media (max-width: 700px) { .slots { grid-template-columns: 1fr; } .bsr { grid-template-columns: 1fr 50px 40px; } .bsr .bar { display: none; } .ms { grid-template-columns: repeat(2, 1fr); } }
    @media (max-width: 520px) { .tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } .big { font-size: 24px; } .gauge { flex-basis: 100%; margin: 0 auto; } }
    @media print { .no-print { display: none !important; } .card, .tile, .hero { break-inside: avoid; } details { display: block; } }
  `],
})
export class TeacherInsightsPageComponent implements OnInit {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  readonly d = signal<any>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  id = '';
  readonly okSlots = computed(() => (this.d()?.slots || []).filter((s: any) => s.status === 'ok'));
  readonly noSlots = computed(() => (this.d()?.slots || []).filter((s: any) => s.status !== 'ok'));
  private grid = () => cssVar('--border-light', 'rgba(0,0,0,.08)');
  private ink = () => cssVar('--text-muted', '#6b7280');
  barOpts: ChartConfiguration<'bar'>['options'] = {};
  /** this teacher's students each year (bars) against other teachers' students in the same subjects (line) */
  readonly yearChart = computed<ChartConfiguration<'bar'>['data']>(() => {
    const rows = ((this.d()?.years?.rows || []) as any[]).filter(r => r.average !== null);
    return {
      labels: rows.map(r => r.year),
      datasets: [
        { type: 'bar', label: 'Their students', data: rows.map(r => r.average), backgroundColor: brandAlpha(0.75), borderRadius: 8, maxBarThickness: 56 } as any,
        { type: 'line', label: 'Other teachers’ students', data: rows.map(r => r.othersAverage), borderColor: this.ink(), borderDash: [4, 4], pointRadius: 3, fill: false } as any,
      ],
    };
  });
  private optsCache = new Map<string, any>();

  ngOnInit(): void {
    this.id = this.route.snapshot.paramMap.get('id') || '';
    this.barOpts = {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom', labels: { color: this.ink(), boxWidth: 12 } }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${c.parsed.y}%` } } },
      scales: { y: { min: 0, max: 100, ticks: { color: this.ink(), callback: (v: any) => v + '%' }, grid: { color: this.grid() } }, x: { ticks: { color: this.ink() }, grid: { display: false } } },
    };
    this.load();
  }

  load(): void {
    this.loading.set(true); this.error.set('');
    this.api.get<any>(`/insights/teacher/${this.id}`).subscribe({
      next: (r: any) => { this.d.set(r?.data ?? r); this.loading.set(false); },
      error: (e) => { this.error.set(e?.status === 404 ? 'This teacher was not found.' : e?.status === 403 ? 'You don’t have permission to see this.' : 'Please check your connection and try again.'); this.loading.set(false); },
    });
  }

  readonly baData = computed<ChartConfiguration<'bar'>['data']>(() => {
    const B: any[] = this.d()?.beforeAfter || [];
    const muted = cssVar('--border-color', '#cbd5e1');
    return {
      labels: B.map(b => b.label.split(' · ')),
      datasets: [
        { label: 'Before', data: B.map(b => b.before), backgroundColor: brandAlpha(0.35), borderRadius: 6 },
        { label: `With ${this.d()?.teacher?.firstName}`, data: B.map(b => b.after), backgroundColor: brandColor(), borderRadius: 6 },
        { label: 'Other sections before', data: B.map(b => b.othersBefore), backgroundColor: muted, borderRadius: 6 },
        { label: 'Other sections now', data: B.map(b => b.othersAfter), backgroundColor: cssVar('--text-muted', '#94a3b8'), borderRadius: 6 },
      ],
    };
  });

  slotData(s: any): ChartConfiguration<'line'>['data'] {
    const brand = brandColor();
    return {
      labels: s.series.map((x: any) => x.name),
      datasets: [
        { label: `${s.className} ${s.section}`.trim(), data: s.series.map((x: any) => x.avg), borderColor: brand, backgroundColor: brandAlpha(0.12), fill: true, tension: 0.3,
          pointRadius: s.series.map((x: any) => (x.withTeacher ? 5 : 3)), pointBackgroundColor: s.series.map((x: any) => (x.withTeacher ? brand : '#ffffff')), pointBorderColor: brand,
          segment: { borderDash: (ctx: any) => (s.series[ctx.p1DataIndex]?.withTeacher ? undefined : [4, 4]) } as any },
        { label: 'Other sections', data: s.series.map((x: any) => x.others), borderColor: this.ink(), borderDash: [3, 3], pointRadius: 0, tension: 0.3, spanGaps: true },
      ],
    };
  }

  slotOpts(s: any): ChartConfiguration<'line'>['options'] {
    if (this.optsCache.has(s.key)) return this.optsCache.get(s.key);
    const o: ChartConfiguration<'line'>['options'] = {
      responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${c.parsed.y}%`, afterTitle: (items) => (s.series[items[0].dataIndex]?.withTeacher ? 'With this teacher' : 'Before this teacher') } },
      },
      scales: { y: { min: 0, max: 100, ticks: { color: this.ink(), stepSize: 25, callback: (v: any) => v + '%' }, grid: { color: this.grid() } }, x: { ticks: { color: this.ink(), maxRotation: 0, autoSkip: true }, grid: { display: false } } },
    };
    this.optsCache.set(s.key, o);
    return o;
  }

  lvl(score: number) { return score >= 80 ? 'top' : score >= 65 ? 'good' : score >= 50 ? 'mid' : 'low'; }
  abs(n: number) { return Math.abs(n); }
  tone(p: number) { return p >= 70 ? 'good' : p >= 50 ? 'mid' : 'low'; }
  sign(n: number) { return (n > 0 ? '+' : '') + n; }
  print() { window.print(); }
}
