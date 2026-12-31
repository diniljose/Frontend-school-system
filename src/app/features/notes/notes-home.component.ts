import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon.component';
import { SidePanelComponent } from '../../shared/components/side-panel.component';
import { openNoteFile, fileSize } from './note-files';

import { ConfirmService } from '../../core/services/confirm.service';
interface Up { id?: string; name: string; kind: string; size: number; pages?: number; busy?: boolean; error?: string }

/** Class notes for staff: share what was taught (PDFs, photos of the board, a short summary). */
@Component({
  selector: 'app-notes-home',
  standalone: true,
  imports: [FormsModule, DatePipe, IconComponent, SidePanelComponent],
  template: `
    <div class="page-header">
      <div><h1>Class notes</h1><p>Share the day's notes with a class. Students and parents read them in their app.</p></div>
      <button type="button" class="btn btn-primary" (click)="openNew()"><app-icon name="plus" [size]="16" [stroke]="2.25" /> Share notes</button>
    </div>

    <div class="filters">
      <input class="form-input" [(ngModel)]="search" (ngModelChange)="load()" placeholder="Search notes" aria-label="Search notes" />
      <select class="form-select" [(ngModel)]="pick" (ngModelChange)="load()" aria-label="Class and subject">
        <option value="">All my classes</option>
        @for (c of choices(); track c.key) { <option [value]="c.key">{{ c.label }}</option> }
      </select>
    </div>

    @if (loading()) { <div class="card empty-state">Loading…</div> }
    @else if (!items().length) {
      <div class="card empty-state"><app-icon name="book" [size]="28" /><b>No class notes yet</b><span>Press "Share notes" after a lesson. Upload a PDF or photos of the pages, or just type a summary.</span></div>
    } @else {
      <div class="list">
        @for (n of items(); track n._id) {
          <article class="card row">
            <span class="dt"><b>{{ n.date | date:'d' }}</b><small>{{ n.date | date:'MMM' }}</small></span>
            <div class="main">
              <b>{{ n.title }}</b>
              <small>{{ n.className }}@if (n.sections.length) { {{ ' ' + n.sections.join(', ') }} } · {{ n.subjectName }} · {{ n.createdByName }}</small>
              @if (n.description) { <p>{{ n.description }}</p> }
              <div class="files">
                @for (f of n.files; track f.media) {
                  <button type="button" class="file" (click)="open(n, f)"><app-icon [name]="f.kind === 'pdf' ? 'file' : 'image'" [size]="14" /> {{ f.name || (f.kind === 'pdf' ? 'Notes.pdf' : 'Picture') }}</button>
                }
              </div>
            </div>
            @if (n.canEdit) {
              <div class="acts">
                <button type="button" class="btn btn-ghost btn-sm" (click)="edit(n)" [attr.aria-label]="'Edit ' + n.title"><app-icon name="edit" [size]="15" /></button>
                <button type="button" class="btn btn-ghost btn-sm" (click)="remove(n)" [attr.aria-label]="'Delete ' + n.title"><app-icon name="trash" [size]="15" /></button>
              </div>
            }
          </article>
        }
      </div>
      @if (items().length < total()) { <button type="button" class="btn btn-ghost" (click)="more()">Show older notes</button> }
    }

    <app-side-panel [open]="formOpen()" (closed)="formOpen.set(false)" [title]="f.id ? 'Edit class notes' : 'Share class notes'" width="560px">
      <div class="form">
        @if (!f.id) {
          <label>Class and subject
            <select class="form-select" [(ngModel)]="f.pick" (ngModelChange)="pickChanged()">
              <option value="">Choose…</option>
              @for (c of choices(); track c.key) { <option [value]="c.key">{{ c.label }}</option> }
            </select>
          </label>
          @if (pickSections().length) {
            <div class="secs"><small>Sections</small>
              @if (canWhole()) { <button type="button" class="chip" [class.on]="!f.sections.length" (click)="f.sections = []">Whole class</button> }
              @for (s of pickSections(); track s) { <button type="button" class="chip" [class.on]="f.sections.includes(s)" (click)="toggleSection(s)">{{ s }}</button> }
            </div>
          }
        }
        <label>Title <input class="form-input" [(ngModel)]="f.title" maxlength="200" placeholder="e.g. Photosynthesis – lesson 2" /></label>
        <label>Lesson date <input type="date" class="form-input" [(ngModel)]="f.date" [max]="maxDate" /></label>
        <label>Notes or summary (optional) <textarea class="form-input" rows="4" [(ngModel)]="f.description" maxlength="5000" placeholder="What was covered, homework, pages to read…"></textarea></label>

        <label class="drop">
          <input type="file" multiple accept="application/pdf,image/png,image/jpeg,image/webp" (change)="addFiles($event)" hidden />
          <app-icon name="upload" [size]="20" /><b>Add PDFs or photos</b><small>PDF up to 15 MB, pictures up to 5 MB, up to 10 files</small>
        </label>
        @if (ups().length) {
          <ul class="ups">
            @for (u of ups(); track $index; let i = $index) {
              <li [class.err]="!!u.error">
                <app-icon [name]="u.kind === 'pdf' ? 'file' : 'image'" [size]="15" />
                <span class="un">{{ u.name }}<small>{{ u.busy ? 'Uploading…' : u.error || (size(u.size) + (u.pages ? ' · ' + u.pages + ' pages' : '')) }}</small></span>
                <button type="button" class="btn btn-ghost btn-sm" (click)="dropFile(i)" [attr.aria-label]="'Remove ' + u.name"><app-icon name="x" [size]="14" /></button>
              </li>
            }
          </ul>
        }
        <p class="muted small">Only students of this class and their parents can open these files. The words in them are read on your school's server, so you can turn the notes into questions later.</p>
        <button type="button" class="btn btn-primary" (click)="save()" [disabled]="saving() || uploading()">{{ saving() ? 'Saving…' : (f.id ? 'Save changes' : 'Share with the class') }}</button>
      </div>
    </app-side-panel>
  `,
  styles: [`
    .filters { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; } .filters .form-input { flex: 1 1 220px; max-width: 340px; } .filters .form-select { width: auto; }
    .list { display: flex; flex-direction: column; gap: 8px; margin-bottom: 12px; }
    .row { display: flex; gap: 14px; align-items: flex-start; padding: 14px 16px; }
    .dt { display: flex; flex-direction: column; align-items: center; width: 46px; padding: 6px 0; border-radius: 10px; background: color-mix(in srgb, var(--primary) 10%, transparent); color: var(--primary); flex-shrink: 0; }
    .dt b { font-size: 18px; line-height: 1; } .dt small { font-size: 11.5px; font-weight: 700; text-transform: uppercase; }
    .main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; } .main b { font-size: 15px; } .main small { font-size: 12.5px; color: var(--text-secondary); }
    .main p { margin: 4px 0 0; font-size: 13.5px; color: var(--text-secondary); white-space: pre-line; }
    .files { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
    .file { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 999px; border: 1px solid var(--border); background: var(--bg-surface); font-size: 12.5px; font-weight: 600; cursor: pointer; color: var(--text-primary); }
    .file:hover { border-color: var(--primary); color: var(--primary); }
    .acts { display: flex; gap: 2px; }
    .form { display: flex; flex-direction: column; gap: 12px; }
    .form label { display: flex; flex-direction: column; gap: 5px; font-size: 13px; font-weight: 600; color: var(--text-secondary); }
    .secs { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; } .secs small { font-size: 12.5px; font-weight: 600; color: var(--text-secondary); margin-right: 4px; }
    .chip { padding: 5px 12px; border-radius: 999px; border: 1px solid var(--border); background: var(--bg-surface); font-size: 13px; font-weight: 600; cursor: pointer; color: var(--text-secondary); }
    .chip.on { background: var(--primary); border-color: var(--primary); color: #fff; }
    .form .drop { flex-direction: column; align-items: center; gap: 4px; padding: 18px; border: 2px dashed var(--border); border-radius: 14px; cursor: pointer; text-align: center; }
    .form .drop:hover { border-color: var(--primary); color: var(--primary); } .drop small { font-weight: 400; font-size: 12px; color: var(--text-muted); }
    .ups { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
    .ups li { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 1px solid var(--border); border-radius: 10px; font-size: 13.5px; }
    .ups li.err { border-color: var(--danger-base); } .un { flex: 1; min-width: 0; display: flex; flex-direction: column; overflow: hidden; text-overflow: ellipsis; } .un small { color: var(--text-muted); font-size: 12px; }
    .muted { color: var(--text-muted); } .small { font-size: 12.5px; margin: 0; }
  `],
})
export class NotesHomeComponent implements OnInit {
  private readonly confirmBox = inject(ConfirmService);
  private api = inject(ApiService);
  private toast = inject(ToastService);
  items = signal<any[]>([]);
  total = signal(0);
  loading = signal(true);
  search = ''; pick = '';
  private page = 1;
  places = signal<{ all: boolean; places: any[] }>({ all: false, places: [] });
  classes = signal<any[]>([]);
  subjects = signal<any[]>([]);
  size = fileSize;
  maxDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

