import { Component, HostListener, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CdkDragDrop, DragDropModule, moveItemInArray, transferArrayItem } from '@angular/cdk/drag-drop';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { BrandedPrintService } from '../../core/services/branded-print.service';
import { IconComponent } from '../../shared/components/icon.component';
import { SidePanelComponent } from '../../shared/components/side-panel.component';
import { QuestionCardComponent } from './question-card.component';
import { TestImgDirective, TestMediaService } from './test-media';
import { paperHtml, paperMeta } from './paper-print';
import { Paper, PaperItem, PaperPart, QType, STATUS_TEXT, TYPES, blankQuestion, problemOf, sectionName, sumMarks, toLocalInput, toSave, typeLabel } from './tests.models';

import { ConfirmService } from '../../core/services/confirm.service';
/** an id like the server's, made here so new questions keep the same id after saving */
const newId = () => Math.floor(Date.now() / 1000).toString(16).padStart(8, '0') + Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');

type Panel = '' | 'bank' | 'notes' | 'preview' | 'print' | 'copy';

@Component({
  selector: 'app-paper-builder',
  standalone: true,
  imports: [FormsModule, DatePipe, RouterLink, DragDropModule, IconComponent, SidePanelComponent, QuestionCardComponent, TestImgDirective],
  template: `
    @if (p(); as P) {
      <header class="bar">
        <a routerLink="/tests" class="back" aria-label="Back to question papers"><app-icon name="chevron-left" [size]="18" /></a>
        <input class="title" [(ngModel)]="P.title" (ngModelChange)="touch()" [disabled]="!P.canEdit" aria-label="Paper name" maxlength="200" />
        <span class="pill" [attr.data-tone]="statusInfo().tone">{{ statusInfo().label }}</span>
        <span class="sp"></span>
        <button type="button" class="btn btn-ghost btn-sm" (click)="openPanel('copy')" title="Use this paper for another class, section or exam"><app-icon name="copy" [size]="15" /> Make a copy</button>
        @if (P.canEdit && !P.started) { <button type="button" class="btn btn-ghost btn-sm" (click)="deletePaper()" aria-label="Delete this paper"><app-icon name="trash" [size]="15" /></button> }
        @if (P.mode !== 'offline' && P.savedStatus === 'ready') {
          <a class="btn btn-secondary btn-sm" [routerLink]="['/tests', P._id, 'marking']"><app-icon name="clipboard-check" [size]="15" /> Answers & marks</a>
        }
      </header>

      @if (saveState() === 'conflict') {
        <div class="banner warn" role="alert"><app-icon name="alert" [size]="16" /> This paper was changed in another window or by someone else. <button class="btn btn-sm btn-secondary" (click)="reload()">Load the latest version</button></div>
      }
      @if (P.locked) {
        <div class="banner info"><app-icon name="info" [size]="16" /> {{ P.started }} {{ P.started === 1 ? 'student has' : 'students have' }} started this test, so the questions are locked. You can still give more time by changing the closing time.</div>
      } @else if (P.savedStatus === 'ready') {
        <div class="banner good"><app-icon name="check-circle" [size]="16" /> Ready. @if (P.mode === 'offline') { Print it from the Print button. } @else { Students see it in their app when it opens. } Press "Edit again" to make changes.</div>
      }

      <div class="layout" [class.readonly]="readonly()">
        <main class="paper">
          <!-- details -->
          <section class="card details">
            <div class="facts">
              @if (P.examName) { <span><small>Exam</small><b>{{ P.examName }}</b></span> }
              <span><small>Class</small><b>{{ P.className }}@if (P.sections.length) { {{ ' ' + P.sections.join(', ') }} }</b></span>
              <span><small>Subject</small><b>{{ P.subjectName }}</b></span>
              @if (P.date) { <span><small>Date</small><b>{{ P.date | date:'EEE d MMM y' }}@if (P.startTime) { , {{ P.startTime }}–{{ P.endTime }} }</b></span> }
              <span><small>Maximum marks</small>
                @if (P.exam) { <b>{{ P.maxMarks }}</b> }
                @else { <input type="number" min="0" class="form-input mm" [ngModel]="P.maxMarks" (ngModelChange)="P.maxMarks = $event === '' || $event === null ? null : +$event; touch()" [disabled]="readonly()" placeholder="= total" aria-label="Maximum marks" /> }
              </span>
            </div>
            @if (!P.exam && P.classSections.length && !P.locked) {
              <div class="secs" role="group" aria-label="Sections">
                <small>Sections</small>
                <button type="button" class="chip" [class.on]="!P.sections.length" (click)="P.sections = []; touch()" [disabled]="readonly()">Whole class</button>
                @for (s of P.classSections; track s) { <button type="button" class="chip" [class.on]="P.sections.includes(s)" (click)="toggleSection(s)" [disabled]="readonly()">{{ s }}</button> }
              </div>
            }
            <div class="mode" role="radiogroup" aria-label="How students take it">
              <small>How students take it</small>
              @for (m of modes; track m.value) {
                <button type="button" role="radio" [attr.aria-checked]="P.mode === m.value" [class.on]="P.mode === m.value" (click)="P.mode = $any(m.value); touch()" [disabled]="readonly() || P.locked">
                  <app-icon [name]="m.icon" [size]="16" /><span><b>{{ m.label }}</b><em>{{ m.hint }}</em></span>
                </button>
              }
            </div>
          </section>

          @if (P.mode !== 'offline') {
            <section class="card online">
              <h3>Online test</h3>
              <div class="og">
                <label>Opens <input type="datetime-local" class="form-input" [ngModel]="local(P.settings.opensAt)" (ngModelChange)="setTime('opensAt', $event)" [disabled]="readonly() || P.locked" /></label>
                <label>Closes <input type="datetime-local" class="form-input" [ngModel]="local(P.settings.closesAt)" (ngModelChange)="setTime('closesAt', $event)" [disabled]="!P.canEdit" /></label>
                <label>Time to answer
                  <span class="unit"><input type="number" min="0" max="600" class="form-input" [(ngModel)]="P.settings.duration" (ngModelChange)="touch()" [disabled]="readonly() || P.locked" /> minutes</span>
                  <em>0 = no timer</em>
                </label>
                <label>Tries <select class="form-select" [(ngModel)]="P.settings.attempts" (ngModelChange)="touch()" [disabled]="readonly() || P.locked">@for (n of [1,2,3]; track n) { <option [ngValue]="n">{{ n }}</option> }</select></label>
                <label>Students see their marks
                  <select class="form-select" [(ngModel)]="P.settings.showResult" (ngModelChange)="touch()" [disabled]="readonly() || P.locked">
                    <option value="on_release">When I release them</option><option value="on_submit">Right after handing in</option>
                  </select>
                </label>
                <label>Leaving the test screen
                  <select class="form-select" [(ngModel)]="P.settings.leaveLimit" (ngModelChange)="touch()" [disabled]="readonly() || P.locked">
                    <option [ngValue]="0">Only note it</option>@for (n of [1,2,3,5]; track n) { <option [ngValue]="n">Submit automatically after {{ n }} {{ n === 1 ? 'time' : 'times' }}</option> }
                  </select>
                </label>
              </div>
              <div class="toggles">
                <label><input type="checkbox" [(ngModel)]="P.settings.shuffleQuestions" (ngModelChange)="touch()" [disabled]="readonly() || P.locked" /> Mix the question order for each student</label>
                <label><input type="checkbox" [(ngModel)]="P.settings.shuffleOptions" (ngModelChange)="touch()" [disabled]="readonly() || P.locked" /> Mix the options</label>
                <label><input type="checkbox" [(ngModel)]="P.settings.showAnswers" (ngModelChange)="touch()" [disabled]="readonly() || P.locked" /> Show the right answers with the marks</label>
                <label><input type="checkbox" [(ngModel)]="P.settings.fullscreen" (ngModelChange)="touch()" [disabled]="readonly() || P.locked" /> Ask for full screen</label>
              </div>
            </section>
          }

          <section class="card">
            <label class="lbl" for="pinstr">Instructions for students</label>
            <textarea id="pinstr" class="form-input" rows="2" [(ngModel)]="P.instructions" (ngModelChange)="touch()" [disabled]="readonly()" placeholder="e.g. Answer all questions. Write neatly."></textarea>
          </section>

          <div cdkDropListGroup>
            @for (part of P.parts; track part.key; let pi = $index) {
              <section class="part card">
                <div class="ph">
                  <input class="pt" [(ngModel)]="part.title" (ngModelChange)="touch()" [disabled]="readonly()" [attr.aria-label]="'Section ' + (pi + 1) + ' name'" />
                  <span class="pm">{{ partMarks(part) }} marks</span>
                  @if (!readonly() && P.parts.length > 1) { <button type="button" class="btn btn-ghost btn-sm" (click)="removePart(pi)" [attr.aria-label]="'Delete ' + part.title"><app-icon name="trash" [size]="14" /></button> }
                </div>
                <input class="form-input pins" [(ngModel)]="part.instructions" (ngModelChange)="touch()" [disabled]="readonly()" placeholder="Section instructions (optional), e.g. Choose the right answer" />
                <div class="items" cdkDropList [cdkDropListData]="part.items" (cdkDropListDropped)="drop($event)" [cdkDropListDisabled]="readonly()">
                  @for (it of part.items; track it.key; let i = $index) {
                    <div class="drag-item" cdkDrag [attr.id]="'q-' + it.key">
                      <app-question-card [item]="it" [number]="numberOf(pi, i)" [locked]="readonly()" [first]="pi === 0 && i === 0" [last]="pi === P.parts.length - 1 && i === part.items.length - 1"
                        (changed)="touch()" (remove)="removeItem(pi, i)" (duplicate)="duplicate(pi, i)" (toBank)="saveToBank(it, part)" (move)="moveItem(pi, i, $event)" />
                      <div *cdkDragPlaceholder class="ph-drop"></div>
                    </div>
                  } @empty {
                    <div class="empty">No questions yet. Add one below, pick from suggestions, or make some from your notes.</div>
                  }
                </div>
                @if (!readonly()) {
                  <div class="add" role="group" [attr.aria-label]="'Add to ' + part.title">
                    @for (t of types; track t.value) {
                      <button type="button" class="addb" (click)="addQuestion(pi, t.value)"><app-icon [name]="t.icon" [size]="16" /><span>{{ t.label }}</span></button>
                    }
                    <button type="button" class="addb alt" (click)="target = pi; openPanel('bank')"><app-icon name="book" [size]="16" /><span>Suggestions</span></button>
                    <button type="button" class="addb alt" (click)="target = pi; openPanel('notes')"><app-icon name="sparkles" [size]="16" /><span>From my notes</span></button>
                  </div>
                }
              </section>
            }
          </div>
          @if (!readonly()) { <button type="button" class="btn btn-secondary addpart" (click)="addPart()"><app-icon name="plus" [size]="16" /> Add a section</button> }
          @if (P.prints?.length) {
            <details class="card prints"><summary>Printed {{ P.prints!.length }} {{ P.prints!.length === 1 ? 'time' : 'times' }}</summary>
              @for (x of P.prints; track x.at) { <div>{{ x.at | date:'d MMM y, h:mm a' }} · {{ x.byName }} · {{ x.copies }} {{ x.copies === 1 ? 'copy' : 'copies' }}@if (x.withAnswers) { · answer key }</div> }
            </details>
          }
        </main>
      </div>

      <!-- always in view: marks so far, what still needs doing, and the main actions -->
      <div class="dock" role="region" aria-label="Paper status and actions">
        <div class="dm" [attr.data-ok]="marksOk()">
          <b>{{ total() }}@if (P.maxMarks) { <small>/ {{ P.maxMarks }}</small> }</b>
          <span>marks · {{ count() }} {{ count() === 1 ? 'question' : 'questions' }}
            @if (P.maxMarks && total() !== P.maxMarks) { <em class="mw">· {{ total() < P.maxMarks ? (P.maxMarks - total()) + ' to add' : (total() - P.maxMarks) + ' too many' }}</em> }
          </span>
        </div>
        @if (P.maxMarks) { <div class="bar-track" aria-hidden="true"><i [style.width.%]="Math.min(100, total() / P.maxMarks * 100)" [class.over]="total() > P.maxMarks"></i></div> }
        @if (problems().length) { <button type="button" class="link" (click)="goToProblem()"><app-icon name="alert" [size]="14" /> {{ problems().length }} to finish</button> }
        <span class="save" [attr.data-s]="saveState()" role="status" aria-live="polite">
          @switch (saveState()) { @case ('saving') { Saving… } @case ('saved') { <app-icon name="check" [size]="13" /> Saved } @case ('error') { Not saved } @case ('conflict') { Changed elsewhere } @default { } }
        </span>
        <span class="sp"></span>
        <button type="button" class="btn btn-ghost btn-sm" (click)="openPanel('preview')"><app-icon name="eye" [size]="15" /> <span class="hide-xs">Preview</span></button>
        <button type="button" class="btn btn-ghost btn-sm" (click)="openPanel('print')"><app-icon name="printer" [size]="15" /> <span class="hide-xs">Print</span></button>
        @if (P.canEdit) {
          @if (P.savedStatus === 'ready') {
            @if (!P.locked) { <button type="button" class="btn btn-secondary btn-sm" (click)="setReady(false)">Edit again</button> }
          } @else {
            <button type="button" class="btn btn-primary btn-sm" (click)="setReady(true)" [disabled]="busy()"><app-icon name="check-circle" [size]="15" /> Mark ready</button>
          }
        }
      </div>

      @if (bankSave(); as BS) {
        <div class="dlg-bg" (click)="bankSave.set(null)">
          <div class="dlg card" role="dialog" aria-modal="true" aria-labelledby="bsdt" (click)="$event.stopPropagation()">
            <h2 id="bsdt">Save to the question bank</h2>
            <p class="muted small">Teachers of {{ P.subjectName }} can find it later by topic.</p>
            <label>Topic or chapter
              <input class="form-input" [(ngModel)]="BS.topic" list="bank-topics" placeholder="e.g. Water cycle" maxlength="120" />
              <datalist id="bank-topics">@for (t of bankTopics(); track t.topic) { @if (t.topic) { <option [value]="t.topic"></option> } }</datalist>
            </label>
            <div class="row2">
              <label>How hard <select class="form-select" [(ngModel)]="BS.difficulty"><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></label>
              <label>Who can use it <select class="form-select" [(ngModel)]="BS.visibility"><option value="school">All {{ P.subjectName }} teachers</option><option value="private">Only me</option></select></label>
            </div>
            <div class="da"><button type="button" class="btn btn-secondary" (click)="bankSave.set(null)">Cancel</button><button type="button" class="btn btn-primary" (click)="confirmSaveToBank()">Save</button></div>
          </div>
        </div>
      }

      <!-- side panel: suggestions, notes, preview, print -->
      <app-side-panel [open]="!!panel()" (closed)="panel.set('')" [title]="panelTitle()" [subtitle]="panelSub()" width="560px">
        @switch (panel()) {
          @case ('bank') {
            <div class="pb">
              <div class="bf">
                <input class="form-input" [(ngModel)]="bankQuery" (ngModelChange)="reloadBank()" placeholder="Search, e.g. water cycle" aria-label="Search the question bank" />
                <select class="form-select" [(ngModel)]="bankType" (ngModelChange)="reloadBank()" aria-label="Question type">
                  <option value="">All types</option>@for (t of types; track t.value) { <option [value]="t.value">{{ t.label }}</option> }
                </select>
                <label class="chk"><input type="checkbox" [(ngModel)]="bankMine" (ngModelChange)="reloadBank()" /> Only mine</label>
              </div>
              @if (bankTopics().length) {
                <div class="tchips" role="group" aria-label="Topics">
                  <button type="button" class="chip" [class.on]="bankTopic === ''" (click)="bankTopic = ''; reloadBank()">All <i>{{ bankTopicTotal() }}</i></button>
                  @for (t of bankTopics(); track t.topic) {
                    <button type="button" class="chip" [class.on]="bankTopic === (t.topic || '__none')" (click)="bankTopic = t.topic || '__none'; reloadBank()">{{ t.topic || 'No topic' }} <i>{{ t.count }}</i></button>
                  }
                </div>
              }
              <p class="muted small">{{ bankTotal() }} {{ bankTotal() === 1 ? 'question' : 'questions' }}@if (bankQuery) { match } · {{ P.subjectName }}</p>
              @for (q of bankItems(); track q._id) {
                <div class="sug" [class.used]="added(q._id)">
                  <div class="st"><span class="tag">{{ typeLabel(q.body.type) }}</span>@if (q.topic) { <span class="tag soft">{{ q.topic }}</span> }<span class="muted small">{{ q.marks }} {{ q.marks === 1 ? 'mark' : 'marks' }}@if (q.usedCount) { · used {{ q.usedCount }}× }@if (q.visibility === 'private') { · only you }</span></div>
                  <p>{{ q.body.text }}</p>
                  @if (q.body.image) { <img class="sugimg" [appTestImg]="q.body.image" alt="" /> }
                  @if (q.body.type === 'mcq') { <ul class="so">@for (o of q.body.options; track o.id) { <li [class.r]="o.correct">{{ o.text }}</li> }</ul> }
                  @if (added(q._id)) { <span class="onp"><app-icon name="check" [size]="13" /> On this paper</span> }
                  @else { <button type="button" class="btn btn-secondary btn-sm" (click)="addFromBank(q)">Add to {{ P.parts[target].title }}</button> }
                </div>
              } @empty {
                @if (!bankLoading()) { <p class="muted">{{ bankQuery || bankTopic || bankType ? 'Nothing matches. Try other words or another topic.' : 'No saved questions for ' + P.subjectName + ' yet. Press "Save to bank" under a question to keep it for later papers.' }}</p> }
              }
              @if (bankLoading()) { <p class="muted">Loading…</p> }
              @else if (bankItems().length < bankTotal()) { <button type="button" class="btn btn-ghost btn-sm" (click)="moreBank()">Show more ({{ bankTotal() - bankItems().length }} left)</button> }
            </div>
          }
          @case ('notes') {
            <div class="pb">
              <div class="seg" role="tablist">
                <button type="button" role="tab" [class.on]="noteSrc === 'paste'" (click)="noteSrc = 'paste'">Paste text</button>
                <button type="button" role="tab" [class.on]="noteSrc === 'file'" (click)="noteSrc = 'file'; warmReader()">Upload pages</button>
                <button type="button" role="tab" [class.on]="noteSrc === 'class'" (click)="noteSrc = 'class'; loadClassNotes()">Class notes</button>
              </div>
              <p class="muted small">Questions are made right here on your school's server; nothing is sent anywhere else. Check each one before adding.</p>
              @if (noteSrc === 'file') {
                <label class="drop" [class.busy]="notesBusy()">
                  <input type="file" multiple accept="application/pdf,image/png,image/jpeg,image/webp" (change)="readFiles($event)" [disabled]="notesBusy()" hidden />
                  <app-icon name="upload" [size]="22" />
                  <b>{{ notesBusy() ? 'Reading the pages…' : 'Choose a PDF or photos of the pages' }}</b>
                  <small>Up to 5 pages of printed text. Clear, straight photos in good light read best. Handwriting is not read.</small>
                </label>
                @if (readInfo()) { <p class="small" [class.muted]="!readWarn()" [class.warnbox]="readWarn()" role="status">@if (readWarn()) { <app-icon name="alert" [size]="15" /> }{{ readInfo() }}</p> }
              }
              @if (noteSrc === 'class') {
                @for (n of classNotes(); track n._id) {
                  <button type="button" class="opt" (click)="fromClassNote(n)" [disabled]="notesBusy()">
                    <span><b>{{ n.title }}</b><small>{{ n.date | date:'d MMM y' }} · {{ n.files.length }} {{ n.files.length === 1 ? 'file' : 'files' }}@if (n.textStatus === 'reading') { · still reading }</small></span><em>Use</em>
                  </button>
                } @empty { <p class="muted">No class notes for {{ P.className }} {{ P.subjectName }} yet. Share notes from "Class notes" in the menu.</p> }
              }
              @if (noteSrc === 'paste' || notes) {
                <label class="lbl">{{ noteSrc === 'paste' ? 'Lesson text' : 'Words read from the pages (you can correct them)' }}</label>
                @if (unsureLeft().length && noteSrc === 'file') {
                  <div class="unsure" role="group" aria-label="Words that may be misread">
                    <span>These words may be misread. Tap one to find it, then correct it:</span>
                    @for (w of unsureLeft(); track w) { <button type="button" (click)="findWord(ta, w)">{{ w }}</button> }
                  </div>
                }
                <textarea #ta class="form-input" rows="7" [(ngModel)]="notes" placeholder="e.g. Photosynthesis is the process by which green plants make their own food using sunlight…" aria-label="Lesson notes"></textarea>
              }
              <div class="nt">
                @for (t of noteTypes; track t.value) { <label><input type="checkbox" [(ngModel)]="t.on" /> {{ t.label }}</label> }
              </div>
              @if (noteSrc === 'paste' || notes) {
                <button type="button" class="btn btn-primary btn-sm" (click)="makeFromNotes()" [disabled]="notesBusy() || notes.trim().length < 40"><app-icon name="sparkles" [size]="15" /> {{ notesBusy() ? 'Making…' : (noteSrc === 'paste' ? 'Make questions' : 'Make questions again') }}</button>
              }
              @if (drafts().length) {
                <div class="dh"><b>{{ drafts().length }} drafts</b><button type="button" class="btn btn-secondary btn-sm" (click)="addAllDrafts()">Add all to {{ P.parts[target].title }}</button></div>
                @for (d of drafts(); track $index; let i = $index) {
                  <div class="sug">
                    <div class="st"><span class="tag">{{ typeLabel(d.type) }}</span></div>
                    <p>{{ d.text }}</p>
                    @if (d.type === 'mcq') { <ul class="so">@for (o of d.options; track o.id) { <li [class.r]="o.correct">{{ o.text }}</li> }</ul> }
                    @if (d.type === 'true_false') { <p class="small">Answer: <b>{{ d.answerBool ? 'True' : 'False' }}</b></p> }
                    @if (d.type === 'fill_blank') { <p class="small">Answer: <b>{{ d.accepted[0] }}</b></p> }
                    @if (d.type === 'short') { <p class="small muted">Guide: {{ d.guide }}</p> }
                    <button type="button" class="btn btn-secondary btn-sm" (click)="addDraft(i)">Add</button>
                  </div>
                }
              } @else if (notesNote()) { <p class="muted">{{ notesNote() }}</p> }
            </div>
          }
          @case ('preview') {
            <div class="pb preview">
              <p class="muted small">What students see (right answers are hidden).</p>
              @if (P.instructions) { <p class="pinstr">{{ P.instructions }}</p> }
              @for (part of P.parts; track part.key; let pi = $index) {
                @if (part.items.length) {
                  <h4>{{ part.title }}</h4>
                  @if (part.instructions) { <p class="muted small">{{ part.instructions }}</p> }
                  @for (it of part.items; track it.key; let i = $index) {
                    <div class="pq">
                      <div class="pqt"><b>{{ numberOf(pi, i) }}.</b> <span>{{ it.body.text }}</span> <em>{{ it.marks }}</em></div>
                      @if (it.body.image) { <img class="sugimg" [appTestImg]="it.body.image" alt="" /> }
                      @switch (it.body.type) {
                        @case ('mcq') { @for (o of it.body.options; track o.id) { @if (o.text || o.image) { <label class="po"><input [type]="it.body.multi ? 'checkbox' : 'radio'" disabled /> {{ o.text }}</label> } } }
                        @case ('true_false') { <label class="po"><input type="radio" disabled /> True</label><label class="po"><input type="radio" disabled /> False</label> }
                        @case ('long') { <div class="pa tall"></div> }
                        @default { <div class="pa"></div> }
                      }
                    </div>
                  }
                }
              }
            </div>
          }
          @case ('copy') {
            <div class="pb">
              <p class="muted small">A copy is a new draft with the same questions. Change anything on it; this paper stays as it is.</p>
              @if (copyOptions().length) {
                <b class="small">For an exam paper</b>
                @for (o of copyOptions(); track o.scheduleId) {
                  <button type="button" class="opt" (click)="copyTo({ examId: o.examId, scheduleId: o.scheduleId })" [disabled]="busy()">
                    <span><b>{{ o.examName }} · {{ o.subjectName }}</b><small>{{ o.className }}@if (o.section) { {{ ' ' + o.section }} } · {{ o.maxMarks }} marks</small></span><em>Copy here</em>
                  </button>
                }
              }
              <b class="small">As a class test</b>
              <select class="form-select" [(ngModel)]="copyPick" aria-label="Class and subject">
                <option value="">Choose the class and subject…</option>
                @for (c of copyChoices(); track c.key) { <option [value]="c.key">{{ c.label }}</option> }
              </select>
              <button type="button" class="btn btn-primary" (click)="copyToClass()" [disabled]="busy() || !copyPick">Make the copy</button>
            </div>
          }
          @case ('print') {
            <div class="pb">
              <div class="pk" role="radiogroup" aria-label="What to print">
                <label [class.on]="!printAnswers"><input type="radio" name="pk" [checked]="!printAnswers" (change)="printAnswers = false" /> <span><b>Question paper</b><em>For students, with answer lines</em></span></label>
                <label [class.on]="printAnswers"><input type="radio" name="pk" [checked]="printAnswers" (change)="printAnswers = true" /> <span><b>Answer key</b><em>For teachers: right answers and marking guides</em></span></label>
              </div>
              <label class="cp">Copies to print <input type="number" min="1" max="2000" class="form-input" [(ngModel)]="copies" /></label>
              <p class="muted small">Every page shows who printed it and when, and the school keeps a record, so a leaked copy can be traced.</p>
              @if (problems().length) { <p class="warnp"><app-icon name="alert" [size]="14" /> {{ problems().length }} {{ problems().length === 1 ? 'question is' : 'questions are' }} not finished.</p> }
              <button type="button" class="btn btn-primary" (click)="print()" [disabled]="busy()"><app-icon name="printer" [size]="16" /> Print or save as PDF</button>
            </div>
          }
        }
      </app-side-panel>
    } @else if (loadError()) {
      <div class="card empty-state"><b>{{ loadError() }}</b><a routerLink="/tests" class="btn btn-secondary btn-sm">Back to question papers</a></div>
    } @else {
      <div class="card empty-state">Loading…</div>
    }
  `,
  styles: [`
    :host { display: block; }
    .bar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 4px 0 12px; }
    .dock { position: sticky; bottom: calc(12px + env(safe-area-inset-bottom)); z-index: 25; max-width: 900px; margin: 0 auto; display: flex; align-items: center; gap: 8px 14px; flex-wrap: wrap;
      padding: 10px 12px 10px 16px; border-radius: 16px; background: var(--bg-surface-solid, var(--bg-surface)); border: 1px solid var(--border); box-shadow: 0 10px 30px -12px rgba(15, 23, 42, .35); }
    .dm { display: flex; align-items: baseline; gap: 8px; font-size: 13px; color: var(--text-secondary); }
    .dm b { font-size: 20px; color: var(--text-primary); font-variant-numeric: tabular-nums; } .dm b small { font-size: 13px; font-weight: 600; color: var(--text-muted); margin-left: 2px; }
    .dm[data-ok=true] b { color: var(--success-base); } .dm em { font-style: normal; }
    .bar-track { width: 120px; height: 6px; border-radius: 99px; background: var(--bg-secondary); overflow: hidden; }
    .bar-track i { display: block; height: 100%; border-radius: 99px; background: var(--primary); transition: width .2s; } .bar-track i.over { background: var(--warning-base); }
    .back { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 10px; color: var(--text-secondary); }
    .back:hover { background: var(--bg-secondary); }
    .title { flex: 1 1 260px; min-width: 200px; font-size: 20px; font-weight: 700; border: 1px solid transparent; border-radius: 8px; padding: 4px 8px; background: transparent; color: var(--text-primary); }
    .title:hover:not(:disabled), .title:focus { border-color: var(--border); background: var(--bg-surface); outline: none; }
    .pill { font-size: 12px; font-weight: 700; padding: 3px 10px; border-radius: 999px; background: var(--bg-secondary); color: var(--text-secondary); }
    .pill[data-tone=good] { background: color-mix(in srgb, var(--success-base) 14%, transparent); color: var(--success-base); }
    .pill[data-tone=live] { background: color-mix(in srgb, var(--primary) 14%, transparent); color: var(--primary); }
    .pill[data-tone=info] { background: color-mix(in srgb, var(--warning-base) 14%, transparent); color: var(--warning-base); }
    .save { font-size: 12.5px; color: var(--text-muted); display: inline-flex; align-items: center; gap: 4px; min-width: 80px; }
    .save[data-s=error], .save[data-s=conflict] { color: var(--danger-base); font-weight: 600; }
    .sp { flex: 1; }
    .banner { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 10px 14px; border-radius: var(--radius-md); margin-bottom: 12px; font-size: 13.5px; }
    .banner.warn { background: color-mix(in srgb, var(--danger-base) 8%, var(--bg-surface)); border: 1px solid color-mix(in srgb, var(--danger-base) 30%, var(--border)); }
    .banner.info { background: color-mix(in srgb, var(--primary) 7%, var(--bg-surface)); border: 1px solid color-mix(in srgb, var(--primary) 25%, var(--border)); }
    .banner.good { background: color-mix(in srgb, var(--success-base) 8%, var(--bg-surface)); border: 1px solid color-mix(in srgb, var(--success-base) 30%, var(--border)); }
    .layout { max-width: 900px; margin: 0 auto; }
    .paper { display: flex; flex-direction: column; gap: 14px; padding-bottom: 60px; }
    .card { background: var(--bg-surface); border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 16px; }
    .facts { display: flex; flex-wrap: wrap; gap: 10px 26px; }
    .facts span { display: flex; flex-direction: column; gap: 2px; } .facts small, .secs small, .mode > small { font-size: 12px; color: var(--text-muted); font-weight: 600; }
    .facts b { font-size: 14.5px; } .mm { width: 100px; height: 34px; }
    .secs { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-top: 14px; } .secs small { margin-right: 6px; }
    .chip { padding: 5px 12px; border-radius: 999px; border: 1px solid var(--border); background: var(--bg-surface); font-size: 13px; font-weight: 600; cursor: pointer; color: var(--text-secondary); }
    .chip.on { background: var(--primary); border-color: var(--primary); color: #fff; }
    .mode { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 14px; } .mode > small { grid-column: 1 / -1; }
    .mode button { display: flex; gap: 10px; align-items: flex-start; text-align: left; padding: 10px 12px; border-radius: 12px; border: 1.5px solid var(--border); background: var(--bg-surface); cursor: pointer; color: var(--text-primary); }
    .mode button.on { border-color: var(--primary); background: color-mix(in srgb, var(--primary) 6%, var(--bg-surface)); }
    .mode button span { display: flex; flex-direction: column; } .mode em { font-style: normal; font-size: 12px; color: var(--text-muted); }
    .online h3 { margin: 0 0 12px; font-size: 15px; }
    .og { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; }
    .og label { display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; font-weight: 600; color: var(--text-secondary); }
    .og em { font-style: normal; font-weight: 400; font-size: 11.5px; color: var(--text-muted); }
    .unit { display: flex; align-items: center; gap: 6px; font-weight: 400; } .unit input { width: 90px; }
    .toggles { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 8px; margin-top: 14px; }
    .toggles label { display: flex; gap: 8px; align-items: center; font-size: 13.5px; cursor: pointer; }
    .lbl { display: block; font-size: 12.5px; font-weight: 600; color: var(--text-secondary); margin-bottom: 6px; }
    .mw { color: var(--warning-base); font-weight: 600; }
    .link { display: inline-flex; align-items: center; gap: 5px; background: none; border: 0; padding: 0; color: var(--warning-base); font-weight: 600; cursor: pointer; font-size: 13.5px; }
    .part { display: flex; flex-direction: column; gap: 10px; background: var(--bg-secondary); }
    .ph { display: flex; align-items: center; gap: 10px; }
    .pt { flex: 1; font-size: 16px; font-weight: 700; border: 1px solid transparent; background: transparent; border-radius: 8px; padding: 4px 6px; color: var(--text-primary); }
    .pt:hover:not(:disabled), .pt:focus { border-color: var(--border); background: var(--bg-surface); outline: none; }
    .pm { font-size: 13px; color: var(--text-secondary); font-weight: 600; }
    .pins { font-size: 13.5px; }
    .items { display: flex; flex-direction: column; gap: 10px; min-height: 40px; }
    .empty { padding: 18px; text-align: center; color: var(--text-muted); font-size: 13.5px; border: 1.5px dashed var(--border); border-radius: 12px; background: var(--bg-surface); }
    .ph-drop { min-height: 64px; border: 2px dashed color-mix(in srgb, var(--primary) 40%, var(--border)); border-radius: 12px; background: color-mix(in srgb, var(--primary) 5%, transparent); }
    .cdk-drag-preview { box-shadow: 0 12px 30px -10px rgba(0,0,0,.35); border-radius: 12px; }
    .cdk-drag-animating, .items.cdk-drop-list-dragging .drag-item:not(.cdk-drag-placeholder) { transition: transform 200ms cubic-bezier(0, 0, .2, 1); }
    .add { display: flex; flex-wrap: wrap; gap: 6px; }
    .addb { display: inline-flex; align-items: center; gap: 6px; padding: 8px 12px; border-radius: 10px; border: 1px solid var(--border); background: var(--bg-surface); font-size: 13px; font-weight: 600; cursor: pointer; color: var(--text-primary); }
    .addb:hover { border-color: var(--primary); color: var(--primary); }
    .addb.alt { color: var(--primary); border-style: dashed; }
    .addpart { align-self: flex-start; }
    .prints { font-size: 13px; color: var(--text-secondary); } .prints summary { cursor: pointer; font-weight: 600; } .prints div { padding: 4px 0; }
    .pb { display: flex; flex-direction: column; gap: 12px; }
    .muted { color: var(--text-muted); } .small { font-size: 12.5px; margin: 0; }
    .sug { border: 1px solid var(--border); border-radius: 12px; padding: 12px; display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }
    .sug p { margin: 0; font-size: 14px; line-height: 1.45; }
    .sug.used { opacity: .7; } .onp { display: inline-flex; gap: 4px; align-items: center; font-size: 12.5px; font-weight: 700; color: var(--success-base); }
    .bf { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; } .bf .form-input { flex: 1 1 200px; } .bf .form-select { width: auto; }
    .chk { display: inline-flex; gap: 6px; align-items: center; font-size: 13px; }
    .tchips { display: flex; gap: 6px; flex-wrap: wrap; max-height: 104px; overflow-y: auto; } .tchips i { font-style: normal; opacity: .7; font-size: 11.5px; margin-left: 2px; }
    .dlg-bg { position: fixed; inset: 0; z-index: 1200; background: rgba(15, 23, 42, .45); display: grid; place-items: center; padding: 16px; }
    .dlg { max-width: 460px; width: 100%; display: flex; flex-direction: column; gap: 12px; } .dlg h2 { margin: 0; font-size: 18px; }
    .dlg label { display: flex; flex-direction: column; gap: 5px; font-size: 13px; font-weight: 600; color: var(--text-secondary); }
    .row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; } .da { display: flex; justify-content: flex-end; gap: 8px; }
    .st { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
    .tag { font-size: 11.5px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: color-mix(in srgb, var(--primary) 12%, transparent); color: var(--primary); }
    .tag.soft { background: var(--bg-secondary); color: var(--text-secondary); }
    .so { margin: 0; padding-left: 18px; font-size: 13px; color: var(--text-secondary); } .so li.r { color: var(--success-base); font-weight: 700; }
    .sugimg { max-width: 100%; max-height: 160px; border-radius: 8px; border: 1px solid var(--border); }
    .seg { display: flex; padding: 3px; border-radius: 12px; background: var(--bg-secondary); gap: 3px; }
    .seg button { flex: 1; padding: 7px; border: 0; border-radius: 9px; background: none; font-weight: 600; cursor: pointer; color: var(--text-secondary); font-size: 13px; }
    .seg button.on { background: var(--bg-surface); color: var(--text-primary); box-shadow: 0 1px 3px rgba(0,0,0,.08); }
    .drop { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 22px; border: 2px dashed var(--border); border-radius: 14px; cursor: pointer; text-align: center; color: var(--text-secondary); }
    .pb textarea { min-height: 150px; }
    .unsure { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; font-size: 12.5px; color: var(--text-secondary); }
    .unsure span { width: 100%; }
    .unsure button { padding: 3px 10px; border-radius: 999px; border: 1px dashed var(--warning-base); background: color-mix(in srgb, var(--warning-base) 8%, transparent); color: var(--text-primary); font-size: 12.5px; font-weight: 600; cursor: pointer; }
    .unsure button:hover { background: color-mix(in srgb, var(--warning-base) 18%, transparent); }
    .warnbox { display: flex; gap: 8px; align-items: flex-start; margin: 0; padding: 10px 12px; border-radius: 10px; background: color-mix(in srgb, var(--warning-base) 12%, transparent); color: var(--text-primary); }
    .warnbox app-icon { color: var(--warning-base); flex-shrink: 0; margin-top: 1px; }
    .drop:hover { border-color: var(--primary); color: var(--primary); } .drop.busy { cursor: progress; opacity: .7; } .drop small { font-size: 12px; color: var(--text-muted); }
    .nt { display: flex; gap: 12px; flex-wrap: wrap; font-size: 13px; } .nt label { display: flex; gap: 6px; align-items: center; }
    .dh { display: flex; justify-content: space-between; align-items: center; }
    .preview h4 { margin: 10px 0 0; font-size: 15px; } .pinstr { margin: 0; padding: 8px 12px; background: var(--bg-secondary); border-radius: 8px; font-size: 13.5px; }
    .pq { padding: 10px 0; border-bottom: 1px solid var(--border); display: flex; flex-direction: column; gap: 6px; }
    .pqt { display: flex; gap: 6px; font-size: 14px; } .pqt span { flex: 1; } .pqt em { font-style: normal; font-size: 12px; color: var(--text-muted); }
    .po { display: flex; gap: 8px; align-items: center; font-size: 13.5px; padding-left: 18px; }
    .pa { height: 34px; border: 1px solid var(--border); border-radius: 8px; margin-left: 18px; } .pa.tall { height: 90px; }
    .pk { display: flex; flex-direction: column; gap: 8px; }
    .pk label { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border: 1.5px solid var(--border); border-radius: 12px; cursor: pointer; }
    .pk label.on { border-color: var(--primary); } .pk span { display: flex; flex-direction: column; } .pk em { font-style: normal; font-size: 12.5px; color: var(--text-muted); }
    .opt { display: flex; justify-content: space-between; align-items: center; gap: 10px; text-align: left; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--border); background: var(--bg-surface); cursor: pointer; color: var(--text-primary); }
    .opt:hover { border-color: var(--primary); } .opt span { display: flex; flex-direction: column; } .opt small { color: var(--text-secondary); font-size: 12.5px; }
    .opt em { font-style: normal; color: var(--primary); font-weight: 700; font-size: 13px; white-space: nowrap; }
    .cp { display: flex; align-items: center; gap: 10px; font-size: 13.5px; font-weight: 600; } .cp input { width: 100px; }
    .warnp { display: flex; gap: 6px; align-items: center; color: var(--warning-base); font-weight: 600; font-size: 13px; margin: 0; }
    @media (max-width: 720px) { .mode { grid-template-columns: 1fr; } .dock { bottom: calc(86px + env(safe-area-inset-bottom)); gap: 6px 10px; } .bar-track, .hide-xs { display: none; } }
    @media (prefers-reduced-motion: reduce) { .bar-track i { transition: none; } }
  `],
})
export class PaperBuilderComponent implements OnInit, OnDestroy {
  private readonly confirmBox = inject(ConfirmService);
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toast = inject(ToastService);
  private auth = inject(AuthService);
  private printer = inject(BrandedPrintService);
  private media = inject(TestMediaService);

