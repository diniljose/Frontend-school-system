import { Component, EventEmitter, computed, Input, OnChanges, Output, SimpleChanges, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from './icon.component';
import { PersonAvatarComponent } from './person-avatar.component';

import { ConfirmService } from '../../core/services/confirm.service';
const REL: Record<string, string> = { father: 'Father', mother: 'Mother', guardian: 'Guardian', other: 'Family' };
const PHONE_OK = (p: string) => /^\+?[\d\s\-().]*$/.test(p || '') && (String(p || '').replace(/\D/g, '').length >= 6) && (String(p || '').replace(/\D/g, '').length <= 15);

/**
 * A student's family: who the parents are, how to reach them, and adding or linking a parent.
 * Used on the student panel. Emits (changed) after anything is saved.
 */
@Component({
  selector: 'app-family-box',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IconComponent, PersonAvatarComponent],
  template: `
    <div class="fam">
      @if (loading()) { <p class="muted small pad">Loading family…</p> }
      @for (p of parents(); track p._id) {
        <div class="pr">
          <app-person-avatar [name]="p.firstName + ' ' + p.lastName" [size]="38" [dot]="p.hasLogin ? 'ok' : ''" />
          <div class="pt">
            <b>{{ p.firstName }} {{ p.lastName }} @if (p._id === firstId()) { <span class="prim">Call first</span> }</b>
            <small>{{ rel(p.relationship) }}{{ p.phone ? ' · ' + p.phone : '' }} · {{ p.hasLogin ? 'uses the app' : 'no app login' }}</small>
            @if (siblings(p).length) {
              <small class="sib">Also parent of @for (c of siblings(p); track c._id; let last = $last) { <a [routerLink]="['/students']" [queryParams]="{ open: c._id }">{{ c.firstName }}</a>{{ c.className ? ' (' + c.className + (c.section ? ' ' + c.section : '') + ')' : '' }}{{ last ? '' : ', ' }} }</small>
            }
          </div>
          <span class="acts">
            @if (p.phone) {
              <a class="cbtn" [href]="'tel:' + p.phone" [attr.aria-label]="'Call ' + p.firstName" title="Call"><app-icon name="phone" [size]="15" /></a>
              <a class="cbtn" [href]="wa(p.phone)" target="_blank" rel="noopener" [attr.aria-label]="'WhatsApp ' + p.firstName" title="WhatsApp"><app-icon name="send" [size]="15" /></a>
            }
            @if (p.email) { <a class="cbtn" [href]="'mailto:' + p.email" [attr.aria-label]="'Email ' + p.firstName" title="Email"><app-icon name="mail" [size]="15" /></a> }
            @if (canEdit) {
              <button type="button" class="cbtn" (click)="menu.set(menu() === p._id ? '' : p._id)" [attr.aria-label]="'More for ' + p.firstName" [attr.aria-expanded]="menu() === p._id"><app-icon name="more" [size]="15" /></button>
            }
          </span>
          @if (menu() === p._id) {
            <div class="pm" role="menu">
              @if (p._id !== firstId()) { <button type="button" role="menuitem" (click)="primary(p)"><app-icon name="star" [size]="14" /> Call this parent first</button> }
              <a role="menuitem" [routerLink]="['/parents']" [queryParams]="{ open: p._id }"><app-icon name="edit" [size]="14" /> Edit details</a>
              <button type="button" role="menuitem" class="danger" (click)="unlink(p)"><app-icon name="x" [size]="14" /> Not {{ studentName }}’s parent</button>
            </div>
          }
        </div>
      } @empty {
        @if (!loading()) { <p class="muted small pad">No parent linked yet.</p> }
      }

      @if (guardian(); as G) {
        <div class="gd">
          <app-icon name="info" [size]="15" />
          <span>The admission form has a guardian: <b>{{ G.name || 'No name' }}</b> · {{ G.phone }}</span>
          @if (canCreate) { <button type="button" class="btn btn-primary btn-sm" [disabled]="busy()" (click)="saveGuardian(G)">Save as parent</button> }
        </div>
      }

      @if (canCreate || canEdit) {
        @if (mode() === 'add') {
          <div class="form">
            <div class="rel" role="radiogroup" aria-label="Relationship">
              @for (r of rels; track r.v) { <label [class.on]="f.relationship === r.v"><input type="radio" name="frel" [value]="r.v" [(ngModel)]="f.relationship" /> {{ r.l }}</label> }
            </div>
            <div class="two">
              <label class="fl"><span>First name *</span><input class="form-input" [(ngModel)]="f.firstName" autocomplete="off" /></label>
              <label class="fl"><span>Last name</span><input class="form-input" [(ngModel)]="f.lastName" autocomplete="off" /></label>
              <label class="fl"><span>Phone *</span><input class="form-input" type="tel" [(ngModel)]="f.phone" placeholder="+966 50 123 4567" /></label>
              <label class="fl"><span>Email</span><input class="form-input" type="email" [(ngModel)]="f.email" placeholder="Optional" /></label>
            </div>
            @if (f.phone && !phoneOk(f.phone)) { <p class="warn small"><app-icon name="info" [size]="13" /> Use 6 to 15 digits; spaces, + - ( ) are fine.</p> }
            <div class="btns"><button type="button" class="btn btn-primary btn-sm" [disabled]="busy() || !canSave()" (click)="add()">Add parent</button><button type="button" class="link" (click)="mode.set('')">Cancel</button></div>
          </div>
        } @else if (mode() === 'link') {
          <div class="form">
            <label class="search"><app-icon name="search" [size]="15" /><input type="search" [ngModel]="q()" (ngModelChange)="find($event)" placeholder="Parent’s name, phone, or a brother’s or sister’s name" aria-label="Find a parent" /></label>
            @for (p of found(); track p._id) {
              <button type="button" class="opt" [disabled]="busy() || isLinked(p)" (click)="link(p)">
                <app-person-avatar [name]="p.firstName + ' ' + p.lastName" [size]="30" />
                <span><b>{{ p.firstName }} {{ p.lastName }}</b><small>{{ rel(p.relationship) }}{{ p.phone ? ' · ' + p.phone : '' }}@if (p.children?.length) { · parent of {{ childNames(p) }} }</small></span>
                <em>{{ isLinked(p) ? 'Already linked' : 'Link' }}</em>
              </button>
            } @empty { @if (q().length > 1 && !searching()) { <p class="muted small pad">Nobody found. <button type="button" class="link" (click)="startAdd()">Add a new parent</button></p> } }
            <div class="btns"><button type="button" class="link" (click)="mode.set('')">Cancel</button></div>
          </div>
        } @else {
          <div class="btns">
            @if (canCreate) { <button type="button" class="btn btn-ghost btn-sm" (click)="startAdd()"><app-icon name="user-plus" [size]="15" /> Add a parent</button> }
            @if (canEdit) { <button type="button" class="btn btn-ghost btn-sm" (click)="mode.set('link'); q.set(''); found.set([])"><app-icon name="users" [size]="15" /> Link an existing parent</button> }
          </div>
        }
      }
    </div>
  `,
  styles: [`
    .fam { border: 1px solid var(--border-light); border-radius: 14px; padding: 6px 12px; margin-bottom: 16px; }
    .pr { position: relative; display: flex; align-items: center; gap: 12px; padding: 9px 0; flex-wrap: wrap; } .pr + .pr { border-top: 1px solid var(--border-light); }
    .pt { flex: 1; min-width: 0; } .pt b { display: flex; align-items: center; gap: 6px; font-size: 14px; flex-wrap: wrap; } .pt small { display: block; color: var(--text-muted); font-size: 12.5px; }
    .pt .sib { margin-top: 2px; } .pt .sib a { color: var(--brand); font-weight: 700; text-decoration: none; }
    .prim { font-size: 11px; font-weight: 800; padding: 1px 8px; border-radius: 999px; background: var(--brand-soft); color: var(--brand); }
    .acts { display: inline-flex; gap: 4px; flex-shrink: 0; }
    .cbtn { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; color: var(--text-muted); border: 1px solid var(--border-light); background: none; cursor: pointer; }
    .cbtn:hover { color: var(--brand); border-color: var(--brand); }
    .pm { position: absolute; right: 0; top: 46px; z-index: 5; min-width: 220px; display: flex; flex-direction: column; padding: 6px; border-radius: 12px; background: var(--bg-surface-solid); border: 1px solid var(--border-light); box-shadow: var(--shadow-md, 0 10px 30px rgba(0,0,0,.12)); }
    .pm button, .pm a { display: flex; align-items: center; gap: 8px; padding: 9px 10px; border: 0; background: none; border-radius: 8px; font: inherit; font-size: 13.5px; color: var(--text-primary); text-align: left; cursor: pointer; text-decoration: none; }
    .pm button:hover, .pm a:hover { background: var(--bg-muted); } .pm .danger { color: var(--danger-base); }
    .gd { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 10px 12px; margin: 6px 0; border-radius: 12px; background: color-mix(in srgb, var(--warning-base) 9%, transparent); color: var(--text-secondary); font-size: 13px; }
    .gd app-icon { color: var(--warning-base); } .gd span { flex: 1; min-width: 180px; }
    .form { display: flex; flex-direction: column; gap: 8px; padding: 8px 0 10px; }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .fl { display: flex; flex-direction: column; gap: 4px; min-width: 0; } .fl > span { font-size: 12.5px; font-weight: 650; color: var(--text-muted); }
    .rel { display: flex; gap: 6px; flex-wrap: wrap; }
    .rel label { display: inline-flex; align-items: center; padding: 6px 12px; border-radius: 999px; border: 1px solid var(--border-color); font-size: 13px; font-weight: 700; cursor: pointer; }
    .rel label.on { border-color: var(--brand); background: var(--brand-soft); color: var(--brand); } .rel input { position: absolute; opacity: 0; pointer-events: none; }
    .rel label:focus-within { outline: 2px solid var(--brand); outline-offset: 1px; }
    .btns { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; padding: 4px 0 6px; }
    .link { border: 0; background: none; color: var(--brand); font: inherit; font-size: 13.5px; font-weight: 700; cursor: pointer; padding: 6px; }
    .warn { display: flex; gap: 6px; color: var(--warning-base); margin: 0; font-weight: 600; }
    .search { display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 12px; border-radius: 12px; border: 1px solid var(--border-color); color: var(--text-muted); }
    .search:focus-within { border-color: var(--brand); } .search input { flex: 1; border: 0; outline: 0; background: none; font: inherit; color: var(--text-primary); min-width: 0; }
    .opt { display: flex; align-items: center; gap: 10px; padding: 8px; border: 1px solid var(--border-light); border-radius: 12px; background: none; font: inherit; text-align: left; cursor: pointer; }
    .opt:hover:not(:disabled) { border-color: var(--brand); } .opt:disabled { opacity: .6; cursor: default; }
    .opt span { flex: 1; min-width: 0; } .opt b { display: block; font-size: 13.5px; } .opt small { color: var(--text-muted); font-size: 12px; }
    .opt em { font-style: normal; font-size: 12.5px; font-weight: 700; color: var(--brand); }
    .muted { color: var(--text-muted); } .small { font-size: 13px; } .pad { margin: 6px 0; }
    @media (max-width: 520px) { .two { grid-template-columns: 1fr; } .pt { flex-basis: calc(100% - 52px); } .acts { margin-left: 50px; } .pm { top: auto; bottom: -6px; transform: translateY(100%); } }
  `],
})
export class FamilyBoxComponent implements OnChanges {
  private readonly confirmBox = inject(ConfirmService);
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private toast = inject(ToastService);