  ngOnInit(): void {
    this.load();
    this.api.get<any>('/tests/places').subscribe({
      next: async (r) => {
        const pl = r?.data ?? r; this.places.set(pl);
        if (pl.all) {
          const [c, s]: any[] = await Promise.all([firstValueFrom(this.api.get<any>('/classes')), firstValueFrom(this.api.get<any>('/subjects', { limit: 500 }))]);
          this.classes.set(c?.data?.data || c?.data || c || []); this.subjects.set(s?.data?.data || s?.data || s || []);
        }
      },
    });
  }
  /** class + subject pairs this person can share notes for */
  choices = computed(() => {
    const pl = this.places();
    if (pl.all) return this.classes().flatMap((c: any) => {
      const ids = (c.subjects || []).map((x: any) => String(x?._id || x));
      return this.subjects().filter((s: any) => !ids.length || ids.includes(String(s._id))).map((s: any) => ({ key: `${c._id}|${s._id}`, label: `${c.name} · ${s.name}`, sections: (c.sections || []).map((x: any) => x.name || x), whole: true }));
    });
    const map = new Map<string, any>();
    for (const p of pl.places) for (const s of p.subjects) {
      const k = `${p.classId}|${s._id}`; const cur = map.get(k) || { key: k, label: `${p.className} · ${s.name}`, sections: [] as string[], whole: false };
      if (p.section) cur.sections.push(p.section); else cur.whole = true; map.set(k, cur);
    }
    return [...map.values()];
  });

