import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { PlatformPlanService } from '../../core/services/platform-plan.service';
import { IconComponent } from '../../shared/components/icon.component';
import { PA_STYLES, errMsg } from './platform-ui';

type Sec = 'home' | 'trial' | 'billing' | 'products';

/** Home page text, products, trial rules, billing rules, tuition rules. */
@Component({
  selector: 'app-platform-settings',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IconComponent],
  template: `
    <div class="pg-head">
      <div><h1>Home page & settings</h1><p>Everything visitors see, and the rules for trials and billing.</p></div>
      <div class="bar">
        <a class="btn btn-secondary" routerLink="/" target="_blank"><app-icon name="external-link" [size]="15" /> Preview home page</a>
        <button class="btn btn-primary" (click)="save()" [disabled]="busy() || !s"><app-icon name="save" [size]="15" /> {{ busy() ? 'Saving…' : 'Save changes' }}</button>
      </div>
    </div>
    @if (s) {
      <div class="seg tabs">
        <button [class.on]="sec() === 'home'" (click)="sec.set('home')"><app-icon name="home" [size]="14" /> Home page</button>
        <button [class.on]="sec() === 'products'" (click)="sec.set('products')"><app-icon name="package" [size]="14" /> Products</button>
        <button [class.on]="sec() === 'trial'" (click)="sec.set('trial')"><app-icon name="rocket" [size]="14" /> Sign-up & trial</button>
        <button [class.on]="sec() === 'billing'" (click)="sec.set('billing')"><app-icon name="receipt" [size]="14" /> Billing</button>
      </div>
      <div class="card pad box">
        @switch (sec()) {
          @case ('home') {
            <div class="g2">
              <label class="fld"><span>Brand name</span><input class="form-input" [(ngModel)]="s.brandName" maxlength="40" /></label>
              <label class="fld"><span>Tagline <em>(footer)</em></span><input class="form-input" [(ngModel)]="s.tagline" maxlength="120" /></label>
            </div>
            <label class="fld"><span>Badge above the title <em>(leave empty to hide)</em></span><input class="form-input" [(ngModel)]="s.home.heroBadge" maxlength="80" /></label>
            <label class="fld"><span>Big title <em>(the part after the first full stop gets the colour gradient)</em></span><input class="form-input" [(ngModel)]="s.home.heroTitle" maxlength="120" /></label>
            <label class="fld"><span>Text under the title</span><textarea class="form-input" rows="2" [(ngModel)]="s.home.heroSubtitle" maxlength="300"></textarea></label>
            <div class="g2">
              <label class="sw"><input type="checkbox" [(ngModel)]="s.home.showPricing" /><span><b>Show pricing</b><small>Plans and "build your own"</small></span></label>
              <label class="sw"><input type="checkbox" [(ngModel)]="s.home.showTuition" /><span><b>Show tuition section</b><small>Top courses and tutors</small></span></label>
            </div>
            <div class="g3">
              <label class="fld"><span>Contact email</span><input class="form-input" type="email" [(ngModel)]="s.home.contactEmail" /></label>
              <label class="fld"><span>Contact phone</span><input class="form-input" [(ngModel)]="s.home.contactPhone" /></label>
              <label class="fld"><span>Footer text</span><input class="form-input" [(ngModel)]="s.home.footerText" maxlength="200" /></label>
            </div>
            <h3 class="sub">Questions & answers</h3>
            @for (f of s.home.faq; track $index; let i = $index) {
              <div class="faq">
                <div class="fq"><input class="form-input" [(ngModel)]="f.q" placeholder="Question" maxlength="200" /><button class="ib" (click)="move(i, -1)" [disabled]="i === 0" title="Up"><app-icon name="chevron-left" [size]="14" /></button><button class="ib danger" (click)="s.home.faq.splice(i, 1)" title="Remove"><app-icon name="trash" [size]="14" /></button></div>
                <textarea class="form-input" rows="2" [(ngModel)]="f.a" placeholder="Answer" maxlength="2000"></textarea>
              </div>
            }
            <button class="btn btn-ghost btn-sm" (click)="s.home.faq.push({ q: '', a: '' })"><app-icon name="plus" [size]="14" /> Add a question</button>
          }
          @case ('products') {
            <p class="muted">Products appear in the menu and on the home page. New products can be added here as the platform grows.</p>
            @for (p of s.products; track p.key) {
              <div class="prod">
                <label class="sw"><input type="checkbox" [(ngModel)]="p.enabled" /><span><b>{{ p.key === 'school' ? 'School Management' : 'Tuition Marketplace' }}</b><small>{{ p.enabled ? 'Shown' : 'Hidden' }}</small></span></label>
                <div class="g2">
                  <label class="fld"><span>Name</span><input class="form-input" [(ngModel)]="p.name" maxlength="60" /></label>
                  <label class="fld"><span>Short line</span><input class="form-input" [(ngModel)]="p.tagline" maxlength="160" /></label>
                </div>
              </div>
            }
            <h3 class="sub">Tuition marketplace rules</h3>
            <label class="sw"><input type="checkbox" [(ngModel)]="s.tuition.enabled" /><span><b>Marketplace open</b><small>Off = the tuition pages are closed to everyone</small></span></label>
            <label class="sw"><input type="checkbox" [(ngModel)]="s.tuition.requireTutorApproval" /><span><b>Check new tutors before they go live</b><small>You approve each tutor under Tuition</small></span></label>
            <div class="g2">
              <label class="fld"><span>Currency for course prices</span><input class="form-input" [(ngModel)]="s.tuition.currency" maxlength="3" /></label>
              <label class="fld"><span>Platform commission % <em>(for your records)</em></span><input class="form-input" type="number" min="0" max="50" [(ngModel)]="s.tuition.commissionPercent" /></label>
            </div>
          }
          @case ('trial') {
            <div class="g2">
              <label class="fld"><span>Free trial length (days) <em>(0 = no trial)</em></span><input class="form-input" type="number" min="0" max="365" [(ngModel)]="s.trialDays" /></label>
            </div>
            <label class="sw"><input type="checkbox" [(ngModel)]="s.trialAllModules" /><span><b>Unlock every module during the trial</b><small>Schools try everything, then keep what their plan includes</small></span></label>
            <label class="sw"><input type="checkbox" [(ngModel)]="s.billAfterTrial" /><span><b>Bill automatically when a trial ends</b><small>Off = when a trial ends the school waits for you: give more days or choose its plan. On = its plan's first bill is made straight away.</small></span></label>
            <label class="sw"><input type="checkbox" [(ngModel)]="s.autoApprove" /><span><b>Instant sign-up (no approval needed)</b><small>New schools can sign in straight away and start the trial. Off = you approve each school first.</small></span></label>
          }
          @case ('billing') {
            <div class="g3">
              <label class="fld"><span>Currency for your prices</span><input class="form-input" [(ngModel)]="s.currency" maxlength="3" placeholder="USD" /></label>
              <label class="fld"><span>Yearly saving %</span><input class="form-input" type="number" min="0" max="90" [(ngModel)]="s.yearlyDiscountPercent" /></label>
              <label class="fld"><span>Invoice due after (days)</span><input class="form-input" type="number" min="0" max="90" [(ngModel)]="s.invoiceDueDays" /></label>
            </div>
            <div class="g3">
              <label class="fld"><span>Tax name</span><input class="form-input" [(ngModel)]="s.taxLabel" maxlength="20" placeholder="GST, VAT…" /></label>
              <label class="fld"><span>Tax %</span><input class="form-input" type="number" min="0" max="50" [(ngModel)]="s.taxPercent" /></label>
              <label class="fld"><span>Grace days before "late"</span><input class="form-input" type="number" min="0" max="180" [(ngModel)]="s.graceDays" /></label>
            </div>
            <label class="sw"><input type="checkbox" [(ngModel)]="s.autoSuspend" /><span><b>Suspend schools automatically when payment is late</b><small>Off = they are marked "Payment late" and you decide</small></span></label>
            <p class="muted"><app-icon name="info" [size]="13" /> Billing runs by itself every night: it ends trials, makes invoices for new periods and marks late payers.</p>
          }
        }
      </div>
    } @else { <div class="empty"><div class="loader-sm"></div></div> }
  `,
  styles: [PA_STYLES, `
    .tabs { margin-bottom: 12px; }
    .box { border-radius: 18px; }
    .sub { font-size: 14px; margin: 18px 0 10px; }
    .faq { padding: 10px; border-radius: 12px; border: 1px solid var(--border-light); margin-bottom: 8px; display: flex; flex-direction: column; gap: 6px; }
    .fq { display: flex; gap: 6px; } .fq input { flex: 1; font-weight: 700; }
    .ib { width: 34px; height: 34px; border: 0; border-radius: 9px; background: var(--bg-muted); cursor: pointer; display: grid; place-items: center; color: var(--text-muted); }
    .ib:first-of-type app-icon { transform: rotate(90deg); }
    .prod { padding: 12px; border-radius: 14px; border: 1px solid var(--border-light); margin-bottom: 10px; }
    .muted { display: flex; gap: 6px; align-items: center; }
  `],
})
export class PlatformSettingsComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private plans = inject(PlatformPlanService);
  readonly sec = signal<Sec>('home');
  readonly busy = signal(false);
  s: any = null;

  ngOnInit(): void { this.api.get<any>('/platform/settings').subscribe((r: any) => (this.s = structuredClone(r?.data ?? r))); }

  move(i: number, d: number): void { const f = this.s.home.faq; [f[i + d], f[i]] = [f[i], f[i + d]]; }

  save(): void {
    const s = this.s;
    const body = {
      brandName: s.brandName, tagline: s.tagline, currency: String(s.currency || '').toUpperCase(), trialDays: Number(s.trialDays), trialAllModules: !!s.trialAllModules, billAfterTrial: !!s.billAfterTrial,
      autoApprove: !!s.autoApprove, yearlyDiscountPercent: Number(s.yearlyDiscountPercent), taxPercent: Number(s.taxPercent), taxLabel: s.taxLabel,
      invoiceDueDays: Number(s.invoiceDueDays), graceDays: Number(s.graceDays), autoSuspend: !!s.autoSuspend,
      home: { ...s.home, faq: s.home.faq.filter((f: any) => f.q?.trim() && f.a?.trim()) },
      products: s.products, tuition: { ...s.tuition, currency: String(s.tuition.currency || '').toUpperCase(), commissionPercent: Number(s.tuition.commissionPercent) || 0 },
    };
    this.busy.set(true);
    this.api.patch<any>('/platform/settings', body).subscribe({
      next: (r: any) => { this.busy.set(false); this.s = structuredClone(r?.data ?? r); this.plans.catalog(true).subscribe(); this.toast.success('Saved', 'The home page shows the changes now.'); },
      error: e => { this.busy.set(false); this.toast.error('Could not save', errMsg(e)); },
    });
  }
}
