import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { IconComponent } from '../../shared/components/icon.component';
import { MyClassStore } from './my-class.store';
import { MyChildPickerComponent } from './my-child-picker.component';
import { MY_STYLES } from './my-shared';

/** Exams coming up for the student's class, and their published results. */
@Component({
  selector: 'app-my-results',
  standalone: true,
  imports: [IconComponent, MyChildPickerComponent, DatePipe, DecimalPipe],
  template: `
    <header class="mhead">
      <div>
        <h1>{{ auth.userRole() === 'parent' ? 'Exams & results' : 'My exams & results' }}</h1>
        @if (store.data(); as d) { <p>{{ d.student.name }}@if (store.classLabel(d)) { · {{ store.classLabel(d) }} }</p> }
      </div>
      <app-my-child-picker />
    </header>

    @if (upcoming().length) {
      <h2 class="h2">Coming up</h2>
      <div class="ex">
        @for (e of upcoming(); track e._id) {
          <article class="card exam">
            <div class="eh"><b>{{ e.name }}</b><span class="muted">{{ e.startDate | date:'d MMM' }}@if (e.endDate && e.endDate !== e.startDate) { – {{ e.endDate | date:'d MMM y' }} } @else { {{ e.startDate | date:' y' }} }</span></div>
            @if (e.papers.length) {
              <ul>
                @for (p of e.papers; track p.subject + p.date) {
                  <li><span class="dt">{{ p.date | date:'EEE d MMM' }}</span><b>{{ p.subject }}</b><span class="muted">{{ p.startTime }}–{{ p.endTime }}@if (p.room) { · Room {{ p.room }} }</span></li>
                }
              </ul>
            } @else { <p class="muted small">The paper dates will show here when the school adds them.</p> }
          </article>
        }
      </div>
    }

    @if (!loading() && waiting().length) {
      <h2 class="h2">Waiting for marks</h2>
      <div class="card wait">
        @for (e of waiting(); track e._id) {
          <div class="wr"><b>{{ e.name }}</b><span class="muted">{{ e.endDate || e.startDate | date:'d MMM y' }}</span><span class="tag">Marks not published yet</span></div>
        }
        <p class="muted small">Marks appear here as soon as the school publishes them.</p>
      </div>
    }

    <h2 class="h2">Results</h2>
    @if (loading()) {
      <div class="sk"></div>
    } @else if (results().length) {
      <div class="res">
        @for (r of results(); track r._id) {
          <article class="card result">
            <button type="button" class="rh" (click)="toggle(r._id)" [attr.aria-expanded]="open() === r._id">
              <span class="rn"><b>{{ r.exam?.name || 'Exam' }}</b><small class="muted">{{ r.exam?.startDate | date:'MMM y' }}</small></span>
              <span class="pct">{{ r.percentage | number:'1.0-1' }}%</span>
              @if (r.grade) { <span class="grade">{{ r.grade }}</span> }
              @if (r.rank) { <span class="muted small">Rank {{ r.rank }}</span> }
              <app-icon [name]="open() === r._id ? 'chevron-down' : 'chevron-right'" [size]="16" />
            </button>
            @if (open() === r._id) {
              <table class="marks">
                <thead><tr><th>Subject</th><th class="n">Marks</th><th class="n">Grade</th></tr></thead>
                <tbody>
                  @for (s of r.subjects; track $index) {
                    <tr [class.fail]="s.isPassed === false">
                      <td>{{ s.subjectName || s.subject?.name || 'Subject' }}</td>
                      <td class="n">{{ s.obtainedMarks }} / {{ s.maxMarks }}</td>
                      <td class="n">{{ s.grade || '–' }}</td>
                    </tr>
                  }
                </tbody>
                <tfoot><tr><td>Total</td><td class="n">{{ r.obtainedMarks }} / {{ r.totalMarks }}</td><td class="n">{{ r.grade || '' }}</td></tr></tfoot>
              </table>
              @if (r.remarks) { <p class="rem"><b>Teacher’s note:</b> {{ r.remarks }}</p> }
            }
          </article>
        }
      </div>
    } @else {
      <div class="card empty"><span class="ei"><app-icon name="bar-chart" [size]="24" /></span><b>No results yet</b>Marks show here after the school publishes them.</div>
    }
  `,
  styles: [MY_STYLES + `
    .wait { padding: 6px 16px 12px; } .wait .small { font-size: 12.5px; margin: 8px 0 0; }
    .wr { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 10px 0; border-bottom: 1px solid var(--border); }
    .wr b { flex: 1; min-width: 140px; }
    .wr .tag { font-size: 12px; font-weight: 600; padding: 3px 10px; border-radius: 999px; background: var(--bg-secondary); color: var(--text-secondary); }
    .h2 { font-size: 17px; margin: 22px 0 10px; } .h2:first-of-type { margin-top: 0; }
    .ex { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px; }
    .eh { display: flex; justify-content: space-between; gap: 10px; align-items: baseline; flex-wrap: wrap; } .eh b { font-size: 16px; }
    .exam ul { list-style: none; margin: 12px 0 0; padding: 0; }
    .exam li { display: grid; grid-template-columns: 92px 1fr; gap: 0 10px; padding: 8px 0; border-top: 1px solid var(--border); font-size: 14px; }
    .exam li .dt { grid-row: span 2; color: var(--text-secondary); font-weight: 600; font-size: 13px; }
    .exam li .muted { font-size: 12.5px; }
    .small { font-size: 13px; }
    .res { display: flex; flex-direction: column; gap: 10px; }
    .result { padding: 0; overflow: hidden; }
    .rh { display: flex; align-items: center; gap: 14px; width: 100%; padding: 16px 18px; border: 0; background: none; text-align: left; cursor: pointer; color: inherit; font: inherit; }
    .rh:focus-visible { outline: 2px solid var(--primary); outline-offset: -2px; }
    .rn { flex: 1; min-width: 0; } .rn b { display: block; font-size: 15.5px; } .rn small { font-size: 12.5px; }
    .pct { font-size: 20px; font-weight: 800; font-variant-numeric: tabular-nums; }
    .grade { padding: 3px 10px; border-radius: 999px; background: color-mix(in srgb, var(--primary) 12%, var(--bg-surface)); color: var(--primary); font-weight: 700; font-size: 13px; }
    .marks { width: 100%; border-collapse: collapse; font-size: 14px; border-top: 1px solid var(--border); }
    .marks th, .marks td { padding: 10px 18px; text-align: left; } .marks .n { text-align: right; font-variant-numeric: tabular-nums; }
    .marks th { color: var(--text-muted); font-weight: 600; font-size: 12.5px; }
    .marks tbody tr + tr td { border-top: 1px solid var(--border); }
    .marks tr.fail td { color: var(--danger-base); }
    .marks tfoot td { font-weight: 700; border-top: 1px solid var(--border); background: var(--bg-secondary); }
    .rem { margin: 0; padding: 12px 18px; font-size: 14px; border-top: 1px solid var(--border); color: var(--text-secondary); }
  `],
})
export class MyResultsComponent implements OnInit {
  store = inject(MyClassStore);
  auth = inject(AuthService);
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  results = signal<any[]>([]);
  loading = signal(true);
  open = signal('');
  private lastFor = '';
  upcoming = computed(() => {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    return (this.store.data()?.exams || []).filter(e => new Date(e.endDate || e.startDate) >= start);
  });

