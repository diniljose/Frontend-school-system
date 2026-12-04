import { Component, computed, inject } from '@angular/core';
import { AuthService } from '../../core/services/auth.service';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-access-denied',
  standalone: true,
  imports: [RouterLink],
  template: `
    <main class="access-denied">
      <div class="access-card">
        <h1>Access not available</h1>
        <p>Your role doesn’t have permission to open this page. Contact your school administrator if you need access.</p>
        @if (destination(); as route) {
          <a [routerLink]="route">Open an available page</a>
        }
        <button type="button" (click)="auth.logout()">Sign out</button>
      </div>
    </main>
  `,
  styles: [`
    .access-denied { min-height: 100vh; display: grid; place-items: center; padding: 24px; background: var(--bg-app, #f8fafc); }
    .access-card { max-width: 480px; padding: 32px; border: 1px solid var(--border-color, #e2e8f0); border-radius: 16px; background: var(--bg-surface, white); text-align: center; }
    h1 { margin: 0 0 12px; }
    p { margin: 0 0 20px; color: var(--text-secondary, #64748b); line-height: 1.6; }
    .access-card { display: grid; justify-items: center; gap: 12px; }
    a { color: var(--color-primary, #2563eb); font-weight: 600; }
    button { border: 0; border-radius: 8px; padding: 10px 16px; background: var(--color-primary, #2563eb); color: white; font: inherit; font-weight: 600; cursor: pointer; }
  `],
})
export class AccessDeniedComponent {
  auth = inject(AuthService);
  destination = computed(() => {
    const route = this.auth.defaultRoute();
    return route === '/access-denied' ? null : route;
  });
}
