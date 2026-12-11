import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { SUPPORTED_CURRENCIES } from '../../core/services/currency.service';

import { IconComponent } from '../../shared/components/icon.component';
@Component({
  selector: 'app-school-form',
  standalone: true,
  imports: [IconComponent, CommonModule, FormsModule, RouterLink],
  template: `
    <div class="page-header">
      <div><h1>{{ isEdit() ? 'Edit School' : 'Add School' }}</h1></div>
      <a routerLink="/schools" class="btn btn-secondary"><app-icon name="chevron-left" [size]="16" /> Back</a>
    </div>
    <form (ngSubmit)="onSubmit()" class="form-card card" style="max-width:800px">
      <div class="grid grid-2">
        <div class="form-group"><label>School Name *</label><input type="text" class="form-input" [(ngModel)]="school.name" name="name" required /></div>
        <div class="form-group"><label>Email *</label><input type="email" class="form-input" [(ngModel)]="school.email" name="email" required /></div>
      </div>
      <div class="grid grid-2">
        <div class="form-group"><label>Phone</label><input type="tel" class="form-input" [(ngModel)]="school.phone" name="phone" /></div>
        <div class="form-group"><label>Website</label><input type="url" class="form-input" [(ngModel)]="school.website" name="website" /></div>
      </div>
      <div class="form-group">
        <label>Currency *</label>
        <select class="form-select" [(ngModel)]="school.currency" name="currency" [disabled]="currencyLocked()">
          @for (c of currencies; track c.code) { <option [value]="c.code">{{ c.code }} · {{ c.name }} ({{ c.symbol }})</option> }
        </select>
        <small class="hint">
          @if (currencyLocked()) { This school already has fees, so its currency can no longer change. }
          @else { Used everywhere in this school: fees, receipts, reports and charts. It is locked once the school adds fees. }
        </small>
      </div>
      <div class="form-group"><label>Address</label><textarea class="form-textarea" [(ngModel)]="school.address" name="address" rows="2"></textarea></div>
      <div class="form-actions">
        <a routerLink="/schools" class="btn btn-secondary">Cancel</a>
        <button type="submit" class="btn btn-primary" [disabled]="saving()">{{ isEdit() ? 'Update' : 'Create' }}</button>
      </div>
    </form>
  `,
  styles: [`.hint { display: block; margin-top: 6px; font-size: 12px; color: var(--text-muted); } .form-actions { display: flex; justify-content: flex-end; gap: var(--space-3); margin-top: var(--space-6); padding-top: var(--space-4); border-top: 1px solid var(--border); }`]
})
export class SchoolFormComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  isEdit = signal(false);
  saving = signal(false);
  school: any = { currency: 'INR' };
  readonly currencies = SUPPORTED_CURRENCIES;
  readonly currencyLocked = signal(false);
  private originalCurrency = 'INR';
  private schoolId = '';

  ngOnInit(): void {
    const id = this.route.snapshot.params['id'];
    if (id) {
      this.isEdit.set(true);
      this.schoolId = id;
      this.api.get(`/schools/${id}`).subscribe({
        next: (res: any) => {
          const s = res.data || res;
          this.school = {
            name: s.name || '',
            email: s.email || '',
            phone: s.phone || '',
            website: s.website || '',
            address: s.address || '',
            currency: s.settings?.currency || 'INR',
          };
          this.originalCurrency = this.school.currency;
          this.currencyLocked.set(!!s.hasFees);
        }
      });
    }
  }
  onSubmit(): void {
    this.saving.set(true);
    const payload: any = {
      name: this.school.name,
      email: this.school.email,
    };
    if (this.school.phone) payload.phone = this.school.phone;
    if (this.school.website) payload.website = this.school.website;
    if (this.school.address) payload.address = this.school.address;
    if (!this.isEdit() || this.school.currency !== this.originalCurrency) {
      payload.settings = { currency: this.school.currency };
    }

    const obs = this.isEdit() ? this.api.patch(`/schools/${this.schoolId}`, payload) : this.api.post('/schools', payload);
    obs.subscribe({
      next: () => { this.toast.success(this.isEdit() ? 'Updated' : 'Created'); this.router.navigate(['/schools']); },
      error: (err) => {
        this.saving.set(false);
        const m = err?.error?.message;
        if (/after fees/i.test(String(m))) { this.currencyLocked.set(true); this.school.currency = this.originalCurrency; }
        this.toast.error(Array.isArray(m) ? m.join(', ') : m || 'Failed');
      }
    });
  }
}
