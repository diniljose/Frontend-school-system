import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { ClassModel, Student, StudentTransportInfo } from '../../core/models';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';

import { IconComponent } from '../../shared/components/icon.component';
import { ConfirmService } from '../../core/services/confirm.service';
interface RouteStudent extends Omit<Student, 'transportInfo'> {
  transportInfo?: StudentTransportInfo;
  stop?: string;
  pickupTime?: string;
  dropTime?: string;
}

@Component({
  selector: 'app-vehicle-students',
  standalone: true,
  imports: [IconComponent, CommonModule, FormsModule, RouterLink, HasPermissionDirective],
  template: `
    <div class="page-header">
      <div>
        <h1>Bus students</h1>
        <p>Choose students for this route and record the distance used for bus fees.</p>
      </div>
      <a routerLink="/transport" class="btn btn-secondary"><app-icon name="chevron-left" [size]="16" /> Transport routes</a>
    </div>

    @if (!canUpdateTransport()) {
      <div class="permission-warning" role="status">
        <strong>View-only access</strong>
        <span>Your role needs <code>transport:update</code> to add, change, or remove route students.</span>
        <span>For the Principal role, enable Transport → Update in <a *appHasPermission="'role:view'" routerLink="/roles">Roles & Permissions</a>, then sign out and back in. You do not need to recreate the school.</span>
      </div>
    }

    @if (vehicle()) {
      <div class="route-summary card">
        <div>
          <strong>{{ vehicle()!.routeName }}</strong>
          <span>{{ vehicle()!.vehicleNumber }}</span>
        </div>
        <div class="seat-count">
          <strong>{{ roster()?.assignedCount || 0 }} / {{ vehicle()!.capacity }}</strong>
          <span>students assigned · {{ roster()?.availableSeats || 0 }} seats left</span>
        </div>
      </div>
    }

    <div class="roster-layout">
      <section class="card panel">
        <div class="panel-heading">
          <div>
            <h2>On this route</h2>
            <p>Current students and their billing distance</p>
          </div>
          @if (roster()) {
            <span class="count-badge">{{ roster()!.assignedCount }}</span>
          }
        </div>
        @if (rosterLoading()) {
          <div class="loading-state">Loading route students…</div>
        } @else {
          @if ((roster()?.unresolvedCount || 0) > 0) {
            <div class="route-warning">
              {{ roster()!.unresolvedCount }} existing assignment(s) could not be matched to a student record. Review these route records before generating bus fees.
            </div>
          }
          @if (roster()?.assignedStudents?.length) {
            <div class="assigned-list">
              @for (student of roster()!.assignedStudents; track student._id) {
                <div class="assigned-row">
                  <div class="student-avatar">{{ initials(student) }}</div>
                  <div class="student-main">
                    <strong>{{ student.firstName }} {{ student.lastName }}</strong>
                    <span>{{ student.admissionNumber }} · {{ getClassLabel(student) }}@if (student.stop) { · <b class="stop-tag">{{ student.stop }}{{ student.pickupTime ? ' ' + student.pickupTime : '' }}</b> }</span>
                  </div>
                  @if (editingDistanceId() === student._id) {
                    <label class="distance-editor">
                      <span>Distance (km)</span>
                      <input class="form-input" type="number" min="0" step="0.1"
                             [(ngModel)]="distanceDrafts[student._id]"
                             [ngModelOptions]="{standalone: true}"
                             [name]="'edit-distance-' + student._id" />
                    </label>
                    <button *appHasPermission="'transport:update'" type="button" class="btn btn-primary btn-sm"
                            (click)="saveDistance(student)" [disabled]="savingDistanceId() === student._id">
                      Save
                    </button>
                    <button type="button" class="btn btn-ghost btn-sm" (click)="cancelDistanceEdit()">Cancel</button>
                  } @else {
                    <div class="distance-pill">
                      @if (student.transportInfo?.distanceKm !== undefined) {
                        {{ student.transportInfo?.distanceKm }} km
                      } @else {
                        <span class="needs-distance">Distance needed</span>
                      }
                    </div>
                    <button *appHasPermission="'transport:update'" type="button" class="btn btn-ghost btn-sm distance-edit-button"
                            (click)="editDistance(student)">Edit</button>
                  }
                  <button *appHasPermission="'transport:update'" type="button" class="remove-button"
                          (click)="removeStudent(student)" [disabled]="removingId() === student._id"
                          [attr.aria-label]="'Remove ' + student.firstName + ' from route'">×</button>
                </div>
              }
            </div>
          } @else {
            <div class="empty-state">No students are assigned to this route yet.</div>
          }
        }
      </section>

      <section class="card panel">
        <div class="panel-heading">
          <div>
            <h2>Add students</h2>
            <p>Select students and enter their distance from school.</p>
          </div>
          <span class="count-badge">{{ selectedCount() }} selected</span>
        </div>

        <div class="search-controls">
          <input class="form-input" type="search" [(ngModel)]="search" name="studentSearch"
                 placeholder="Search name or admission number" (keyup.enter)="searchStudents()" />
          <select class="form-select" [(ngModel)]="classId" name="classFilter" (change)="searchStudents()">
            <option value="">All classes</option>
            @for (item of classes(); track item._id) {
              <option [value]="item._id">{{ item.name }}</option>
            }
          </select>
          <button type="button" class="btn btn-secondary" (click)="searchStudents()">Search</button>
        </div>

        @if (eligibleLoading()) {
          <div class="loading-state">Finding available students…</div>
        } @else if (eligibleStudents().length) {
          <div class="student-list">
            @for (student of eligibleStudents(); track student._id) {
              <div class="eligible-row" [class.selected]="selectedStudents[student._id]"
                   (click)="toggleRow(student, $event)">
                <input type="checkbox" [ngModel]="!!selectedStudents[student._id]"
                       [ngModelOptions]="{standalone: true}"
                       (click)="$event.stopPropagation()"
                       (ngModelChange)="setSelected(student, $event)"
                       [attr.aria-label]="'Select ' + student.firstName + ' ' + student.lastName" />
                <div class="student-main">
                  <strong>{{ student.firstName }} {{ student.lastName }}</strong>
                  <span>{{ student.admissionNumber }} · {{ getClassLabel(student) }}</span>
                </div>
                @if (selectedStudents[student._id] && stops().length) {
                  <label class="stop-input" (click)="$event.stopPropagation()">
                    <span>Stop</span>
                    <select class="form-input" [(ngModel)]="stopChoice[student._id]" [ngModelOptions]="{standalone: true}" [attr.aria-label]="'Stop for ' + student.firstName">
                      <option value="">Choose later</option>
                      @for (st of stops(); track st.name) { <option [value]="st.name">{{ st.name }}{{ st.pickupTime ? ' · ' + st.pickupTime : '' }}</option> }
                    </select>
                  </label>
                }
                @if (selectedStudents[student._id]) {
                  <label class="distance-input" (click)="$event.stopPropagation()">
                    <span>Distance (km)</span>
                    <input class="form-input" type="number" min="0" step="0.1"
                           [(ngModel)]="distances[student._id]"
                           [ngModelOptions]="{standalone: true}"
                           [name]="'distance-' + student._id"
                           [attr.aria-label]="'Distance from school for ' + student.firstName" />
                  </label>
                }
              </div>
            }
          </div>
          <div class="list-footer">
            <span>{{ eligibleTotal() }} students available</span>
            <div class="pagination">
              <button type="button" class="btn btn-ghost btn-sm" (click)="changePage(-1)" [disabled]="page() <= 1">Previous</button>
              <span>Page {{ page() }}</span>
              <button type="button" class="btn btn-ghost btn-sm"
                      (click)="changePage(1)" [disabled]="page() * pageSize >= eligibleTotal()">Next</button>
            </div>
          </div>
        } @else {
          <div class="empty-state">{{ search.trim() ? 'No students match "' + search.trim() + '". Students already on a route are not listed.' : 'Every active student is already on a route.' }}</div>
        }

        @if (selectedCount() > 0) {
          <div class="assign-footer">
            <div>
              <p>Distance is required so distance-based bus fees can be calculated correctly.</p>
              @if (!hasCapacity()) {
                <p class="capacity-warning">Only {{ roster()?.availableSeats || 0 }} seat(s) remain on this route.</p>
              }
            </div>
            <button *appHasPermission="'transport:update'" type="button" class="btn btn-primary"
                    (click)="assignSelected()" [disabled]="assigning() || !hasValidDistances() || !hasCapacity()">
              @if (assigning()) { <span class="spinner"></span> }
              Add {{ selectedCount() }} {{ selectedCount() === 1 ? 'student' : 'students' }} to route
            </button>
          </div>
        }
      </section>
    </div>
  `,
  styles: [`
    .stop-input { display: grid; gap: 3px; width: 170px; flex: 0 0 auto; color: var(--text-secondary); font-size: var(--text-xs); } .stop-input select { min-height: 36px; padding: 5px 8px; }
    .stop-tag { font-weight: 600; color: var(--brand); }
    @media (max-width: 640px) { .stop-input { width: 100%; } }
    .route-summary { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--space-4); padding: var(--space-4); }
    .route-summary > div:first-child, .seat-count { display: grid; gap: 4px; }
    .route-summary span, .panel-heading p { color: var(--text-secondary); font-size: var(--text-sm); margin: 0; }
    .seat-count { text-align: right; }
    .roster-layout { display: grid; grid-template-columns: minmax(280px, .85fr) minmax(0, 1.4fr); gap: var(--space-4); align-items: start; }
    .panel { padding: var(--space-4); min-width: 0; }
    .panel-heading { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); margin-bottom: var(--space-4); }
    .panel-heading h2 { margin: 0 0 4px; font-size: var(--text-lg); }
    .count-badge { border-radius: 999px; background: var(--bg-surface); padding: 5px 10px; font-size: var(--text-sm); white-space: nowrap; }
    .search-controls { display: grid; grid-template-columns: minmax(150px, 1fr) minmax(130px, .6fr) auto; gap: var(--space-2); margin-bottom: var(--space-3); }
    .student-list, .assigned-list { display: grid; gap: var(--space-2); }
    .eligible-row, .assigned-row { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-3); border: 1px solid var(--border); border-radius: var(--radius-md); min-height: 64px; }
    .eligible-row { cursor: pointer; transition: background .15s, border-color .15s; }
    .eligible-row:hover, .eligible-row.selected { border-color: var(--primary); background: var(--bg-surface); }
    .eligible-row input[type=checkbox] { width: 18px; height: 18px; flex: 0 0 auto; }
    .student-main { display: grid; gap: 3px; min-width: 0; flex: 1; }
    .student-main strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .student-main span { color: var(--text-secondary); font-size: var(--text-xs); }
    .student-avatar { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; background: var(--bg-surface); color: var(--primary); font-weight: 700; flex: 0 0 auto; }
    .distance-input { display: grid; gap: 3px; width: 115px; flex: 0 0 auto; color: var(--text-secondary); font-size: var(--text-xs); }
    .distance-input input { min-height: 36px; padding: 5px 8px; }
    .distance-pill { min-width: 75px; text-align: right; font-size: var(--text-sm); }
    .distance-editor { display: grid; gap: 3px; width: 100px; color: var(--text-secondary); font-size: var(--text-xs); }
    .distance-editor input { min-height: 36px; padding: 5px 8px; }
    .distance-edit-button { padding-inline: var(--space-2); }
    .needs-distance { color: #b45309; }
    .remove-button { border: 0; background: transparent; color: var(--text-secondary); cursor: pointer; font-size: 22px; min-width: 36px; min-height: 36px; border-radius: var(--radius-sm); }
    .remove-button:hover { color: var(--danger); background: var(--bg-surface); }
    .remove-button:disabled { opacity: .5; cursor: wait; }
    .list-footer, .assign-footer { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); margin-top: var(--space-4); padding-top: var(--space-3); border-top: 1px solid var(--border); font-size: var(--text-sm); color: var(--text-secondary); }
    .route-warning, .capacity-warning { color: #b45309; }
    .route-warning { padding: var(--space-3); margin-bottom: var(--space-3); border-radius: var(--radius-md); background: #fff7ed; }
    .permission-warning { display: grid; gap: 5px; margin-bottom: var(--space-4); padding: var(--space-4); border: 1px solid #fcd34d; border-radius: var(--radius-md); background: #fffbeb; color: #854d0e; font-size: var(--text-sm); }
    .permission-warning a { color: #1d4ed8; font-weight: 600; }
    .capacity-warning { margin-top: 4px !important; }
    .pagination { display: flex; align-items: center; gap: var(--space-2); }
    .assign-footer p { margin: 0; }
    .loading-state, .empty-state { padding: var(--space-6) var(--space-3); text-align: center; color: var(--text-secondary); }
    .spinner { display: inline-block; width: 16px; height: 16px; border: 2px solid rgba(255,255,255,.3); border-top-color: #fff; border-radius: 50%; animation: spin .6s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    @media (max-width: 900px) { .roster-layout { grid-template-columns: 1fr; } }
    @media (max-width: 600px) {
      .search-controls { grid-template-columns: 1fr 1fr; }
      .search-controls input { grid-column: 1 / -1; }
      .search-controls button { grid-column: 1 / -1; }
      .eligible-row, .assigned-row { gap: var(--space-2); padding: var(--space-2); flex-wrap: wrap; }
      .distance-input { width: 95px; }
      .distance-editor { width: 105px; }
      .assign-footer { align-items: stretch; flex-direction: column; }
      .list-footer { align-items: flex-start; flex-direction: column; }
    }
  `],
})
export class VehicleStudentsComponent implements OnInit {
  private readonly confirmBox = inject(ConfirmService);
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  private auth = inject(AuthService);

