import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon.component';
import { PA_STYLES, errMsg } from './platform-ui';

type Tab = 'tutors' | 'courses' | 'reviews';

/** Look after the marketplace: approve tutors, hide bad courses or reviews. */
@Component({
  selector: 'app-platform-tuition',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IconComponent],
  template: `
    <div class="pg-head">
      <div><h1>Tuition marketplace</h1><p>Check tutors, keep courses and reviews honest.</p></div>
      <a class="btn btn-secondary" routerLink="/learn" target="_blank"><app-icon name="external-link" [size]="15" /> Open marketplace</a>
    </div>
    @if (st(); as S) {
      <div class="kpis">
        <button class="kpi" [class.hot]="S.tutors?.pending" (click)="tab.set('tutors'); tutorStatus.set('pending'); load()"><small>Tutors to check</small><strong>{{ S.tutors?.pending || 0 }}</strong></button>
        <div class="kpi"><small>Live tutors</small><strong>{{ S.tutors?.approved || 0 }}</strong><em>{{ S.tutors?.suspended || 0 }} suspended</em></div>
        <div class="kpi"><small>Courses</small><strong>{{ S.courses?.published || 0 }}</strong><em>{{ S.courses?.hidden || 0 }} hidden by you</em></div>
        <div class="kpi"><small>Learners</small><strong>{{ S.learners || 0 }}</strong><em>{{ S.enrollments?.active || 0 }} active enrolments</em></div>
        <div class="kpi"><small>Reviews</small><strong>{{ S.reviews?.total || 0 }}</strong><em>{{ S.reviews?.hidden || 0 }} hidden</em></div>
      </div>
    }
    <div class="card panel">
      <div class="panel-h">
        <div class="seg">
          <button [class.on]="tab() === 'tutors'" (click)="tab.set('tutors'); load()"><app-icon name="teacher" [size]="14" /> Tutors</button>
          <button [class.on]="tab() === 'courses'" (click)="tab.set('courses'); load()"><app-icon name="book-open" [size]="14" /> Courses</button>
          <button [class.on]="tab() === 'reviews'" (click)="tab.set('reviews'); load()"><app-icon name="star" [size]="14" /> Reviews</button>
        </div>
        <div class="bar">
          @if (tab() === 'tutors') {
            <select class="form-select f" [ngModel]="tutorStatus()" (ngModelChange)="tutorStatus.set($event); load()" aria-label="Status"><option value="">All</option><option value="pending">To check</option><option value="approved">Live</option><option value="suspended">Suspended</option><option value="rejected">Rejected</option></select>
          }
          @if (tab() === 'reviews') {
            <select class="form-select f" [ngModel]="reviewFilter()" (ngModelChange)="reviewFilter.set($event); load()" aria-label="Filter"><option value="">All reviews</option><option value="low">2★ or less</option><option value="hidden">Hidden</option></select>
          }
          @if (tab() !== 'reviews') { <div class="search"><app-icon name="search" [size]="15" /><input [(ngModel)]="q" (keyup.enter)="load()" placeholder="Search" aria-label="Search" /></div> }
        </div>
      </div>
      <div class="tbl-wrap">
        <table class="tbl">
          @switch (tab()) {
            @case ('tutors') {
              <thead><tr><th>Tutor</th><th>Teaches</th><th>Experience</th><th>Rating</th><th>Status</th><th></th></tr></thead>
              <tbody>
                @for (t of rows(); track t._id) {
                  <tr>
                    <td><strong>{{ t.name }}</strong><small>{{ t.email }}{{ t.phone ? ' · ' + t.phone : '' }} · joined {{ t.createdAt | date:'d MMM y' }}</small>@if (t.headline) { <small>{{ t.headline }}</small> }</td>
                    <td>{{ (t.subjects || []).join(', ') }}<small>{{ (t.levels || []).join(', ') }}</small></td>
                    <td>{{ t.experienceYears || 0 }} yrs<small>{{ t.city }}</small></td>
                    <td>{{ t.ratingCount ? '★ ' + t.ratingAvg + ' (' + t.ratingCount + ')' : '—' }}<small>{{ t.studentsCount || 0 }} students</small></td>
                    <td><span class="tag" [class]="'tag ' + t.status">{{ word(t.status) }}</span>@if (t.rejectionReason) { <small>{{ t.rejectionReason }}</small> }</td>
                    <td class="n">
                      @if (t.status === 'pending' || t.status === 'rejected') { <button class="btn btn-primary btn-sm" (click)="tutor(t, 'approve')"><app-icon name="check" [size]="14" /> Approve</button> }
                      @if (t.status === 'pending') { <button class="btn btn-ghost btn-sm danger" (click)="tutor(t, 'reject')">Reject</button> }
                      @if (t.status === 'approved') { <button class="btn btn-ghost btn-sm danger" (click)="tutor(t, 'suspend')">Suspend</button> }
                      @if (t.status === 'suspended') { <button class="btn btn-secondary btn-sm" (click)="tutor(t, 'reinstate')">Reinstate</button> }
                    </td>
                  </tr>
                } @empty { <tr><td colspan="6"><div class="empty"><app-icon name="teacher" [size]="26" /><strong>No tutors here</strong></div></td></tr> }
              </tbody>
            }
            @case ('courses') {
              <thead><tr><th>Course</th><th>Tutor</th><th class="n">Students</th><th>Rating</th><th>Status</th><th></th></tr></thead>
              <tbody>
                @for (c of rows(); track c._id) {
                  <tr>
                    <td><a [routerLink]="['/learn/course', c._id]" target="_blank"><strong>{{ c.title }}</strong></a><small>{{ c.subject }}{{ c.level ? ' · ' + c.level : '' }} · {{ c.price ? c.currency + ' ' + c.price + '/' + c.priceUnit : 'Free' }}</small></td>
                    <td>{{ c.tutor?.name }}<small>{{ c.tutor?.email }}</small></td>
                    <td class="n">{{ c.enrolledCount }}</td>
                    <td>{{ c.ratingCount ? '★ ' + c.ratingAvg + ' (' + c.ratingCount + ')' : '—' }}</td>
                    <td>@if (c.hiddenByAdmin) { <span class="tag suspended">Hidden</span><small>{{ c.hiddenReason }}</small> } @else { <span class="tag" [class.active]="c.status === 'published'">{{ c.status === 'published' ? 'Live' : 'Draft' }}</span> }</td>
                    <td class="n">@if (c.hiddenByAdmin) { <button class="btn btn-secondary btn-sm" (click)="course(c, false)">Show again</button> } @else { <button class="btn btn-ghost btn-sm danger" (click)="course(c, true)">Hide</button> }</td>
                  </tr>
                } @empty { <tr><td colspan="6"><div class="empty"><app-icon name="book-open" [size]="26" /><strong>No courses</strong></div></td></tr> }
              </tbody>
            }
            @case ('reviews') {
              <thead><tr><th>Review</th><th>Course</th><th>By</th><th>Status</th><th></th></tr></thead>
              <tbody>
                @for (r of rows(); track r._id) {
                  <tr>
                    <td><strong>{{ '★'.repeat(r.rating) }}<span class="dim">{{ '★'.repeat(5 - r.rating) }}</span></strong><small>{{ r.comment || '(no text)' }}</small></td>
                    <td>{{ r.course?.title }}<small>{{ r.tutor?.name }}</small></td>
                    <td>{{ r.learnerName }}<small>{{ r.createdAt | date:'d MMM y' }}</small></td>
                    <td>@if (r.hidden) { <span class="tag suspended">Hidden</span><small>{{ r.hiddenReason }}</small> } @else { <span class="tag active">Shown</span> }</td>
                    <td class="n">@if (r.hidden) { <button class="btn btn-secondary btn-sm" (click)="review(r, false)">Show again</button> } @else { <button class="btn btn-ghost btn-sm danger" (click)="review(r, true)">Hide</button> }</td>
                  </tr>
                } @empty { <tr><td colspan="5"><div class="empty"><app-icon name="star" [size]="26" /><strong>No reviews</strong></div></td></tr> }
              </tbody>
            }
          }
        </table>
      </div>
      @if (pages() > 1) { <div class="pager"><button class="btn btn-secondary btn-sm" [disabled]="page() === 1" (click)="load(page() - 1)">Previous</button><span>{{ page() }} / {{ pages() }}</span><button class="btn btn-secondary btn-sm" [disabled]="page() === pages()" (click)="load(page() + 1)">Next</button></div> }
    </div>
  `,
  styles: [PA_STYLES, `.f { width: auto; height: 38px; font-size: 13px; } button.kpi { text-align: left; cursor: pointer; font: inherit; } .dim { color: var(--border-color); } td a { color: inherit; text-decoration: none; } td a:hover strong { color: var(--brand); }`],
})
export class PlatformTuitionComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  readonly tab = signal<Tab>('tutors');
  readonly tutorStatus = signal('');
  readonly reviewFilter = signal('');
  readonly rows = signal<any[]>([]);
  readonly st = signal<any>(null);
  readonly page = signal(1);
  readonly pages = signal(1);
  q = '';

  ngOnInit(): void {
    this.api.get<any>('/tuition/admin/stats').subscribe((r: any) => { const s = r?.data ?? r; this.st.set(s); if (s.tutors?.pending) this.tutorStatus.set('pending'); this.load(); });
  }

  load(page = 1): void {
    const q: any = { page };
    let url = '/tuition/admin/tutors';
    if (this.tab() === 'tutors') { if (this.tutorStatus()) q.status = this.tutorStatus(); if (this.q.trim()) q.q = this.q.trim(); }
    if (this.tab() === 'courses') { url = '/tuition/admin/courses'; if (this.q.trim()) q.q = this.q.trim(); }
    if (this.tab() === 'reviews') { url = '/tuition/admin/reviews'; if (this.reviewFilter() === 'hidden') q.hidden = 'true'; if (this.reviewFilter() === 'low') q.maxRating = 2; }
    this.api.get<any>(url, q).subscribe((r: any) => { const d = r?.data ?? r; this.rows.set(d.data); this.page.set(page); this.pages.set(d.totalPages || 1); });
  }

  private stats(): void { this.api.get<any>('/tuition/admin/stats').subscribe((r: any) => this.st.set(r?.data ?? r)); }

  tutor(t: any, action: string): void {
    let reason: string | null = '';
    if (action === 'reject' || action === 'suspend') { reason = prompt(action === 'reject' ? `Why is ${t.name} not approved? (they will see this)` : `Suspend ${t.name}? Their courses disappear and they can't sign in.\nReason:`, ''); if (reason === null) return; }
    this.api.post<any>(`/tuition/admin/tutors/${t._id}/${action}`, { reason }).subscribe({
      next: () => { this.toast.success({ approve: 'Tutor approved', reject: 'Tutor rejected', suspend: 'Tutor suspended', reinstate: 'Tutor reinstated' }[action] || 'Done'); this.load(this.page()); this.stats(); },
      error: e => this.toast.error('Could not update', errMsg(e)),
    });
  }

  course(c: any, hide: boolean): void {
    let reason: string | null = '';
    if (hide) { reason = prompt(`Hide “${c.title}” from the marketplace?\nReason (for your records):`, ''); if (reason === null) return; }
    this.api.post<any>(`/tuition/admin/courses/${c._id}/${hide ? 'hide' : 'unhide'}`, { reason }).subscribe({ next: () => { this.toast.success(hide ? 'Course hidden' : 'Course shown again'); this.load(this.page()); this.stats(); }, error: e => this.toast.error('Could not update', errMsg(e)) });
  }

  review(r: any, hide: boolean): void {
    let reason: string | null = '';
    if (hide) { reason = prompt('Hide this review? It stops counting in the rating.\nReason:', ''); if (reason === null) return; }
    this.api.post<any>(`/tuition/admin/reviews/${r._id}/${hide ? 'hide' : 'unhide'}`, { reason }).subscribe({ next: () => { this.toast.success(hide ? 'Review hidden' : 'Review shown again'); this.load(this.page()); this.stats(); }, error: e => this.toast.error('Could not update', errMsg(e)) });
  }

  word(s: string): string { return ({ pending: 'To check', approved: 'Live', rejected: 'Rejected', suspended: 'Suspended' } as any)[s] || s; }
}
