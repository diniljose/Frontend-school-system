import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { ApiService } from '../../core/services/api.service';
import { IconComponent } from '../../shared/components/icon.component';
import { MyClassStore } from './my-class.store';
import { MyChildPickerComponent } from './my-child-picker.component';
import { AchievementListComponent, ACH_CATEGORIES } from './achievement-list.component';
import { MY_STYLES } from './my-shared';

/** Everything the child has done well, from the school's records and from what teachers add. */
@Component({
  selector: 'app-my-achievements',
  standalone: true,
  imports: [IconComponent, MyChildPickerComponent, AchievementListComponent],
  template: `
    <header class="mhead">
      <div><h1>{{ first() ? first() + '’s achievements' : 'Achievements' }}</h1><p>Prizes, events and milestones</p></div>
      <app-my-child-picker />
    </header>
    @if (d(); as D) {
      @if (D.items.length) {
        <div class="chips" role="group" aria-label="Show">
          <button type="button" [class.on]="cat() === ''" (click)="cat.set('')">All <i>{{ D.items.length }}</i></button>
          @for (c of cats(); track c.value) { <button type="button" [class.on]="cat() === c.value" (click)="cat.set(c.value)">{{ c.label }} <i>{{ c.n }}</i></button> }
        </div>
      }
      <app-achievement-list [items]="shown()" emptyTitle="No achievements yet"
        [emptyText]="(first() || 'Your child') + '’s prizes, school events and milestones show here as they happen.'" />
    } @else if (loading()) { <div class="sk"></div> }
    @else if (failed()) {
      <div class="card empty"><span class="ei"><app-icon name="info" [size]="24" /></span><b>Couldn’t load achievements</b><button class="btn btn-secondary btn-sm" (click)="load()">Try again</button></div>
    }
  `,
  styles: [MY_STYLES + `
    .chips { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 12px; }
    .chips button { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 999px; border: 1px solid var(--border); background: var(--bg-surface); font-size: 13.5px; font-weight: 600; color: var(--text-secondary); cursor: pointer; }
    .chips button.on { background: var(--primary); border-color: var(--primary); color: #fff; }
    .chips i { font-style: normal; font-size: 12px; opacity: .8; }
  `],
})
export class MyAchievementsComponent implements OnInit {
  store = inject(MyClassStore);
  private api = inject(ApiService);
  d = signal<any | null>(null);
  loading = signal(true);
  failed = signal(false);
  cat = signal('');
  private lastFor = '_';
  first = computed(() => (this.d()?.student?.name || '').split(' ')[0]);
  cats = computed(() => ACH_CATEGORIES.map(c => ({ ...c, n: (this.d()?.items || []).filter((i: any) => i.category === c.value).length })).filter(c => c.n));
  shown = computed(() => (this.d()?.items || []).filter((i: any) => !this.cat() || i.category === this.cat()));

  constructor() {
    effect(() => { const id = this.store.childId(); if (id !== this.lastFor) { this.lastFor = id; this.load(); } });
  }
  ngOnInit(): void { this.store.load(); }
  load() {
    this.loading.set(true); this.failed.set(false);
    const id = this.store.childId();
    this.api.get<any>('/my-growth/achievements', id ? { studentId: id } : {}).subscribe({
      next: (r) => { this.d.set(r?.data ?? r); this.loading.set(false); },
      error: () => { this.loading.set(false); this.failed.set(true); },
    });
  }
}
