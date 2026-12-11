import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../../shared/components/icon.component';
import { FeeInsightsComponent } from '../../shared/components/fee-insights.component';

/**
 * Fee Analytics: real figures from /fee-analytics, shown in the school's own currency
 * (the same panel as on the dashboard, given the full page).
 */
@Component({
  selector: 'app-fee-analytics',
  standalone: true,
  imports: [IconComponent, RouterLink, FeeInsightsComponent],
  template: `
    <div class="page-header">
      <div><h1>Fee Analytics</h1><p>Billed, collected and outstanding fees, by month, class, fee type and payment method</p></div>
      <a routerLink="/fees" class="btn btn-secondary"><app-icon name="chevron-left" [size]="16" /> Back</a>
    </div>
    <app-fee-insights />
  `,
})
export class FeeAnalyticsComponent {}
