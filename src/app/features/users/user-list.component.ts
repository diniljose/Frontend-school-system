import { Component, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { IconComponent } from '../../shared/components/icon.component';
import { ConfirmService } from '../../core/services/confirm.service';
import {
  SmartTableComponent, SmartCellDirective, SmartColumn, SmartFilter, SmartAction,
} from '../../shared/components/smart-table.component';

const ROLE_OPTIONS = [
  'principal', 'vice_principal', 'teacher', 'class_teacher', 'student', 'parent', 'accountant', 'librarian', 'receptionist',
].map(v => ({ value: v, label: v.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) }));

@Component({
  selector: 'app-user-list',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslateModule, HasPermissionDirective, IconComponent, SmartTableComponent, SmartCellDirective],
  template: `
    <div class="page-header">
      <div><h1>{{ 'nav.users' | translate }}</h1><p>Everyone who can sign in to your school portal</p></div>
      <div class="header-actions">
        <a *appHasPermission="'user:create'" class="btn btn-primary" routerLink="/users/new"><app-icon name="plus" [size]="16" [stroke]="2.25" /> Add user</a>
      </div>
    </div>

    <app-smart-table #table endpoint="/users" storageKey="users" exportName="users"
      [columns]="columns" [filters]="filters" [actions]="actions"
      searchPlaceholder="Search by name or email…" emptyTitle="No users yet" emptyText="Add staff accounts to give them access." emptyIcon="users"
      (rowClick)="open($event)">
      <ng-template appCell="status" let-u>
        <span class="status" [class.on]="u.isActive"><i></i>{{ u.isActive ? 'Active' : 'Inactive' }}</span>
      </ng-template>
      <a empty *appHasPermission="'user:create'" class="btn btn-primary btn-sm" routerLink="/users/new"><app-icon name="plus" [size]="15" /> Add the first user</a>
    </app-smart-table>
  `,
  styles: [`
    .status { display: inline-flex; align-items: center; gap: 7px; font-size: 13px; font-weight: 600; color: var(--text-muted); }
    .status i { width: 8px; height: 8px; border-radius: 50%; background: var(--text-muted); }
    .status.on { color: color-mix(in srgb, var(--success-base) 80%, var(--text-primary)); }
    .status.on i { background: var(--success-base); box-shadow: 0 0 0 3px color-mix(in srgb, var(--success-base) 20%, transparent); }
  `],
})
export class UserListComponent {
  private readonly confirmBox = inject(ConfirmService);
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private router = inject(Router);
  @ViewChild('table') table!: SmartTableComponent;

  readonly columns: SmartColumn[] = [
    { key: 'name', label: 'Name', type: 'person', sortKey: 'firstName', value: u => `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim(), sub: u => u.phone || '' },
    { key: 'email', label: 'Email' },
    // every role the person has (a teacher who is also the accountant shows both)
    { key: 'role', label: 'Role', type: 'badge', tone: () => 'info', value: u => [u.role, ...((u.extraRoleCodes || []) as string[])].filter((r, i, a) => r && a.indexOf(r) === i).map((r: string) => r.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())).join(' + ') },
    { key: 'status', label: 'Status', sortKey: 'isActive' },
    { key: 'lastLogin', label: 'Last sign-in', type: 'date', hidden: true },
    { key: 'createdAt', label: 'Added', type: 'date' },
  ];

  readonly filters: SmartFilter[] = [
    { key: 'role', label: 'Role', options: ROLE_OPTIONS },
    { key: 'isActive', label: 'Status', options: [{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }] },
  ];

  readonly actions: SmartAction[] = [
    { label: 'Edit', icon: 'edit', permission: 'user:update', route: u => ['/users', u._id] },
    { label: 'Delete', icon: 'trash', permission: 'user:delete', tone: 'danger', handler: u => this.remove(u) },
  ];

  open(u: any): void { this.router.navigate(['/users', u._id]); }

  async remove(u: any): Promise<void> {
    if (!(await this.confirmBox.ask({ title: `Delete ${u.firstName} ${u.lastName}? This cannot be undone.`, danger: true, confirm: 'Delete' }))) return;
    this.api.delete(`/users/${u._id}`).subscribe({
      next: () => { this.toast.success('User deleted'); this.table.reload(); },
    });
  }
}
