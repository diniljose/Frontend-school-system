import { Component, OnInit, inject } from '@angular/core';
import { IconComponent } from '../../shared/components/icon.component';
import { AuthService } from '../../core/services/auth.service';
import { MyClassStore, initials } from './my-class.store';
import { MyChildPickerComponent } from './my-child-picker.component';
import { MY_STYLES } from './my-shared';

/** A student's subjects and who teaches each one, for their own class only. */
@Component({
  selector: 'app-my-subjects',
  standalone: true,
  imports: [IconComponent, MyChildPickerComponent],
  template: `
    <header class="mhead">
      <div>
        <h1>{{ auth.userRole() === 'parent' ? 'Subjects' : 'My subjects' }}</h1>
        @if (store.data(); as d) { <p>{{ store.classLabel(d) || 'No class yet' }}@if (d.academicYear) { · {{ d.academicYear.name }} }</p> }
      </div>
      <app-my-child-picker />
    </header>

    @if (store.data(); as d) {
      @if (!d.class) {
        <div class="card empty"><span class="ei"><app-icon name="book-open" [size]="24" /></span><b>Not in a class yet</b>Subjects show here once the school places {{ who() }} in a class.</div>
      } @else {
        @if (d.classTeacher; as ct) {
          <section class="ct card">
            <span class="av big">@if (ct.photo) { <img [src]="ct.photo" alt="" /> } @else { {{ ini(ct.name) }} }</span>
            <div><small>Class teacher</small><b>{{ ct.name }}</b>@if (ct.designation) { <span class="muted">{{ ct.designation }}</span> }</div>
          </section>
        }
        @if (d.subjects.length) {
          <div class="grid">
            @for (s of d.subjects; track s._id) {
              <article class="sub card">
                <div class="st">
                  <span class="code">{{ s.code || s.name.slice(0, 3).toUpperCase() }}</span>
                  <b>{{ s.name }}</b>
                </div>
                <div class="tr">
                  @if (s.teacher; as t) {
                    <span class="av">@if (t.photo) { <img [src]="t.photo" alt="" /> } @else { {{ ini(t.name) }} }</span>
                    <span><small>Teacher</small>{{ t.name }}</span>
                  } @else { <span class="muted small">Teacher not assigned yet</span> }
                </div>
              </article>
            }
          </div>
        } @else {
          <div class="card empty"><span class="ei"><app-icon name="book-open" [size]="24" /></span><b>No subjects yet</b>The school hasn’t added subjects for {{ store.classLabel(d) }}.</div>
        }
      }
    } @else if (store.failed()) {
      <div class="card empty"><span class="ei"><app-icon name="info" [size]="24" /></span><b>Couldn’t load subjects</b><button class="btn btn-secondary btn-sm" (click)="store.load(undefined, true)">Try again</button></div>
    } @else {
      <div class="grid"><div class="sk"></div><div class="sk"></div><div class="sk"></div></div>
    }
  `,
  styles: [MY_STYLES + `
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 14px; }
    .ct { display: flex; align-items: center; gap: 14px; margin-bottom: 16px; }
    .ct small, .tr small { display: block; color: var(--text-muted); font-size: 12px; }
    .ct b { display: block; font-size: 16px; } .ct .muted { font-size: 13px; }
    .av.big { width: 48px; height: 48px; font-size: 16px; }
    .sub { display: flex; flex-direction: column; gap: 14px; }
    .st { display: flex; align-items: center; gap: 10px; } .st b { font-size: 16px; }
    .code { display: inline-grid; place-items: center; min-width: 44px; height: 32px; padding: 0 8px; border-radius: 9px; background: color-mix(in srgb, var(--primary) 10%, var(--bg-surface)); color: var(--primary); font-weight: 700; font-size: 12px; letter-spacing: .03em; }
    .tr { display: flex; align-items: center; gap: 10px; padding-top: 12px; border-top: 1px solid var(--border); font-size: 14px; }
    .tr .av { width: 32px; height: 32px; font-size: 12px; }
    .small { font-size: 13px; }
  `],
})
export class MySubjectsComponent implements OnInit {
  store = inject(MyClassStore);
  auth = inject(AuthService);
  ini = initials;
  who() { return this.auth.userRole() === 'parent' ? (this.store.data()?.student?.name || 'your child') : 'you'; }
  ngOnInit(): void { this.store.load(); }
}