  /** finished exams of this year with no published marks for this student yet */
  waiting = computed(() => {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const have = new Set(this.results().map(r => String(r.exam?._id || r.exam || '')));
    return (this.store.data()?.exams || [])
      .filter(e => new Date(e.endDate || e.startDate) < start && !have.has(String(e._id)))
      .sort((a, b) => +new Date(b.endDate || b.startDate) - +new Date(a.endDate || a.startDate));
  });

  constructor() {
    // results follow the student shown (a parent may switch child)
    effect(() => { const sid = this.store.data()?.student?._id; if (sid && sid !== this.lastFor) this.loadResults(sid); });
  }
  ngOnInit(): void {
    const want = this.route.snapshot.queryParamMap.get('student');
    if (want && this.auth.userRole() === 'parent') this.store.pickChild(want); else this.store.load();
  }
  private loadResults(sid: string) {
    this.lastFor = sid; this.loading.set(true);
    this.api.get<any>(`/results/student/${sid}`).subscribe({
      next: (res) => {
        const raw = res?.data ?? res; const rows: any[] = Array.isArray(raw) ? raw : (Array.isArray(raw?.data) ? raw.data : []);
        rows.sort((a, b) => +new Date(b.exam?.startDate || b.createdAt || 0) - +new Date(a.exam?.startDate || a.createdAt || 0));
        this.results.set(Array.isArray(rows) ? rows : []); this.loading.set(false);
        if (rows.length && !this.open()) this.open.set(rows[0]._id);
      },
      error: () => { this.results.set([]); this.loading.set(false); },
    });
  }
  toggle(id: string) { this.open.set(this.open() === id ? '' : id); }
}