  @Input({ required: true }) studentId = '';
  @Input() studentName = 'this student';
  @Input() lastName = '';
  @Output() changed = new EventEmitter<void>();

  readonly rels = [{ v: 'father', l: 'Father' }, { v: 'mother', l: 'Mother' }, { v: 'guardian', l: 'Guardian' }, { v: 'other', l: 'Other' }];
  readonly parents = signal<any[]>([]);
  readonly guardian = signal<any>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly mode = signal<'' | 'add' | 'link'>('');
  readonly menu = signal('');
  readonly q = signal('');
  readonly found = signal<any[]>([]);
  /** the parent the school calls first for this student (the list comes sorted with that parent first) */
  readonly firstId = computed(() => this.parents().find(p => p.isPrimary)?._id || '');
  readonly searching = signal(false);
  canEdit = false; canCreate = false;
  f: any = {};
  private timer: any;

  ngOnChanges(c: SimpleChanges): void {
    this.canEdit = this.auth.hasPermission('parent:update');
    this.canCreate = this.auth.hasPermission('parent:create');
    if (c['studentId']) { this.mode.set(''); this.menu.set(''); this.load(); }
  }

  load(): void {
    if (!this.studentId) return;
    this.loading.set(true);
    this.api.get<any>(`/parents/by-student/${this.studentId}`).subscribe({
      next: (r: any) => { const d = r?.data?.data ? r.data : r?.data || {}; this.parents.set(d.data || []); this.guardian.set(d.guardian || null); this.loading.set(false); },
      error: () => { this.parents.set([]); this.guardian.set(null); this.loading.set(false); },
    });
  }

