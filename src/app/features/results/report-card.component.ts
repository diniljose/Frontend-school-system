import { Component, inject, OnInit, signal, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { ApiService } from '../../core/services/api.service';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';

import { IconComponent } from '../../shared/components/icon.component';
import { ReportShellComponent } from '../../shared/components/report-shell.component';
@Component({
  selector: 'app-report-card',
  standalone: true,
  imports: [IconComponent, ReportShellComponent, CommonModule, RouterLink, TranslateModule, HasPermissionDirective],
  template: `
    <div class="page-header no-print">
      <div><h1>Report Card</h1><p>Student academic performance report</p></div>
      <div class="header-actions">
        <a routerLink="/results" class="btn btn-secondary"><app-icon name="chevron-left" [size]="16" /> Back</a>
        <button class="btn btn-primary" (click)="print()"><app-icon name="printer" [size]="16" /> Print / Save PDF</button>
      </div>
    </div>

    @if (loading()) {
      <div class="skeleton" style="height:600px"></div>
    } @else if (!hasResults()) {
      <div class="card empty-state">
        <div class="empty-icon"><app-icon name="attendance" [size]="34" /></div>
        <h2>No Results Available</h2>
        <p>No examination results have been entered for this student yet.</p>
        <p class="text-muted">Results will appear here once teachers have entered marks for completed exams.</p>
        <a *appHasPermission="'result:create'" routerLink="/results/entry" class="btn btn-primary"><app-icon name="edit" [size]="16" /> Enter marks</a>
      </div>
    } @else {
      <app-report-shell #shell title="Report Card" [toolbar]="false"
        [subtitle]="(examName() || 'Examination') + ' results'"
        [meta]="[
          { label: 'Student', value: (student()?.firstName || '') + ' ' + (student()?.lastName || '') },
          { label: 'Roll / Admission no.', value: student()?.rollNumber || student()?.admissionNumber || '—' },
          { label: 'Class', value: getClassName() },
          { label: 'Date of birth', value: (student()?.dateOfBirth | date: 'mediumDate') || '—' }
        ]">
        <div class="summary">
          <div><small>Total</small><strong>{{ totalObtained() }} / {{ totalMax() }}</strong></div>
          <div><small>Percentage</small><strong>{{ overallPercentage() }}%</strong></div>
          <div><small>Overall grade</small><strong class="g">{{ overallGrade() || '—' }}</strong></div>
          @if (rank()) { <div><small>Rank in class</small><strong>{{ rank() }}</strong></div> }
          @if (hasResults()) { <div><small>Result</small><strong [class.fail-txt]="!passedAll()" [class.pass-txt]="passedAll()">{{ passedAll() ? 'Passed' : 'Not passed' }}</strong></div> }
        </div>
        <table class="report-table">
          <thead>
            <tr><th>Subject</th><th>Max marks</th><th>Obtained</th><th>Percentage</th><th>Grade</th></tr>
          </thead>
          <tbody>
            @for (sub of subjects(); track sub.name) {
              <tr>
                <td>{{ sub.name }}</td>
                <td>{{ sub.maxMarks }}</td>
                <td [class.fail-txt]="sub.isPassed === false">{{ sub.obtainedMarks }}</td>
                <td>
                  <span class="bar"><i [style.width.%]="sub.percentage"></i></span>{{ sub.percentage }}%
                </td>
                <td><span class="grade" [class]="'grade grade-' + sub.grade?.charAt(0)?.toLowerCase()">{{ sub.grade }}</span></td>
              </tr>
            }
          </tbody>
          <tfoot>
            <tr class="total-row">
              <td><strong>Total</strong></td>
              <td><strong>{{ totalMax() }}</strong></td>
              <td><strong>{{ totalObtained() }}</strong></td>
              <td><strong>{{ overallPercentage() }}%</strong></td>
              <td><strong>{{ overallGrade() }}</strong></td>
            </tr>
          </tfoot>
        </table>
      </app-report-shell>
    }
  `,
  styles: [`
    .fail-txt { color: var(--danger-base, #dc2626); } .pass-txt { color: var(--success-base, #16a34a); }
    .summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 10px; margin-bottom: 16px; }
    .summary div { padding: 10px 12px; border-radius: 10px; background: color-mix(in srgb, var(--brand) 7%, #fff); border: 1px solid color-mix(in srgb, var(--brand) 18%, #fff); }
    .summary small { display: block; font-size: .75em; text-transform: uppercase; letter-spacing: .08em; color: #5d7177; font-weight: 700; }
    .summary strong { font-size: 1.35em; color: #102328; }
    .summary .g { color: var(--brand-700); }
    .report-table tfoot td { background: color-mix(in srgb, var(--brand) 6%, #fff) !important; border-top: 2px solid color-mix(in srgb, var(--brand) 30%, #fff); }
    .bar { display: inline-block; vertical-align: middle; width: 70px; height: 6px; border-radius: 6px; background: #e8eef0; margin-right: 8px; overflow: hidden; }
    .bar i { display: block; height: 100%; background: var(--grad-brand-accent); border-radius: 6px; }
    .grade { padding: 2px 9px; border-radius: 99px; font-weight: 700; font-size: .85em; }
    .grade-a { background: rgba(22,163,74,0.12); color: #15803d; }
    .grade-b { background: rgba(37,99,235,0.12); color: #1d4ed8; }
    .grade-c { background: rgba(217,119,6,0.12); color: #b45309; }
    .grade-d, .grade-f { background: rgba(220,38,38,0.12); color: #b91c1c; }
    @media print { .no-print { display: none !important; } }
  `]
})
export class ReportCardComponent implements OnInit {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);

  loading = signal(true);
  student = signal<any>(null);
  subjects = signal<any[]>([]);
  hasResults = signal(false);
  totalMax = signal(0);
  totalObtained = signal(0);
  overallPercentage = signal(0);
  overallGrade = signal('');
  rank = signal<number | null>(null);
  passedAll = signal(false);
  private savedGrade = '';
  private savedPct: number | null = null;
  examName = signal('');

  ngOnInit(): void {
    const studentId = this.route.snapshot.params['studentId'];
    const examId = this.route.snapshot.queryParams['examId'];
    
    // Load student info
    this.api.get<any>(`/students/${studentId}`).subscribe({
      next: (res) => {
        const s = res.data || res;
        this.student.set(s);
      },
    });
    
    // Build params for results query - filter by examId if provided
    const resultsParams: any = { studentId };
    if (examId) {
      resultsParams.examId = examId;
    }
    
    // Load results from backend
    this.api.get<any>(`/results`, resultsParams).subscribe({
      next: (res) => {
        const responseData = res.data || res;
        const data = responseData?.data || responseData?.items || responseData || [];
        const results = Array.isArray(data) ? data : [];
        
        if (results.length > 0 && results[0].subjects?.length > 0) {
          // Use the first matching result (the specific exam if examId provided, or most recent)
          const targetResult = results[0];
          
          // Set exam name for display
          const examInfo = targetResult.exam;
          this.examName.set(typeof examInfo === 'object' ? examInfo.name : examInfo || 'Examination');
          
          const subs = targetResult.subjects.map((s: any) => ({
            name: s.subject?.name || s.subjectName || 'Unknown',
            maxMarks: s.maxMarks || 100,
            obtainedMarks: s.obtainedMarks || 0,
            percentage: s.maxMarks > 0 ? Math.round((s.obtainedMarks / s.maxMarks) * 100) : 0,
            grade: s.grade || '-',
            passingMarks: s.passingMarks,
            isPassed: s.isPassed ?? (s.passingMarks != null ? s.obtainedMarks >= s.passingMarks : undefined)
          }));
          // the school's own saved figures, so this paper matches the marks screen and the results list
          this.savedGrade = targetResult.grade || '';
          this.savedPct = typeof targetResult.percentage === 'number' ? targetResult.percentage : null;
          this.rank.set(targetResult.rank || null);
          this.subjects.set(subs);
          this.hasResults.set(true);
        } else {
          // No results - show empty state
          this.subjects.set([]);
          this.hasResults.set(false);
        }
        this.calculateTotals();
        this.loading.set(false);
      },
      error: () => {
        // Error - show empty state
        this.subjects.set([]);
        this.hasResults.set(false);
        this.calculateTotals();
        this.loading.set(false);
      }
    });
  }

  calculateTotals(): void {
    const subs = this.subjects();
    const maxT = subs.reduce((a, s) => a + (s.maxMarks || 0), 0);
    const obtT = subs.reduce((a, s) => a + (s.obtainedMarks || 0), 0);
    this.totalMax.set(maxT);
    this.totalObtained.set(obtT);
    const pct = this.savedPct != null ? Math.round(this.savedPct * 10) / 10 : (maxT > 0 ? Math.round((obtT / maxT) * 1000) / 10 : 0);
    this.overallPercentage.set(pct);
    this.overallGrade.set(this.savedGrade || (pct >= 90 ? 'A+' : pct >= 80 ? 'A' : pct >= 70 ? 'B+' : pct >= 60 ? 'B' : pct >= 50 ? 'C' : pct >= 40 ? 'D' : 'F'));
    this.passedAll.set(subs.length > 0 && subs.every((x: any) => x.isPassed !== false));
  }

  @ViewChild('shell') shell?: ReportShellComponent;
  /** Uses the school's paper size from Branding Studio → Reports. */
  print(): void { this.shell ? this.shell.print() : window.print(); }

  getClassName(): string {
    const s = this.student();
    if (!s) return '-';
    // Try different possible class field formats
    if (s.currentClass?.name) return `${s.currentClass.name}${s.currentSection ? ' - ' + s.currentSection : ''}`;
    if (s.className) return `${s.className}${s.currentSection ? ' - ' + s.currentSection : ''}`;
    if (typeof s.currentClass === 'string' && s.currentClass.length < 20) return s.currentClass;
    if (typeof s.classId === 'object' && s.classId?.name) return s.classId.name;
    if (typeof s.classId === 'string' && s.classId.length < 20) return s.classId;
    return s.currentSection || '-';
  }
}