  vehicleId = '';
  vehicle = signal<any | null>(null);
  /** the route's stops in morning order */
  stops(): { name: string; pickupTime?: string; dropTime?: string }[] {
    return [...(this.vehicle()?.stops || [])].sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0));
  }
  stopChoice: Record<string, string> = {};
  roster = signal<{ assignedStudents: RouteStudent[]; assignedCount: number; availableSeats: number; unresolvedCount: number } | null>(null);
  rosterLoading = signal(true);
  eligibleLoading = signal(false);
  assigning = signal(false);
  removingId = signal<string | null>(null);
  editingDistanceId = signal<string | null>(null);
  savingDistanceId = signal<string | null>(null);
  distanceDrafts: Record<string, number | null> = {};
  eligibleStudents = signal<Student[]>([]);
  eligibleTotal = signal(0);
  classes = signal<ClassModel[]>([]);
  page = signal(1);
  readonly pageSize = 30;
  search = '';
  classId = '';
  selectedStudents: Record<string, boolean> = {};
  distances: Record<string, number | null> = {};

  ngOnInit(): void {
    this.vehicleId = this.route.snapshot.paramMap.get('id') || '';
    this.loadVehicle();
    this.loadRoster();
    this.loadEligible();
    this.loadClasses();
  }

  selectedCount(): number {
    return Object.values(this.selectedStudents).filter(Boolean).length;
  }

  canUpdateTransport(): boolean {
    return this.auth.hasPermission('transport:update');
  }

  hasValidDistances(): boolean {
    return Object.entries(this.selectedStudents)
      .filter(([, selected]) => selected)
      .every(([studentId]) => {
        const distance = this.distances[studentId];
        return distance !== null && distance !== undefined && Number.isFinite(Number(distance)) && Number(distance) >= 0;
      });
  }

  hasCapacity(): boolean {
    const availableSeats = this.roster()?.availableSeats || 0;
    return this.selectedCount() <= availableSeats;
  }

  loadVehicle(): void {
    this.api.get<any>(`/transport/${this.vehicleId}`).subscribe({
      next: (res) => this.vehicle.set(this.unwrapResponse(res)),
      error: () => this.toast.error('Could not load this route.'),
    });
  }

  loadRoster(): void {
    this.rosterLoading.set(true);
    this.api.get<any>(`/transport/${this.vehicleId}/students`).subscribe({
      next: (res) => {
        this.roster.set(this.unwrapResponse(res));
        this.rosterLoading.set(false);
      },
      error: (err) => {
        this.rosterLoading.set(false);
        this.toast.error(err?.error?.message || 'Could not load students on this route.');
      },
    });
  }

  loadEligible(): void {
    this.eligibleLoading.set(true);
    const params = new URLSearchParams({ page: String(this.page()), limit: String(this.pageSize) });
    if (this.search.trim()) params.set('search', this.search.trim());
    if (this.classId) params.set('classId', this.classId);
    this.api.get<any>(`/transport/${this.vehicleId}/eligible-students?${params.toString()}`).subscribe({
      next: (res) => {
        // the reply is { success, data: { data: [...], total } }
        const page = res?.data ?? res;
        const list = Array.isArray(page) ? page : (page?.data || page?.items || []);
        this.eligibleStudents.set(list);
        this.eligibleTotal.set(page?.total ?? list.length);
        this.eligibleLoading.set(false);
      },
      error: (err) => {
        this.eligibleLoading.set(false);
        this.toast.error(err?.error?.message || 'Could not find available students.');
      },
    });
  }

  loadClasses(): void {
    this.api.get<any>('/classes?limit=100').subscribe({
      next: (res) => {
        const response = this.unwrapResponse(res);
        const data = Array.isArray(response) ? response : response?.items || [];
        this.classes.set(Array.isArray(data) ? data : []);
      },
      error: () => this.toast.error('Could not load class filters.'),
    });
  }

  toggleRow(student: Student, event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (target.closest('input, button, select, a, label')) return;
    this.setSelected(student, !this.selectedStudents[student._id]);
  }

  setSelected(student: Student, selected: boolean): void {
    this.selectedStudents = { ...this.selectedStudents, [student._id]: selected };
    if (selected && this.distances[student._id] === undefined) {
      this.distances = { ...this.distances, [student._id]: null };
    }
  }

  assignSelected(): void {
    const students = Object.entries(this.selectedStudents)
      .filter(([, selected]) => selected)
      .map(([studentId]) => ({
        studentId,
        distanceKm: Number(this.distances[studentId]),
        ...(this.stopChoice[studentId] ? { stop: this.stopChoice[studentId] } : {}),
      }));
    if (!students.length || !this.hasValidDistances()) {
      this.toast.error('Enter a valid distance for every selected student.');
      return;
    }

    this.assigning.set(true);
    this.api.post(`/transport/${this.vehicleId}/students`, { students }).subscribe({
      next: () => {
        this.toast.success(`Added ${students.length} student${students.length === 1 ? '' : 's'} to this route.`);
        this.selectedStudents = {};
        this.distances = {};
        this.stopChoice = {};
        this.assigning.set(false);
        this.loadRoster();
        this.loadEligible();
      },
      error: (err) => {
        this.assigning.set(false);
        this.toast.error(err?.error?.message || 'Could not add students to this route.');
      },
    });
  }

  async removeStudent(student: RouteStudent): Promise<void> {
    if (!(await this.confirmBox.ask({ title: `Remove ${student.firstName} ${student.lastName} from this route?`, danger: true, confirm: 'Remove' }))) return;
    this.removingId.set(student._id);
    this.api.delete(`/transport/${this.vehicleId}/students/${student._id}`).subscribe({
      next: () => {
        this.toast.success('Student removed from the route.');
        this.removingId.set(null);
        this.loadRoster();
        this.loadEligible();
      },
      error: (err) => {
        this.removingId.set(null);
        this.toast.error(err?.error?.message || 'Could not remove this student.');
      },
    });
  }

  editDistance(student: RouteStudent): void {
    this.distanceDrafts = {
      ...this.distanceDrafts,
      [student._id]: student.transportInfo?.distanceKm ?? null,
    };
    this.editingDistanceId.set(student._id);
  }

  cancelDistanceEdit(): void {
    this.editingDistanceId.set(null);
  }

  saveDistance(student: RouteStudent): void {
    const distanceKm = this.distanceDrafts[student._id];
    if (distanceKm === null || distanceKm === undefined || !Number.isFinite(Number(distanceKm)) || Number(distanceKm) < 0) {
      this.toast.error('Enter a valid distance of 0 km or more.');
      return;
    }

    this.savingDistanceId.set(student._id);
    this.api.patch(`/transport/${this.vehicleId}/students/${student._id}`, { distanceKm: Number(distanceKm) }).subscribe({
      next: () => {
        this.toast.success('Student distance updated.');
        this.savingDistanceId.set(null);
        this.editingDistanceId.set(null);
        this.loadRoster();
      },
      error: (err) => {
        this.savingDistanceId.set(null);
        this.toast.error(err?.error?.message || 'Could not update student distance.');
      },
    });
  }

  changePage(direction: number): void {
    this.page.set(this.page() + direction);
    this.loadEligible();
  }

  searchStudents(): void {
    this.page.set(1);
    this.loadEligible();
  }

  getClassLabel(student: Student): string {
    const classValue = student.currentClass;
    const className = typeof classValue === 'object'
      ? classValue.name
      : this.classes().find(item => item._id === classValue)?.name || 'Class not set';
    return student.currentSection ? `${className} · ${student.currentSection}` : className;
  }

  initials(student: Student): string {
    return `${student.firstName?.charAt(0) || ''}${student.lastName?.charAt(0) || ''}`.toUpperCase();
  }

  private unwrapResponse(response: any): any {
    let data = response;
    for (let depth = 0; depth < 3 && data?.data !== undefined; depth++) {
      data = data.data;
    }
    return data;
  }
}