  private loadTimer: any;
  load() {
    clearTimeout(this.loadTimer);
    this.loadTimer = setTimeout(() => {
      this.page = 1;
      const [cls, subject] = this.pick ? this.pick.split('|') : [];
      this.api.get<any>('/notes', { search: this.search || undefined, class: cls, subject }).subscribe({
        next: (r) => { const d = r?.data ?? r; this.items.set(d.items || []); this.total.set(d.total || 0); this.loading.set(false); },
        error: () => { this.items.set([]); this.loading.set(false); },
      });
    }, this.search ? 300 : 0);
  }
  more() {
    this.page++;
    const [cls, subject] = this.pick ? this.pick.split('|') : [];
    this.api.get<any>('/notes', { search: this.search || undefined, class: cls, subject, page: this.page }).subscribe({ next: (r) => this.items.set([...this.items(), ...((r?.data ?? r).items || [])]) });
  }
  open(n: any, f: any) { openNoteFile(this.api, this.toast, `/notes/${n._id}/files/${f.media}`); }

  // ── form
  formOpen = signal(false);
  saving = signal(false);
  ups = signal<Up[]>([]);
  uploading = computed(() => this.ups().some(u => u.busy));
  f: { id?: string; pick: string; sections: string[]; title: string; date: string; description: string } = this.blank();
  private blank() { return { pick: '', sections: [] as string[], title: '', date: new Date().toISOString().slice(0, 10), description: '' }; }
  openNew() { this.f = this.blank(); if (this.pick) { this.f.pick = this.pick; this.pickChanged(); } this.ups.set([]); this.formOpen.set(true); }
  edit(n: any) {
    this.f = { id: n._id, pick: `${n.class}|${n.subject}`, sections: [...n.sections], title: n.title, date: String(n.date).slice(0, 10), description: n.description || '' };
    this.ups.set(n.files.map((x: any) => ({ id: x.media, name: x.name, kind: x.kind, size: x.size, pages: x.pages })));
    this.formOpen.set(true);
  }
  pickSections() { return this.choices().find(c => c.key === this.f.pick)?.sections || []; }
  canWhole() { return !!this.choices().find(c => c.key === this.f.pick)?.whole; }
  pickChanged() { const c = this.choices().find(x => x.key === this.f.pick); this.f.sections = c && !c.whole ? [...c.sections] : []; }
  toggleSection(s: string) { this.f.sections = this.f.sections.includes(s) ? this.f.sections.filter(x => x !== s) : [...this.f.sections, s]; }

