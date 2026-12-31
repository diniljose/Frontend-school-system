import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon.component';
import { PA_STYLES, asList, errMsg, fmtMoney } from './platform-ui';

import { ConfirmService } from '../../core/services/confirm.service';
/** What schools can buy: module prices and ready-made plans. */
@Component({
  selector: 'app-platform-plans',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    <div class="pg-head">
      <div><h1>Plans & modules</h1><p>Set the price of each module and the plans shown on the home page.</p></div>
      <button class="btn btn-primary" (click)="editPlan(null)"><app-icon name="plus" [size]="16" /> New plan</button>
    </div>

    <div class="plans">
      @for (p of plans(); track p.key) {
        <div class="card pc" [class.hl]="p.highlight" [class.off]="!p.isActive">
          <div class="pt"><strong>{{ p.name }}</strong>@if (p.highlight) { <span class="tag trial">Popular</span> }@if (!p.isActive) { <span class="tag">Hidden</span> }</div>
          <small class="muted">{{ p.tagline }}</small>
          <div class="pp">{{ money(p.monthlyPrice) }}<small>/mo</small> · {{ money(p.yearlyPrice) }}<small>/yr</small></div>
          <small class="muted">{{ p.maxStudents ? 'Up to ' + p.maxStudents + ' students' : 'Unlimited students' }} · {{ p.modules.length }} modules</small>
          <div class="mods">@for (k of p.modules; track k) { <span>{{ modName(k) }}</span> }</div>
          <div class="acts"><button class="btn btn-secondary btn-sm" (click)="editPlan(p)"><app-icon name="edit" [size]="14" /> Edit</button><button class="btn btn-ghost btn-sm danger" (click)="delPlan(p)">Delete</button></div>
        </div>
      }
    </div>

    <div class="card panel">
      <div class="panel-h"><h3><app-icon name="layers" [size]="16" /> Modules</h3><small class="muted">Prices are per month. "Build your own" on the home page adds these up.</small></div>
      <div class="tbl-wrap">
        <table class="tbl">
          <thead><tr><th>Module</th><th>Description shown on home page</th><th class="n">Price / month</th><th>Charged</th><th>Offered</th><th></th></tr></thead>
          <tbody>
            @for (m of modules(); track m.key) {
              <tr>
                <td><input class="form-input sm" [(ngModel)]="m.name" maxlength="60" /><small>{{ m.core ? 'Always included' : m.key }}</small></td>
                <td><input class="form-input sm" [(ngModel)]="m.description" maxlength="400" /></td>
                <td class="n"><input class="form-input sm num" type="number" min="0" [(ngModel)]="m.price" /></td>
                <td><select class="form-select sm" [(ngModel)]="m.priceType"><option value="flat">per school</option><option value="per_student">per student</option></select></td>
                <td><label class="tog"><input type="checkbox" [(ngModel)]="m.isActive" [disabled]="m.core" /> {{ m.isActive ? 'Yes' : 'Hidden' }}</label></td>
                <td class="n"><button class="btn btn-secondary btn-sm" (click)="saveModule(m)" [disabled]="busy()">Save</button></td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    @if (editing(); as E) {
      <div class="modal-backdrop" (click)="editing.set(null)">
        <div class="modal-content mdl" (click)="$event.stopPropagation()" role="dialog">
          <header><h2>{{ E.key ? 'Edit ' + E.name : 'New plan' }}</h2><button class="close-btn" (click)="editing.set(null)" aria-label="Close"><app-icon name="x" [size]="18" /></button></header>
          <div class="mdl-body">
            <div class="g2">
              <label class="fld"><span>Name *</span><input class="form-input" [(ngModel)]="pf.name" maxlength="40" /></label>
              <label class="fld"><span>Short line</span><input class="form-input" [(ngModel)]="pf.tagline" maxlength="120" placeholder="For growing schools" /></label>
            </div>
            <div class="g3">
              <label class="fld"><span>Monthly price</span><input class="form-input" type="number" min="0" [(ngModel)]="pf.monthlyPrice" (ngModelChange)="autoYear()" /></label>
              <label class="fld"><span>Yearly price</span><input class="form-input" type="number" min="0" [(ngModel)]="pf.yearlyPrice" /></label>
              <label class="fld"><span>Max students <em>(0 = no limit)</em></span><input class="form-input" type="number" min="0" [(ngModel)]="pf.maxStudents" /></label>
            </div>
            <div class="fld"><span>Modules in this plan</span>
              <div class="modchips">
                @for (m of modules(); track m.key) {
                  <label class="mc" [class.on]="m.core || pf.modules.has(m.key)"><input type="checkbox" [checked]="m.core || pf.modules.has(m.key)" [disabled]="m.core" (change)="toggle(m.key)" /> {{ m.name }}<small>{{ money(m.price) }}</small></label>
                }
              </div>
              <small class="muted">Modules bought one by one would cost {{ money(sum()) }}/month.</small>
            </div>
            <div class="g2">
              <label class="sw"><input type="checkbox" [(ngModel)]="pf.highlight" /><span><b>Mark as "Most popular"</b><small>Highlighted on the home page</small></span></label>
              <label class="sw"><input type="checkbox" [(ngModel)]="pf.isActive" /><span><b>Show on home page</b><small>Hidden plans stay for schools already on them</small></span></label>
            </div>
          </div>
          <footer><button class="btn btn-ghost" (click)="editing.set(null)">Cancel</button><button class="btn btn-primary" (click)="savePlan()" [disabled]="busy() || !pf.name.trim()">Save plan</button></footer>
        </div>
      </div>
    }
  `,
  styles: [PA_STYLES, `
    .plans { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; margin-bottom: 18px; }
    .pc { padding: 16px; border-radius: 18px; display: flex; flex-direction: column; gap: 6px; }
    .pc.hl { border: 2px solid var(--brand); } .pc.off { opacity: .6; }
    .pt { display: flex; gap: 6px; align-items: center; } .pt strong { font-size: 17px; }
    .pp { font-size: 18px; font-weight: 800; } .pp small { font-weight: 400; color: var(--text-muted); font-size: 12px; }
    .mods { display: flex; flex-wrap: wrap; gap: 4px; } .mods span { font-size: 11.5px; padding: 2px 8px; border-radius: 999px; background: var(--bg-muted); }
    .acts { display: flex; gap: 6px; margin-top: auto; padding-top: 6px; }
    .sm { height: 34px; font-size: 13px; } .num { width: 90px; text-align: right; }
    .tog { display: inline-flex; gap: 6px; align-items: center; font-size: 13px; } .tog input { accent-color: var(--brand); }
  `],
})
export class PlatformPlansComponent implements OnInit {
  private readonly confirmBox = inject(ConfirmService);
  private api = inject(ApiService);
  private toast = inject(ToastService);
  readonly plans = signal<any[]>([]);
  readonly modules = signal<any[]>([]);
  readonly editing = signal<any>(null);
  readonly busy = signal(false);
  readonly currency = signal('USD');
  readonly yd = signal(17);
  pf: any = {};

  ngOnInit(): void {
    this.load();
    this.api.get<any>('/platform/settings').subscribe((r: any) => { const s = r?.data ?? r; this.currency.set(s.currency); this.yd.set(s.yearlyDiscountPercent); });
  }
  load(): void {
    this.api.get<any>('/platform/plans').subscribe((r: any) => this.plans.set(asList(r)));
    this.api.get<any>('/platform/modules').subscribe((r: any) => this.modules.set(asList(r).map((m: any) => ({ ...m }))));
  }

  saveModule(m: any): void {
    this.busy.set(true);
    this.api.patch<any>(`/platform/modules/${m.key}`, { name: m.name, description: m.description, price: Number(m.price) || 0, priceType: m.priceType, isActive: m.isActive }).subscribe({
      next: () => { this.busy.set(false); this.toast.success(`${m.name} saved`); },
      error: e => { this.busy.set(false); this.toast.error('Could not save', errMsg(e)); this.load(); },
    });
  }

  editPlan(p: any): void {
    this.pf = p ? { ...p, modules: new Set(p.modules) } : { name: '', tagline: '', monthlyPrice: 0, yearlyPrice: 0, maxStudents: 0, highlight: false, isActive: true, modules: new Set(['core']) };
    this.editing.set(p || {});
  }
  toggle(k: string): void { const s = new Set<string>(this.pf.modules); s.has(k) ? s.delete(k) : s.add(k); this.pf.modules = s; }
  sum(): number { return this.modules().filter(m => m.core || this.pf.modules?.has(m.key)).reduce((t, m) => t + (m.priceType === 'flat' ? Number(m.price) : 0), 0); }
  autoYear(): void { if (!this.editing()?.key) this.pf.yearlyPrice = Math.round(Number(this.pf.monthlyPrice || 0) * 12 * (1 - this.yd() / 100)); }

  savePlan(): void {
    const E = this.editing();
    const body = { name: this.pf.name.trim(), tagline: this.pf.tagline || '', monthlyPrice: Number(this.pf.monthlyPrice) || 0, yearlyPrice: Number(this.pf.yearlyPrice) || 0, maxStudents: Number(this.pf.maxStudents) || 0, highlight: !!this.pf.highlight, isActive: !!this.pf.isActive, modules: [...this.pf.modules] };
    this.busy.set(true);
    (E.key ? this.api.patch<any>(`/platform/plans/${E.key}`, body) : this.api.post<any>('/platform/plans', body)).subscribe({
      next: () => { this.busy.set(false); this.editing.set(null); this.toast.success('Plan saved'); this.load(); },
      error: e => { this.busy.set(false); this.toast.error('Could not save', errMsg(e)); },
    });
  }

  async delPlan(p: any): Promise<void> {
    if (!(await this.confirmBox.ask({ title: `Delete the ${p.name} plan?`, danger: true, confirm: 'Delete' }))) return;
    this.api.delete<any>(`/platform/plans/${p.key}`).subscribe({
      next: (r: any) => { const d = r?.data ?? r; this.toast.success(d.hidden ? 'Hidden instead' : 'Deleted', d.message); this.load(); },
      error: e => this.toast.error('Could not delete', errMsg(e)),
    });
  }

  modName(k: string): string { return this.modules().find(m => m.key === k)?.name || k; }
  money(v: number) { return fmtMoney(v, this.currency()); }
}
