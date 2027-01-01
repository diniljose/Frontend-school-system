import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { PlatformPlanService } from '../../core/services/platform-plan.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon.component';
import { SchoolCurrencyPipe } from '../../shared/pipes/school-currency.pipe';

/**
 * The staff home dashboard, laid out as a bento grid where size and weight follow importance:
 *   1. Needs attention (the biggest tile): approvals, classes that haven't marked attendance, late fees
 *   2. Today: attendance so far, fees this month (or "My day" for teachers)
 *   3. Next 7 days, trends, the school in numbers, recent changes (small, quiet tiles)
 * Everything comes from GET /dashboard/today, which only returns the parts this person may see.
 */

interface AttPoint { date: string; percent: number | null; present?: number; late?: number; absent?: number; leave?: number; students?: number; registers?: number; days?: number }
interface Range { upcomingDays: number; attendanceDays: number; feeMonths: number }
type Part = 'upcoming' | 'attendanceTrend' | 'feeTrend';
const DEFAULT_RANGE: Range = { upcomingDays: 7, attendanceDays: 14, feeMonths: 6 };

interface UnmarkedClass { classId: string; className: string; section: string; students: number; teacherId: string | null; teacherName: string | null; teacherHasLogin: boolean }
interface Today {
  scope: 'school' | 'mine' | 'none';
  today: { date: string; weekday: string; time: string; schoolDay: boolean; reason: 'weekend' | 'holiday' | null; holidayName: string | null; cutoff: string; afterCutoff: boolean };
  academicYear: { id: string; name: string } | null;
  attention: {
    admissions?: { students: number | null; teachers: number | null };
    unmarked?: { counting: boolean; count: number; total: number; classes: UnmarkedClass[] };
    overdueFees?: { students: number; amount: number };
  };
  attendance?: { sections: number; marked: number; notMarked: number; present: number; absent: number; late: number; leave: number; percent: number | null };
  fees?: { setUp: boolean; hasStructures: boolean; monthBilled: number; monthCollected: number; monthPercent: number | null; receivedThisMonth: number; receivedLastMonth: number; outstanding: number };
  upcoming?: { kind: 'event' | 'exam' | 'holiday'; id: string; title: string; start: string; end: string | null; time: string | null; place: string | null }[];
  trends?: { attendance: AttPoint[] | null; attendanceBy?: 'day' | 'week'; fees: { month: string; amount: number; payments?: number }[] | null };
  range?: Range;
  school?: { students: number; teachers: number; classes: number; sections: number };
  setup?: { key: string; done: boolean; route: string }[];
  myDay?: { isTeacher: boolean; schoolDay: boolean; periods: { period: number; start: string | null; end: string | null; subject: string | null; className: string; section: string; room: string | null }[]; classes: { classId: string; className: string; section: string; students: number }[] };
  recent?: { id: string; action: string; resource: string; text: string; at: string; by: string | null }[];
}

const SETUP_LABEL: Record<string, [string, string]> = {
  year: ['Academic year', 'Set the current school year'],
  classes: ['Classes', 'Add classes and sections'],
  subjects: ['Subjects', 'List what is taught'],
  teachers: ['Teachers', 'Add your teaching staff'],
  students: ['Students', 'Add or import students'],
  timetable: ['Timetable', 'Plan the weekly periods'],
  fees: ['Fees', 'Create a fee plan'],
};
const REFRESH_MS = 5 * 60_000;

