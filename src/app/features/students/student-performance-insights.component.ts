import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

interface PerformanceHistoryEntry {
  examId: string;
  examName: string;
  examType: string;
  examDate?: string | null;
  percentage: number;
  obtainedMarks: number | null;
  maxMarks: number | null;
  grade: string;
  isPassed: boolean;
  isPublished: boolean;
}

interface PerformanceSubjectStory {
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  examCount: number;
  averagePercentage: number;
  highestPercentage: number;
  lowestPercentage: number;
  passCount: number;
  passRate: number;
  latest: PerformanceHistoryEntry;
  previous: PerformanceHistoryEntry | null;
  recentChange: number | null;
  consecutiveBelowPass: number;
  trend: string;
  trendLabel: string;
  strengthLabel: string | null;
  needsAttention: boolean;
  evidence: string;
  summary: string;
  history: PerformanceHistoryEntry[];
}

export interface StudentPerformanceInsights {
  headline: string;
  overview: string;
  passThreshold: number;
  assessmentStatus: {
    state: 'published' | 'unpublished' | 'mixed' | 'no-results';
    totalResults: number;
    publishedResults: number;
    unpublishedResults: number;
    message: string;
  };
  strengths: PerformanceSubjectStory[];
  needsAttention: PerformanceSubjectStory[];
  recentChanges: Array<{
    subjectId: string;
    subjectName: string;
    previousExamName: string;
    examName: string;
    previousPercentage: number;
    percentage: number;
    difference: number;
    direction: string;
    summary: string;
  }>;
  subjectStories: PerformanceSubjectStory[];
  supportActions: Array<{
    subjectId: string;
    subjectName: string;
    action: string;
  }>;
  evidenceNote: string;
}

