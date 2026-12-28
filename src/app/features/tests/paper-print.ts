import { Paper, blanks } from './tests.models';

const esc = (v: any) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as any)[c]);
const marks = (n: number) => `${n} ${n === 1 ? 'mark' : 'marks'}`;

/**
 * The body of a printed question paper (the school letterhead comes from the branded print).
 * `answers` = the answer key for teachers. `imgs` = picture id → full link.
 * Every page carries who printed it and when, so a leaked copy can be traced.
 */
export function paperHtml(p: Paper, opts: { answers: boolean; imgs: Map<string, string>; printedBy: string; printedAt: Date }) {
  const img = (id?: string | null, cls = 'qimg') => (id && opts.imgs.get(id) ? `<img class="${cls}" src="${esc(opts.imgs.get(id))}" alt="">` : '');
  let n = 0;
  const parts = p.parts.filter(pt => pt.items.length).map(pt => {
    const partMarks = pt.items.reduce((a, i) => a + (Number(i.marks) || 0), 0);
    const items = pt.items.map(it => {
      n++;
      const b = it.body;
      let text = esc(b.text).replace(/_{3,}/g, '<span class="blank"></span>').replace(/\n/g, '<br>');
      let body = '';
      if (b.type === 'mcq') {
        body = `<ol class="opts">${(b.options || []).filter(o => o.text || o.image).map((o, i) =>
          `<li class="${opts.answers && o.correct ? 'right' : ''}"><span class="ol">${String.fromCharCode(97 + i)})</span> ${esc(o.text)}${img(o.image, 'oimg')}</li>`).join('')}</ol>`;
        if (b.multi && !opts.answers) body = `<p class="note">Choose all that are right.</p>` + body;
      } else if (b.type === 'true_false') {
        body = opts.answers ? `<p class="key">Answer: ${b.answerBool ? 'True' : 'False'}</p>` : `<p class="tf"><span class="box"></span> True &nbsp;&nbsp; <span class="box"></span> False</p>`;
      } else if (b.type === 'fill_blank') {
        if (opts.answers) body = `<p class="key">Answer${blanks(b.text) > 1 ? 's' : ''}: ${(b.accepted || []).map(a => esc(String(a).split('|')[0])).join(', ')}</p>`;
      } else if (b.type === 'short') {
        body = opts.answers ? `<p class="key">${esc((b.accepted || []).join(' / ') || b.guide || '')}</p>` : `<div class="lines" style="--n:2"></div>`;
      } else if (b.type === 'long') {
        const lines = Math.min(Math.max(Math.round((b.words || 100) / 12), 4), 30);
        body = opts.answers ? (b.guide ? `<p class="key">Marking guide: ${esc(b.guide)}</p>` : '') : `<div class="lines" style="--n:${lines}"></div>`;
      }
      return `<li class="q"><div class="qrow"><span class="qn">${n}.</span><div class="qt">${text}${img(b.image)}</div><span class="qm">[${esc(it.marks)}]</span></div>${body}</li>`;
    }).join('');
    return `<section class="part"><h3>${esc(pt.title || '')}<span>${esc(marks(partMarks))}</span></h3>${pt.instructions ? `<p class="pi">${esc(pt.instructions)}</p>` : ''}<ol class="qs">${items}</ol></section>`;
  }).join('');

  const trace = `Printed by ${esc(opts.printedBy)} on ${esc(opts.printedAt.toLocaleString())}${opts.answers ? ' · ANSWER KEY · for teachers only' : ''} · Confidential until the exam`;
  return `
<style>
  .student { display: flex; gap: 18px; margin: 14px 0 6px; font-size: 12px; }
  .student span { flex: 1; border-bottom: 1px solid #999; padding-bottom: 2px; }
  .instr { margin: 12px 0 4px; padding: 8px 12px; border-left: 3px solid var(--brand); background: var(--brand-soft); font-size: 12px; white-space: pre-line; }
  .part { margin-top: 16px; }
  .part h3 { display: flex; justify-content: space-between; font-size: 13.5px; margin: 0 0 4px; padding-bottom: 4px; border-bottom: 1.5px solid var(--ink); }
  .part h3 span { font-weight: 600; font-size: 11.5px; }
  .pi { margin: 2px 0 6px; font-size: 11.5px; font-style: italic; color: var(--muted); }
  .qs { list-style: none; margin: 0; padding: 0; }
  .q { margin: 10px 0 0; page-break-inside: avoid; }
  .qrow { display: flex; gap: 8px; font-size: 12.5px; line-height: 1.45; }
  .qn { font-weight: 700; min-width: 22px; } .qt { flex: 1; } .qm { white-space: nowrap; font-weight: 600; font-size: 11.5px; }
  .blank { display: inline-block; min-width: 90px; border-bottom: 1px solid #333; margin: 0 3px; }
  .qimg { display: block; max-width: 60%; max-height: 180px; margin: 6px 0; } .oimg { max-height: 60px; vertical-align: middle; margin-left: 6px; }
  .opts { list-style: none; margin: 4px 0 0 30px; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 3px 18px; font-size: 12.5px; }
  .opts .ol { font-weight: 600; } .opts li.right { font-weight: 700; text-decoration: underline; }
  .note { margin: 3px 0 0 30px; font-size: 11px; font-style: italic; }
  .tf { margin: 4px 0 0 30px; font-size: 12.5px; } .box { display: inline-block; width: 11px; height: 11px; border: 1px solid #333; vertical-align: -1px; }
  .key { margin: 3px 0 0 30px; font-size: 12px; font-weight: 700; color: #15803d; }
  .lines { margin: 4px 0 0 30px; height: calc(var(--n) * 22px); background: repeating-linear-gradient(transparent 0 21px, #bbb 21px 22px); }
  .trace { margin-top: 18px; text-align: center; font-size: 8.5px; color: #888; }
  .trace-top { font-size: 9px; color: #999; text-align: right; margin-top: 4px; }
  /* on paper the trace line repeats at the bottom of every page */
  @media print { .trace { position: fixed; bottom: 3mm; left: 0; right: 0; margin: 0; } .doc { padding-bottom: 10mm; } }
</style>
<p class="trace-top">${trace}</p>
${opts.answers ? '' : `<div class="student"><span>Name:</span><span>Roll no.:</span><span>Section:</span></div>`}
${p.instructions ? `<div class="instr">${esc(p.instructions)}</div>` : ''}
${parts}
<p class="trace">${trace}</p>`;
}

/** header facts for the printed paper */
export function paperMeta(p: Paper) {
  const mins = (() => {
    const t = (s?: string) => { const m = String(s || '').match(/^(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; };
    const a = t(p.startTime), b = t(p.endTime); return a !== null && b !== null && b > a ? b - a : (p.settings?.duration || 0);
  })();
  return [
    { label: 'Class', value: `${p.className}${p.sections.length ? ' ' + p.sections.join(', ') : ''}` },
    { label: 'Subject', value: p.subjectName },
    ...(p.date ? [{ label: 'Date', value: new Date(p.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) }] : []),
    ...(mins ? [{ label: 'Time', value: mins >= 60 ? `${Math.floor(mins / 60)} h${mins % 60 ? ' ' + (mins % 60) + ' min' : ''}` : `${mins} min` }] : []),
    { label: 'Maximum marks', value: p.maxMarks ?? p.total },
  ];
}
