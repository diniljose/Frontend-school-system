import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { SchoolStructureService } from '../../core/services/school-structure.service';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { IconComponent } from '../../shared/components/icon.component';
import { PersonAvatarComponent } from '../../shared/components/person-avatar.component';
import { SidePanelComponent } from '../../shared/components/side-panel.component';
import { FamilyLoginComponent } from '../../shared/components/family-login.component';
import { makePassword, passwordOk } from '../../shared/utils/passwords';

import { ConfirmService } from '../../core/services/confirm.service';
type Chip = '' | 'linked' | 'notlinked' | 'login' | 'nologin';
const REL: Record<string, string> = { father: 'Father', mother: 'Mother', guardian: 'Guardian', other: 'Family' };
const PHONE_OK = (p: string) => /^\+?[\d\s\-().]*$/.test(p || '') && String(p || '').replace(/\D/g, '').length >= 6 && String(p || '').replace(/\D/g, '').length <= 15;

/**
 * Parents and guardians, always shown with their children (class and section),
 * so the school can find "whose parent is this" and "how do I reach this student's family" in one place.
 */
@Component({
  selector: 'app-parent-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, HasPermissionDirective, IconComponent, PersonAvatarComponent, SidePanelComponent, FamilyLoginComponent],
  template: `
    <div class="page">
      <header class="top">
        <div>
          <h1>Parents</h1>
          <p class="sum">{{ f().all | number }} {{ f().all === 1 ? 'parent or guardian' : 'parents and guardians' }} · {{ f().linked | number }} linked to a student</p>
        </div>
        <button *appHasPermission="'parent:create'" type="button" class="btn btn-primary" (click)="startAdd()"><app-icon name="plus" [size]="16" [stroke]="2.25" /> Add parent</button>
      </header>

      @if (waiting() && canCreate) {
        <div class="note">
          <app-icon name="info" [size]="17" />
          <span><b>{{ waiting() }} {{ waiting() === 1 ? 'student has' : 'students have' }} a guardian typed on the admission form</b> but no parent record yet, so you can’t see the family from the student.</span>
          <button type="button" class="btn btn-primary btn-sm" [disabled]="busy()" (click)="fromGuardians()">Create parent records</button>
        </div>
      }

      <div class="chips" role="tablist" aria-label="Show">
        @for (c of chips; track c.v) {
          <button type="button" role="tab" [class.on]="chip() === c.v" [class.warn]="c.v === 'notlinked' && f().notLinked" [attr.aria-selected]="chip() === c.v" (click)="setChip(c.v)">
            <app-icon [name]="c.icon" [size]="15" /> {{ c.label }} @if (c.n(); as n) { <span class="n">{{ n | number }}</span> }
          </button>
        }
      </div>

      <div class="bar">
        <label class="search">
          <app-icon name="search" [size]="17" />
          <input type="search" [ngModel]="q()" (ngModelChange)="onSearch($event)" placeholder="Parent or child name, phone" aria-label="Search parents or children" />
        </label>
        <select class="form-select cl" [ngModel]="classId()" (ngModelChange)="classId.set($event); section.set(''); page.set(1); load()" aria-label="Class">
          <option value="">Any class</option>@for (c of o()?.classes || []; track c._id) { <option [value]="c._id">{{ c.name }}</option> }
        </select>
        @if (sectionsOf(classId()).length > 1) {
          <select class="form-select sc" [ngModel]="section()" (ngModelChange)="section.set($event); page.set(1); load()" aria-label="Section">
            <option value="">All sections</option>@for (s of sectionsOf(classId()); track s) { <option [value]="s">Section {{ s }}</option> }
          </select>
        }
      </div>

      @if (loading() && !rows().length) {
        <div class="grid">@for (i of [1, 2, 3, 4, 5, 6]; track i) { <div class="card sk"></div> }</div>
      } @else if (failed()) {
        <div class="empty"><app-icon name="alert" [size]="30" /><h3>Parents didn’t load</h3><p>Check your connection and try again.</p><button class="btn btn-primary" (click)="load()">Try again</button></div>
      } @else if (!rows().length) {
        <div class="empty">
          <app-icon name="users" [size]="34" />
          @if (q() || chip() || classId()) { <h3>Nobody matches</h3><p>Try another name, or clear the filters.</p><button class="btn btn-ghost" (click)="resetAll()">Show all parents</button> }
          @else { <h3>No parents yet</h3><p>Add a parent and choose their child, or add parents from a student’s page.</p> }
        </div>
      } @else {
        <div class="grid" [class.dim]="loading()">
          @for (p of rows(); track p._id) {
            <article class="card" tabindex="0" (click)="open(p)" (keydown.enter)="open(p)" [attr.aria-label]="p.firstName + ' ' + p.lastName">
              <div class="th">
                <app-person-avatar [name]="p.firstName + ' ' + p.lastName" [size]="46" [dot]="p.hasLogin ? 'ok' : ''" />
                <div class="tn"><h3>{{ p.firstName }} {{ p.lastName }}</h3><small>{{ rel(p.relationship) }}{{ p.isPrimary ? ' · called first' : '' }} · {{ p.hasLogin ? 'uses the app' : 'no app login' }}</small></div>
              </div>
              <div class="kids">
                @for (c of p.children; track c._id) {
                  <a class="kid" [routerLink]="['/students']" [queryParams]="{ open: c._id }" (click)="$event.stopPropagation()" [title]="'Open ' + c.firstName">
                    <app-person-avatar [name]="c.firstName + ' ' + c.lastName" [photo]="c.photo" [size]="24" />
                    <span><b>{{ c.firstName }} {{ c.lastName }}</b><small>{{ c.className || 'No class' }}{{ c.section ? ' · ' + c.section : '' }}</small></span>
                  </a>
                } @empty { <div class="nokid"><app-icon name="alert" [size]="14" /> Not linked to any student</div> }
              </div>
              <footer class="tf">
                <span class="ph">{{ p.phone || 'No phone' }}</span>
                <span class="contact" (click)="$event.stopPropagation()">
                  @if (p.phone) {
                    <a [href]="'tel:' + p.phone" class="cbtn" [attr.aria-label]="'Call ' + p.firstName" title="Call"><app-icon name="phone" [size]="15" /></a>
                    <a [href]="wa(p.phone)" target="_blank" rel="noopener" class="cbtn" [attr.aria-label]="'WhatsApp ' + p.firstName" title="WhatsApp"><app-icon name="send" [size]="15" /></a>
                  }
                  @if (p.email) { <a [href]="'mailto:' + p.email" class="cbtn" [attr.aria-label]="'Email ' + p.firstName" title="Email"><app-icon name="mail" [size]="15" /></a> }
                </span>
              </footer>
            </article>
          }
        </div>
      }

      @if (total() > limit) {
        <nav class="pager" aria-label="Pages">
          <span>{{ (page() - 1) * limit + 1 }}–{{ min(page() * limit, total()) }} of {{ total() | number }}</span>
          <button type="button" class="btn btn-ghost btn-sm" [disabled]="page() <= 1" (click)="go(page() - 1)" aria-label="Previous page"><app-icon name="chevron-left" [size]="16" /></button>
          <button type="button" class="btn btn-ghost btn-sm" [disabled]="page() >= pages()" (click)="go(page() + 1)" aria-label="Next page"><app-icon name="chevron-right" [size]="16" /></button>
        </nav>
      }
    </div>

    <!-- one parent -->
    <app-side-panel [open]="!!cur()" (closed)="close()" width="540px">
      @if (cur(); as P) {
        <div panel-head class="phd">
          <app-person-avatar [name]="P.firstName + ' ' + P.lastName" [size]="56" [dot]="P.hasLogin ? 'ok' : ''" />
          <div><h2>{{ P.firstName }} {{ P.lastName }}</h2><p>{{ rel(P.relationship) }}{{ P.isPrimary ? ' · called first' : '' }} · {{ P.hasLogin ? 'uses the app' : 'no app login' }}</p></div>
        </div>
      }
      @if (cur(); as P) {
        <div class="contacts">
          @if (P.phone) { <a class="btn btn-secondary btn-sm" [href]="'tel:' + P.phone"><app-icon name="phone" [size]="15" /> Call</a>
            <a class="btn btn-secondary btn-sm" [href]="wa(P.phone)" target="_blank" rel="noopener"><app-icon name="send" [size]="15" /> WhatsApp</a> }
          @if (P.email) { <a class="btn btn-secondary btn-sm" [href]="'mailto:' + P.email"><app-icon name="mail" [size]="15" /> Email</a> }
          @if (P.alternatePhone) { <a class="btn btn-ghost btn-sm" [href]="'tel:' + P.alternatePhone"><app-icon name="phone" [size]="15" /> Other number</a> }
        </div>

        <h4 class="sub">Children</h4>
        <div class="box">
          @for (c of P.children; track c._id) {
            <div class="item">
              <app-person-avatar [name]="c.firstName + ' ' + c.lastName" [photo]="c.photo" [size]="34" />
              <div class="it"><a [routerLink]="['/students']" [queryParams]="{ open: c._id }"><b>{{ c.firstName }} {{ c.lastName }}</b></a><small>{{ c.className || 'No class' }}{{ c.section ? ' · Section ' + c.section : '' }}{{ c.admissionNumber ? ' · ' + c.admissionNumber : '' }}</small></div>
              @if (canUpdate) { <button type="button" class="xbtn" (click)="unlink(P, c)" [attr.aria-label]="'Remove link to ' + c.firstName" title="Not this parent’s child"><app-icon name="x" [size]="15" /></button> }
            </div>
          } @empty { <p class="muted small pad">No child linked. Link one so the family shows on the student’s page.</p> }
          @if (canUpdate) {
            @if (linking()) {
              <div class="addf">
                <label class="search sm"><app-icon name="search" [size]="15" /><input type="search" [ngModel]="sq()" (ngModelChange)="findStudents($event)" placeholder="Student name or admission number" aria-label="Find a student" /></label>
                @for (s of sFound(); track s._id) {
                  <button type="button" class="opt" [disabled]="busy() || hasChild(P, s._id)" (click)="linkChild(P, s)">
                    <app-person-avatar [name]="s.firstName + ' ' + s.lastName" [size]="28" />
                    <span><b>{{ s.firstName }} {{ s.lastName }}</b><small>{{ s.currentClass?.name || 'No class' }}{{ s.currentSection ? ' · ' + s.currentSection : '' }}{{ s.admissionNumber ? ' · ' + s.admissionNumber : '' }}</small></span>
                    <em>{{ hasChild(P, s._id) ? 'Linked' : 'Link' }}</em>
                  </button>
                }
                <button type="button" class="link" (click)="linking.set(false)">Done</button>
              </div>
            } @else { <button type="button" class="btn btn-ghost btn-sm addbtn" (click)="linking.set(true); sq.set(''); sFound.set([])"><app-icon name="plus" [size]="15" /> Link a child</button> }
          }
        </div>

        <h4 class="sub">App access</h4>
        <div class="box acc">
          <app-family-login kind="parent" [personId]="P._id" [name]="P.firstName" [canEdit]="canUpdate"
            [initialHandover]="justGave()?.id === P._id ? justGave()!.login : null" (changed)="justGave.set(null); load(P._id)" />
        </div>

        <h4 class="sub">Details</h4>
        @if (canUpdate) {
          <div class="form">
            <div class="rel wide" role="radiogroup" aria-label="Relationship">@for (r of rels; track r.v) { <label [class.on]="e.relationship === r.v"><input type="radio" name="erel" [value]="r.v" [(ngModel)]="e.relationship" /> {{ r.l }}</label> }</div>
            <label class="fl"><span>First name</span><input class="form-input" [(ngModel)]="e.firstName" /></label>
            <label class="fl"><span>Last name</span><input class="form-input" [(ngModel)]="e.lastName" /></label>
            <label class="fl"><span>Phone</span><input class="form-input" type="tel" [(ngModel)]="e.phone" /></label>
            <label class="fl"><span>Other phone</span><input class="form-input" type="tel" [(ngModel)]="e.alternatePhone" /></label>
            <label class="fl"><span>Email</span><input class="form-input" type="email" [(ngModel)]="e.email" placeholder="Optional" /></label>
            <label class="fl"><span>Job</span><input class="form-input" [(ngModel)]="e.occupation" /></label>
          </div>
          @if (e.phone && !phoneOk(e.phone)) { <p class="warn small"><app-icon name="info" [size]="13" /> Use 6 to 15 digits; spaces, + - ( ) are fine.</p> }
          @if (e.email && !emailOk(e.email)) { <p class="warn small"><app-icon name="info" [size]="13" /> That email looks incomplete, for example name&#64;gmail.com</p> }
        } @else {
          <dl class="facts">
            <div><dt>Phone</dt><dd>{{ P.phone || '—' }}</dd></div><div><dt>Email</dt><dd>{{ P.email || '—' }}</dd></div>
            <div><dt>Job</dt><dd>{{ P.occupation || '—' }}</dd></div><div><dt>Other phone</dt><dd>{{ P.alternatePhone || '—' }}</dd></div>
          </dl>
        }
      }
      <div panel-foot>
        @if (cur(); as P) {
          @if (canUpdate) {
            <button type="button" class="btn btn-primary btn-sm" [disabled]="busy() || !detailsOk()" (click)="save(P)"><app-icon name="check" [size]="15" /> Save details</button>
            @if (!P.isPrimary && P.children.length) { <button type="button" class="btn btn-ghost btn-sm" [disabled]="busy()" (click)="primary(P)"><app-icon name="star" [size]="15" /> Call this parent first</button> }
          }
          @if (canDelete) { <button type="button" class="btn btn-ghost btn-sm danger" [disabled]="busy()" (click)="remove(P)">Delete</button> }
        }
      </div>
    </app-side-panel>

    <!-- add parent -->
    <app-side-panel [open]="adding()" (closed)="adding.set(false)" title="Add parent" subtitle="Choose their child first, so the family shows on the student’s page." width="540px">
      @if (adding()) {
        <h4 class="sub">Whose parent?</h4>
        <div class="box">
          @for (s of nKids(); track s._id) {
            <div class="item"><app-person-avatar [name]="s.firstName + ' ' + s.lastName" [size]="30" />
              <div class="it"><b>{{ s.firstName }} {{ s.lastName }}</b><small>{{ s.currentClass?.name || 'No class' }}{{ s.currentSection ? ' · ' + s.currentSection : '' }}</small></div>
              <button type="button" class="xbtn" (click)="nKids.set(without(nKids(), s._id))" [attr.aria-label]="'Remove ' + s.firstName"><app-icon name="x" [size]="15" /></button>
            </div>
          }
          <div class="addf">
            <label class="search sm"><app-icon name="search" [size]="15" /><input type="search" [ngModel]="sq()" (ngModelChange)="findStudents($event)" [placeholder]="nKids().length ? 'Add a brother or sister' : 'Student name or admission number'" aria-label="Find a student" /></label>
            @for (s of sFound(); track s._id) {
              <button type="button" class="opt" [disabled]="picked(s._id)" (click)="pickKid(s)">
                <app-person-avatar [name]="s.firstName + ' ' + s.lastName" [size]="28" />
                <span><b>{{ s.firstName }} {{ s.lastName }}</b><small>{{ s.currentClass?.name || 'No class' }}{{ s.currentSection ? ' · ' + s.currentSection : '' }}@if (s.parents?.length) { · has {{ s.parents.length }} parent{{ s.parents.length > 1 ? 's' : '' }} }</small></span>
                <em>{{ picked(s._id) ? 'Chosen' : 'Choose' }}</em>
              </button>
            }
          </div>
        </div>
        <h4 class="sub">Parent</h4>
        <div class="form">
          <div class="rel wide" role="radiogroup" aria-label="Relationship">@for (r of rels; track r.v) { <label [class.on]="n.relationship === r.v"><input type="radio" name="nrel" [value]="r.v" [(ngModel)]="n.relationship" /> {{ r.l }}</label> }</div>
          <label class="fl"><span>First name *</span><input class="form-input" [(ngModel)]="n.firstName" autocomplete="off" /></label>
          <label class="fl"><span>Last name</span><input class="form-input" [(ngModel)]="n.lastName" autocomplete="off" /></label>
          <label class="fl"><span>Phone *</span><input class="form-input" type="tel" [(ngModel)]="n.phone" placeholder="+966 50 123 4567" /></label>
          <label class="fl"><span>Email</span><input class="form-input" type="email" [(ngModel)]="n.email" placeholder="Optional" /></label>
        </div>
        @if (n.phone && !phoneOk(n.phone)) { <p class="warn small"><app-icon name="info" [size]="13" /> Use 6 to 15 digits; spaces, + - ( ) are fine.</p> }
        @if (n.email && !emailOk(n.email)) { <p class="warn small"><app-icon name="info" [size]="13" /> That email looks incomplete, for example name&#64;gmail.com</p> }
        <label class="tog"><input type="checkbox" [(ngModel)]="n.withLogin" /> <span><b>Let them sign in to the app</b><small>They see their children’s attendance, results, fees and notices.</small></span></label>
        @if (n.withLogin) {
          <div class="form">
            @if (!n.email) { <p class="warn small"><app-icon name="info" [size]="13" /> Add their email above. They sign in with it.</p> }
            <label class="fl"><span>Starting password *</span>
              <span class="pwrow"><input class="form-input" [type]="n.showPw ? 'text' : 'password'" [(ngModel)]="n.password" autocomplete="new-password" />
                <button type="button" class="btn btn-ghost btn-sm" (click)="n.showPw = !n.showPw" [attr.aria-label]="n.showPw ? 'Hide password' : 'Show password'"><app-icon [name]="n.showPw ? 'eye-off' : 'eye'" [size]="15" /></button>
                <button type="button" class="btn btn-secondary btn-sm" (click)="n.password = makePw(); n.showPw = true">Make one</button></span></label>
          </div>
          @if (n.password && !pwOk(n.password)) { <p class="warn small"><app-icon name="info" [size]="13" /> At least 8 characters with a letter and a number.</p> }
          @else { <p class="muted small">They choose their own password when they first sign in.</p> }
        }
        @if (!nKids().length) { <p class="muted small">You can add a parent without a child, but they won’t show on any student’s page until you link one.</p> }
      }
      <div panel-foot>
        <button type="button" class="btn btn-primary btn-sm" [disabled]="busy() || !newOk()" (click)="saveNew()"><app-icon name="check" [size]="15" /> Add {{ n.firstName || 'parent' }}</button>
        <button type="button" class="btn btn-ghost btn-sm" (click)="adding.set(false)">Cancel</button>
        @if (!newOk() && newWhy()) { <span class="why-not">{{ newWhy() }}</span> }
      </div>
    </app-side-panel>
  `,
  styles: [`
    .why-not { font-size: 12px; color: var(--text-muted); margin-left: 8px; }
    .tog { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; margin-top: 10px; border: 1px solid var(--border-light); border-radius: 12px; cursor: pointer; }
    .tog input { margin-top: 3px; width: 17px; height: 17px; accent-color: var(--brand); } .tog b { display: block; font-size: 14px; } .tog small { color: var(--text-muted); font-size: 12.5px; }
    .pwrow { display: flex; align-items: center; gap: 6px; } .pwrow .form-input { flex: 1; min-width: 170px; }
    .box.acc { padding: 12px 14px; }
    .page { display: flex; flex-direction: column; gap: 14px; }
    .top { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
    h1 { margin: 0; font-size: clamp(24px, 3vw, 30px); letter-spacing: -.02em; } .sum { margin: 4px 0 0; color: var(--text-muted); font-size: 14.5px; }
    .note { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; padding: 12px 14px; border-radius: 14px; font-size: 13.5px; color: var(--text-secondary);
      background: color-mix(in srgb, var(--warning-base) 9%, transparent); border: 1px solid color-mix(in srgb, var(--warning-base) 30%, var(--border-light)); }
    .note app-icon { color: var(--warning-base); flex-shrink: 0; } .note span { flex: 1; min-width: 220px; } .note b { color: var(--text-primary); }
    .chips { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 2px; scrollbar-width: none; } .chips::-webkit-scrollbar { display: none; }
    .chips button { display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; padding: 9px 14px; border-radius: 999px; border: 1px solid var(--border-light); background: var(--bg-surface-solid); font: inherit; font-size: 13.5px; font-weight: 650; color: var(--text-secondary); cursor: pointer; }
    .chips button.on { background: var(--brand); border-color: var(--brand); color: var(--on-brand); }
    .chips button.warn:not(.on) { color: var(--warning-base); border-color: color-mix(in srgb, var(--warning-base) 40%, var(--border-light)); }
    .chips .n { font-size: 12px; padding: 1px 8px; border-radius: 999px; background: var(--bg-muted); color: var(--text-secondary); } .chips button.on .n { background: rgba(255,255,255,.22); color: inherit; }
    .bar { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    .search { flex: 1; min-width: 220px; display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 14px; border-radius: 14px; border: 1px solid var(--border-color); background: var(--bg-surface-solid); color: var(--text-muted); }
    .search.sm { height: 40px; border-radius: 12px; min-width: 0; flex: none; }
    .search:focus-within { border-color: var(--brand); box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 16%, transparent); }
    .search input { flex: 1; border: 0; outline: 0; background: transparent; font: inherit; font-size: 15px; color: var(--text-primary); min-width: 0; }
    .cl { height: 46px; width: auto; min-width: 150px; } .sc { height: 46px; width: auto; min-width: 130px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 14px; transition: opacity .2s; } .dim { opacity: .55; pointer-events: none; }
    .card { display: flex; flex-direction: column; gap: 10px; padding: 16px; border-radius: 20px; background: var(--bg-surface-solid); border: 1px solid var(--border-light); box-shadow: var(--shadow-sm); cursor: pointer; min-width: 0; }
    .card:hover { border-color: color-mix(in srgb, var(--brand) 40%, var(--border-light)); } .card:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
    .card.sk { height: 190px; cursor: default; animation: pulse 1.2s ease-in-out infinite alternate; } @keyframes pulse { to { opacity: .5; } }
    .th { display: flex; align-items: center; gap: 12px; } .tn { min-width: 0; } .tn h3 { margin: 0; font-size: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .tn small { color: var(--text-muted); font-size: 12.5px; }
    .kids { display: flex; flex-direction: column; gap: 6px; flex: 1; }
    .kid { display: flex; align-items: center; gap: 9px; padding: 7px 9px; border-radius: 12px; background: var(--bg-muted); text-decoration: none; color: inherit; min-width: 0; }
    .kid:hover { background: var(--brand-soft); } .kid span { min-width: 0; } .kid b { display: block; font-size: 13.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .kid small { font-size: 12px; color: var(--text-muted); }
    .nokid { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 650; color: var(--warning-base); }
    .tf { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding-top: 10px; border-top: 1px solid var(--border-light); }
    .ph { font-size: 13px; color: var(--text-secondary); font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .contact { display: inline-flex; gap: 4px; flex-shrink: 0; }
    .cbtn { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; color: var(--text-muted); border: 1px solid var(--border-light); } .cbtn:hover { color: var(--brand); border-color: var(--brand); }
    .pager { display: flex; justify-content: flex-end; align-items: center; gap: 8px; color: var(--text-muted); font-size: 13.5px; }
    .empty { text-align: center; padding: 60px 20px; color: var(--text-muted); border-radius: 20px; border: 1px dashed var(--border-color); }
    .empty h3 { color: var(--text-primary); margin: 12px 0 4px; } .empty p { margin: 0 0 16px; }
    .phd { display: flex; align-items: center; gap: 14px; min-width: 0; } .phd h2 { margin: 0; font-size: 20px; } .phd p { margin: 2px 0 0; color: var(--text-muted); font-size: 13.5px; }
    .contacts { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
    .sub { margin: 4px 0 8px; font-size: 13px; color: var(--text-muted); font-weight: 700; }
    .box { border: 1px solid var(--border-light); border-radius: 14px; padding: 6px 12px; margin-bottom: 16px; }
    .item { display: flex; align-items: center; gap: 12px; padding: 8px 0; } .item + .item { border-top: 1px solid var(--border-light); }
    .it { flex: 1; min-width: 0; } .it b { display: block; font-size: 14px; } .it a { color: var(--text-primary); text-decoration: none; } .it a:hover b { color: var(--brand); } .it small { color: var(--text-muted); font-size: 12.5px; }
    .xbtn { border: 0; background: none; color: var(--text-muted); width: 30px; height: 30px; border-radius: 9px; display: grid; place-items: center; cursor: pointer; }
    .xbtn:hover { background: color-mix(in srgb, var(--danger-base) 12%, transparent); color: var(--danger-base); }
    .addbtn { margin: 4px 0 8px; }
    .addf { display: flex; flex-direction: column; gap: 8px; padding: 8px 0 10px; }
    .opt { display: flex; align-items: center; gap: 10px; padding: 8px; border: 1px solid var(--border-light); border-radius: 12px; background: none; font: inherit; text-align: left; cursor: pointer; }
    .opt:hover:not(:disabled) { border-color: var(--brand); } .opt:disabled { opacity: .6; cursor: default; }
    .opt span { flex: 1; min-width: 0; } .opt b { display: block; font-size: 13.5px; } .opt small { color: var(--text-muted); font-size: 12px; } .opt em { font-style: normal; font-size: 12.5px; font-weight: 700; color: var(--brand); }
    .link { border: 0; background: none; color: var(--brand); font: inherit; font-size: 13.5px; font-weight: 700; cursor: pointer; padding: 6px; align-self: flex-start; }
    .form { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px; } .wide { grid-column: 1 / -1; }
    .fl { display: flex; flex-direction: column; gap: 5px; min-width: 0; } .fl > span { font-size: 12.5px; font-weight: 650; color: var(--text-muted); }
    .rel { display: flex; gap: 6px; flex-wrap: wrap; }
    .rel label { display: inline-flex; align-items: center; padding: 6px 12px; border-radius: 999px; border: 1px solid var(--border-color); font-size: 13px; font-weight: 700; cursor: pointer; }
    .rel label.on { border-color: var(--brand); background: var(--brand-soft); color: var(--brand); } .rel input { position: absolute; opacity: 0; pointer-events: none; }
    .rel label:focus-within { outline: 2px solid var(--brand); outline-offset: 1px; }
    .facts { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 0; } .facts div { padding: 10px 12px; border-radius: 12px; background: var(--bg-muted); min-width: 0; }
    .facts dt { font-size: 12px; color: var(--text-muted); font-weight: 650; } .facts dd { margin: 2px 0 0; font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }
    .warn { display: flex; gap: 6px; color: var(--warning-base); margin: 0 0 8px; font-weight: 600; }
    .muted { color: var(--text-muted); } .small { font-size: 13px; } .pad { margin: 6px 0; } .danger { color: var(--danger-base); }
    @media (max-width: 700px) { .grid { grid-template-columns: 1fr; } .form, .facts { grid-template-columns: 1fr; } .cl, .sc { flex: 1; min-width: 0; } }
  `],
})
export class ParentListComponent implements OnInit {
  private readonly confirmBox = inject(ConfirmService);
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private structure = inject(SchoolStructureService);

