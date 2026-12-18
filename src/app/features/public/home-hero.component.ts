import {
  ChangeDetectionStrategy, Component, ElementRef, NgZone, OnDestroy, OnInit,
  computed, inject, input, signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../../shared/components/icon.component';

@Component({
  selector: 'app-home-hero',
  standalone: true,
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home-hero.component.html',
  styleUrl: './home-hero.component.scss',
  host: { role: 'region', 'aria-labelledby': 'intro-head' },
})
export class HomeHeroComponent implements OnInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly zone = inject(NgZone);
  private readonly events = new AbortController();
  private readonly reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  private observer?: IntersectionObserver;
  private timer?: number;
  private visible = false;
  private frame = 0;

  readonly title = input('');
  readonly subtitle = input('');
  readonly badge = input('');
  readonly trialDays = input(14);
  readonly brand = input('EduCore');

  // Apply the new copy to the original catalog defaults only. Continue to honor
  // owner-edited fields, including an empty badge and a two-sentence headline.
  readonly badgeText = computed(() => this.badge() === 'Free for 14 days · No card needed'
    ? 'School management platform' : this.badge());
  readonly description = computed(() =>
    this.subtitle() === 'Attendance, fees, exams and messages — simple enough for everyone.'
      ? 'Take attendance, publish report cards and send fee receipts straight to families. All in one app.'
      : this.subtitle());
  readonly heading = computed(() => {
    const text = this.title()?.trim();
    if (!text || text === 'Your whole school. One happy app.') {
      return { lead: 'Your school,', accent: 'in sync.' };
    }
    const split = text.search(/\.\s+(?=\S)/);
    const index = split < 0 ? text.search(/,\s+(?=\S)/) : split;
    return index < 0
      ? { lead: text, accent: '' }
      : { lead: text.slice(0, index + 1), accent: text.slice(index + 1).trim() };
  });

  readonly examples = [
    { label: 'Report cards', icon: 'book-open', position: '50% 0%', alt: 'Teacher sharing results from class',
      sender: 'Class 5A', event: 'Report published', time: '12:30', title: 'Term report', message: 'Maya’s report is ready to view.' },
    { label: 'Attendance', icon: 'attendance', position: '50% 0%', alt: 'Teacher taking attendance on a tablet',
      sender: 'Class 5A', event: 'Attendance saved', time: '8:00', title: 'Attendance alert', message: 'Maya was marked absent today.' },
    { label: 'Fees', icon: 'fees', position: '100% 50%', alt: 'School office handing over a receipt',
      sender: 'School office', event: 'Payment recorded', time: '2:00', title: 'Fee receipt', message: 'Your fee receipt is ready.' },
  ];
  readonly selected = signal(0);
  readonly example = computed(() => this.examples[this.selected()]);
  readonly playing = signal(!this.reduced.matches);
  readonly initial = signal(true);

  ngOnInit(): void {
    this.zone.runOutsideAngular(() => {
      const { signal } = this.events;
      this.observer = new IntersectionObserver(([entry]) => {
        this.visible = entry.intersectionRatio >= 0.3;
        this.schedule();
      }, { threshold: [0, 0.3] });
      this.observer.observe(this.host);
      document.addEventListener('visibilitychange', () => this.schedule(), { signal });
      this.reduced.addEventListener('change', () => {
        this.host.style.removeProperty('--turn');
        this.zone.run(() => this.playing.set(!this.reduced.matches));
        this.schedule();
        this.scroll();
      }, { signal });
      this.host.addEventListener('pointermove', event => {
        if (event.pointerType === 'mouse' && !this.reduced.matches) {
          this.host.style.setProperty('--turn', (event.clientX / window.innerWidth - 0.5) * 6 + 'deg');
        }
      }, { signal });
      this.host.addEventListener('pointerleave', () => this.host.style.removeProperty('--turn'), { signal });
      window.addEventListener('scroll', () => this.scroll(), { passive: true, signal });
      this.scroll();
    });
  }

  private scroll(): void {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      const { top, height } = this.host.getBoundingClientRect();
      const progress = this.reduced.matches ? 0 : Math.min(1, Math.max(0, -top / height));
      this.host.style.setProperty('--fly', progress.toFixed(3));
    });
  }

  private schedule(): void {
    window.clearTimeout(this.timer);
    if (!this.playing() || !this.visible || document.hidden) return;
    this.timer = window.setTimeout(() => {
      this.zone.run(() => {
        this.initial.set(false);
        this.selected.update(i => (i + 1) % this.examples.length);
      });
      this.schedule();
    }, 7400);
  }

  select(i: number): void {
    this.playing.set(false);
    this.schedule();
    this.initial.set(false);
    this.selected.set(i);
  }

  togglePlay(): void {
    this.playing.update(playing => !playing);
    this.schedule();
  }

  down(): void {
    const target = document.getElementById('inside');
    target?.scrollIntoView({ behavior: this.reduced.matches ? 'instant' : 'smooth', block: 'start' });
    target?.focus({ preventScroll: true });
  }

  ngOnDestroy(): void {
    this.events.abort();
    this.observer?.disconnect();
    window.clearTimeout(this.timer);
    cancelAnimationFrame(this.frame);
  }
}