@Component({
  selector: 'app-home-today',
  standalone: true,
  imports: [CommonModule, RouterLink, IconComponent, SchoolCurrencyPipe],
  template: `
  <section class="bento" [class.mine]="d()?.scope === 'mine'" aria-label="Today at your school">
    @if (d(); as d) {

      <!-- getting started (new schools) -->
      @if (setupOpen()) {
        <article class="tile setup" aria-labelledby="setup-h">
          <div class="setup-head">
            <div>
              <h2 id="setup-h">Finish setting up your school</h2>
              <p>{{ setupDone() }} of {{ d.setup!.length }} done. Next: <b>{{ nextStep()?.[0] }}</b> – {{ nextStep()?.[1] }}.</p>
            </div>
            <div class="setup-bar" role="progressbar" [attr.aria-valuenow]="setupDone()" aria-valuemin="0" [attr.aria-valuemax]="d.setup!.length"><i [style.width.%]="setupDone() / d.setup!.length * 100"></i></div>
            <button type="button" class="icon-btn" (click)="hideSetup()" aria-label="Hide the setup list"><app-icon name="x" [size]="16" /></button>
          </div>
          <ol class="steps">
            @for (s of d.setup!; track s.key) {
              <li [class.done]="s.done">
                <a [routerLink]="s.route" [attr.aria-label]="label(s.key) + (s.done ? ', done' : ', to do')">
                  <span class="dot">@if (s.done) { <app-icon name="check" [size]="12" /> }</span>{{ label(s.key) }}
                </a>
              </li>
            }
          </ol>
        </article>
      }

      <div class="row-1" [class.solo]="!hasSide()">
        <!-- 1. needs attention -->
        <article class="tile attention" aria-labelledby="att-h">
          <header class="att-head">
            <div>
              <h2 id="att-h">Needs your attention @if (attentionCount()) { <span class="count">{{ attentionCount() }}</span> }</h2>
              <p class="day">{{ dayLine() }}</p>
            </div>
            <button type="button" class="icon-btn" (click)="load(true)" [attr.aria-label]="'Refresh. Updated ' + updated()" [title]="'Updated ' + updated()">
              <app-icon name="refresh" [size]="16" [class.spin]="loading()" />
            </button>
          </header>

          @if (!attentionCount()) {
            <div class="clear">
              <span class="clear-ic"><app-icon name="check-circle" [size]="26" /></span>
              <div><b>Nothing needs you right now.</b><p>{{ clearHint() }}</p></div>
            </div>
          } @else {
            <ul class="items">
              @if (unmarkedNow(); as u) {
                <li class="item danger">
                  <span class="ic"><app-icon name="attendance" [size]="18" /></span>
                  <div class="txt">
                    @if (d.scope === 'mine' && u.count === 1) {
                      <b>{{ u.classes[0].className }} {{ u.classes[0].section }} hasn’t marked attendance</b>
                    } @else {
                      <b>{{ u.count }} {{ u.count === 1 ? 'class hasn’t' : 'classes haven’t' }} marked attendance</b>
                    }
                    <small>It was due by {{ d.today.cutoff }}.@if (u.total > 1) { {{ d.attendance?.marked || 0 }} of {{ u.total }} {{ d.scope === 'mine' ? 'of your classes' : 'classes' }} have marked. }</small>
                  </div>
                  <div class="acts">
                    @if (d.scope === 'mine') {
                      <a class="btn-main" [routerLink]="'/attendance'" [queryParams]="{ classId: u.classes[0].classId, section: u.classes[0].section || null }">Mark now</a>
                    } @else {
                      @if (canNotify() && remindable().length) {
                        <button type="button" class="btn-main" (click)="remind(remindable())" [disabled]="busy()">Remind {{ remindable().length === 1 ? 'teacher' : 'all ' + remindable().length }}</button>
                      }
                      <button type="button" class="btn-soft" (click)="showClasses.set(!showClasses())" [attr.aria-expanded]="showClasses()" aria-controls="unmarked-list">
                        {{ showClasses() ? 'Hide' : 'Show' }} classes <app-icon name="chevron-down" [size]="14" [class.flip]="showClasses()" />
                      </button>
                    }
                  </div>
                  @if (showClasses() && canNotify() && !remindable().length && noLogin()) {
                    <p class="hint">{{ noLogin() === u.classes.length ? 'None of these class teachers has' : noLogin() + ' of these class teachers don’t have' }} an app login, so they can’t get reminders. Give them access on the <a routerLink="/users">Users</a> page.</p>
                  }
                  @if (showClasses() || d.scope === 'mine' && u.count > 1) {
                    <ul class="sub" id="unmarked-list">
                      @for (c of u.classes; track c.classId + c.section) {
                        <li>
                          <span class="cls">{{ c.className }}{{ c.section ? ' ' + c.section : '' }}</span>
                          <span class="who">
                            @if (c.teacherName) { {{ c.teacherName }} } @else { <em>No class teacher</em> }
                            <small>· {{ c.students }} students</small>
                          </span>
                          @if (d.scope === 'mine' || canMark()) {
                            <a class="link" [routerLink]="'/attendance'" [queryParams]="{ classId: c.classId, section: c.section || null }">Mark</a>
                          }
                          @if (d.scope !== 'mine' && canNotify()) {
                            @if (reminded().has(key(c))) {
                              <span class="sent"><app-icon name="check" [size]="13" /> Reminded</span>
                            } @else if (c.teacherId && c.teacherHasLogin) {
                              <button type="button" class="link" (click)="remind([c])" [disabled]="busy()">Remind</button>
                            } @else if (c.teacherId) {
                              <span class="muted" title="This teacher can't get app messages until they have a login">No app login</span>
                            } @else {
                              <a class="link" routerLink="/classes">Assign teacher</a>
                            }
                          }
                        </li>
                      }
                    </ul>
                  }
                </li>
              }
              @if (busLate().length; as n) {
                <li class="item danger">
                  <span class="ic"><app-icon name="bus" [size]="18" /></span>
                  <div class="txt">
                    <b>{{ n }} {{ n === 1 ? 'bus hasn’t' : 'buses haven’t' }} marked bus attendance</b>
                    <small>Due an hour after the bus time.@if (n === 1) { {{ busLate()[0].vehicleNumber }}, {{ busLate()[0].trip }} bus ({{ busLate()[0].time }}). }</small>
                  </div>
                  <div class="acts">
                    <a class="btn-main" routerLink="/bus-attendance" [queryParams]="{ bus: busLate()[0].busId, trip: busLate()[0].trip }">Mark now</a>
                    @if (n > 1) {
                      <button type="button" class="btn-soft" (click)="showBuses.set(!showBuses())" [attr.aria-expanded]="showBuses()" aria-controls="bus-list">
                        {{ showBuses() ? 'Hide' : 'Show' }} buses <app-icon name="chevron-down" [size]="14" [class.flip]="showBuses()" />
                      </button>
                    }
                  </div>
                  @if (showBuses() && n > 1) {
                    <ul class="sub" id="bus-list">
                      @for (b of busLate(); track b.busId + b.trip) {
                        <li>
                          <span class="cls">{{ b.vehicleNumber }}</span>
                          <span class="who">{{ b.trip === 'morning' ? 'Morning' : 'Evening' }} bus<small> · bus time {{ b.time }}</small></span>
                          <a class="link" routerLink="/bus-attendance" [queryParams]="{ bus: b.busId, trip: b.trip }">Mark</a>
                        </li>
                      }
                    </ul>
                  }
                </li>
              }
              @if (d.attention.admissions?.students) {
                <li class="item warn">
                  <span class="ic"><app-icon name="user-plus" [size]="18" /></span>
                  <div class="txt">
                    <b>{{ d.attention.admissions!.students }} {{ d.attention.admissions!.students === 1 ? 'student is' : 'students are' }} waiting for approval</b>
                    <small>Registered online and chose a class. Check the details and confirm the class.</small>
                  </div>
                  <div class="acts"><a class="btn-main" routerLink="/pending-students">Review</a></div>
                </li>
              }
              @if (d.attention.admissions?.teachers) {
                <li class="item warn">
                  <span class="ic"><app-icon name="teacher" [size]="18" /></span>
                  <div class="txt">
                    <b>{{ d.attention.admissions!.teachers }} {{ d.attention.admissions!.teachers === 1 ? 'teacher has' : 'teachers have' }} applied to join</b>
                    <small>They used “Teacher Registration” on the sign-in page.</small>
                  </div>
                  <div class="acts"><a class="btn-main" routerLink="/pending-teachers">Review</a></div>
                </li>
              }
              @if (d.attention.overdueFees?.students) {
                <li class="item danger">
                  <span class="ic"><app-icon name="receipt" [size]="18" /></span>
                  <div class="txt">
                    <b>{{ d.attention.overdueFees!.students }} {{ d.attention.overdueFees!.students === 1 ? 'student has' : 'students have' }} late fees</b>
                    <small>{{ d.attention.overdueFees!.amount | schoolCurrency }} is past its due date.</small>
                  </div>
                  <div class="acts">
                    @if (canNotify()) { <button type="button" class="btn-main" (click)="confirmFees.set(true)" [disabled]="busy() || feesReminded()">{{ feesReminded() ? 'Parents reminded' : 'Remind parents' }}</button> }
                    <a class="btn-soft" routerLink="/fees" [queryParams]="{ tab: 'bills', status: 'late' }">View late bills</a>
                  </div>
                </li>
              }
            </ul>
          }
        </article>

        <!-- 2. today -->
        @if (hasSide()) {
          <div class="stack">
            @if (d.myDay; as m) {
              <article class="tile myday" aria-labelledby="my-h">
                <h2 id="my-h" class="tile-h"><app-icon name="clock" [size]="16" /> My day</h2>
                @if (!m.isTeacher) {
                  <p class="empty">Your login isn’t linked to a teacher profile, so we can’t show your periods. Ask the office to link it.</p>
                } @else if (!m.schoolDay) {
                  <p class="empty">No classes today. {{ notSchoolText() }}</p>
                } @else if (!m.periods.length) {
                  <p class="empty">You have no periods in the timetable today.</p>
                } @else {
                  <ol class="periods">
                    @for (p of m.periods; track p.period + p.className + p.section) {
                      <li [class.now]="isNow(p.start, p.end)" [class.past]="isPast(p.end)">
                        <span class="time">{{ p.start || ('P' + p.period) }}</span>
                        <span class="what"><b>{{ p.subject || 'Period ' + p.period }}</b><small>{{ p.className }} {{ p.section }}@if (p.room) { · Room {{ p.room }} }</small></span>
                        @if (isNow(p.start, p.end)) { <span class="now-tag">Now</span> }
                      </li>
                    }
                  </ol>
                }
                @if (m.classes.length) {
                  <p class="mine-cls">Class teacher of
                    @for (c of m.classes; track c.classId + c.section) { <a [routerLink]="'/attendance'" [queryParams]="{ classId: c.classId, section: c.section || null }">{{ c.className }} {{ c.section }}</a> }
                  </p>
                }
              </article>
            }

            @if (d.attendance && plan.has('attendance')) {
              <article class="tile today-att" aria-labelledby="ta-h">
                <h2 id="ta-h" class="tile-h"><app-icon name="attendance" [size]="16" /> {{ d.scope === 'mine' ? 'My class today' : 'Attendance today' }}</h2>
                @if (!d.today.schoolDay) {
                  <p class="big-note">No school today</p><p class="sub-note">{{ notSchoolText() }}</p>
                } @else if (!d.attendance.sections) {
                  <p class="big-note">{{ d.scope === 'mine' ? 'You aren’t class teacher of a class' : 'No classes have students yet' }}</p>
                  @if (d.scope !== 'mine') { <a class="link" routerLink="/students">Add students to classes</a> }
                } @else if (!d.attendance.marked) {
                  <p class="big-note">Not marked yet</p>
                  <p class="sub-note">{{ d.attendance.sections }} {{ d.attendance.sections === 1 ? 'class' : 'classes' }} to mark{{ d.today.afterCutoff ? '' : ' by ' + d.today.cutoff }}.</p>
                } @else {
                  <div class="kpi"><span class="num">{{ d.attendance.percent ?? 0 }}<small>%</small></span><span class="lbl">present</span></div>
                  <div class="bar" aria-hidden="true">
                    <i class="ok" [style.flex]="d.attendance.present"></i><i class="no" [style.flex]="d.attendance.absent"></i><i class="off" [style.flex]="d.attendance.leave"></i>
                  </div>
                  <p class="legend">
                    <span><i class="ok"></i>{{ d.attendance.present | number }} in</span>
                    <span><i class="no"></i>{{ d.attendance.absent | number }} absent</span>
                    @if (d.attendance.leave) { <span><i class="off"></i>{{ d.attendance.leave | number }} on leave</span> }
                  </p>
                  <p class="sub-note">
                    @if (d.attendance.notMarked) { {{ d.attendance.marked }} of {{ d.attendance.sections }} classes marked }
                    @else { All {{ d.attendance.sections }} {{ d.attendance.sections === 1 ? 'class' : 'classes' }} marked }
                  </p>
                }
                <a class="more" routerLink="/attendance">Open attendance <app-icon name="arrow-right" [size]="14" /></a>
              </article>
            }

            @if (d.fees && plan.has('fees')) {
              <article class="tile today-fee" aria-labelledby="tf-h">
                <h2 id="tf-h" class="tile-h"><app-icon name="wallet" [size]="16" /> Fees this month</h2>
                @if (!d.fees.setUp) {
                  <p class="big-note">Fees aren’t set up yet</p>
                  <p class="sub-note">{{ d.fees.hasStructures ? 'You have a fee plan. Create the bills to start collecting.' : 'Create a fee plan for each class, then bill students.' }}</p>
                  <a class="btn-main small" routerLink="/fees" [queryParams]="{ tab: 'plans' }">Set up fees</a>
                } @else {
                  <div class="fee-row">
                    @if (d.fees.monthBilled) {
                      <svg class="ring" viewBox="0 0 44 44" role="img" [attr.aria-label]="(d.fees.monthPercent ?? 0) + '% of this month’s fees collected'">
                        <circle cx="22" cy="22" r="18" class="ring-bg" /><circle cx="22" cy="22" r="18" class="ring-fg" [attr.stroke-dasharray]="ring(d.fees.monthPercent)" />
                      </svg>
                    }
                    <div>
                      @if (d.fees.monthBilled) {
                        <div class="kpi"><span class="num">{{ d.fees.monthPercent ?? 0 }}<small>%</small></span><span class="lbl">collected</span></div>
                        <p class="sub-note">{{ d.fees.monthCollected | schoolCurrency }} of {{ d.fees.monthBilled | schoolCurrency }} due this month</p>
                      } @else {
                        <p class="big-note">Nothing due this month</p>
                      }
                    </div>
                  </div>
                  <p class="received">Received this month <b>{{ d.fees.receivedThisMonth | schoolCurrency }}</b>
                    @if (d.fees.receivedLastMonth) { <small> (last month {{ d.fees.receivedLastMonth | schoolCurrency }})</small> }</p>
                }
                <a class="more" routerLink="/fees">Open fees <app-icon name="arrow-right" [size]="14" /></a>
              </article>
            }
          </div>
        }
      </div>

      <!-- 3. the week and the trends: each chart has its own range -->
      <div class="row-2">
        @if (d.upcoming && (plan.has('events') || plan.has('exams'))) {
          <article class="tile week" [class.busy]="busyPart() === 'upcoming'" aria-labelledby="wk-h">
            <div class="tile-top">
              <h2 id="wk-h" class="tile-h"><app-icon name="calendar" [size]="16" /> Next {{ range().upcomingDays }} days</h2>
              <label class="range"><span class="sr-only">Show the next</span>
                <select (change)="setRange('upcoming', $any($event.target).value)" [disabled]="!!busyPart()">
                  @for (o of upcomingOptions; track o) { <option [value]="o" [selected]="o === range().upcomingDays">{{ o }} days</option> }
                </select>
              </label>
            </div>
            @if (!d.upcoming.length) {
              <p class="empty">Nothing planned for the next {{ range().upcomingDays }} days.</p>
            } @else {
              <ul class="week-list" [class.long]="d.upcoming.length > 5">
                @for (e of d.upcoming; track e.kind + e.id) {
                  <li [class]="e.kind">
                    <span class="date"><small>{{ e.start | date: (range().upcomingDays > 7 ? 'MMM' : 'EEE') }}</small>{{ e.start | date: 'd' }}</span>
                    <span class="what"><b>{{ e.title }}</b><small>{{ kindLabel(e.kind) }}{{ range().upcomingDays > 7 ? ' · ' + (e.start | date: 'EEE') : '' }}{{ e.time ? ' · ' + e.time : '' }}{{ e.place ? ' · ' + e.place : '' }}{{ e.end && !sameDay(e.start, e.end) ? ' · until ' + (e.end | date: 'EEE d') : '' }}</small></span>
                  </li>
                }
              </ul>
            }
            <a class="more" [routerLink]="plan.has('events') ? '/events' : '/exams'">Open calendar <app-icon name="arrow-right" [size]="14" /></a>
          </article>
        }
        @if (d.trends?.attendance && plan.has('attendance')) {
          <article class="tile trend" [class.busy]="busyPart() === 'attendanceTrend'" aria-labelledby="at-h">
            <div class="tile-top">
              <h2 id="at-h" class="tile-h"><app-icon name="trending" [size]="16" /> Attendance</h2>
              <label class="range"><span class="sr-only">Period</span>
                <select (change)="setRange('attendanceTrend', $any($event.target).value)" [disabled]="!!busyPart()">
                  @for (o of attendanceOptions; track o.v) { <option [value]="o.v" [selected]="o.v === range().attendanceDays">{{ o.label }}</option> }
                </select>
              </label>
            </div>
            @if (attPts().length < 2) {
              <p class="empty">{{ attPts().length ? 'Only one day has attendance in this period.' : 'No attendance was marked in this period.' }} Choose a longer period to see a trend.</p>
            } @else {
              <p class="trend-kpi"><b>{{ avg(attPts()) }}%</b> average over {{ attDays() }} school {{ attDays() === 1 ? 'day' : 'days' }}</p>
              <div class="chart" (mouseleave)="hover.set(null)">
                <div class="axis" aria-hidden="true"><span>{{ attScale().hi }}%</span><span>{{ attScale().lo }}%</span></div>
                <div class="plot">
                  <i class="grid g-top"></i><i class="grid g-bottom"></i>
                  <i class="avg" [style.bottom.%]="attPos(avg(attPts()))" aria-hidden="true"></i>
                  <div class="cols" role="list" [attr.aria-label]="'Attendance by ' + (d.trends!.attendanceBy === 'week' ? 'week' : 'day')">
                    @for (t of attPts(); track t.date; let i = $index) {
                      <button type="button" role="listitem" class="col" [class.on]="hover()?.c === 'att' && hover()?.i === i"
                        (mouseenter)="hover.set({ c: 'att', i })" (focus)="hover.set({ c: 'att', i })" (blur)="hover.set(null)" [attr.aria-label]="attLabel(t)">
                        <span class="b" [class.low]="(t.percent ?? 0) < 85" [style.height.%]="attPos(t.percent)"></span>
                      </button>
                    }
                  </div>
                  @if (hover()?.c === 'att' && attPts()[hover()!.i]; as t) {
                    <div class="tip" [style.left]="tipLeft(hover()!.i, attPts().length)" role="status">
                      <b>{{ d.trends!.attendanceBy === 'week' ? 'Week of ' + (t.date | date: 'd MMM' : 'UTC') : (t.date | date: 'EEEE d MMM' : 'UTC') }}</b>
                      <span class="tip-big">{{ t.percent ?? 0 }}% attended</span>
                      <span>{{ (t.present ?? 0) | number }} present · {{ (t.late ?? 0) | number }} late · {{ (t.absent ?? 0) | number }} absent</span>
                      @if (t.leave) { <span>{{ t.leave | number }} on leave or excused</span> }
                      <span class="tip-dim">{{ d.trends!.attendanceBy === 'week' ? (t.days + ' school ' + (t.days === 1 ? 'day' : 'days') + ' · ') : '' }}{{ t.registers }} class {{ t.registers === 1 ? 'register' : 'registers' }}</span>
                    </div>
                  }
                </div>
              </div>
              <div class="xlabels" aria-hidden="true">
                <span>{{ attPts()[0].date | date: 'd MMM' : 'UTC' }}</span>
                @if (attPts().length > 4) { <span>{{ attPts()[mid(attPts().length)].date | date: 'd MMM' : 'UTC' }}</span> }
                <span>{{ attPts()[attPts().length - 1].date | date: 'd MMM' : 'UTC' }}</span>
              </div>
            }
            <p class="chart-note">Hover or tap a bar for the numbers. Dashed line: average.</p>
          </article>
        }
        @if (d.trends?.fees && d.fees?.setUp && plan.has('fees')) {
          <article class="tile trend" [class.busy]="busyPart() === 'feeTrend'" aria-labelledby="ft-h">
            <div class="tile-top">
              <h2 id="ft-h" class="tile-h"><app-icon name="bar-chart" [size]="16" /> Fees received</h2>
              <label class="range"><span class="sr-only">Period</span>
                <select (change)="setRange('feeTrend', $any($event.target).value)" [disabled]="!!busyPart()">
                  @for (o of feeOptions; track o) { <option [value]="o" [selected]="o === range().feeMonths">Last {{ o }} months</option> }
                </select>
              </label>
            </div>
            @if (!feeTotal()) {
              <p class="empty">No payments were received in the last {{ range().feeMonths }} months.</p>
            } @else {
              <p class="trend-kpi"><b>{{ feeTotal() | schoolCurrency }}</b> from {{ feePayments() | number }} {{ feePayments() === 1 ? 'payment' : 'payments' }}</p>
              <div class="chart" (mouseleave)="hover.set(null)">
                <div class="axis" aria-hidden="true"><span>{{ feeMax() | schoolCurrency: 'symbol' : '1.0-0' }}</span><span>0</span></div>
                <div class="plot">
                  <i class="grid g-top"></i><i class="grid g-bottom"></i>
                  <div class="cols" role="list" aria-label="Fees received by month">
                    @for (m of d.trends!.fees!; track m.month; let i = $index) {
                      <button type="button" role="listitem" class="col" [class.on]="hover()?.c === 'fee' && hover()?.i === i"
                        (mouseenter)="hover.set({ c: 'fee', i })" (focus)="hover.set({ c: 'fee', i })" (blur)="hover.set(null)"
                        [attr.aria-label]="monthName(m.month, true) + ': ' + (m.amount | schoolCurrency) + ' from ' + (m.payments || 0) + ' payments'">
                        <span class="b" [style.height.%]="feeBar(m.amount)"></span>
                      </button>
                    }
                  </div>
                  @if (hover()?.c === 'fee' && d.trends!.fees![hover()!.i]; as m) {
                    <div class="tip" [style.left]="tipLeft(hover()!.i, d.trends!.fees!.length)" role="status">
                      <b>{{ monthName(m.month, true) }}</b>
                      <span class="tip-big">{{ m.amount | schoolCurrency }}</span>
                      <span>{{ m.payments ? (m.payments | number) + ' ' + (m.payments === 1 ? 'payment' : 'payments') : 'No payments' }}</span>
                      @if (m.payments) { <span class="tip-dim">About {{ m.amount / m.payments | schoolCurrency: 'symbol' : '1.0-0' }} each</span> }
                    </div>
                  }
                </div>
              </div>
              <div class="xlabels months" aria-hidden="true">
                @for (m of d.trends!.fees!; track m.month; let i = $index) { <span [class.hide]="d.trends!.fees!.length > 6 && i % 2 === 1">{{ monthName(m.month) }}</span> }
              </div>
            }
            <p class="chart-note">Hover or tap a bar for the numbers.</p>
          </article>
        }
      </div>

      <!-- 4. the school and what changed -->
      @if (d.school || d.recent) {
        <div class="row-3">
          @if (d.school) {
            <article class="tile quiet school-tile" aria-labelledby="sc-h">
              <h2 id="sc-h" class="tile-h"><app-icon name="school" [size]="16" /> Your school{{ d.academicYear ? ', ' + d.academicYear.name : '' }}</h2>
              <dl class="nums">
                @for (n of schoolNums(d.school); track n.label) {
                  @if (n.route) { <a [routerLink]="n.route"><dt>{{ n.label }}</dt><dd>{{ n.value | number }}</dd></a> }
                  @else { <div><dt>{{ n.label }}</dt><dd>{{ n.value | number }}</dd></div> }
                }
              </dl>
            </article>
          }
          @if (d.recent) {
            <article class="tile quiet recent" aria-labelledby="rc-h">
              <h2 id="rc-h" class="tile-h"><app-icon name="history" [size]="16" /> Recent changes</h2>
              @if (!d.recent.length) {
                <p class="empty">Changes people make, like adding students or taking payments, will show here.</p>
              } @else {
                <ul class="recent-list">
                  @for (r of d.recent; track r.id) {
                    <li><span class="r-ic" [attr.data-a]="r.action"><app-icon [name]="actIcon(r)" [size]="14" /></span>
                      <span class="r-txt">{{ r.text }}<small>{{ r.by ? r.by + ' · ' : '' }}{{ ago(r.at) }}</small></span></li>
                  }
                </ul>
              }
              <a class="more" routerLink="/activity-logs">All activity <app-icon name="arrow-right" [size]="14" /></a>
            </article>
          }
        </div>
      }
    } @else if (loading()) {
      <div class="row-1" aria-hidden="true"><div class="tile sk sk-big"></div><div class="stack"><div class="tile sk"></div><div class="tile sk"></div></div></div>
      <div class="row-2" aria-hidden="true"><div class="tile sk"></div><div class="tile sk"></div><div class="tile sk"></div></div>
      <p class="sr-only" role="status">Loading today’s dashboard…</p>
    } @else if (failed() && !d()) {
      <div class="tile failed" role="alert">
        <app-icon name="alert" [size]="22" />
        <div><b>We couldn’t load today’s dashboard.</b><p>Check your connection, then try again.</p></div>
        <button type="button" class="btn-soft" (click)="load()"><app-icon name="refresh" [size]="15" /> Try again</button>
      </div>
    }

    @if (confirmFees() && d()?.attention?.overdueFees; as of) {
      <div class="veil" (click)="confirmFees.set(false)"></div>
      <div class="confirm" role="dialog" aria-modal="true" aria-labelledby="cf-h">
        <h2 id="cf-h">Remind parents about late fees?</h2>
        <p>Parents of the {{ of.students }} {{ of.students === 1 ? 'student' : 'students' }} with late fees get this message in the app:</p>
        <blockquote><b>{{ feeTitle }}</b><br />{{ feeMessage }}</blockquote>
        <p class="muted">Parents without an app login won’t get it.</p>
        <div class="confirm-acts">
          <button type="button" class="btn-soft" (click)="confirmFees.set(false)">Cancel</button>
          <button type="button" class="btn-main" (click)="remindFees()" [disabled]="busy()">Send reminder</button>
        </div>
      </div>
    }
  </section>
  `,
  styles: [`
    :host { display: block; margin-top: var(--space-5, 20px); }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
    .bento { display: flex; flex-direction: column; gap: 16px; }
    .row-1 { display: grid; grid-template-columns: minmax(0, 7fr) minmax(0, 5fr); gap: 16px; align-items: stretch; }
    .row-1.solo { grid-template-columns: minmax(0, 1fr); }
    .stack { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
    .stack > .tile { flex: 1; }
    .row-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; }
    .row-3 { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 16px; }
    .row-3:has(> :only-child) { grid-template-columns: minmax(0, 1fr); }
    .row-2:empty { display: none; }

    /* tiles: three weights, so the eye lands on what matters first */
    .tile { position: relative; min-width: 0; background: var(--bg-surface-solid, var(--bg-surface)); border: 1px solid var(--border-color);
      border-radius: var(--radius-xl, 18px); padding: 18px 20px; box-shadow: var(--shadow-xs); display: flex; flex-direction: column; gap: 10px; }
    .tile.attention { padding: 22px 24px; box-shadow: var(--shadow-md); border-color: var(--border-strong, var(--border-color)); }
    .tile.quiet { background: var(--bg-muted); box-shadow: none; border-color: transparent; }
    h2 { margin: 0; color: var(--text-primary); }
    .tile-h { display: flex; align-items: center; gap: 8px; font-size: 13.5px; font-weight: 600; color: var(--text-secondary); letter-spacing: 0; }
    .tile-h app-icon { color: var(--text-muted); }
    .more { margin-top: auto; align-self: flex-start; display: inline-flex; align-items: center; gap: 5px; font-size: 13px; font-weight: 600; color: var(--brand); text-decoration: none; padding-top: 4px; }
    .more:hover { text-decoration: underline; }
    .empty { margin: 0; color: var(--text-secondary); font-size: 14px; line-height: 1.5; }
    .muted { color: var(--text-muted); font-size: 12.5px; }

    /* 1. attention */
    .att-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
    .att-head h2 { font-size: 20px; font-weight: 700; letter-spacing: -0.01em; display: flex; align-items: center; gap: 10px; }
    .count { display: inline-grid; place-items: center; min-width: 26px; height: 26px; padding: 0 8px; border-radius: 13px; background: var(--danger-base); color: #fff; font-size: 13px; font-weight: 700; }
    .day { margin: 4px 0 0; font-size: 13.5px; color: var(--text-secondary); }
    .icon-btn { display: inline-grid; place-items: center; width: 34px; height: 34px; border-radius: 10px; border: 1px solid var(--border-color); background: transparent; color: var(--text-secondary); cursor: pointer; flex: none; }
    .icon-btn:hover { background: var(--bg-surface-hover); color: var(--text-primary); }
    .spin { animation: spin 0.9s linear infinite; display: inline-flex; }
    @keyframes spin { to { transform: rotate(360deg); } }
    .clear { flex: 1; display: flex; align-items: center; gap: 16px; padding: 18px 4px 6px; }
    .clear-ic { display: grid; place-items: center; width: 52px; height: 52px; border-radius: 16px; background: color-mix(in srgb, var(--success-base) 14%, transparent); color: var(--success-base); flex: none; }
    .clear b { font-size: 16px; color: var(--text-primary); }
    .clear p { margin: 3px 0 0; color: var(--text-secondary); font-size: 13.5px; line-height: 1.5; }
    .items { list-style: none; margin: 4px 0 0; padding: 0; display: flex; flex-direction: column; }
    .item { display: grid; grid-template-columns: 38px minmax(0, 1fr) auto; gap: 12px 14px; align-items: center; padding: 14px 0; border-top: 1px solid var(--border-color); }
    .item:first-child { border-top: 0; }
    .ic { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 12px; }
    .item.danger .ic { background: color-mix(in srgb, var(--danger-base) 13%, transparent); color: var(--danger-base); }
    .item.warn .ic { background: color-mix(in srgb, var(--warning-base) 16%, transparent); color: color-mix(in srgb, var(--warning-base) 75%, var(--text-primary)); }
    .txt b { display: block; font-size: 15px; font-weight: 600; color: var(--text-primary); line-height: 1.35; }
    .txt small { display: block; margin-top: 3px; font-size: 13px; color: var(--text-secondary); line-height: 1.45; }
    .acts { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
    .btn-main, .btn-soft { display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 14px; border-radius: 10px; font-size: 13px; font-weight: 600; text-decoration: none; cursor: pointer; white-space: nowrap; border: 1px solid transparent; }
    .btn-main { background: var(--brand); color: var(--on-brand, #fff); }
    .btn-main:hover { filter: brightness(1.06); }
    .btn-main.small { align-self: flex-start; }
    .btn-soft { background: transparent; border-color: var(--border-color); color: var(--text-primary); }
    .btn-soft:hover { background: var(--bg-surface-hover); }
    button:disabled { opacity: 0.55; cursor: default; }
    .flip { transform: rotate(180deg); display: inline-flex; }
    .sub { grid-column: 2 / -1; list-style: none; margin: 2px 0 0; padding: 4px 0 0; display: flex; flex-direction: column; max-height: 260px; overflow: auto; }
    .sub li { display: grid; grid-template-columns: 92px minmax(0, 1fr) auto auto; gap: 10px; align-items: center; padding: 7px 0; border-top: 1px dashed var(--border-color); font-size: 13.5px; }
    .sub li:first-child { border-top: 0; }
    .cls { font-weight: 600; color: var(--text-primary); }
    .who { color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .who small { color: var(--text-muted); }
    .link { background: none; border: 0; padding: 0; color: var(--brand); font-weight: 600; font-size: 13px; cursor: pointer; text-decoration: none; }
    .link:hover { text-decoration: underline; }
    .hint { grid-column: 2 / -1; margin: 0; font-size: 12.5px; color: var(--text-secondary); background: var(--bg-muted); border-radius: 10px; padding: 8px 12px; line-height: 1.45; }
    .hint a { color: var(--brand); font-weight: 600; }
    .sent { display: inline-flex; align-items: center; gap: 4px; font-size: 12.5px; color: var(--success-base); font-weight: 600; }

    /* 2. today */
    .kpi { display: flex; align-items: baseline; gap: 8px; }
    .num { font-size: 40px; font-weight: 700; letter-spacing: -0.03em; color: var(--text-primary); line-height: 1; font-variant-numeric: tabular-nums; }
    .num small { font-size: 22px; font-weight: 600; margin-left: 1px; }
    .lbl { font-size: 14px; color: var(--text-secondary); }
    .big-note { margin: 2px 0 0; font-size: 19px; font-weight: 650; color: var(--text-primary); letter-spacing: -0.01em; }
    .sub-note { margin: 0; font-size: 13px; color: var(--text-secondary); line-height: 1.45; }
    .bar { display: flex; height: 8px; border-radius: 4px; overflow: hidden; gap: 2px; background: var(--bg-muted); }
    .bar i, .legend i { background: var(--success-base); }
    .bar i.no, .legend i.no { background: var(--danger-base); }
    .bar i.off, .legend i.off { background: var(--text-muted); }
    .legend { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 0; font-size: 12.5px; color: var(--text-secondary); }
    .legend span { display: inline-flex; align-items: center; gap: 6px; }
    .legend i { width: 8px; height: 8px; border-radius: 2px; display: inline-block; }
    .fee-row { display: flex; align-items: center; gap: 16px; }
    .ring { width: 64px; height: 64px; transform: rotate(-90deg); flex: none; }
    .ring circle { fill: none; stroke-width: 5; }
    .ring-bg { stroke: var(--bg-muted); }
    .ring-fg { stroke: var(--brand); stroke-linecap: round; }
    .received { margin: 0; font-size: 13px; color: var(--text-secondary); }
    .received b { color: var(--text-primary); }
    .periods { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
    .periods li { display: grid; grid-template-columns: 52px minmax(0, 1fr) auto; gap: 10px; align-items: center; padding: 8px 0; border-top: 1px solid var(--border-color); }
    .periods li:first-child { border-top: 0; }
    .periods .time { font-size: 13px; font-weight: 600; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
    .periods .what b { display: block; font-size: 14px; color: var(--text-primary); }
    .periods .what small { font-size: 12.5px; color: var(--text-secondary); }
    .periods li.past { opacity: 0.55; }
    .periods li.now .time { color: var(--brand); }
    .now-tag { font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 10px; background: var(--brand-soft, color-mix(in srgb, var(--brand) 14%, transparent)); color: var(--brand); }
    .mine-cls { margin: 0; font-size: 13px; color: var(--text-secondary); display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .mine-cls a { padding: 2px 9px; border-radius: 8px; background: var(--bg-muted); color: var(--text-primary); font-weight: 600; text-decoration: none; }

    /* 3. week and trends */
    .week-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
    .week-list li { display: flex; gap: 12px; align-items: center; }
    .date { display: grid; place-items: center; width: 42px; height: 44px; border-radius: 11px; background: var(--bg-muted); font-weight: 700; font-size: 16px; color: var(--text-primary); line-height: 1; flex: none; }
    .date small { font-size: 10.5px; font-weight: 600; color: var(--text-secondary); }
    .week-list li.exam .date { background: color-mix(in srgb, var(--brand) 12%, transparent); }
    .week-list li.holiday .date { background: color-mix(in srgb, var(--success-base) 13%, transparent); }
    .week-list .what { min-width: 0; }
    .week-list .what b { display: block; font-size: 14px; color: var(--text-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .week-list .what small { font-size: 12.5px; color: var(--text-secondary); }
    .trend-kpi { margin: 0; font-size: 13px; color: var(--text-secondary); }
    .trend-kpi b { font-size: 22px; color: var(--text-primary); letter-spacing: -0.02em; margin-right: 4px; }
    .tile-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .range select { height: 30px; padding: 0 26px 0 10px; border-radius: 9px; border: 1px solid var(--border-color); background-color: var(--bg-surface-solid, var(--bg-surface));
      color: var(--text-primary); font-size: 12.5px; font-weight: 600; cursor: pointer; }
    .range select:focus-visible { outline: 2px solid var(--brand); outline-offset: 1px; }
    .tile.busy > :not(.tile-top) { opacity: 0.45; transition: opacity .15s; }
    .week-list.long { max-height: 300px; overflow: auto; padding-right: 4px; }
    .chart { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 8px; flex: 1; min-height: 130px; }
    .axis { width: 62px; display: flex; flex-direction: column; justify-content: space-between; font-size: 11px; color: var(--text-muted); text-align: right; padding: 0 0 1px; font-variant-numeric: tabular-nums; }
    .axis span { transform: translateY(-50%); } .axis span:last-child { transform: translateY(50%); }
    .plot { position: relative; min-height: 120px; }
    .grid { position: absolute; left: 0; right: 0; height: 0; border-top: 1px solid var(--border-color); }
    .g-top { top: 0; } .g-bottom { bottom: 0; }
    .avg { position: absolute; left: 0; right: 0; height: 0; border-top: 1.5px dashed color-mix(in srgb, var(--text-secondary) 55%, transparent); z-index: 1; pointer-events: none; }
    .cols { position: absolute; inset: 0; display: flex; align-items: stretch; gap: 3px; }
    .col { flex: 1; min-width: 0; height: 100%; display: flex; align-items: flex-end; padding: 0; border: 0; background: transparent; cursor: pointer; border-radius: 4px; }
    .col:hover, .col.on { background: color-mix(in srgb, var(--brand) 7%, transparent); }
    .col:focus-visible { outline: 2px solid var(--brand); outline-offset: 1px; }
    .col .b { width: 100%; border-radius: 4px 4px 1px 1px; background: color-mix(in srgb, var(--brand) 38%, transparent); transition: background .12s; }
    .col .b.low { background: color-mix(in srgb, var(--warning-base) 55%, transparent); }
    .col:last-child .b { background: var(--brand); }
    .col.on .b { background: var(--brand); }
    .tip { position: absolute; top: -8px; transform: translate(-50%, -100%); z-index: 5; min-width: 156px; max-width: 230px; padding: 9px 11px; border-radius: 10px;
      background: var(--text-primary); color: var(--bg-surface-solid, #fff); box-shadow: var(--shadow-lg); display: flex; flex-direction: column; gap: 2px; font-size: 12px; line-height: 1.4; pointer-events: none; }
    .tip b { font-size: 12.5px; }
    .tip .tip-big { font-size: 16px; font-weight: 700; letter-spacing: -0.01em; }
    .tip .tip-dim { opacity: 0.72; }
    .xlabels { display: flex; justify-content: space-between; padding-left: 70px; font-size: 11px; color: var(--text-muted); }
    .xlabels.months span { flex: 1; text-align: center; } .xlabels .hide { visibility: hidden; }
    .chart-note { margin: 0; font-size: 11.5px; color: var(--text-muted); }
    .bars { flex: 1; min-height: 90px; display: flex; align-items: flex-end; gap: 5px; padding-top: 6px; }
    .bars .b { flex: 1; min-height: 3px; border-radius: 4px 4px 2px 2px; background: color-mix(in srgb, var(--brand) 32%, transparent); }
    .bars .b:last-child, .bars .b-wrap:last-child .b { background: var(--brand); }
    .bars.months { gap: 8px; }
    .b-wrap { flex: 1; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: stretch; gap: 4px; }
    .b-wrap .b { flex: none; width: 100%; }
    .b-wrap small { text-align: center; font-size: 11px; color: var(--text-muted); }

    /* 4. school and recent */
    .nums { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin: 0; }
    .row-3:has(> :only-child) .nums { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .nums > * { display: block; padding: 10px 12px; border-radius: 12px; background: var(--bg-surface-solid, var(--bg-surface)); text-decoration: none; }
    .nums a:hover { box-shadow: var(--shadow-xs); }
    .nums dt { font-size: 12.5px; color: var(--text-secondary); }
    .nums dd { margin: 2px 0 0; font-size: 22px; font-weight: 700; color: var(--text-primary); letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
    .recent-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 9px; }
    .recent-list li { display: flex; gap: 10px; align-items: flex-start; }
    .r-ic { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 8px; background: var(--bg-surface-solid, var(--bg-surface)); color: var(--text-secondary); flex: none; }
    .r-txt { font-size: 13.5px; color: var(--text-primary); line-height: 1.4; min-width: 0; }
    .r-txt small { display: block; font-size: 12px; color: var(--text-muted); }

    /* setup */
    .setup { gap: 14px; border-style: dashed; }
    .setup-head { display: grid; grid-template-columns: minmax(0, 1fr) 160px auto; gap: 16px; align-items: center; }
    .setup-head h2 { font-size: 16px; font-weight: 650; }
    .setup-head p { margin: 3px 0 0; font-size: 13.5px; color: var(--text-secondary); }
    .setup-bar { height: 8px; border-radius: 4px; background: var(--bg-muted); overflow: hidden; }
    .setup-bar i { display: block; height: 100%; background: var(--brand); border-radius: 4px; }
    .steps { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-start; text-align: left; }
    .steps a { display: inline-flex; align-items: center; gap: 7px; padding: 6px 12px 6px 8px; border-radius: 10px; border: 1px solid var(--border-color); font-size: 13px; font-weight: 600; color: var(--text-primary); text-decoration: none; }
    .steps a:hover { background: var(--bg-surface-hover); }
    .steps .dot { display: grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; border: 1.5px solid var(--border-strong, var(--border-color)); }
    .steps li.done a { color: var(--text-secondary); }
    .steps li.done .dot { background: var(--success-base); border-color: var(--success-base); color: #fff; }

    /* loading, error, confirm */
    .sk { min-height: 150px; background: linear-gradient(90deg, var(--bg-muted), var(--bg-surface-hover), var(--bg-muted)); background-size: 200% 100%; animation: shimmer 1.4s ease-in-out infinite; border-color: transparent; }
    .sk-big { min-height: 316px; }
    @keyframes shimmer { to { background-position: -200% 0; } }
    .failed { flex-direction: row; align-items: center; gap: 14px; color: var(--danger-base); }
    .failed b { color: var(--text-primary); } .failed p { margin: 2px 0 0; color: var(--text-secondary); font-size: 13.5px; }
    .failed .btn-soft { margin-left: auto; }
    .veil { position: fixed; inset: 0; background: rgba(10, 14, 20, 0.42); z-index: 900; }
    .confirm { position: fixed; z-index: 901; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(440px, calc(100vw - 32px)); background: var(--bg-surface-solid, var(--bg-surface));
      border-radius: 18px; padding: 22px; box-shadow: var(--shadow-xl); border: 1px solid var(--border-color); }
    .confirm h2 { font-size: 18px; font-weight: 700; }
    .confirm p { font-size: 14px; color: var(--text-secondary); margin: 10px 0 0; line-height: 1.5; }
    .confirm blockquote { margin: 12px 0 0; padding: 12px 14px; border-radius: 12px; background: var(--bg-muted); font-size: 13.5px; color: var(--text-primary); line-height: 1.5; }
    .confirm-acts { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }

    @media (max-width: 1100px) { .row-1 { grid-template-columns: minmax(0, 1fr); } .row-3 { grid-template-columns: minmax(0, 1fr); } }
    @media (max-width: 640px) {
      .tile, .tile.attention { padding: 16px; border-radius: 16px; }
      .item { grid-template-columns: 34px minmax(0, 1fr); }
      .ic { width: 34px; height: 34px; }
      .acts { grid-column: 1 / -1; justify-content: flex-start; }
      .sub, .hint { grid-column: 1 / -1; }
      .sub li { grid-template-columns: 70px minmax(0, 1fr) auto; }
      .sub li > :nth-child(4) { grid-column: 3; }
      .setup-head { grid-template-columns: minmax(0, 1fr) auto; }
      .setup-bar { grid-column: 1 / -1; grid-row: 2; }
      .num { font-size: 34px; }
      .row-3:has(> :only-child) .nums { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (prefers-reduced-motion: reduce) { .sk, .spin { animation: none; } }
  `],
})
export class HomeTodayComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  readonly plan = inject(PlatformPlanService);

  readonly d = signal<Today | null>(null);
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly busy = signal(false);
  readonly showClasses = signal(false);
  readonly confirmFees = signal(false);
  readonly feesReminded = signal(false);
  readonly updated = signal('');
  readonly reminded = signal<Set<string>>(new Set());
  /** buses whose bus attendance is not marked an hour after the bus time (empty when the school does not use it) */
  readonly busLate = signal<{ busId: string; vehicleNumber: string; trip: string; time: string }[]>([]);
  readonly showBuses = signal(false);
  private setupHidden = signal(false);
  readonly range = signal<Range>({ ...DEFAULT_RANGE });
  readonly busyPart = signal<Part | null>(null);
  readonly hover = signal<{ c: 'att' | 'fee'; i: number } | null>(null);
  readonly upcomingOptions = [7, 14, 30];
  readonly attendanceOptions = [{ v: 7, label: 'Last 7 days' }, { v: 14, label: 'Last 14 days' }, { v: 30, label: 'Last 30 days' }, { v: 90, label: 'Last 3 months' }];
  readonly feeOptions = [3, 6, 12];
  private timer: ReturnType<typeof setInterval> | undefined;

  readonly feeTitle = 'Fee reminder';
  readonly feeMessage = 'A school fee payment is past its due date. Please pay at the school office or in the app. Thank you.';

  readonly canNotify = computed(() => this.auth.hasPermission('notification:create'));
  readonly canMark = computed(() => this.auth.hasPermission('attendance:create'));

  /** classes not marked, but only once it counts (school day, after the cut-off) */
  readonly unmarkedNow = computed(() => {
    const u = this.d()?.attention?.unmarked;
    return u && u.counting && u.count > 0 && this.plan.has('attendance') ? u : null;
  });
  readonly remindable = computed(() => (this.unmarkedNow()?.classes || []).filter(c => c.teacherId && c.teacherHasLogin && !this.reminded().has(this.key(c))));
  readonly noLogin = computed(() => (this.unmarkedNow()?.classes || []).filter(c => c.teacherId && !c.teacherHasLogin).length);
  readonly attentionCount = computed(() => {
    const a = this.d()?.attention; if (!a) return 0;
    return (this.unmarkedNow() ? 1 : 0) + (this.busLate().length ? 1 : 0) + (a.admissions?.students ? 1 : 0) + (a.admissions?.teachers ? 1 : 0)
      + (a.overdueFees?.students && this.plan.has('fees') ? 1 : 0);
  });
  readonly hasSide = computed(() => {
    const d = this.d(); if (!d) return false;
    return !!d.myDay || (!!d.attendance && this.plan.has('attendance')) || (!!d.fees && this.plan.has('fees'));
  });
  readonly setupDone = computed(() => (this.d()?.setup || []).filter(s => s.done).length);
  readonly setupOpen = computed(() => {
    const s = this.d()?.setup;
    return !!s && s.length > 0 && this.setupDone() < s.length && !this.setupHidden();
  });
  readonly nextStep = computed(() => { const s = (this.d()?.setup || []).find(x => !x.done); return s ? SETUP_LABEL[s.key] : null; });
  readonly feeTotal = computed(() => (this.d()?.trends?.fees || []).reduce((a, m) => a + m.amount, 0));
  readonly feePayments = computed(() => (this.d()?.trends?.fees || []).reduce((a, m) => a + (m.payments || 0), 0));
  /** a round top for the fee axis, so the bars read against a clean number */
  readonly feeMax = computed(() => {
    const max = Math.max(...(this.d()?.trends?.fees || []).map(m => m.amount), 1);
    const step = Math.pow(10, Math.floor(Math.log10(max)));
    return Math.ceil(max / step * 2) / 2 * step;
  });
  readonly attPts = computed<AttPoint[]>(() => (this.d()?.trends?.attendance || []).filter(p => p.percent != null));
  readonly attDays = computed(() => this.attPts().reduce((a, p) => a + (p.days || 1), 0));
  /** the attendance axis starts a little under the lowest day, so a 92–96% fortnight still shows its shape */
  readonly attScale = computed(() => {
    const v = this.attPts().map(p => p.percent ?? 0);
    const lo = Math.max(0, Math.floor((Math.min(...v, 100) - 4) / 5) * 5);
    return { lo, hi: 100 };
  });

  ngOnInit(): void {
    this.setupHidden.set(this.read('setup') === '1');
    try { this.range.set({ ...DEFAULT_RANGE, ...JSON.parse(this.read('range') || '{}') }); } catch { /* keep defaults */ }
    this.plan.ensureLoaded().subscribe({ next: () => this.load(), error: () => this.load() });
    this.timer = setInterval(() => { if (!document.hidden) this.load(); }, REFRESH_MS);
    document.addEventListener('visibilitychange', this.onVisible);
  }

  ngOnDestroy(): void {
    clearInterval(this.timer);
    document.removeEventListener('visibilitychange', this.onVisible);
  }

  private lastLoad = 0;
  private readonly onVisible = () => { if (!document.hidden && Date.now() - this.lastLoad > 60_000) this.load(); };

  load(manual = false): void {
    this.loading.set(true);
    this.lastLoad = Date.now();
    if (this.auth.hasPermission('bus-attendance:mark') || this.auth.hasPermission('bus-attendance:view')) {
      this.api.get<any>('/bus-attendance/attention').subscribe({ next: (r: any) => this.busLate.set((r?.data ?? r)?.items || []), error: () => {} });
    }
    this.api.get<any>('/dashboard/today', { ...this.range() }).subscribe({
      next: (res: any) => {
        this.d.set(res?.data || null);
        this.hover.set(null);
        // reminders sent earlier today (on the school's date) stay marked as sent
        try { const r = JSON.parse(this.read('reminded') || '{}'); this.reminded.set(new Set(r.date === this.localDate() ? r.keys || [] : [])); } catch { /* ignore */ }
        this.failed.set(false);
        this.loading.set(false);
        this.updated.set(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
        if (manual) this.toast.success('Dashboard updated');
      },
      error: (e: any) => {
        this.loading.set(false);
        this.failed.set(true);
        if (this.d() && !this.shownByApp(e)) this.toast.error('Could not refresh the dashboard', 'Showing the last update.');
      },
    });
  }

  // ── actions ──
  remind(list: UnmarkedClass[]): void {
    const people = [...new Set(list.filter(c => c.teacherId && c.teacherHasLogin).map(c => c.teacherId!))];
    if (!people.length || this.busy()) return;
    const one = list.length === 1;
    const name = (c: UnmarkedClass) => `${c.className}${c.section ? ' ' + c.section : ''}`;
    this.busy.set(true);
    this.api.post('/notifications', {
      title: 'Attendance not marked yet',
      message: one ? `Please mark today’s attendance for ${name(list[0])}.` : 'Please mark today’s attendance for your class.',
      type: 'attendance', priority: 'high', sendNow: true,
      audience: { people: { teachers: people } },
    }).subscribe({
      next: () => {
        const keys = new Set(this.reminded()); list.forEach(c => keys.add(this.key(c)));
        this.reminded.set(keys);
        this.write('reminded', JSON.stringify({ date: this.localDate(), keys: [...keys] }));
        this.busy.set(false);
        this.toast.success(one ? `Reminder sent to ${list[0].teacherName || 'the class teacher'}` : `Reminder sent to ${people.length} teachers`);
      },
      error: (e: any) => { this.busy.set(false); if (!this.shownByApp(e)) this.toast.error('Reminder not sent', 'Please try again.'); },
    });
  }

  remindFees(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.api.post('/notifications', {
      title: this.feeTitle, message: this.feeMessage, type: 'fee', priority: 'high', sendNow: true,
      audience: { smart: 'fee_late', smartGroups: ['parents'] },
    }).subscribe({
      next: (r: any) => {
        this.busy.set(false); this.confirmFees.set(false); this.feesReminded.set(true);
        const n = r?.data?.reach?.total ?? r?.reach?.total;
        this.toast.success('Fee reminder sent', n ? `${n} ${n === 1 ? 'parent' : 'parents'} will see it in the app.` : undefined);
      },
      error: (e: any) => { this.busy.set(false); this.confirmFees.set(false); if (!this.shownByApp(e)) this.toast.error('Reminder not sent', 'Please try again.'); },
    });
  }

  schoolNums(x: { students: number; teachers: number; classes: number; sections: number }) {
    const may = (p: string) => this.auth.hasPermission(p);
    return [
      { label: 'Students', value: x.students, route: may('student:view') ? '/students' : null },
      { label: 'Teachers', value: x.teachers, route: may('teacher:view') ? '/teachers' : null },
      { label: 'Classes', value: x.classes, route: may('class:view') ? '/classes' : null },
      { label: 'Sections in use', value: x.sections, route: may('class:view') ? '/classes' : null },
    ];
  }

  /** the app's error handler already shows a message for these, so don't show a second one */
  private shownByApp(e: any): boolean { const st = Number(e?.status ?? -1); return [0, 400, 401, 403, 422].includes(st) || st >= 500; }

  /** a chart's range changed: reload just that chart and remember the choice */
  setRange(part: Part, value: string | number): void {
    const v = Number(value);
    const key = part === 'upcoming' ? 'upcomingDays' : part === 'attendanceTrend' ? 'attendanceDays' : 'feeMonths';
    if (!v || this.range()[key] === v) return;
    this.range.set({ ...this.range(), [key]: v });
    this.write('range', JSON.stringify(this.range()));
    this.busyPart.set(part);
    this.hover.set(null);
    this.api.get<any>('/dashboard/today', { ...this.range(), only: part }).subscribe({
      next: (res: any) => {
        const r = res?.data || {}, cur = this.d();
        if (cur) {
          if (part === 'upcoming') this.d.set({ ...cur, upcoming: r.upcoming ?? cur.upcoming });
          else this.d.set({ ...cur, trends: { ...(cur.trends || { attendance: null, fees: null }), ...(part === 'attendanceTrend'
            ? { attendance: r.trends?.attendance ?? null, attendanceBy: r.trends?.attendanceBy } : { fees: r.trends?.fees ?? null }) } });
        }
        this.busyPart.set(null);
      },
      error: (e: any) => { this.busyPart.set(null); if (!this.shownByApp(e)) this.toast.error('Could not load that period', 'Please try again.'); },
    });
  }

  hideSetup(): void { this.setupHidden.set(true); this.write('setup', '1'); }

  // ── text and small helpers ──
  key(c: { classId: string; section: string }): string { return `${c.classId}|${c.section}`; }
  label(k: string): string { return SETUP_LABEL[k]?.[0] || k; }
  kindLabel(k: string): string { return k === 'exam' ? 'Exam' : k === 'holiday' ? 'Holiday' : 'Event'; }

  dayLine(): string {
    const d = this.d(); if (!d) return '';
    const date = new Date(d.today.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    if (!d.today.schoolDay) return `${date} · ${d.today.reason === 'holiday' ? 'Holiday' + (d.today.holidayName ? ': ' + d.today.holidayName : '') : 'No school today'}`;
    return date;
  }

  notSchoolText(): string {
    const t = this.d()?.today; if (!t) return '';
    if (t.reason === 'holiday') return t.holidayName ? `Today is a holiday: ${t.holidayName}.` : 'Today is a holiday.';
    return `${t.weekday.charAt(0).toUpperCase() + t.weekday.slice(1)} is not a school day.`;
  }

  clearHint(): string {
    const d = this.d(); if (!d) return '';
    if (!d.today.schoolDay) return 'Enjoy the day off. Approvals and late fees will still show here.';
    const u = d.attention.unmarked;
    if (u && !d.today.afterCutoff && (d.attendance?.notMarked || 0) > 0)
      return `Attendance is due by ${d.today.cutoff}. If a class hasn’t marked by then, it will show here.`;
    return 'Approvals, classes that haven’t marked attendance and late fees show up here.';
  }

  ring(p: number | null): string { const c = 2 * Math.PI * 18, v = Math.max(0, Math.min(100, p ?? 0)) / 100 * c; return `${v} ${c}`; }
  avg(rows: { percent: number | null }[]): number { const v = rows.map(r => r.percent).filter((x): x is number => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10 : 0; }
  attPos(p: number | null): number { const { lo, hi } = this.attScale(); return Math.max(2, ((p ?? lo) - lo) / (hi - lo) * 100); }
  feeBar(a: number): number { return a ? Math.max(2, a / this.feeMax() * 100) : 1; }
  mid(n: number): number { return Math.floor((n - 1) / 2); }
  /** the tooltip sits over its bar, kept inside the chart at the ends */
  tipLeft(i: number, n: number): string { return `clamp(78px, ${((i + 0.5) / n) * 100}%, calc(100% - 78px))`; }
  attLabel(t: AttPoint): string {
    const week = this.d()?.trends?.attendanceBy === 'week';
    const when = new Date(t.date).toLocaleDateString(undefined, week ? { day: 'numeric', month: 'short' } : { weekday: 'long', day: 'numeric', month: 'short' });
    return `${week ? 'Week of ' : ''}${when}: ${t.percent ?? 0}% attended, ${t.present ?? 0} present, ${t.late ?? 0} late, ${t.absent ?? 0} absent`;
  }
  monthName(m: string, long = false): string { const [y, mo] = m.split('-').map(Number); return new Date(y, mo - 1, 1).toLocaleDateString(undefined, long ? { month: 'long', year: 'numeric' } : { month: 'short' }); }
  sameDay(a: string, b: string): boolean { return new Date(a).toDateString() === new Date(b).toDateString(); }

  /** periods: compared with the school's clock as the server sent it, moved on by the time since loading */
  private nowHM(): string {
    const t = this.d()?.today?.time; if (!t) return '';
    const [h, m] = t.split(':').map(Number), mins = h * 60 + m + Math.floor((Date.now() - this.lastLoad) / 60_000);
    return `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  }
  isNow(s: string | null, e: string | null): boolean { const n = this.nowHM(); return !!(s && e && n >= s && n < e); }
  isPast(e: string | null): boolean { const n = this.nowHM(); return !!(e && n >= e); }

  actIcon(r: { action: string; resource: string }): string {
    if (r.action === 'fee_payment') return 'wallet';
    if (r.action === 'attendance_mark') return 'attendance';
    if (r.action === 'delete') return 'trash';
    if (r.action === 'promotion' || r.action === 'transfer') return 'shuffle';
    if (r.action === 'notification_send') return 'megaphone';
    if (r.action === 'create') return 'plus';
    return 'edit';
  }
  ago(at: string): string {
    const s = Math.max(0, (Date.now() - new Date(at).getTime()) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
    if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
    return new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }

  private localDate(): string { return this.d()?.today?.date || new Date().toISOString().slice(0, 10); }
  private storeKey(k: string): string { const u: any = this.auth.user(); return `dash.${k}.${u?.school || u?.schoolCode || ''}.${u?._id || u?.id || ''}`; }
  private read(k: string): string | null { try { return localStorage.getItem(this.storeKey(k)); } catch { return null; } }
  private write(k: string, v: string): void { try { localStorage.setItem(this.storeKey(k), v); } catch { /* storage full or blocked */ } }
}
