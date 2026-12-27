import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MyClassStore } from './my-class.store';

/** Parents with more than one child choose whose page they are looking at. */
@Component({
  selector: 'app-my-child-picker',
  standalone: true,
  imports: [FormsModule],
  template: `
    @if ((store.data()?.children?.length || 0) > 1) {
      <label class="kid">Showing
        <select class="form-select" [ngModel]="store.childId() || store.data()?.student?._id" (ngModelChange)="store.pickChild($event)" name="child" aria-label="Choose your child">
          @for (c of store.data()!.children!; track c._id) { <option [value]="c._id">{{ c.name }}</option> }
        </select>
      </label>
    }
  `,
  styles: [`.kid { display: flex; align-items: center; gap: 8px; font-size: 13.5px; color: var(--text-secondary); } .kid select { min-width: 180px; }`],
})
export class MyChildPickerComponent { store = inject(MyClassStore); }
