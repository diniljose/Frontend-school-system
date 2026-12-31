import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration, ChartData } from 'chart.js';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { IconComponent } from '../../shared/components/icon.component';
import { brandColor, brandAlpha } from '../../core/theme/brand-colors';
import {
  StudentPerformanceInsights,
  StudentPerformanceInsightsComponent,
} from './student-performance-insights.component';

interface SubjectAnalysis {
  subjectId: string;
  subjectName: string;
  averagePercentage: number;
  highestPercentage: number;
  lowestPercentage: number;
  trend: 'improving' | 'declining' | 'stable';
  trendPercentage: number;
  passRate: number;
  examCount: number;
}

interface ExamResult {
  examId: string;
  examName: string;
  examType: string;
  examDate: string;
  totalMarks: number;
  obtainedMarks: number;
  percentage: number;
  grade: string;
  rank?: number;
  isPassed: boolean;
}

interface AnalyticsData {
  student: any;
  summary: {
    totalExams: number;
    averagePercentage: number;
    passedExams: number;
    failedExams: number;
    bestGrade: string;
    overallTrend: string;
  };
  examResults: ExamResult[];
  subjectAnalysis: SubjectAnalysis[];
  examComparisons: any[];
  performanceForecast: {
    status: 'projected' | 'insufficient-data';
    examsUsed: number;
    nextExamPercentage: number | null;
    lowerBound: number | null;
    upperBound: number | null;
    trend: string;
    changePerExam: number | null;
    confidence: 'low' | 'moderate' | 'insufficient';
  };
  performanceInsights: StudentPerformanceInsights;
  explorationProfile: {
    subjectsToExplore: Array<{
      subjectId: string;
      subjectName: string;
      averagePercentage: number;
      examsUsed: number;
    }>;
    note: string;
  };
  recommendations: string[];
}