  readonly o = this.structure.overview;
  readonly rels = [{ v: 'father', l: 'Father' }, { v: 'mother', l: 'Mother' }, { v: 'guardian', l: 'Guardian' }, { v: 'other', l: 'Other' }];
  readonly limit = 30;
  readonly rows = signal<any[]>([]);
  readonly total = signal(0);
  readonly facets = signal<any>(null);
  readonly waiting = signal(0);
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly busy = signal(false);
  readonly q = signal('');
  readonly chip = signal<Chip>('');
  readonly classId = signal('');
  readonly section = signal('');
  readonly page = signal(1);
  readonly cur = signal<any>(null);
  readonly adding = signal(false);
  readonly linking = signal(false);
  readonly sq = signal('');
  readonly sFound = signal<any[]>([]);
  readonly nKids = signal<any[]>([]);
  readonly f = computed(() => this.facets() || { all: 0, linked: 0, notLinked: 0, withLogin: 0 });
  readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / this.limit)));
  readonly chips: { v: Chip; label: string; icon: string; n: () => number }[] = [
    { v: '', label: 'All', icon: 'users', n: () => this.f().all },
    { v: 'notlinked', label: 'No child linked', icon: 'alert', n: () => this.f().notLinked },
    { v: 'login', label: 'Uses the app', icon: 'check-circle', n: () => this.f().withLogin },
    { v: 'nologin', label: 'No app login', icon: 'user', n: () => Math.max(0, this.f().all - this.f().withLogin) },
  ];
  canCreate = false; canUpdate = false; canDelete = false;
  e: any = {}; n: any = {};
  private timer: any; private sTimer: any;

  ngOnInit(): void {
    this.canCreate = this.auth.hasPermission('parent:create');
    this.canUpdate = this.auth.hasPermission('parent:update');
    this.canDelete = this.auth.hasPermission('parent:delete');
    this.structure.load().subscribe();
    const qp = this.route.snapshot.queryParamMap;
    if (qp.get('classId')) { this.classId.set(qp.get('classId')!); this.section.set(qp.get('section') || ''); }
    this.load(qp.get('open') || '');
    this.checkGuardians();
  }

  load(openId = ''): void {
    this.loading.set(true); this.failed.set(false);
    const c = this.chip();
    this.api.get<any>('/parents', {
      search: this.q().trim() || undefined, page: this.page(), limit: this.limit,
      classId: this.classId() || undefined, section: this.section() || undefined,
      linked: c === 'notlinked' ? 'no' : undefined, login: c === 'login' ? 'yes' : c === 'nologin' ? 'no' : undefined,
    }).subscribe({
      next: (r: any) => {
        const d = r?.data || {};
        this.rows.set(d.data || []); this.total.set(d.total || 0); this.facets.set(d.facets || null); this.loading.set(false);
        const id = openId || this.cur()?._id;
        if (id) {
          const p = (d.data || []).find((x: any) => x._id === id);
          if (p) this.openRow(p, !!openId);
          else if (openId) this.api.get<any>(`/parents/${openId}`).subscribe({ next: (x: any) => this.openRow(x?.data ?? x, true) });
        }
      },
      error: () => { this.loading.set(false); this.failed.set(true); },
    });
  }
  private checkGuardians(): void {
    if (!this.auth.hasPermission('parent:create')) return;
    this.api.get<any>('/parents/from-guardians').subscribe({ next: (r: any) => this.waiting.set((r?.data ?? r)?.students || 0), error: () => {} });
  }

  setChip(v: Chip): void { this.chip.set(v); this.page.set(1); this.load(); }
  onSearch(v: string): void { this.q.set(v); clearTimeout(this.timer); this.timer = setTimeout(() => { this.page.set(1); this.load(); }, 300); }
  resetAll(): void { this.q.set(''); this.chip.set(''); this.classId.set(''); this.section.set(''); this.page.set(1); this.load(); }
  go(p: number): void { this.page.set(p); this.load(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  min(a: number, b: number) { return Math.min(a, b); }
  sectionsOf(id: string): string[] { return (this.structure.classById(id)?.sections || []).map(s => s.name).filter(Boolean); }
  rel(r: string) { return REL[r] || 'Parent'; }
  wa(phone: string) { return 'https://wa.me/' + String(phone).replace(/\D/g, ''); }
  phoneOk(p: string) { return PHONE_OK(p); }
  hasChild(p: any, id: string) { return (p.children || []).some((c: any) => c._id === id); }
  picked(id: string) { return this.nKids().some(k => k._id === id); }
  without(list: any[], id: string) { return list.filter(x => x._id !== id); }
  emailOk(v: string) { return /^\S+@\S+\.\S+$/.test((v || '').trim()); }
  /** the first thing still missing in the Add parent box, in plain words */
  newWhy(): string {
    const n = this.n;
    if ((n.firstName || '').trim().length < 2) return 'Add a first name';
    if (!n.phone) return 'Add a phone number';
    if (!this.phoneOk(n.phone)) return 'Fix the phone number';
    if (n.email && !this.emailOk(n.email)) return 'Fix the email';
    if (n.withLogin && !(n.email || '').trim()) return 'Add an email to sign in with';
    if (n.withLogin && !n.password) return 'Set a starting password, or tap "Make one"';
    if (n.withLogin && !passwordOk(n.password)) return 'Choose a stronger password';
    return '';
  }

  detailsOk() { const e = this.e; return (e.firstName || '').trim().length >= 2 && this.phoneOk(e.phone) && (!e.email || /^\S+@\S+\.\S+$/.test(e.email)) && (!e.alternatePhone || this.phoneOk(e.alternatePhone)); }
  newOk() {
    const n = this.n;
    return (n.firstName || '').trim().length >= 2 && this.phoneOk(n.phone) && !!n.relationship && (!n.email || /^\S+@\S+\.\S+$/.test(n.email))
      && (!n.withLogin || (!!(n.email || '').trim() && passwordOk(n.password)));
  }
  readonly justGave = signal<{ id: string; login: { email: string; password: string } } | null>(null);
  pwOk = passwordOk;
  makePw = makePassword;

  open(p: any): void { this.openRow(p, true); }
  private openRow(p: any, fresh: boolean): void {
    this.cur.set(p);
    if (fresh) {
      this.linking.set(false);
      this.e = { firstName: p.firstName, lastName: p.lastName || '', relationship: p.relationship, phone: p.phone || '', alternatePhone: p.alternatePhone || '', email: p.email || '', occupation: p.occupation || '' };
      this.router.navigate([], { queryParams: { open: p._id }, queryParamsHandling: 'merge', replaceUrl: true });
    }
  }
  close(): void { this.cur.set(null); this.router.navigate([], { queryParams: { open: null }, queryParamsHandling: 'merge', replaceUrl: true }); }

  private ok(msg: string) { this.busy.set(false); this.toast.success(msg); this.load(); }
  private err(e: any, title: string) { const m = e?.error?.message; this.toast.error(title, Array.isArray(m) ? m[0] : m || 'Please try again.'); this.busy.set(false); }

  findStudents(v: string): void {
    this.sq.set(v); clearTimeout(this.sTimer);
    if (v.trim().length < 2) { this.sFound.set([]); return; }
    this.sTimer = setTimeout(() => this.api.get<any>('/students', { search: v.trim(), limit: 8 }).subscribe({
      next: (r: any) => this.sFound.set(r?.data?.data || []), error: () => this.sFound.set([]),
    }), 300);
  }
  linkChild(p: any, s: any): void {
    this.busy.set(true);
    this.api.post<any>(`/parents/${p._id}/link-child`, { studentId: s._id }).subscribe({ next: () => this.ok(`${s.firstName} linked to ${p.firstName}`), error: (e) => this.err(e, 'Not linked') });
  }
  async unlink(p: any, c: any): Promise<void> {
    if (!(await this.confirmBox.ask({ title: `Remove ${c.firstName} from ${p.firstName}’s children? Both records stay; only the link is removed.`, danger: true, confirm: 'Remove' }))) return;
    this.busy.set(true);
    this.api.delete<any>(`/parents/${p._id}/children/${c._id}`).subscribe({ next: () => this.ok(`${c.firstName} is no longer linked to ${p.firstName}`), error: (e) => this.err(e, 'Not changed') });
  }
  save(p: any): void {
    this.busy.set(true);
    const b: any = { ...this.e, firstName: this.e.firstName.trim(), lastName: (this.e.lastName || '').trim() };
    for (const k of ['email', 'alternatePhone', 'occupation']) if (!b[k]) delete b[k];
    this.api.patch<any>(`/parents/${p._id}`, b).subscribe({ next: () => this.ok('Details saved'), error: (e) => this.err(e, 'Details not saved') });
  }
  primary(p: any): void {
    this.busy.set(true);
    this.api.post<any>(`/parents/${p._id}/set-primary`, {}).subscribe({ next: () => this.ok(`The school will call ${p.firstName} first`), error: (e) => this.err(e, 'Not changed') });
  }
  async remove(p: any): Promise<void> {
    if (!(await this.confirmBox.ask({ title: `Delete ${p.firstName} ${p.lastName}? They will be removed from ${p.children.length || 'no'} student${p.children.length === 1 ? '' : 's'}. This can’t be undone.`, danger: true, confirm: 'Delete' }))) return;
    this.busy.set(true);
    this.api.delete<any>(`/parents/${p._id}`).subscribe({ next: () => { this.close(); this.ok(`${p.firstName} deleted`); }, error: (e) => this.err(e, 'Not deleted') });
  }
  fromGuardians(): void {
    this.busy.set(true);
    this.api.post<any>('/parents/from-guardians', {}).subscribe({
      next: (r: any) => { const d = r?.data ?? r; this.waiting.set(0); this.ok(`${d.created} parents created, ${d.linked} brothers and sisters linked to an existing parent`); },
      error: (e) => this.err(e, 'Not done'),
    });
  }

  startAdd(): void {
    this.n = { relationship: 'father', firstName: '', lastName: '', phone: '', email: '', withLogin: false, password: '', showPw: false };
    this.nKids.set([]); this.sq.set(''); this.sFound.set([]); this.adding.set(true);
  }
  pickKid(s: any): void {
    this.nKids.update(a => [...a, s]); this.sq.set(''); this.sFound.set([]);
    if (!this.n.lastName) this.n.lastName = s.lastName || '';
  }
  saveNew(): void {
    const n = this.n; this.busy.set(true);
    this.api.post<any>('/parents', {
      firstName: n.firstName.trim(), lastName: (n.lastName || '').trim() || undefined, relationship: n.relationship, phone: n.phone.trim(),
      email: (n.email || '').trim() || undefined, studentIds: this.nKids().map(k => k._id), isPrimary: this.nKids().some(k => !k.parents?.length),
      login: n.withLogin ? { email: (n.email || '').trim(), password: n.password } : undefined,
    }).subscribe({
      next: (r: any) => {
        const id = (r?.data ?? r)?._id || '';
        this.busy.set(false); this.adding.set(false); this.toast.success(`${n.firstName} added`);
        this.justGave.set(n.withLogin && id ? { id, login: { email: (n.email || '').trim().toLowerCase(), password: n.password } } : null);
        this.load(id);
      },
      error: (e) => this.err(e, 'Parent not added'),
    });
  }
}