  p = signal<Paper | null>(null);
  loadError = signal('');
  saveState = signal<'' | 'saving' | 'saved' | 'error' | 'conflict'>('');
  busy = signal(false);
  panel = signal<Panel>('');
  version = signal(0);         // bumps on every local edit so computed values refresh
  target = 0;
  types = TYPES;
  Math = Math;
  typeLabel = typeLabel;
  modes = [
    { value: 'offline', label: 'On paper', hint: 'Print and write', icon: 'printer' },
    { value: 'online', label: 'Online', hint: 'In the app, marked for you', icon: 'monitor' },
    { value: 'both', label: 'Both', hint: 'Print and online', icon: 'layers' },
  ];

  private timer: any = null;
  private saving = false;
  private again = false;
  private dirty = false;

  readonly = computed(() => { this.version(); const P = this.p(); return !P || !P.canEdit || P.savedStatus === 'ready' || P.locked; });
  statusInfo = computed(() => { this.version(); return STATUS_TEXT[this.p()?.status || 'draft'] || STATUS_TEXT['draft']; });
  total = computed(() => { this.version(); return sumMarks(this.p()?.parts || []); });
  count = computed(() => { this.version(); return (this.p()?.parts || []).reduce((a, x) => a + x.items.length, 0); });
  problems = computed(() => { this.version(); return (this.p()?.parts || []).flatMap(pt => pt.items.filter(i => problemOf(i))).map(i => i.key!); });
  marksOk = computed(() => { const P = this.p(); return !!P && (!P.maxMarks || this.total() === P.maxMarks) && !this.problems().length; });