  rel(r: string) { return REL[r] || 'Parent'; }
  wa(phone: string) { return 'https://wa.me/' + String(phone).replace(/\D/g, ''); }
  phoneOk(p: string) { return PHONE_OK(p); }
  siblings(p: any) { return (p.children || []).filter((c: any) => c._id !== this.studentId); }
  childNames(p: any) { return (p.children || []).slice(0, 3).map((c: any) => c.firstName).join(', ') + ((p.children || []).length > 3 ? '…' : ''); }
  isLinked(p: any) { return (p.children || []).some((c: any) => c._id === this.studentId) || this.parents().some(x => x._id === p._id); }
  canSave() { const f = this.f; return (f.firstName || '').trim().length >= 2 && this.phoneOk(f.phone) && !!f.relationship && (!f.email || /^\S+@\S+\.\S+$/.test(f.email)); }

  startAdd(): void { this.f = { relationship: this.parents().some(p => p.relationship === 'father') ? 'mother' : 'father', firstName: '', lastName: this.lastName || '', phone: '', email: '' }; this.mode.set('add'); }

  private done(msg: string) { this.busy.set(false); this.toast.success(msg); this.mode.set(''); this.menu.set(''); this.load(); this.changed.emit(); }
  private fail(e: any, title: string) { const m = e?.error?.message; this.toast.error(title, Array.isArray(m) ? m[0] : m || 'Please try again.'); this.busy.set(false); }