  addFiles(ev: Event) {
    const input = ev.target as HTMLInputElement; const files = Array.from(input.files || []); input.value = '';
    for (const file of files) {
      if (this.ups().length >= 10) { this.toast.error('A note can have up to 10 files.'); break; }
      const pdf = file.type === 'application/pdf';
      if (!pdf && !/^image\/(png|jpe?g|webp)$/.test(file.type)) { this.toast.error(`${file.name}: use a PDF or a PNG, JPG or WEBP picture.`); continue; }
      if (file.size > (pdf ? 15 : 5) * 1024 * 1024) { this.toast.error(`${file.name} is too big (${pdf ? '15' : '5'} MB at most).`); continue; }
      const u: Up = { name: file.name, kind: pdf ? 'pdf' : 'image', size: file.size, busy: true };
      this.ups.set([...this.ups(), u]);
      const fd = new FormData(); fd.append('file', file, file.name);
      this.api.post<any>('/notes/files', fd).subscribe({
        next: (r) => { const d = r?.data ?? r; Object.assign(u, { id: d._id, pages: d.pages, busy: false }); this.ups.set([...this.ups()]); },
        error: (e) => { Object.assign(u, { busy: false, error: e?.error?.message || 'Could not upload' }); this.ups.set([...this.ups()]); },
      });
    }
  }
  dropFile(i: number) { this.ups.set(this.ups().filter((_, j) => j !== i)); }

  save() {
    if (!this.f.id && !this.f.pick) { this.toast.error('Choose the class and subject'); return; }
    if (!this.f.title.trim()) { this.toast.error('Give the notes a title'); return; }
    if (!this.canWhole() && !this.f.id && !this.f.sections.length) { this.toast.error('Choose at least one section'); return; }
    const files = this.ups().filter(u => u.id && !u.error).map(u => u.id);
    if (!files.length && !this.f.description.trim()) { this.toast.error('Add a file or write the notes'); return; }
    const [cls, subject] = this.f.pick.split('|');
    const body: any = { title: this.f.title.trim(), date: this.f.date, description: this.f.description, files, sections: this.f.sections };
    this.saving.set(true);
    const req = this.f.id ? this.api.put<any>(`/notes/${this.f.id}`, body) : this.api.post<any>('/notes', { ...body, class: cls, subject });
    req.subscribe({
      next: () => { this.saving.set(false); this.formOpen.set(false); this.toast.success(this.f.id ? 'Notes updated' : 'Shared with the class'); this.load(); },
      error: (e) => { this.saving.set(false); if (!e?.shownByApp) this.toast.error(e?.error?.message || 'Could not save the notes'); },
    });
  }
  async remove(n: any) {
    if (!(await this.confirmBox.ask({ title: `Delete "${n.title}" and its files? Students will no longer see it.`, danger: true, confirm: 'Delete' }))) return;
    this.api.delete<any>(`/notes/${n._id}`).subscribe({ next: () => { this.toast.success('Notes deleted'); this.load(); } });
  }
}