  ngOnInit(): void { this.load(); }
  ngOnDestroy(): void { if (this.dirty) this.saveNow(); clearTimeout(this.timer); }

  @HostListener('window:beforeunload', ['$event'])
  beforeUnload(e: BeforeUnloadEvent) { if (this.dirty || this.saving) { this.saveNow(); e.preventDefault(); e.returnValue = ''; } }

  private load() {
    const id = this.route.snapshot.paramMap.get('id')!;
    this.api.get<any>(`/tests/papers/${id}`).subscribe({
      next: (r) => this.take(r?.data ?? r),
      error: (e) => this.loadError.set(e?.status === 403 ? 'Only the teacher who made this paper, or the principal, can open it.' : e?.status === 404 ? 'This paper does not exist any more.' : 'Could not open the paper.'),
    });
  }
  reload() { this.dirty = false; this.saveState.set(''); this.load(); }

  /** add local tracking keys and defaults to a paper from the server */
  private take(d: any) {
    const P: Paper = { ...d, sections: d.sections || [], classSections: d.classSections || [], settings: { ...d.settings } };
    P.parts = (d.parts || []).map((pt: any) => ({ ...pt, key: pt._id || newId(), items: (pt.items || []).map((i: any) => ({ ...i, body: { ...i.body, options: (i.body.options || []).map((o: any) => ({ ...o })) }, key: i._id || newId() })) }));
    if (!P.parts.length) P.parts = [{ _id: newId(), key: newId(), title: sectionName(0), instructions: '', items: [] }];
    this.p.set(P);
    this.version.update(v => v + 1);
  }

