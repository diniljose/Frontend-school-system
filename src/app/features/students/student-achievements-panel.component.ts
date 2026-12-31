import { Component, Input, OnChanges, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { AchievementListComponent, ACH_CATEGORIES, ACH_LEVELS } from '../my/achievement-list.component';

import { ConfirmService } from '../../core/services/confirm.service';
/** Staff view of a student's achievements: the automatic ones plus what teachers add. */
@Component({
  selector: 'app-student-achievements-panel',
  standalone: true,
  imports: [FormsModule, AchievementListComponent],
  template: `
    <div class="head">
      <div>
        <h3 class="panel-title">Achievements</h3>
        <p class="muted">Events, top-3 places, big improvements and full-attendance months are added by themselves. Add prizes and certificates here.</p>
      </div>
      @if (canAdd && !adding()) { <button type="button" class="btn btn-primary btn-sm" (click)="startAdd()">Add achievement</button> }
    </div>

    @if (adding()) {
      <form class="card form" (ngSubmit)="save()" #f="ngForm">
        <label class="full">What did they achieve? <input class="form-input" name="title" [(ngModel)]="m.title" required maxlength="120" placeholder="e.g. Won the inter-school quiz" /></label>
        <label>Type
          <select class="form-input" name="category" [(ngModel)]="m.category">@for (c of cats; track c.value) { <option [value]="c.value">{{ c.label }}</option> }</select>
        </label>
        <label>Level
          <select class="form-input" name="level" [(ngModel)]="m.level">@for (l of levels; track l.value) { <option [value]="l.value">{{ l.label }}</option> }</select>
        </label>
        <label>Place or award <input class="form-input" name="position" [(ngModel)]="m.position" maxlength="40" placeholder="e.g. 1st, Gold, Best speaker" /></label>
        <label>Date <input class="form-input" type="date" name="date" [(ngModel)]="m.date" [max]="today" required /></label>
        <label class="full">A few words (optional) <textarea class="form-input" name="description" [(ngModel)]="m.description" maxlength="600" rows="2"></textarea></label>
        <label class="full">Certificate link (optional) <input class="form-input" type="url" name="certificateUrl" [(ngModel)]="m.certificateUrl" placeholder="https://…" /></label>
        <p class="muted full small">The student and family will see this in their app.</p>
        <div class="acts full">
          <button type="button" class="btn btn-ghost btn-sm" (click)="adding.set(false)">Cancel</button>
          <button type="submit" class="btn btn-primary btn-sm" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save achievement' }}</button>
        </div>
      </form>
    }

    @if (loading()) { <p class="muted">Loading…</p> }
    @else { <app-achievement-list [items]="items()" [canDelete]="canDelete" (remove)="remove($event)" emptyText="Nothing yet. Add a prize or certificate, or it will fill in from events and results." /> }
  `,
  styles: [`
    .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 14px; }
    .head p { margin: 4px 0 0; font-size: 13.5px; max-width: 62ch; }
    .muted { color: var(--text-secondary); } .small { font-size: 12.5px; margin: 0; }
    .card { background: var(--bg-surface); border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 16px; }
    .form { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 16px; }
    .form label { display: flex; flex-direction: column; gap: 5px; font-size: 13px; font-weight: 600; color: var(--text-secondary); }
    .form .full { grid-column: 1 / -1; } .acts { display: flex; justify-content: flex-end; gap: 8px; }
    @media (max-width: 600px) { .form { grid-template-columns: 1fr; } }
  `],
})
export class StudentAchievementsPanelComponent implements OnChanges {
  private readonly confirmBox = inject(ConfirmService);
  @Input({ required: true }) studentId = '';
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private auth = inject(AuthService);
  cats = ACH_CATEGORIES; levels = ACH_LEVELS;
  items = signal<any[]>([]);
  loading = signal(true);
  adding = signal(false);
  saving = signal(false);
  today = new Date().toISOString().slice(0, 10);
  canAdd = this.auth.hasPermission('achievement:create');
  canDelete = this.auth.hasPermission('achievement:delete');
  m: any = {};

  ngOnChanges(): void { if (this.studentId) this.load(); }
  load() {
    this.loading.set(true);
    this.api.get<any>(`/achievements/student/${this.studentId}`).subscribe({
      next: (r) => { const d = r?.data ?? r; this.items.set(d?.items || []); this.loading.set(false); },
      error: () => { this.items.set([]); this.loading.set(false); },
    });
  }
  startAdd() { this.m = { title: '', category: 'competition', level: 'school', position: '', date: this.today, description: '', certificateUrl: '' }; this.adding.set(true); }
  save() {
    const title = (this.m.title || '').trim();
    if (!title) { this.toast.error('Add what they achieved'); return; }
    if (!this.m.date || this.m.date > this.today) { this.toast.error('Pick a date that is today or earlier'); return; }
    const url = (this.m.certificateUrl || '').trim();
    if (url && !/^https?:\/\/\S+$/i.test(url)) { this.toast.error('The certificate link must start with http:// or https://'); return; }
    this.saving.set(true);
    const body: any = { student: this.studentId, title, category: this.m.category, level: this.m.level, date: this.m.date };
    for (const k of ['position', 'description']) if ((this.m[k] || '').trim()) body[k] = this.m[k].trim();
    if (url) body.certificateUrl = url;
    this.api.post<any>('/achievements', body).subscribe({
      next: () => { this.saving.set(false); this.adding.set(false); this.toast.success('Achievement added'); this.load(); },
      error: (e) => { this.saving.set(false); if (!e?.shownByApp) this.toast.error(e?.error?.message || 'Could not add the achievement'); },
    });
  }
  async remove(a: any) {
    if (!(await this.confirmBox.ask({ title: `Remove "${a.title}"?`, danger: true, confirm: 'Remove' }))) return;
    this.api.delete<any>(`/achievements/${a._id}`).subscribe({
      next: () => { this.toast.success('Achievement removed'); this.load(); },
      error: (e) => { if (!e?.shownByApp) this.toast.error('Could not remove it'); },
    });
  }
}
