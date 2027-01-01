import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { Teacher } from '../../core/models';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';

import { IconComponent } from '../../shared/components/icon.component';
@Component({
  selector: 'app-class-form',
  standalone: true,
  imports: [IconComponent, CommonModule, FormsModule, RouterLink, HasPermissionDirective],
  template: `
    <div class="page-header">
      <div><h1>{{ isEdit() ? 'Edit Class' : 'Create Class' }}</h1></div>
      <a routerLink="/classes" class="btn btn-secondary"><app-icon name="chevron-left" [size]="16" /> Back</a>
    </div>
    <form (ngSubmit)="onSubmit()" class="form-card card" style="max-width:700px">
      <div class="grid grid-2">
        <div class="form-group"><label>Class Name *</label><input type="text" class="form-input" [(ngModel)]="cls.name" name="name" placeholder="e.g. Grade 10" required /></div>
        <div class="form-group"><label>Section *</label><input type="text" class="form-input" [(ngModel)]="cls.section" name="section" placeholder="e.g. A" required /></div>
      </div>
      <div class="grid grid-2">
        <div class="form-group">
          <label>Class Teacher</label>
          <select data-no-autopick class="form-select" [(ngModel)]="cls.classTeacher" name="teacher">
            <option value="">No class teacher yet</option>
            @for (t of teachers(); track t._id) { <option [value]="t._id">{{ t.firstName }} {{ t.lastName }}</option> }
          </select>
        </div>
        <div class="form-group"><label>Room Number</label><input type="text" class="form-input" [(ngModel)]="cls.roomNumber" name="room" /></div>
      </div>
      <div class="form-group"><label>Capacity</label><input type="number" class="form-input" [class.invalid]="capErr()" [(ngModel)]="cls.capacity" name="capacity" min="1" max="200" placeholder="e.g. 40" />
        @if (capErr()) { <small class="field-error" role="alert">{{ capErr() }}</small> } @else { <small class="hint">How many students fit in one section. Leave empty if there is no limit.</small> }</div>
      <div class="form-actions">
        @if (isEdit()) { <button *appHasPermission="'class:delete'" type="button" class="btn btn-ghost text-danger fa-left" (click)="removeClass()" [disabled]="saving()"><app-icon name="trash" [size]="15" /> Delete class</button> }
        <a routerLink="/classes" class="btn btn-secondary">Cancel</a>
        <button *appHasPermission="isEdit() ? 'class:update' : 'class:create'" type="submit" class="btn btn-primary" [disabled]="saving()">{{ isEdit() ? 'Update' : 'Create' }}</button>
      </div>
    </form>
  `,
  styles: [`.hint { display: block; margin-top: 4px; color: var(--text-muted); font-size: 12.5px; } .form-actions { display: flex; justify-content: flex-end; gap: var(--space-3); margin-top: var(--space-6); padding-top: var(--space-4); border-top: 1px solid var(--border); }`]
})
export class ClassFormComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private confirmBox = inject(ConfirmService);
  isEdit = signal(false);
  capErr(): string {
    const v = this.cls?.capacity; if (v === null || v === undefined || v === '') return '';
    const n = Number(v); return !Number.isInteger(n) || n < 1 ? 'Capacity must be a whole number, 1 or more.' : n > 200 ? 'Capacity can be at most 200.' : '';
  }
  /** Only a class with no students and no history can go; otherwise the server explains why it is kept. */
  async removeClass(): Promise<void> {
    if (!(await this.confirmBox.ask({ title: `Delete ${this.cls.name || 'this class'}?`, message: 'Only a class with no students, attendance, exams or marks can be deleted.', confirm: 'Delete', danger: true }))) return;
    this.saving.set(true);
    this.api.delete(`/classes/${this.classId}`).subscribe({
      next: () => { this.toast.success('Class deleted'); this.router.navigate(['/classes']); },
      error: (e: any) => { this.saving.set(false); this.toast.error('Could not delete', e?.error?.message || 'Please try again.'); },
    });
  }
  saving = signal(false);
  teachers = signal<Teacher[]>([]);
  cls: any = {};
  private classId = '';

  ngOnInit(): void {
    this.api.get<any>('/teachers').subscribe({
      next: (res) => {
        const data = res.data?.data || res.data?.items || res.data || [];
        this.teachers.set(Array.isArray(data) ? data : []);
      }
    });
    const id = this.route.snapshot.params['id'];
    if (id) {
      this.isEdit.set(true);
      this.classId = id;
      this.api.get(`/classes/${id}`).subscribe({
        next: (c: any) => {
          const d = c.data || c;
          this.cls = {
            name: d.name || '',
            grade: d.grade,
            description: d.description || '',
            section: d.sections?.[0]?.name || '',
            classTeacher: d.sections?.[0]?.classTeacher?._id || d.sections?.[0]?.classTeacher || '',
            roomNumber: d.roomNumber || '',
            capacity: d.capacity || d.sections?.[0]?.capacity || '',
            isActive: d.isActive !== false,
          };
        }
      });
    }
  }
  onSubmit(): void {
    if (this.capErr()) { this.toast.error('Check the capacity', this.capErr()); return; }
    this.saving.set(true);
    // Build clean payload with only DTO-valid fields
    const payload: any = { name: this.cls.name };
    if (this.cls.grade !== undefined && this.cls.grade !== '') payload.grade = this.cls.grade;
    if (this.cls.description) payload.description = this.cls.description;
    if (this.cls.section) payload.section = this.cls.section;
    if (this.cls.classTeacher) payload.classTeacher = this.cls.classTeacher;
    if (this.cls.roomNumber) payload.roomNumber = this.cls.roomNumber;
    if (this.cls.capacity) payload.capacity = +this.cls.capacity;
    if (this.cls.isActive !== undefined) payload.isActive = this.cls.isActive;

    const obs = this.isEdit() ? this.api.patch(`/classes/${this.classId}`, payload) : this.api.post('/classes', payload);
    obs.subscribe({
      next: () => { this.toast.success(this.isEdit() ? 'Updated' : 'Created'); this.router.navigate(['/classes']); },
      error: (err) => { this.saving.set(false); this.toast.error(err?.error?.message?.join?.(', ') || err?.error?.message || 'Failed to save'); }
    });
  }
}
