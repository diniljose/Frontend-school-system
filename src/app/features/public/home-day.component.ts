import {
  AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, NgZone, OnDestroy,
  computed, inject, input, signal, viewChild,
} from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { IconComponent } from '../../shared/components/icon.component';

// Each illustration occupies one cell of the original 3 × 3 sprite.
const moments = [
  {
    time: '8:00',
    title: 'The first roll call.',
    description: 'A teacher checks the class in from a phone.',
    image: 1,
    label: 'Morning register',
    action: 'Save attendance',
    notification: 'Class 5A',
    message: 'Ready for roll call',
    glow: '#085ef0',
    done: 'Attendance saved',
  },
  {
    time: '8:05',
    title: 'Parents hear it first.',
    description: 'A change to sports day reaches families before they leave home.',
    image: 2,
    label: 'School notice',
    action: 'Acknowledge',
    notification: 'Sports day',
    message: 'Meet at the main gate',
    glow: '#2256ca',
    done: 'Notice read',
  },
  {
    time: '12:30',
    title: 'Results in reach.',
    description: 'A parent can open the term report as soon as the teacher shares it.',
    image: 4,
    label: 'Term report',
    action: 'Save to phone',
    notification: 'Results ready',
    message: 'Your report is available',
    glow: '#184ff6',
    done: 'Report saved',
  },
  {
    time: '2:00',
    title: 'A receipt on hand.',
    description: 'The office records a payment. The receipt arrives on the parent’s phone.',
    image: 5,
    label: 'School fees',
    action: 'Save receipt',
    notification: 'Payment received',
    message: 'Your receipt is ready',
    glow: '#0a79c8',
    done: 'Receipt saved',
  },
  {
    time: '3:30',
    title: 'The ride home.',
    description: 'School staff check each child’s route and stop before boarding.',
    image: 6,
    label: 'Bus 03',
    action: 'Confirm boarding',
    notification: 'East route',
    message: 'Next stop · Library',
    glow: '#234bbe',
    done: 'Boarding confirmed',
  },
].map(moment => ({
  ...moment,
  x: -0.33 - (moment.image % 3) * 100.666,
  y: -0.33 - Math.floor(moment.image / 3) * 100.666,
}));

@Component({
  selector: 'app-home-day',
  standalone: true,
  imports: [IconComponent, CurrencyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home-day.component.html',
  styleUrl: './home-day.component.scss',
  host: { role: 'region', 'aria-labelledby': 'day-title' },
})
export class HomeDayComponent implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  private readonly zone = inject(NgZone);
  private readonly events = new AbortController();
  private frame = 0;

  readonly brand = input('EduCore');
  readonly currency = input('USD');
  readonly moments = moments;
  readonly index = signal(0);
  readonly moment = computed(() => this.moments[this.index()]);
  readonly done = signal(false);

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      const { signal } = this.events;
      window.addEventListener('scroll', this.queue, { passive: true, signal });
      window.addEventListener('resize', this.queue, { signal });
      window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', this.queue, { signal });
      this.queue();
    });
  }

  // Use the actual pinned height so a phone's browser chrome cannot shift the stops.
  private get distance(): number {
    return this.host.offsetHeight - this.panel().nativeElement.offsetHeight;
  }

  private readonly queue = () => {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      const distance = this.distance;
      if (distance <= 1) return;
      const progress = Math.max(0, -this.host.getBoundingClientRect().top / distance);
      const count = this.moments.length;
      const next = Math.min(count - 1, Math.floor(progress * count));
      if (this.index() !== next) this.zone.run(() => this.show(next));
    });
  };

  select(index: number): void {
    this.show(index);
    const distance = this.distance;
    // Compact windows and reduced motion use the same buttons without scroll pinning.
    if (distance <= 1) return;
    const top = this.host.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + distance * ((index + 0.5) / this.moments.length), behavior: 'instant' });
  }

  private show(index: number): void {
    if (this.index() === index) return;
    this.index.set(index);
    this.done.set(false);
  }

  ngOnDestroy(): void {
    this.events.abort();
    cancelAnimationFrame(this.frame);
  }
}
