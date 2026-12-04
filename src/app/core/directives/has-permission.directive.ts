import { Directive, effect, inject, Input, TemplateRef, ViewContainerRef } from '@angular/core';
import { AuthService } from '../services/auth.service';

@Directive({
  selector: '[appHasPermission]',
  standalone: true,
})
export class HasPermissionDirective {
  private readonly auth = inject(AuthService);
  private readonly templateRef = inject(TemplateRef<unknown>);
  private readonly viewContainer = inject(ViewContainerRef);
  private requiredPermissions: string[] = [];
  private visible = false;

  @Input({ required: true })
  set appHasPermission(permission: string | string[]) {
    this.requiredPermissions = Array.isArray(permission) ? permission : [permission];
    this.updateVisibility();
  }

  constructor() {
    effect(() => {
      this.auth.userRole();
      this.auth.userPermissions();
      this.updateVisibility();
    });
  }

  private updateVisibility(): void {
    const shouldShow = this.requiredPermissions.some(permission =>
      this.auth.hasPermission(permission),
    );

    if (shouldShow && !this.visible) {
      this.viewContainer.createEmbeddedView(this.templateRef);
      this.visible = true;
    } else if (!shouldShow && this.visible) {
      this.viewContainer.clear();
      this.visible = false;
    }
  }
}
