import { Component, EventEmitter, Input, Output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { IconComponent } from '../../shared/components/icon.component';

export const ACH_CATEGORIES: { value: string; label: string; icon: string }[] = [
  { value: 'academic', label: 'Studies', icon: 'book' },
  { value: 'competition', label: 'Competition', icon: 'target' },
  { value: 'sports', label: 'Sports', icon: 'award' },
  { value: 'arts', label: 'Arts & culture', icon: 'palette' },
  { value: 'leadership', label: 'Leadership', icon: 'star' },
  { value: 'service', label: 'Helping others', icon: 'users' },
  { value: 'other', label: 'Other', icon: 'sparkles' },
];
export const ACH_LEVELS: { value: string; label: string }[] = [
  { value: 'class', label: 'Class' }, { value: 'school', label: 'School' }, { value: 'inter_school', label: 'Inter-school' },
  { value: 'district', label: 'District' }, { value: 'state', label: 'State' }, { value: 'national', label: 'National' }, { value: 'international', label: 'International' },
];
const SOURCE: Record<string, string> = { staff: 'Added by the school', events: 'From school events', results: 'From exam results', attendance: 'From attendance' };

/** The list of achievements, shared by the family page and the staff student profile. */
@Component({
  selector: 'app-achievement-list',
  standalone: true,
  imports: [IconComponent, DatePipe],
  template: `
    @if (items.length) {
      <ol class="ach">
        @for (a of items; track a._id) {
          <li class="card a" [attr.data-cat]="a.category">
            <span class="ic"><app-icon [name]="icon(a.category)" [size]="18" /></span>
            <span class="body">
              <b>{{ a.title }}</b>
              <small class="meta">@if (a.position) { {{ a.position }} · }{{ level(a.level) }} · {{ a.date | date:'d MMM y' }}</small>
              @if (a.description) { <p>{{ a.description }}</p> }
              <small class="src">{{ source(a) }}@if (a.addedBy) { ({{ a.addedBy }}) }</small>
              @if (a.certificateUrl) { <a class="cert" [href]="a.certificateUrl" target="_blank" rel="noopener noreferrer"><app-icon name="file" [size]="14" /> Certificate</a> }
            </span>
            @if (canDelete && a.source === 'staff') { <button type="button" class="del" (click)="remove.emit(a)" [attr.aria-label]="'Remove ' + a.title"><app-icon name="trash" [size]="15" /></button> }
          </li>
        }
      </ol>
    } @else {
      <div class="card none"><app-icon name="award" [size]="22" /><b>{{ emptyTitle }}</b><span>{{ emptyText }}</span></div>
    }
  `,
  styles: [`
    .ach { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
    .card { background: var(--bg-surface); border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 14px 16px; }
    .a { display: flex; gap: 14px; align-items: flex-start; }
    .ic { display: grid; place-items: center; width: 40px; height: 40px; flex-shrink: 0; border-radius: 12px; background: color-mix(in srgb, var(--primary) 10%, var(--bg-surface)); color: var(--primary); }
    [data-cat=sports] .ic { background: color-mix(in srgb, var(--success-base) 12%, var(--bg-surface)); color: var(--success-base); }
    [data-cat=competition] .ic, [data-cat=leadership] .ic { background: color-mix(in srgb, var(--warning-base) 14%, var(--bg-surface)); color: var(--warning-base); }
    .body { flex: 1; min-width: 0; } .body b { display: block; font-size: 15px; } .meta { display: block; color: var(--text-secondary); font-size: 13px; margin-top: 2px; }
    .body p { margin: 6px 0 0; font-size: 14px; color: var(--text-secondary); line-height: 1.45; }
    .src { display: block; margin-top: 6px; font-size: 12px; color: var(--text-muted); }
    .cert { display: inline-flex; align-items: center; gap: 5px; margin-top: 6px; font-size: 13px; font-weight: 600; color: var(--primary); text-decoration: none; }
    .del { display: grid; place-items: center; width: 30px; height: 30px; border: 0; border-radius: 8px; background: none; color: var(--text-muted); cursor: pointer; }
    .del:hover { background: var(--bg-secondary); color: var(--danger-base); }
    .none { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 34px 20px; text-align: center; color: var(--text-secondary); font-size: 14px; }
    .none app-icon { color: var(--text-muted); } .none b { color: var(--text-primary); font-size: 15.5px; }
  `],
})
export class AchievementListComponent {
  @Input() items: any[] = [];
  @Input() canDelete = false;
  @Input() emptyTitle = 'No achievements yet';
  @Input() emptyText = 'Prizes, events and milestones will show here.';
  @Output() remove = new EventEmitter<any>();
  icon(c: string) { return ACH_CATEGORIES.find(x => x.value === c)?.icon || 'sparkles'; }
  level(l: string) { return ACH_LEVELS.find(x => x.value === l)?.label || 'School'; }
  source(a: any) { return SOURCE[a.source] || ''; }
}
