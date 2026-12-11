import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { Parent } from '../../core/models';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';

@Component({
  selector: 'app-parent-list',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslateModule, HasPermissionDirective],
  template: `
    <div class="page-header">
      <div><h1>{{ 'nav.parents' | translate }}</h1><p>Manage parent / guardian records</p></div>
      <button *appHasPermission="'parent:create'" class="btn btn-primary" (click)="openCreate()">Add Parent</button>
    </div>
    <div class="card">
      <div class="table-toolbar">
        <input type="text" class="form-input" style="max-width:320px" placeholder="Search parents..." [(ngModel)]="search" (input)="onSearch()" />
      </div>
      @if (loading()) {
        @for (i of [1,2,3,4]; track i) { <div class="skeleton" style="height:52px;margin-bottom:8px"></div> }
      } @else {
        <table class="data-table">
          <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Children</th><th>Actions</th></tr></thead>
          <tbody>
            @for (p of parents(); track p._id) {
              <tr>
                <td data-label="Name"><div class="user-cell"><div class="avatar-sm">{{ p.firstName?.charAt(0) }}{{ p.lastName?.charAt(0) }}</div><div><div class="user-name">{{ p.firstName }} {{ p.lastName }}</div></div></div></td>
                <td data-label="Email">{{ p.email }}</td>
                <td data-label="Phone">{{ p.phone || '—' }}</td>
                <td data-label="Children">{{ p.children?.length || 0 }}</td>
                <td data-label="Actions" class="actions">
                  <button *appHasPermission="'parent:update'" class="btn btn-ghost btn-sm" (click)="openEdit(p)">Edit</button>
                  <button *appHasPermission="'parent:delete'" class="btn btn-ghost btn-sm" style="color:var(--danger)" (click)="delete(p._id)">Delete</button>
                </td>
              </tr>
            } @empty { <tr><td colspan="5" class="empty-state">No parents found</td></tr> }
          </tbody>
        </table>
      }
    </div>
    @if (showForm()) {
      <div class="modal-backdrop" role="presentation" (click)="closeForm()">
        <section class="parent-dialog" role="dialog" aria-modal="true" aria-labelledby="parent-dialog-title" (click)="$event.stopPropagation()">
          <div class="dialog-header">
            <h2 id="parent-dialog-title">{{ editingId ? 'Edit Parent' : 'Add Parent' }}</h2>
            <button type="button" class="btn btn-ghost btn-sm" aria-label="Close" (click)="closeForm()">×</button>
          </div>
          <form #parentFormElement="ngForm" (ngSubmit)="saveParent()">
            <div class="form-grid">
              <label>First name
                <input class="form-input" name="firstName" [(ngModel)]="form.firstName" required minlength="2" maxlength="100" />
              </label>
              <label>Last name
                <input class="form-input" name="lastName" [(ngModel)]="form.lastName" required minlength="2" maxlength="100" />
              </label>
              <label>Relationship
                <select class="form-input" name="relationship" [(ngModel)]="form.relationship" required>
                  <option value="father">Father</option>
                  <option value="mother">Mother</option>
                  <option value="guardian">Guardian</option>
                </select>
              </label>
              <label>Email
                <input class="form-input" type="email" name="email" [(ngModel)]="form.email" required email />
              </label>
              <label>Phone
                <input class="form-input" type="tel" name="phone" [(ngModel)]="form.phone" required pattern="^[+]?[()]?[0-9]{1,4}[)]?[-\\s.]?[()]?[0-9]{1,4}[)]?[-\\s.]?[0-9]{1,9}$" #phoneField="ngModel" />
                @if (phoneField.invalid && phoneField.touched) { <small class="field-error">Enter a valid phone number.</small> }
              </label>
              <label>Alternate phone
                <input class="form-input" type="tel" name="alternatePhone" [(ngModel)]="form.alternatePhone" />
              </label>
              <label>Occupation
                <input class="form-input" name="occupation" [(ngModel)]="form.occupation" />
              </label>
              <label>Workplace
                <input class="form-input" name="workplace" [(ngModel)]="form.workplace" />
              </label>
              <label>Street address
                <input class="form-input" name="addressStreet" [(ngModel)]="form.addressStreet" />
              </label>
              <label>City
                <input class="form-input" name="addressCity" [(ngModel)]="form.addressCity" />
              </label>
              <label>State
                <input class="form-input" name="addressState" [(ngModel)]="form.addressState" />
              </label>
              <label>Country
                <input class="form-input" name="addressCountry" [(ngModel)]="form.addressCountry" />
              </label>
              <label>ZIP code
                <input class="form-input" name="addressZipCode" [(ngModel)]="form.addressZipCode" />
              </label>
              <label class="checkbox-field">
                <input type="checkbox" name="isActive" [(ngModel)]="form.isActive" />
                Active
              </label>
              <label class="checkbox-field">
                <input type="checkbox" name="isPrimary" [(ngModel)]="form.isPrimary" />
                Primary contact
              </label>
            </div>
            <div class="dialog-actions">
              <button type="button" class="btn btn-secondary" (click)="closeForm()">Cancel</button>
              <button type="submit" class="btn btn-primary" [disabled]="saving() || !parentFormElement.form.valid">
                {{ saving() ? 'Saving…' : 'Save Parent' }}
              </button>
            </div>
          </form>
        </section>
      </div>
    }
  `,
  styles: [`
    .table-toolbar { margin-bottom: var(--space-4); }
    .user-cell { display: flex; align-items: center; gap: var(--space-3); }
    .avatar-sm { width: 36px; height: 36px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: #10b981; color: white; font-size: var(--text-xs); font-weight: 600; }
    .user-name { font-weight: 500; }
    .actions { white-space: nowrap; }
    .empty-state { text-align: center; padding: var(--space-8) !important; color: var(--text-tertiary); }
    .modal-backdrop { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: var(--space-4); background: rgba(15, 23, 42, .48); }
    .parent-dialog { width: min(100%, 620px); max-height: min(90vh, 760px); overflow: auto; padding: var(--space-6); border: 1px solid var(--border-color); border-radius: var(--radius-lg); background: var(--bg-primary); box-shadow: var(--shadow-lg); }
    .dialog-header, .dialog-actions { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); }
    .dialog-header { margin-bottom: var(--space-5); }
    .dialog-header h2 { margin: 0; font-size: var(--text-lg); }
    .form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-4); }
    .form-grid label { display: grid; gap: var(--space-2); color: var(--text-secondary); font-size: var(--text-sm); }
    .form-grid .checkbox-field { display: flex; align-items: center; gap: var(--space-2); }
    .dialog-actions { justify-content: flex-end; margin-top: var(--space-6); }
    @media (max-width: 600px) {
      .form-grid { grid-template-columns: 1fr; }
      .parent-dialog { padding: var(--space-4); }
    }
  `]
})
export class ParentListComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  loading = signal(true);
  parents = signal<Parent[]>([]);
  showForm = signal(false);
  saving = signal(false);
  editingId: string | null = null;
  form = this.emptyForm();
  search = '';
  private searchTimeout: any;

  ngOnInit(): void { this.load(); }
  onSearch(): void { clearTimeout(this.searchTimeout); this.searchTimeout = setTimeout(() => this.load(), 400); }
  load(): void {
    this.loading.set(true);
    const params: any = {};
    if (this.search) params.search = this.search;
    this.api.get<any>('/parents', params).subscribe({
      next: (res) => {
        const data = res.data?.data || res.data?.items || res.data || [];
        this.parents.set(Array.isArray(data) ? data : []);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  openCreate(): void {
    this.editingId = null;
    this.form = this.emptyForm();
    this.showForm.set(true);
  }

  openEdit(parent: Parent): void {
    this.editingId = parent._id;
    this.form = {
      firstName: parent.firstName || '',
      lastName: parent.lastName || '',
      relationship: parent.relationship || 'guardian',
      email: parent.email || '',
      phone: parent.phone || '',
      alternatePhone: parent.alternatePhone || '',
      occupation: parent.occupation || '',
      workplace: parent.workplace || '',
      addressStreet: parent.address?.street || '',
      addressCity: parent.address?.city || '',
      addressState: parent.address?.state || '',
      addressCountry: parent.address?.country || '',
      addressZipCode: parent.address?.zipCode || '',
      isActive: parent.isActive ?? true,
      isPrimary: parent.isPrimary ?? false,
    };
    this.showForm.set(true);
  }

  closeForm(): void {
    if (this.saving()) return;
    this.showForm.set(false);
  }

  saveParent(): void {
    if (this.saving()) return;
    const body = {
      firstName: this.form.firstName.trim(),
      lastName: this.form.lastName.trim(),
      relationship: this.form.relationship,
      email: this.form.email.trim(),
      phone: this.form.phone.trim(),
      alternatePhone: this.form.alternatePhone.trim() || undefined,
      occupation: this.form.occupation.trim() || undefined,
      workplace: this.form.workplace.trim() || undefined,
      address: this.form.addressStreet.trim() || this.form.addressCity.trim() || this.form.addressState.trim() || this.form.addressCountry.trim() || this.form.addressZipCode.trim()
        ? {
            street: this.form.addressStreet.trim() || undefined,
            city: this.form.addressCity.trim() || undefined,
            state: this.form.addressState.trim() || undefined,
            country: this.form.addressCountry.trim() || undefined,
            zipCode: this.form.addressZipCode.trim() || undefined,
          }
        : undefined,
      isActive: this.form.isActive,
      isPrimary: this.form.isPrimary,
    };
    if (body.firstName.length < 2 || body.lastName.length < 2 || !body.relationship || !body.email || !body.phone) {
      this.toast.error('Complete the required parent details before saving.');
      return;
    }

    this.saving.set(true);
    const request = this.editingId
      ? this.api.patch(`/parents/${this.editingId}`, body)
      : this.api.post('/parents', body);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.showForm.set(false);
        this.toast.success(this.editingId ? 'Parent updated' : 'Parent created');
        this.load();
      },
      error: (err) => {
        this.saving.set(false);
        const message = err?.error?.message;
        this.toast.error(Array.isArray(message) ? message.join(', ') : message || 'Failed to save parent');
      },
    });
  }

  delete(id: string): void {
    if (!confirm('Delete this parent?')) return;
    this.api.delete(`/parents/${id}`).subscribe({
      next: () => { this.toast.success('Deleted'); this.load(); },
      error: (err) => this.toast.error(err?.error?.message || 'Failed to delete parent'),
    });
  }

  private emptyForm() {
    return {
      firstName: '',
      lastName: '',
      relationship: 'guardian',
      email: '',
      phone: '',
      alternatePhone: '',
      occupation: '',
      workplace: '',
      addressStreet: '',
      addressCity: '',
      addressState: '',
      addressCountry: '',
      addressZipCode: '',
      isActive: true,
      isPrimary: false,
    };
  }
}