@Component({
  selector: 'app-student-analytics',
  standalone: true,
  imports: [IconComponent, 
    CommonModule,
    RouterLink,
    FormsModule,
    TranslateModule,
    HasPermissionDirective,
    BaseChartDirective,
    StudentPerformanceInsightsComponent,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>Student Performance Analytics</h1>
        <p>Comprehensive analysis of {{ student()?.firstName }} {{ student()?.lastName }}'s academic performance</p>
      </div>
      <div class="header-actions">
        <a [routerLink]="['/students', studentId]" class="btn btn-secondary"><app-icon name="chevron-left" [size]="16" /> Back to Profile</a>
        <button class="btn btn-primary" (click)="loadAnalytics()"><app-icon name="refresh" [size]="16" /> Refresh</button>
      </div>
    </div>

    @if (loading()) {
      <div class="grid grid-4">
        @for (_ of [1,2,3,4]; track _) { <div class="skeleton" style="height:120px"></div> }
      </div>
      <div class="skeleton" style="height:400px;margin-top:24px"></div>
    } @else if (!analytics() || !analytics()?.examResults?.length) {
      <div class="card empty-state">
        <div class="empty-icon"><app-icon name="results" [size]="34" /></div>
        <h2>No Results Available</h2>
        <p>No examination results have been entered for this student yet.</p>
        <p class="text-muted">Analytics will be available once results are entered for completed exams.</p>
        <div class="empty-actions">
          <a *appHasPermission="'result:create'" routerLink="/results/entry" class="btn btn-primary"><app-icon name="exam" [size]="16" /> Enter Marks</a>
          <a [routerLink]="['/students', studentId]" class="btn btn-secondary">View Student Profile</a>
        </div>
      </div>
    } @else {
      <!-- Summary Stats -->
      <div class="grid grid-4">
        <div class="stat-card">
          <div class="stat-icon" style="background:color-mix(in srgb, var(--brand) 12%, transparent);color:var(--brand)"><app-icon name="book" [size]="22" /></div>
          <div class="stat-label">Exams Taken</div>
          <div class="stat-value">{{ analytics()?.summary?.totalExams || 0 }}</div>
        </div>
        <div class="stat-card">
          <div class="stat-icon" style="background:rgba(59,130,246,0.12);color:#3b82f6"><app-icon name="trending" [size]="22" /></div>
          <div class="stat-label">Average Score</div>
          <div class="stat-value">{{ (analytics()?.summary?.averagePercentage || 0).toFixed(1) }}%</div>
        </div>
        <div class="stat-card success">
          <div class="stat-icon" style="background:rgba(34,197,94,0.12);color:#22c55e"><app-icon name="check-circle" [size]="22" /></div>
          <div class="stat-label">Passed</div>
          <div class="stat-value">{{ analytics()?.summary?.passedExams || 0 }}</div>
        </div>
        <div class="stat-card danger">
          <div class="stat-icon" style="background:rgba(239,68,68,0.12);color:#ef4444">❌</div>
          <div class="stat-label">Failed</div>
          <div class="stat-value">{{ analytics()?.summary?.failedExams || 0 }}</div>
        </div>
      </div>

      <!-- Overall Trend Indicator -->
      <div class="trend-banner" [class]="getTrendBannerClass()">
        <span class="trend-icon" [class.down]="analytics()?.summary?.overallTrend === 'declining'"><app-icon [name]="getTrendEmoji()" [size]="22" /></span>
        <div class="trend-content">
          <strong>Overall Performance Trend: {{ getTrendLabel() }}</strong>
          <p>{{ getTrendMessage() }}</p>
        </div>
      </div>

      <app-student-performance-insights [insights]="analytics()?.performanceInsights" />

      <div class="grid grid-2" style="margin-top:var(--space-6)">
        <!-- Performance Trend Chart -->
        <div class="card">
          <h3><app-icon name="trending" [size]="18" class="h-ico" /> Performance Trend</h3>
          <p class="text-muted">Percentage scores across exams</p>
          @if (hasChartData()) {
            <div style="height:300px;margin-top:var(--space-4)">
              <canvas baseChart [datasets]="performanceChartData.datasets" [labels]="performanceChartData.labels"
                [options]="lineChartOptions" type="line"></canvas>
            </div>
          } @else {
            <div class="empty-chart">Not enough data points</div>
          }
        </div>

        <!-- Subject Performance Chart -->
        <div class="card">
          <h3><app-icon name="book" [size]="18" class="h-ico" /> Subject-wise Performance</h3>
          <p class="text-muted">Average scores by subject</p>
          @if (hasSubjectData()) {
            <div style="height:300px;margin-top:var(--space-4)">
              <canvas baseChart [datasets]="subjectChartData.datasets" [labels]="subjectChartData.labels"
                [options]="barChartOptions" type="bar"></canvas>
            </div>
          } @else {
            <div class="empty-chart">No subject data available</div>
          }
        </div>
      </div>

      <!-- Exam History Table -->
      @if (analytics()?.examResults?.length) {
        <div class="card" style="margin-top:var(--space-6)">
          <h3><app-icon name="calendar" [size]="18" class="h-ico" /> Exam History</h3>
          <table class="data-table">
            <thead>
              <tr><th>Exam</th><th>Type</th><th>Date</th><th>Score</th><th>Percentage</th><th>Grade</th><th>Status</th><th>Rank</th></tr>
            </thead>
            <tbody>
              @for (exam of analytics()?.examResults || []; track exam.examId) {
                <tr>
                  <td><strong>{{ exam.examName }}</strong></td>
                  <td><span class="badge badge-info">{{ exam.examType }}</span></td>
                  <td>{{ exam.examDate | date:'mediumDate' }}</td>
                  <td>{{ exam.obtainedMarks }}/{{ exam.totalMarks }}</td>
                  <td>{{ exam.percentage?.toFixed(1) }}%</td>
                  <td><span class="badge" [class]="getGradeBadge(exam.grade)">{{ exam.grade }}</span></td>
                  <td>
                    @if (exam.isPassed) {
                      <span class="badge badge-success">✅ Pass</span>
                    } @else {
                      <span class="badge badge-danger">❌ Fail</span>
                    }
                  </td>
                  <td>{{ exam.rank || '-' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      <!-- Exam Comparisons -->
      @if (analytics()?.examComparisons?.length) {
        <div class="card" style="margin-top:var(--space-6)">
          <h3><app-icon name="refresh" [size]="18" class="h-ico" /> Exam-to-Exam Comparison</h3>
          <p class="text-muted">See how performance changed between consecutive exams</p>
          <div class="comparisons-list">
            @for (comp of analytics()?.examComparisons || []; track comp.currentExam?.examId) {
              <div class="comparison-card">
                <div class="comp-header">
                  <span class="comp-from">{{ comp.previousExam?.examName }}</span>
                  <span class="comp-arrow">→</span>
                  <span class="comp-to">{{ comp.currentExam?.examName }}</span>
                  <span class="comp-diff" [class.positive]="comp.overallDifference > 0" [class.negative]="comp.overallDifference < 0">
                    {{ comp.overallDifference > 0 ? '+' : '' }}{{ comp.overallDifference?.toFixed(1) }}%
                  </span>
                </div>
                <div class="comp-subjects">
                  @for (sub of comp.subjectComparisons || []; track sub.subjectId) {
                    <div class="comp-subject" [class]="'status-' + sub.status">
                      <span class="sub-name">{{ sub.subjectName }}</span>
                      <span class="sub-score">{{ sub.currentPercentage?.toFixed(0) }}%</span>
                      @switch (sub.status) {
                        @case ('improved') { <span class="sub-change positive">↑ +{{ sub.difference?.toFixed(0) }}%</span> }
                        @case ('declined') { <span class="sub-change negative">↓ {{ sub.difference?.toFixed(0) }}%</span> }
                        @case ('same') { <span class="sub-change neutral">→ same</span> }
                        @default { <span class="sub-change new">NEW</span> }
                      }
                    </div>
                  }
                </div>
              </div>
            }
          </div>
        </div>
      }

    }
  `,
  styles: [`
    .trend-icon.down { display: inline-flex; transform: scaleY(-1); }
    .empty-state { text-align: center; padding: var(--space-12); }
    .empty-icon { font-size: 64px; opacity: 0.5; margin-bottom: var(--space-4); }
    .empty-state h2 { margin-bottom: var(--space-2); }
    .empty-state .text-muted { color: var(--text-tertiary); margin-bottom: var(--space-6); }
    .empty-actions { display: flex; gap: var(--space-3); justify-content: center; }

    .stat-card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-lg); padding: var(--space-4); }
    .stat-card.success { border-color: #22c55e; background: rgba(34,197,94,0.05); }
    .stat-card.danger { border-color: #ef4444; background: rgba(239,68,68,0.05); }
    .stat-icon { width: 40px; height: 40px; border-radius: var(--radius-md); display: flex; align-items: center; justify-content: center; font-size: 18px; margin-bottom: var(--space-2); }
    .stat-label { font-size: var(--text-sm); color: var(--text-tertiary); }
    .stat-value { font-size: var(--text-2xl); font-weight: 700; color: var(--text-primary); }

    .trend-banner { display: flex; align-items: center; gap: var(--space-4); padding: var(--space-4); border-radius: var(--radius-lg); margin-top: var(--space-6); }
    .trend-banner.improving { background: rgba(34,197,94,0.1); border: 1px solid #22c55e; }
    .trend-banner.declining { background: rgba(239,68,68,0.1); border: 1px solid #ef4444; }
    .trend-banner.stable { background: rgba(59,130,246,0.1); border: 1px solid #3b82f6; }
    .trend-banner .trend-icon { font-size: 32px; }
    .trend-banner .trend-content p { margin: 0; font-size: var(--text-sm); color: var(--text-secondary); }

    .empty-chart { display: flex; align-items: center; justify-content: center; height: 200px; color: var(--text-tertiary); font-style: italic; }

    .comparisons-list { display: flex; flex-direction: column; gap: var(--space-4); margin-top: var(--space-4); }
    .comparison-card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-lg); padding: var(--space-4); }
    .comp-header { display: flex; align-items: center; gap: var(--space-3); margin-bottom: var(--space-3); padding-bottom: var(--space-3); border-bottom: 1px solid var(--border); font-weight: 600; }
    .comp-arrow { color: var(--text-tertiary); }
    .comp-diff { margin-left: auto; padding: 4px 12px; border-radius: 6px; font-size: var(--text-sm); }
    .comp-diff.positive { background: rgba(34,197,94,0.15); color: #15803d; }
    .comp-diff.negative { background: rgba(239,68,68,0.15); color: #dc2626; }
    .comp-subjects { display: flex; flex-wrap: wrap; gap: var(--space-2); }
    .comp-subject { display: flex; align-items: center; gap: var(--space-2); padding: 6px 12px; background: var(--bg-secondary); border-radius: 6px; font-size: var(--text-sm); }
    .sub-name { color: var(--text-secondary); }
    .sub-score { font-weight: 600; }
    .sub-change { font-weight: 500; }
    .sub-change.positive { color: #15803d; }
    .sub-change.negative { color: #dc2626; }
    .sub-change.neutral { color: var(--text-tertiary); }
    .sub-change.new { color: #3b82f6; }

    .text-muted { color: var(--text-tertiary); font-size: var(--text-sm); }
    .grid { display: grid; gap: var(--space-4); }
    .grid-2 { grid-template-columns: repeat(2, 1fr); }
    .grid-4 { grid-template-columns: repeat(4, 1fr); }
    @media (max-width: 900px) { .grid-4 { grid-template-columns: repeat(2, 1fr); } .grid-2 { grid-template-columns: 1fr; } }
  `]
})
export class StudentAnalyticsComponent implements OnInit {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);

  studentId = '';
  loading = signal(true);
  student = signal<any>(null);
  analytics = signal<AnalyticsData | null>(null);

  // Chart configurations
  performanceChartData: ChartData<'line'> = { labels: [], datasets: [] };
  subjectChartData: ChartData<'bar'> = { labels: [], datasets: [] };

  lineChartOptions: ChartConfiguration<'line'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      y: { beginAtZero: true, max: 100, title: { display: true, text: 'Percentage' } },
      x: { title: { display: true, text: 'Exams' } }
    }
  };

  barChartOptions: ChartConfiguration<'bar'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      y: { beginAtZero: true, max: 100, title: { display: true, text: 'Average %' } }
    }
  };

  ngOnInit(): void {
    this.studentId = this.route.snapshot.params['studentId'];
    this.loadStudent();
    this.loadAnalytics();
  }

  loadStudent(): void {
    this.api.get<any>(`/students/${this.studentId}`).subscribe({
      next: (res) => this.student.set(res.data || res),
      error: () => this.toast.error('Failed to load student')
    });
  }

  loadAnalytics(): void {
    this.loading.set(true);
    this.api.get<any>(`/results/analytics/student/${this.studentId}`).subscribe({
      next: (res) => {
        const data = res.data || res;
        this.analytics.set(data);
        this.buildCharts(data);
        this.loading.set(false);
      },
      error: () => {
        this.analytics.set(null);
        this.loading.set(false);
      }
    });
  }

  buildCharts(data: AnalyticsData): void {
    // Performance trend line chart
    if (data?.examResults?.length > 0) {
      const sorted = [...data.examResults].sort((a, b) => 
        new Date(a.examDate).getTime() - new Date(b.examDate).getTime()
      );
      this.performanceChartData = {
        labels: sorted.map(e => e.examName),
        datasets: [{
          data: sorted.map(e => e.percentage),
          borderColor: brandColor(),
          backgroundColor: brandAlpha(0.1),
          fill: true,
          tension: 0.3,
          pointRadius: 5,
          pointBackgroundColor: sorted.map(e => e.isPassed ? '#22c55e' : '#ef4444')
        }]
      };
    }

    // Subject bar chart
    if (data?.subjectAnalysis?.length > 0) {
      this.subjectChartData = {
        labels: data.subjectAnalysis.map(s => s.subjectName),
        datasets: [{
          data: data.subjectAnalysis.map(s => s.averagePercentage),
          backgroundColor: data.subjectAnalysis.map(s => 
            s.averagePercentage >= 70 ? '#22c55e' :
            s.averagePercentage >= 50 ? '#f59e0b' : '#ef4444'
          ),
          borderRadius: 4
        }]
      };
    }
  }

  hasChartData(): boolean {
    return (this.analytics()?.examResults?.length || 0) >= 2;
  }

  hasSubjectData(): boolean {
    return (this.analytics()?.subjectAnalysis?.length || 0) > 0;
  }

  getTrendBannerClass(): string {
    const trend = this.analytics()?.summary?.overallTrend;
    if (trend === 'improving') return 'improving';
    if (trend === 'declining') return 'declining';
    return 'stable';
  }

  getTrendEmoji(): string {
    const trend = this.analytics()?.summary?.overallTrend;
    if (trend === 'improving') return 'trending';
    if (trend === 'declining') return 'trending';
    if (trend === 'insufficient-data') return 'search';
    return 'arrow-right';
  }

  getTrendLabel(): string {
    const trend = this.analytics()?.summary?.overallTrend;
    return trend === 'insufficient-data' ? 'Not enough data yet' : `${trend || 'stable'}`.replace(/^./, char => char.toUpperCase());
  }

  getTrendMessage(): string {
    const trend = this.analytics()?.summary?.overallTrend;
    const avg = this.analytics()?.summary?.averagePercentage || 0;
    if (trend === 'insufficient-data') {
      return 'There are not enough recorded exams to describe an overall direction yet.';
    }
    if (trend === 'improving') {
      return `The overall average is ${avg.toFixed(1)}%. Subject-by-subject results below show where changes occurred.`;
    }
    if (trend === 'declining') {
      return `The overall average has decreased. Review the subject histories below to see which results changed.`;
    }
    return `The overall average is ${avg.toFixed(1)}%. Check individual subjects for more detail.`;
  }

  getGradeBadge(grade: string): string {
    if (grade?.startsWith('A')) return 'badge-success';
    if (grade?.startsWith('B')) return 'badge-info';
    if (grade?.startsWith('C')) return 'badge-warning';
    return 'badge-danger';
  }

}
