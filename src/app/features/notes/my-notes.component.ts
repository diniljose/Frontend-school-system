import { Component, OnInit, effect, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon.component';
import { MyClassStore } from '../my/my-class.store';
import { MyChildPickerComponent } from '../my/my-child-picker.component';
import { MY_STYLES } from '../my/my-shared';
import { openNoteFile } from './note-files';

/** Class notes for students and parents: what was taught, by subject and day. */
@Component({
  selector: 'app-my-notes',
  standalone: true,
  imports: [DatePipe, IconComponent, MyChildPickerComponent],
  template: `
    <header class="mhead">
      <div><h1>Class notes</h1><p>{{ store.data()?.children?.length && d()?.student?.name ? 'Notes shared with ' + first() + '’s class' : 'Notes your teachers share after lessons' }}</p></div>
      <app-my-child-picker />
    </header>
    @if (d(); as D) {
      @if (D.subjects.length) {
        <div class="chips" role="group" aria-label="Subjects">
          <button type="button" [class.on]="!subject()" (click)="setSubject('')">All</button>
          @for (s of D.subjects; track s._id) { <button type="button" [class.on]="subject() === s._id" (click)="setSubject(s._id)">{{ s.name }} <i>{{ s.count }}</i></button> }
        </div>
      }
      @for (n of items(); track n._id) {
        <article class="card note">
          <span class="dt"><b>{{ n.date | date:'d' }}</b><small>{{ n.date | date:'MMM' }}</small></span>
          <div class="nm">
            <b>{{ n.title }}</b>
            <small>{{ n.subjectName }} · {{ n.date | date:'EEEE' }}@if (n.createdByName) { · {{ n.createdByName }} }</small>
            @if (n.description) { <p>{{ n.description }}</p> }
            <div class="files">
              @for (f of n.files; track f.media) {
                <button type="button" class="file" (click)="open(n, f)"><app-icon [name]="f.kind === 'pdf' ? 'file' : 'image'" [size]="15" /> {{ f.name || (f.kind === 'pdf' ? 'Notes.pdf' : 'Picture') }}</button>
              }
            </div>
          </div>
        </article>
      } @empty {
        <div class="card empty"><span class="ei"><app-icon name="book" [size]="24" /></span><b>No notes yet</b>When teachers share notes after a lesson, they show here.</div>
      }
      @if (items().length < total()) { <button type="button" class="btn btn-ghost more" (click)="more()">Show older notes</button> }
    } @else if (loading()) { <div class="sk"></div> }
  `,
  styles: [MY_STYLES + `
    .chips { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 12px; }
    .chips button { display: inline-flex; gap: 6px; align-items: center; padding: 6px 12px; border-radius: 999px; border: 1px solid var(--border); background: var(--bg-surface); font-size: 13.5px; font-weight: 600; color: var(--text-secondary); cursor: pointer; }
    .chips button.on { background: var(--primary); border-color: var(--primary); color: #fff; } .chips i { font-style: normal; font-size: 12px; opacity: .8; }
    .note { display: flex; gap: 14px; align-items: flex-start; margin-bottom: 10px; padding: 14px 16px; }
    .dt { display: flex; flex-direction: column; align-items: center; width: 46px; padding: 6px 0; border-radius: 10px; background: color-mix(in srgb, var(--primary) 10%, transparent); color: var(--primary); flex-shrink: 0; }
    .dt b { font-size: 18px; line-height: 1; } .dt small { font-size: 11.5px; font-weight: 700; text-transform: uppercase; }
    .nm { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; } .nm b { font-size: 15px; } .nm small { font-size: 12.5px; color: var(--text-secondary); }
    .nm p { margin: 4px 0 0; font-size: 14px; line-height: 1.5; white-space: pre-line; }
    .files { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .file { display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 6px 12px; border-radius: 999px; border: 1px solid var(--border); background: var(--bg-surface); font-size: 13px; font-weight: 600; cursor: pointer; color: var(--text-primary); }
    .file:hover { border-color: var(--primary); color: var(--primary); }
    .more { display: block; margin: 0 auto; }
  `],
})
export class MyNotesComponent implements OnInit {
  store = inject(MyClassStore);
  private api = inject(ApiService);
  private toast = inject(ToastService);
  d = signal<any | null>(null);
  items = signal<any[]>([]);
  total = signal(0);
  loading = signal(true);
  subject = signal('');
  private page = 1;
  private lastFor = '_';
  constructor() { effect(() => { const id = this.store.childId(); if (id !== this.lastFor) { this.lastFor = id; this.load(); } }); }
  ngOnInit(): void { this.store.load(); }
  first() { return String(this.d()?.student?.name || '').split(' ')[0]; }
  setSubject(id: string) { this.subject.set(id); this.load(); }
  private params(page: number) { const id = this.store.childId(); return { ...(id ? { studentId: id } : {}), ...(this.subject() ? { subject: this.subject() } : {}), page }; }
  load() {
    this.page = 1; this.loading.set(true);
    this.api.get<any>('/my-notes', this.params(1)).subscribe({
      next: (r) => { const d = r?.data ?? r; this.d.set(d); this.items.set(d.items || []); this.total.set(d.total || 0); this.loading.set(false); },
      error: () => { this.loading.set(false); this.d.set({ subjects: [], items: [] }); this.items.set([]); },
    });
  }
  more() { this.page++; this.api.get<any>('/my-notes', this.params(this.page)).subscribe({ next: (r) => this.items.set([...this.items(), ...((r?.data ?? r).items || [])]) }); }
  open(n: any, f: any) {
    const id = this.store.childId();
    openNoteFile(this.api, this.toast, `/my-notes/${n._id}/files/${f.media}${id ? '?studentId=' + id : ''}`);
  }
}