  touch() {
    if (this.readonlyForEdit()) return;
    this.dirty = true;
    this.version.update(v => v + 1);
    this.saveState.set('saving');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.saveNow(), 1200);
  }
  /** settings and closing time can change while a ready test is locked; questions cannot */
  private readonlyForEdit() { const P = this.p(); return !P || !P.canEdit; }

  private payload() {
    const P = this.p()!;
    const body: any = { rev: P.rev, title: P.title, instructions: P.instructions, settings: P.settings };
    if (!P.locked) { body.parts = toSave(P.parts); body.mode = P.mode; }
    if (!P.exam) { body.maxMarks = P.maxMarks ?? null; if (!P.locked) body.sections = P.sections; }
    return body;
  }

  saveNow(): Promise<boolean> {
    const P = this.p();
    if (!P || this.saveState() === 'conflict') return Promise.resolve(false);
    if (this.saving) { this.again = true; return Promise.resolve(true); }
    clearTimeout(this.timer);
    if (!this.dirty) return Promise.resolve(true);
    this.saving = true; this.dirty = false;
    this.saveState.set('saving');
    return firstValueFrom(this.api.put<any>(`/tests/papers/${P._id}`, this.payload())).then((r: any) => {
      const d = r?.data ?? r;
      const cur = this.p()!;
      // keep what the teacher is typing; take the server's version number and status
      cur.rev = d.rev; cur.status = d.status; cur.savedStatus = d.savedStatus; cur.locked = d.locked; cur.started = d.started;
      if (!cur.maxMarks && d.maxMarks) cur.maxMarks = d.maxMarks;
      this.version.update(v => v + 1);
      this.saving = false;
      this.saveState.set(this.dirty ? 'saving' : 'saved');
      if (this.again || this.dirty) { this.again = false; this.dirty = true; return this.saveNow(); }
      return true;
    }).catch((e: any) => {
      this.saving = false;
      if (e?.status === 409) { this.saveState.set('conflict'); return false; }
      this.dirty = true;
      this.saveState.set('error');
      if (!e?.shownByApp) this.toast.error(e?.error?.message || 'Could not save. Your changes are kept here; it will try again.');
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.saveNow(), 5000);
      return false;
    });
  }

  local = toLocalInput;
  setTime(k: 'opensAt' | 'closesAt', v: string) { this.p()!.settings[k] = v ? new Date(v).toISOString() : null; this.touch(); }
  toggleSection(s: string) {
    const P = this.p()!; const on = P.sections.includes(s);
    P.sections = on ? P.sections.filter(x => x !== s) : [...P.sections, s];
    this.touch();
  }

  numberOf(pi: number, i: number) { const P = this.p()!; let n = 0; for (let k = 0; k < pi; k++) n += P.parts[k].items.length; return n + i + 1; }
  partMarks(pt: PaperPart) { this.version(); return Math.round(pt.items.reduce((a, i) => a + (Number(i.marks) || 0), 0) * 100) / 100; }

  addQuestion(pi: number, t: QType) {
    const it = blankQuestion(t); it._id = newId(); it.key = it._id;
    this.p()!.parts[pi].items.push(it);
    this.touch();
    setTimeout(() => document.querySelector<HTMLTextAreaElement>(`#q-${it.key} textarea`)?.focus(), 30);
  }
  async removeItem(pi: number, i: number) {
    const it = this.p()!.parts[pi].items[i];
    if ((it.body.text || '').trim() && !(await this.confirmBox.ask({ title: 'Delete this question?', danger: true, confirm: 'Delete' }))) return;
    this.p()!.parts[pi].items.splice(i, 1); this.touch();
  }
  duplicate(pi: number, i: number) {
    const src = this.p()!.parts[pi].items[i];
    const copy: PaperItem = JSON.parse(JSON.stringify({ body: src.body, marks: src.marks, partial: src.partial, source: src.source }));
    copy._id = newId(); copy.key = copy._id;
    this.p()!.parts[pi].items.splice(i + 1, 0, copy); this.touch();
  }
  moveItem(pi: number, i: number, dir: number) {
    const P = this.p()!; const list = P.parts[pi].items;
    if (dir < 0 && i === 0 && pi > 0) { P.parts[pi - 1].items.push(list.splice(i, 1)[0]); }
    else if (dir > 0 && i === list.length - 1 && pi < P.parts.length - 1) { P.parts[pi + 1].items.unshift(list.splice(i, 1)[0]); }
    else moveItemInArray(list, i, i + dir);
    this.touch();
  }
  drop(e: CdkDragDrop<PaperItem[]>) {
    if (e.previousContainer === e.container) moveItemInArray(e.container.data, e.previousIndex, e.currentIndex);
    else transferArrayItem(e.previousContainer.data, e.container.data, e.previousIndex, e.currentIndex);
    this.touch();
  }
  addPart() { const P = this.p()!; const id = newId(); P.parts.push({ _id: id, key: id, title: sectionName(P.parts.length), instructions: '', items: [] }); this.touch(); }
  async removePart(pi: number) {
    const pt = this.p()!.parts[pi];
    if (pt.items.length && !(await this.confirmBox.ask({ title: `Delete ${pt.title} and its ${pt.items.length} ${pt.items.length === 1 ? 'question' : 'questions'}?`, danger: true, confirm: 'Delete' }))) return;
    this.p()!.parts.splice(pi, 1); if (this.target >= this.p()!.parts.length) this.target = 0; this.touch();
  }
  goToProblem() {
    const k = this.problems()[0]; if (!k) return;
    const el = document.getElementById('q-' + k); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => el?.querySelector<HTMLElement>('textarea, input')?.focus(), 300);
  }

  async setReady(on: boolean) {
    const P = this.p()!;
    this.busy.set(true);
    this.dirty = this.dirty || on;
    if (!(await this.saveNow())) { this.busy.set(false); return; }
    this.api.post<any>(`/tests/papers/${P._id}/ready`, { ready: on }).subscribe({
      next: (r) => { this.busy.set(false); this.take(r?.data ?? r); this.toast.success(on ? 'The paper is ready.' : 'You can change the paper again.'); },
      error: (e) => {
        this.busy.set(false);
        const item = e?.error?.item || e?.error?.message?.item;
        if (item) { const el = document.getElementById('q-' + item); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        if (!e?.shownByApp) this.toast.error(e?.error?.message?.message || e?.error?.message || 'Could not mark it ready');
      },
    });
  }

  // ── side panel
  openPanel(x: Panel) { this.panel.set(x); if (x === 'bank') this.searchBank(true); if (x === 'copy') this.loadCopyChoices(); }
  panelTitle() { return ({ bank: 'Suggested questions', notes: 'Questions from my notes', preview: 'Preview', print: 'Print', copy: 'Make a copy' } as any)[this.panel()] || ''; }
  panelSub() { const P = this.p(); return this.panel() === 'bank' ? `Saved ${P?.subjectName} questions from your school` : ''; }

  bankQuery = '';
  bankType = '';
  bankTopic = '';
  bankMine = false;
  bankItems = signal<any[]>([]);
  bankTotal = signal(0);
  bankTopics = signal<{ topic: string; count: number }[]>([]);
  bankTopicTotal = signal(0);
  bankLoading = signal(false);
  private bankPage = 1;
  private bankTimer: any;
  private loadTopics() {
    const P = this.p(); if (!P) return;
    this.api.get<any>('/tests/bank/topics', { subject: P.subject }).subscribe({ next: (r) => { const d = r?.data ?? r; this.bankTopics.set(d.items || []); this.bankTopicTotal.set(d.total || 0); } });
  }
  searchBank(now = false) { this.loadTopics(); this.reloadBank(now); }
  /** browse by topic (paged), or search across the subject's questions */
  reloadBank(now = false) {
    clearTimeout(this.bankTimer);
    this.bankTimer = setTimeout(() => { this.bankPage = 1; this.fetchBank(false); }, now ? 0 : 300);
  }
  moreBank() { this.bankPage++; this.fetchBank(true); }
  private fetchBank(append: boolean) {
    const P = this.p(); if (!P) return;
    this.bankLoading.set(true);
    const params: any = { subject: P.subject, page: this.bankPage, limit: 25 };
    if (this.bankQuery.trim()) params.search = this.bankQuery.trim();
    if (this.bankType) params.type = this.bankType;
    if (this.bankTopic) params.topic = this.bankTopic;
    if (this.bankMine) params.mine = true;
    this.api.get<any>('/tests/bank', params).subscribe({
      next: (r) => { const d = r?.data ?? r; this.bankItems.set(append ? [...this.bankItems(), ...(d.items || [])] : d.items || []); this.bankTotal.set(d.total || 0); this.bankLoading.set(false); },
      error: () => { if (!append) this.bankItems.set([]); this.bankLoading.set(false); },
    });
  }
  added(id: string) { this.version(); return (this.p()?.parts || []).some(pt => pt.items.some(i => i.source === id)); }
  addFromBank(q: any) {
    const it: PaperItem = { _id: newId(), body: JSON.parse(JSON.stringify(q.body)), marks: q.marks, source: q._id };
    it.key = it._id;
    this.p()!.parts[this.target].items.push(it); this.touch();
    this.toast.success('Added. Changing its marks or wording here does not change the bank.');
  }
  bankSave = signal<{ it: PaperItem; topic: string; difficulty: string; visibility: string } | null>(null);
  saveToBank(it: PaperItem, part: PaperPart) {
    const pr = problemOf(it); if (pr) { this.toast.error(`Finish the question first: ${pr}`); return; }
    if (!this.bankTopics().length) this.loadTopics();
    const topic = part.title && !/^Section [A-Z]$/.test(part.title) ? part.title : (this.lastTopic || '');
    this.bankSave.set({ it, topic, difficulty: 'medium', visibility: 'school' });
  }
  private lastTopic = '';
  confirmSaveToBank() {
    const BS = this.bankSave(); const P = this.p(); if (!BS || !P) return;
    this.lastTopic = BS.topic.trim();
    this.api.post<any>('/tests/bank', { subject: P.subject, grades: P.grade !== null ? [P.grade] : [], topic: BS.topic.trim() || undefined, difficulty: BS.difficulty, visibility: BS.visibility, body: BS.it.body, marks: BS.it.marks }).subscribe({
      next: (r) => { const d = r?.data ?? r; BS.it.source = d._id; this.bankSave.set(null); this.touch(); this.loadTopics(); this.toast.success('Saved to the question bank.'); },
      error: (e) => { if (!e?.shownByApp) this.toast.error(e?.error?.message || 'Could not save it'); },
    });
  }

  notes = '';
  noteSrc: 'paste' | 'file' | 'class' = 'paste';
  readInfo = signal('');
  readWarn = signal(false);
  unsure = signal<string[]>([]);
  /** doubtful words still in the text (a corrected word drops off as the teacher types) */
  unsureLeft() {
    const t = this.notes.toLowerCase();
    return this.unsure().filter(w => new RegExp(`(^|[^a-z])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z])`).test(t)).slice(0, 24);
  }
  /** select the word in the text box so the teacher can type the right one */
  findWord(ta: HTMLTextAreaElement, w: string) {
    const m = new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').exec(this.notes);
    if (!m) { this.unsure.set(this.unsure().filter(x => x !== w)); return; }       // already corrected
    ta.focus(); ta.setSelectionRange(m.index, m.index + m[0].length);
    const line = this.notes.slice(0, m.index).split('\n').length;                    // bring it into view
    ta.scrollTop = Math.max(0, (line - 3) * (parseFloat(getComputedStyle(ta).lineHeight) || 20));
  }
  classNotes = signal<any[]>([]);
  private noteTypesSel() { return this.noteTypes.filter(t => t.on).map(t => t.value); }
  /** read a PDF or photos on the server, then make drafts from the words */
  readFiles(ev: Event) {
    const input = ev.target as HTMLInputElement; const files = Array.from(input.files || []).slice(0, 5); input.value = '';
    if (!files.length) return;
    const big = files.find(f => f.size > 15 * 1024 * 1024); if (big) { this.toast.error(`${big.name} is larger than 15 MB.`); return; }
    const fd = new FormData(); files.forEach(f => fd.append('files', f, f.name));
    fd.append('types', JSON.stringify(this.noteTypesSel())); fd.append('max', '15');
    this.notesBusy.set(true); this.readInfo.set(''); this.readWarn.set(false); this.unsure.set([]);
    this.api.post<any>('/tests/suggest/file', fd).subscribe({
      next: (r) => {
        const d = r?.data ?? r; this.notesBusy.set(false);
        this.notes = d.text || ''; this.drafts.set(d.items || []); this.notesNote.set(d.note || '');
        this.readInfo.set(`Read ${d.readPages} ${d.readPages === 1 ? 'page' : 'pages'}${d.pages > d.readPages ? ' of ' + d.pages : ''}. ${d.note || ''}`);
        this.readWarn.set(/hard to read|No words|Very few words/.test(d.note || ''));
        this.unsure.set(d.unsure || []);
      },
      error: (e) => { this.notesBusy.set(false); if (!e?.shownByApp) this.toast.error(e?.error?.message || 'Could not read the files'); },
    });
  }
  /** start the page reader on the server now, so the first upload does not wait for it */
  private warmed = false;
  warmReader() {
    if (this.warmed) return; this.warmed = true;
    this.api.post<any>('/tests/suggest/warm', {}).subscribe({ error: () => { this.warmed = false; } });
  }
  loadClassNotes() {
    const P = this.p(); if (!P) return;
    this.api.get<any>('/notes', { class: P.class, subject: P.subject }).subscribe({ next: (r) => this.classNotes.set((r?.data ?? r)?.items || []), error: () => this.classNotes.set([]) });
  }
  fromClassNote(n: any) {
    this.notesBusy.set(true);
    this.api.post<any>(`/notes/${n._id}/questions`, { types: this.noteTypesSel(), max: 15 }).subscribe({
      next: (r) => { const d = r?.data ?? r; this.notesBusy.set(false); this.notes = d.text || ''; this.drafts.set(d.items || []); this.notesNote.set(d.note || ''); this.readInfo.set(''); },
      error: (e) => { this.notesBusy.set(false); if (!e?.shownByApp) this.toast.error(e?.error?.message || 'Could not use this note'); },
    });
  }
  noteTypes = [{ value: 'mcq', label: 'Multiple choice', on: true }, { value: 'fill_blank', label: 'Fill in the blank', on: true }, { value: 'true_false', label: 'True or false', on: true }, { value: 'short', label: 'Short answer', on: true }];
  drafts = signal<any[]>([]);
  notesBusy = signal(false);
  notesNote = signal('');
  makeFromNotes() {
    this.notesBusy.set(true);
    this.api.post<any>('/tests/suggest/notes', { text: this.notes, max: 15, types: this.noteTypes.filter(t => t.on).map(t => t.value) }).subscribe({
      next: (r) => { const d = r?.data ?? r; this.drafts.set(d.items || []); this.notesNote.set(d.note || ''); this.notesBusy.set(false); },
      error: (e) => { this.notesBusy.set(false); if (!e?.shownByApp) this.toast.error(e?.error?.message || 'Could not make questions'); },
    });
  }
  private draftToItem(d: any): PaperItem {
    const body: any = { type: d.type, text: d.text };
    if (d.type === 'mcq') body.options = d.options.map((o: any) => ({ id: o.id, text: o.text, correct: o.correct }));
    if (d.type === 'true_false') body.answerBool = d.answerBool;
    if (d.type === 'fill_blank') body.accepted = d.accepted;
    if (d.type === 'short') { body.accepted = []; body.guide = d.guide; }
    const id = newId();
    return { _id: id, key: id, body, marks: d.type === 'short' ? 2 : 1 };
  }
  addDraft(i: number) { this.p()!.parts[this.target].items.push(this.draftToItem(this.drafts()[i])); this.drafts.set(this.drafts().filter((_, j) => j !== i)); this.touch(); }
  addAllDrafts() { this.p()!.parts[this.target].items.push(...this.drafts().map(d => this.draftToItem(d))); this.drafts.set([]); this.touch(); this.toast.success('Added. Read them through and change any word you like.'); }

  // ── copy to another class, section or exam paper
  copyOptions = signal<any[]>([]);
  copyChoices = signal<{ key: string; label: string; sections: string[] }[]>([]);
  copyPick = '';
  private loadCopyChoices() {
    this.api.get<any>('/tests/exam-papers').subscribe({ next: (r) => this.copyOptions.set(((r?.data ?? r)?.items || []).filter((o: any) => !o.paperId)) });
    this.api.get<any>('/tests/places').subscribe({
      next: async (r) => {
        const pl = r?.data ?? r;
        if (!pl.all) {
          const map = new Map<string, any>();
          for (const p of pl.places) for (const sub of p.subjects) {
            const k = `${p.classId}|${sub._id}`; const cur = map.get(k) || { key: k, label: `${p.className} · ${sub.name}`, sections: [] };
            if (p.section) cur.sections.push(p.section); map.set(k, cur);
          }
          this.copyChoices.set([...map.values()]);
          return;
        }
        const [cr, sr]: any[] = await Promise.all([firstValueFrom(this.api.get<any>('/classes')), firstValueFrom(this.api.get<any>('/subjects', { limit: 500 }))]);
        const classes = cr?.data?.data || cr?.data || cr || []; const subs = sr?.data?.data || sr?.data || sr || [];
        this.copyChoices.set(classes.flatMap((c: any) => subs.filter((x: any) => { const ids = (c.subjects || []).map((y: any) => String(y?._id || y)); return !ids.length || ids.includes(String(x._id)); })
          .map((x: any) => ({ key: `${c._id}|${x._id}`, label: `${c.name} · ${x.name}`, sections: [] }))));
      },
    });
  }
  copyToClass() {
    const c = this.copyChoices().find(x => x.key === this.copyPick); if (!c) return;
    const [cls, subject] = c.key.split('|');
    this.copyTo({ class: cls, subject, sections: c.sections });
  }
  async copyTo(target: any) {
    this.busy.set(true);
    await this.saveNow();
    this.api.post<any>(`/tests/papers/${this.p()!._id}/copy`, target).subscribe({
      next: (r) => { this.busy.set(false); this.panel.set(''); const d = r?.data ?? r; this.toast.success('Copy made. You are now on the copy.'); this.router.navigate(['/tests', d._id]).then(() => this.load()); },
      error: (e) => { this.busy.set(false); if (!e?.shownByApp) this.toast.error(e?.error?.message || 'Could not make the copy'); },
    });
  }
  async deletePaper() {
    if (!(await this.confirmBox.ask({ title: 'Delete this paper? This cannot be undone.', danger: true, confirm: 'Delete' }))) return;
    this.dirty = false; clearTimeout(this.timer);
    this.api.delete<any>(`/tests/papers/${this.p()!._id}`).subscribe({
      next: () => { this.toast.success('Paper deleted'); this.router.navigate(['/tests']); },
      error: (e) => { if (!e?.shownByApp) this.toast.error(e?.error?.message || 'Could not delete it'); },
    });
  }

  printAnswers = false;
  copies = 1;
  async print() {
    const P = this.p()!;
    this.busy.set(true);
    try {
      await this.saveNow();
      const r: any = await firstValueFrom(this.api.post<any>(`/tests/papers/${P._id}/print`, { copies: this.copies, withAnswers: this.printAnswers }));
      const log = r?.data ?? r;
      const ids = new Set<string>();
      P.parts.forEach(pt => pt.items.forEach(i => { if (i.body.image) ids.add(i.body.image); (i.body.options || []).forEach(o => o.image && ids.add(o.image)); }));
      const imgs = new Map<string, string>();
      await Promise.all([...ids].map(async id => { try { imgs.set(id, await this.media.url(id)); } catch { /* print without it */ } }));
      this.printer.print({
        title: P.examName || P.title, subtitle: P.examName ? P.subjectName : (P.title !== P.subjectName ? P.subjectName : ''),
        meta: paperMeta(P),
        noSignatures: true,
        extraHtml: paperHtml(P, { answers: this.printAnswers, imgs, printedBy: log.byName || this.auth.user()?.firstName || '', printedAt: new Date(log.printedAt || Date.now()) }),
      });
      this.load();
    } catch (e: any) { if (!e?.shownByApp) this.toast.error(e?.error?.message || 'Could not print'); }
    this.busy.set(false);
  }
}
