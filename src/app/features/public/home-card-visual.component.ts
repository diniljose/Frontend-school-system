import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CurrencyPipe } from '@angular/common';

const outcomes = {
  students: 'Students and their teacher share one class list.',
  attendance: 'The family gets an alert straight away.',
  timetable: 'The class sees the new lesson on its timetable.',
  exams: 'Grades appear on the student’s report card.',
  fees: 'The family gets a receipt for its records.',
  messages: 'One message reaches the entire class.',
  transport: 'Each child has an assigned bus and stop.',
  screen: 'Attendance, fees and messages come together.',
};

export type HomePartKey = keyof typeof outcomes;

@Component({
  selector: 'app-home-card-visual',
  standalone: true,
  imports: [CurrencyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home-card-visual.component.html',
  styleUrl: './home-card-visual.component.scss',
})
export class HomeCardVisualComponent {
  readonly part = input.required<HomePartKey>();
  readonly currency = input('USD');
  readonly outcomes = outcomes;
}