  add(): void {
    this.busy.set(true);
    const f = this.f;
    this.api.post<any>('/parents', {
      firstName: f.firstName.trim(), lastName: (f.lastName || '').trim() || undefined, relationship: f.relationship, phone: f.phone.trim(),
      email: (f.email || '').trim() || undefined, studentIds: [this.studentId], isPrimary: !this.parents().length,
    }).subscribe({ next: () => this.done(`${f.firstName} added as ${this.rel(f.relationship).toLowerCase()}`), error: (e) => this.fail(e, 'Parent not added') });
  }

  saveGuardian(g: any): void {
    const parts = String(g.name || '').trim().split(/\s+/).filter(Boolean);
    this.f = { relationship: ['father', 'mother', 'guardian'].includes(g.relationship) ? g.relationship : 'guardian', firstName: parts[0] || '', lastName: parts.slice(1).join(' ') || this.lastName, phone: g.phone, email: '' };
    if (!this.canSave()) { this.mode.set('add'); return; } // let the person fix the name or phone first
    this.add();
  }

  find(v: string): void {
    this.q.set(v); clearTimeout(this.timer);
    if (v.trim().length < 2) { this.found.set([]); return; }
    this.searching.set(true);
    this.timer = setTimeout(() => this.api.get<any>('/parents', { search: v.trim(), limit: 8 }).subscribe({
      next: (r: any) => { this.found.set(r?.data?.data || []); this.searching.set(false); },
      error: () => { this.found.set([]); this.searching.set(false); },
    }), 300);
  }

  link(p: any): void {
    this.busy.set(true);
    this.api.post<any>(`/parents/${p._id}/link-child`, { studentId: this.studentId, setAsPrimary: !this.parents().length }).subscribe({
      next: () => this.done(`${p.firstName} linked as ${this.studentName}’s ${this.rel(p.relationship).toLowerCase()}`), error: (e) => this.fail(e, 'Not linked'),
    });
  }

  primary(p: any): void {
    this.busy.set(true);
    this.api.post<any>(`/parents/${p._id}/set-primary`, {}).subscribe({ next: () => this.done(`The school will call ${p.firstName} first`), error: (e) => this.fail(e, 'Not changed') });
  }

  async unlink(p: any): Promise<void> {
    if (!(await this.confirmBox.ask({ title: `Remove ${p.firstName} ${p.lastName} as ${this.studentName}’s parent? Their record stays, only the link is removed.`, danger: true, confirm: 'Remove' }))) return;
    this.busy.set(true);
    this.api.delete<any>(`/parents/${p._id}/children/${this.studentId}`).subscribe({ next: () => this.done(`${p.firstName} is no longer linked to ${this.studentName}`), error: (e) => this.fail(e, 'Not changed') });
  }
}