@Component({
  selector: 'app-student-performance-insights',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (insights; as report) {
      <section class="insights">
        <header class="intro">
          <div class="intro-copy">
            <span class="eyebrow">SUBJECT-BY-SUBJECT REVIEW</span>
            <h2>{{ report.headline }}</h2>
            <p>{{ report.overview }}</p>
          </div>
          <span class="status-pill" [class]="report.assessmentStatus.state">
            {{ report.assessmentStatus.state === 'published' ? 'Published results' :
               report.assessmentStatus.state === 'unpublished' ? 'Provisional results' :
               report.assessmentStatus.state === 'mixed' ? 'Mixed publication status' : 'No results yet' }}
          </span>
        </header>

        <div class="status-note" [class]="report.assessmentStatus.state">
          <span aria-hidden="true">ⓘ</span>
          <p>{{ report.assessmentStatus.message }}</p>
        </div>

        @if (report.strengths.length || report.needsAttention.length) {
          <div class="highlights">
            <section class="highlight-card strengths">
              <div class="section-heading">
                <span class="heading-icon" aria-hidden="true">✦</span>
                <div>
                  <h3>Strengths shown in results</h3>
                  <p>Evidence of subjects where the student has done well.</p>
                </div>
              </div>
              @if (report.strengths.length) {
                <ul>
                  @for (subject of report.strengths; track subject.subjectId) {
                    <li>
                      <strong>{{ subject.subjectName }}</strong>
                      <span>{{ subject.strengthLabel }}</span>
                      <small>Best recorded result: {{ subject.highestPercentage | number:'1.0-1' }}%</small>
                    </li>
                  }
                </ul>
              } @else {
                <p class="empty-note">More results are needed to identify a clear strength pattern.</p>
              }
            </section>

            <section class="highlight-card attention">
              <div class="section-heading">
                <span class="heading-icon" aria-hidden="true">↗</span>
                <div>
                  <h3>Subjects to check in on</h3>
                  <p>Use these results to start a supportive conversation.</p>
                </div>
              </div>
              @if (report.needsAttention.length) {
                <ul>
                  @for (subject of report.needsAttention; track subject.subjectId) {
                    <li>
                      <strong>{{ subject.subjectName }}</strong>
                      <span>{{ subject.latest.percentage | number:'1.0-1' }}% latest · {{ subject.trendLabel }}</span>
                      <small>
                        @if (!subject.latest.isPassed) { Below the recorded pass benchmark }
                        @else { Review the recent change }
                      </small>
                    </li>
                  }
                </ul>
              } @else {
                <p class="empty-note">No subject currently needs an additional check-in based on these results.</p>
              }
            </section>
          </div>
        }

        @if (report.recentChanges.length) {
          <section class="change-section">
            <div class="section-heading">
              <span class="eyebrow">LATEST SUBJECT CHANGES</span>
              <p>Compared with the previous recorded result in that same subject.</p>
            </div>
            <div class="change-list">
              @for (change of report.recentChanges; track change.subjectId) {
                <article class="change-card" [class]="change.direction">
                  <span class="change-marker" aria-hidden="true">
                    {{ change.direction === 'improved' ? '↑' : change.direction === 'declined' ? '↓' : '→' }}
                  </span>
                  <div>
                    <strong>{{ change.subjectName }}</strong>
                    <p>{{ change.summary }}</p>
                  </div>
                  <span class="change-value">
                    {{ change.difference > 0 ? '+' : '' }}{{ change.difference | number:'1.0-1' }} pts
                  </span>
                </article>
              }
            </div>
          </section>
        }

        @if (report.subjectStories.length) {
          <section class="history-section">
            <div class="section-heading">
              <span class="eyebrow">SUBJECT HISTORY</span>
              <p>Only recorded results are shown. A subject absent from an exam is not treated as zero.</p>
            </div>
            <div class="subject-list">
              @for (subject of report.subjectStories; track subject.subjectId) {
                <article class="subject-row" [class.attention-row]="subject.needsAttention">
                  <div class="subject-summary">
                    <div class="subject-name">
                      <h3>{{ subject.subjectName }}</h3>
                      <span class="trend-tag" [class]="subject.trend">{{ subject.trendLabel }}</span>
                    </div>
                    <p>{{ subject.summary }}</p>
                    <div class="subject-stats">
                      <span>Average <strong>{{ subject.averagePercentage | number:'1.0-1' }}%</strong></span>
                      <span>Pass rate <strong>{{ subject.passRate | number:'1.0-0' }}%</strong></span>
                      <span>{{ subject.examCount }} recorded {{ subject.examCount === 1 ? 'result' : 'results' }}</span>
                    </div>
                  </div>
                  <ol class="score-history">
                    @for (result of subject.history; track result.examId) {
                      <li>
                        <div class="result-label">
                          <span>{{ result.examName }}</span>
                          <strong>{{ result.percentage | number:'1.0-1' }}%</strong>
                        </div>
                        <div class="score-track" role="img"
                          [attr.aria-label]="result.examName + ': ' + result.percentage + ' percent'">
                          <span [style.width.%]="scoreWidth(result.percentage)"
                            [class.passed]="result.isPassed"></span>
                        </div>
                        <div class="result-meta">
                          <span>{{ result.isPassed ? 'Passed' : 'Below pass benchmark' }}</span>
                          @if (!result.isPublished) { <span class="draft-tag">Unpublished</span> }
                          @if (result.examDate) { <time>{{ result.examDate | date:'mediumDate' }}</time> }
                        </div>
                      </li>
                    }
                  </ol>
                </article>
              }
            </div>
          </section>
        }

        @if (report.supportActions.length) {
          <section class="support-section">
            <div class="section-heading">
              <span class="eyebrow">PRACTICAL NEXT STEPS</span>
              <p>Small, specific actions based on the subjects needing attention.</p>
            </div>
            <ul>
              @for (item of report.supportActions; track item.subjectId) {
                <li><strong>{{ item.subjectName }}:</strong> {{ item.action }}</li>
              }
            </ul>
          </section>
        }

        <p class="evidence-note">{{ report.evidenceNote }}</p>
      </section>
    }
  `,
  styles: [`
    :host { display: block; margin-top: var(--space-6, 24px); }
    .insights { overflow: hidden; border: 1px solid var(--border, #e2e8f0); border-radius: 20px; background: var(--surface, #fff); color: var(--text-primary, #172033); box-shadow: 0 12px 35px rgba(15, 23, 42, .06); }
    .intro { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; padding: 26px 28px 20px; background: radial-gradient(ellipse at 92% 0%, color-mix(in srgb, var(--brand) 13%, transparent), transparent 42%), linear-gradient(120deg, rgba(248,250,252,.9), rgba(255,255,255,.96)); }
    .intro-copy { max-width: 760px; }
    .eyebrow { color: var(--brand); font-size: 10px; font-weight: 800; letter-spacing: .14em; }
    h2 { margin: 8px 0; font-size: clamp(20px, 2.2vw, 27px); line-height: 1.2; letter-spacing: -.025em; }
    .intro p, .section-heading p { margin: 0; color: var(--text-secondary, #64748b); line-height: 1.55; }
    .status-pill { flex: 0 0 auto; border-radius: 999px; padding: 7px 11px; background: #e0e7ff; color: #4338ca; font-size: 11px; font-weight: 750; }
    .status-pill.unpublished, .status-pill.mixed { background: #fef3c7; color: #92400e; }
    .status-pill.no-results { background: #f1f5f9; color: #475569; }
    .status-note { display: flex; gap: 9px; align-items: flex-start; margin: 0 28px 20px; padding: 11px 13px; border: 1px solid #dbeafe; border-radius: 11px; background: #eff6ff; color: #1e40af; font-size: 12px; }
    .status-note p { margin: 0; line-height: 1.5; }
    .status-note.unpublished, .status-note.mixed { border-color: #fde68a; background: #fffbeb; color: #92400e; }
    .highlights { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; padding: 0 28px 22px; }
    .highlight-card { padding: 17px; border: 1px solid var(--border, #e2e8f0); border-radius: 14px; background: var(--surface, #fff); }
    .highlight-card.strengths { border-top: 3px solid #10b981; }
    .highlight-card.attention { border-top: 3px solid #f59e0b; }
    .section-heading { display: flex; align-items: center; gap: 11px; margin-bottom: 14px; }
    .section-heading h3 { margin: 0 0 3px; font-size: 15px; }
    .section-heading p { font-size: 12px; }
    .heading-icon { display: grid; width: 31px; height: 31px; flex: 0 0 auto; place-items: center; border-radius: 10px; background: #ecfdf5; color: #059669; font-size: 17px; font-weight: 800; }
    .attention .heading-icon { background: #fffbeb; color: #d97706; }
    ul { margin: 0; padding: 0; list-style: none; }
    .highlight-card li { display: grid; grid-template-columns: 1fr auto; gap: 4px 10px; padding: 10px 0; border-top: 1px solid var(--border, #e2e8f0); }
    .highlight-card li:first-child { border-top: 0; }
    .highlight-card li strong { font-size: 13px; }
    .highlight-card li span { color: var(--text-secondary, #64748b); font-size: 11px; text-align: right; }
    .highlight-card li small { grid-column: 1 / -1; color: var(--text-tertiary, #94a3b8); font-size: 11px; }
    .empty-note { margin: 10px 0 0; color: var(--text-secondary, #64748b); font-size: 12px; line-height: 1.5; }
    .change-section, .history-section, .support-section { padding: 20px 28px; border-top: 1px solid var(--border, #e2e8f0); }
    .change-section > .section-heading, .history-section > .section-heading, .support-section > .section-heading { display: block; margin-bottom: 13px; }
    .change-section > .section-heading p, .history-section > .section-heading p, .support-section > .section-heading p { margin-top: 4px; }
    .change-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 10px; }
    .change-card { display: flex; align-items: center; gap: 10px; min-width: 0; padding: 12px; border: 1px solid var(--border, #e2e8f0); border-radius: 12px; background: var(--surface, #fff); }
    .change-marker { display: grid; width: 29px; height: 29px; flex: 0 0 auto; place-items: center; border-radius: 50%; background: #f1f5f9; color: #475569; font-size: 16px; font-weight: 800; }
    .change-card.improved .change-marker { background: #dcfce7; color: #15803d; }
    .change-card.declined .change-marker { background: #fee2e2; color: #b91c1c; }
    .change-card > div { min-width: 0; flex: 1; }
    .change-card strong { font-size: 12px; }
    .change-card p { margin: 3px 0 0; color: var(--text-secondary, #64748b); font-size: 11px; line-height: 1.4; }
    .change-value { flex: 0 0 auto; color: #475569; font-size: 11px; font-weight: 800; }
    .change-card.improved .change-value { color: #15803d; }
    .change-card.declined .change-value { color: #b91c1c; }
    .subject-list { display: grid; gap: 12px; }
    .subject-row { display: grid; grid-template-columns: minmax(230px, .85fr) minmax(300px, 1.15fr); gap: 22px; padding: 16px; border: 1px solid var(--border, #e2e8f0); border-radius: 14px; }
    .subject-row.attention-row { border-left: 3px solid #f59e0b; }
    .subject-name { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .subject-name h3 { margin: 0; font-size: 15px; }
    .trend-tag { padding: 4px 7px; border-radius: 999px; background: #f1f5f9; color: #475569; font-size: 10px; font-weight: 700; }
    .trend-tag.improving, .trend-tag.recovering { background: #dcfce7; color: #166534; }
    .trend-tag.declining, .trend-tag.sustained-decline { background: #fee2e2; color: #991b1b; }
    .subject-summary > p { margin: 9px 0; color: var(--text-secondary, #64748b); font-size: 12px; line-height: 1.55; }
    .subject-stats { display: flex; flex-wrap: wrap; gap: 8px 14px; color: var(--text-tertiary, #64748b); font-size: 10px; }
    .subject-stats strong { color: var(--text-primary, #172033); }
    .score-history { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 12px; align-content: center; margin: 0; padding: 0; list-style: none; }
    .result-label, .result-meta { display: flex; justify-content: space-between; gap: 5px; }
    .result-label { margin-bottom: 6px; font-size: 10px; }
    .result-label span { overflow: hidden; color: var(--text-secondary, #64748b); text-overflow: ellipsis; white-space: nowrap; }
    .result-label strong { flex: 0 0 auto; }
    .score-track { height: 7px; overflow: hidden; border-radius: 99px; background: #e2e8f0; }
    .score-track > span { display: block; height: 100%; min-width: 2px; border-radius: inherit; background: #f59e0b; }
    .score-track > span.passed { background: #10b981; }
    .result-meta { margin-top: 5px; color: var(--text-tertiary, #94a3b8); font-size: 9px; }
    .draft-tag { color: #b45309; font-weight: 700; }
    .support-section li { padding: 10px 0; border-top: 1px solid var(--border, #e2e8f0); color: var(--text-secondary, #475569); font-size: 12px; line-height: 1.5; }
    .support-section li:first-child { border-top: 0; }
    .support-section li strong { color: var(--text-primary, #172033); }
    .evidence-note { margin: 0; padding: 15px 28px 19px; border-top: 1px solid var(--border, #e2e8f0); background: rgba(248,250,252,.7); color: var(--text-tertiary, #64748b); font-size: 10px; line-height: 1.55; }
    @media (max-width: 760px) {
      .intro { display: block; padding: 21px 18px 16px; }
      .status-pill { display: inline-block; margin-top: 12px; }
      .status-note { margin: 0 18px 16px; }
      .highlights { grid-template-columns: 1fr; padding: 0 18px 18px; }
      .change-section, .history-section, .support-section { padding: 17px 18px; }
      .subject-row { grid-template-columns: 1fr; gap: 15px; }
      .evidence-note { padding: 14px 18px 17px; }
    }
  `],
})
export class StudentPerformanceInsightsComponent {
  @Input() insights: StudentPerformanceInsights | null | undefined;

  scoreWidth(score: number): number {
    return Math.max(0, Math.min(100, score));
  }
}
