// The result of a session logged by its score only (scoreOnly.js), as fields: how many parts it is
// typed in (1: the total; a round splits by distance, by unit or in halves), the total or the parts, the arrows
// shot and, optionally, the 10s and 9s. Used on the Shooting page (Score only) and in the Edit result
// sheet of the Session overview.
import { h } from '../../core/dom.js';
import * as APL from '../../ui/apl/index.js';
import { resultTotal, resultProblems, PARTS_MAX } from '../scoreOnly.js';

const toInt = (v) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/**
 * `result`: the editable result as rendered, with as many parts as `split` has (fitParts);
 * `current()` the result as stored now (typing stores without re-rendering). `quiet(patch)` stores a
 * typed change without re-rendering (the field keeps focus); `set(patch)` stores and re-renders (a
 * tap, or a field left: the total and the problems are drawn again). `max`: the best possible score
 * (0: not known). `split`: how the result splits (resultSplit). `fk`: prefix of the fields' test keys.
 */
export function resultFields(result, { current = () => result, quiet, set, max = 0, split, fk = 'result' }) {
  const parts = result.mode === 'parts';
  const n = split.labels.length;
  const num = (label, value, onValue, key, after = () => {}) =>
    APL.TextField({
      label,
      type: 'number',
      inputmode: 'numeric',
      min: 0,
      value: value ?? '',
      fk: `${fk}-${key}`,
      onInput: (e) => (quiet(onValue(toInt(e.target.value))), after()),
      onChange: (e) => set(onValue(toInt(e.target.value))),
    });
  // read at typing time: a part typed without re-rendering is kept when another one is typed
  const part = (i) => (v) => {
    const typed = current().parts || [];
    return { parts: Array.from({ length: n }, (_, k) => (k === i ? v : (typed[k] ?? null))) };
  };
  const total = resultTotal(result);
  // split: the total is the parts' sum, shown as they are typed (those typed so far until all are)
  const sumOf = (r) => (r.parts || []).reduce((t, v) => (Number.isInteger(v) ? (t ?? 0) + v : t), null);
  const sumOut = h(
    'output',
    { class: 'result-sum-value', dataset: { fk: `${fk}-sum` } },
    String(sumOf(result) ?? '—'),
  );
  const showSum = () => (sumOut.textContent = String(sumOf(current()) ?? '—'));
  const sumField = h(
    'div',
    { class: 'apl apl-textfield result-sum' },
    h('span', { class: 'apl-cap13' }, 'Total score'),
    h('span', { class: 'apl-input apl-input--readonly' }, sumOut),
  );
  const problems = total == null ? [] : resultProblems(result, max, split);
  const counts = [
    num('10s', result.tens, (v) => ({ tens: v }), 'tens'),
    num('9s', result.nines, (v) => ({ nines: v }), 'nines'),
  ];
  return [
    // one row: how many parts the result is typed in; 1 is the total alone
    APL.InlineField({
      label: 'Parts / Splits',
      children: APL.Stepper({
        label: 'parts',
        value: parts ? n : 1,
        // a round's parts are its own (its distances, units or halves): the total, or all of them
        next: (v, dir) => (split.fixed ? (dir > 0 ? n : 1) : Math.max(1, Math.min(PARTS_MAX, v + dir))),
        // going back to 1 keeps what was typed: parts that add up fill the total, a total stays for later
        onChange: (c) => {
          if (c > 1) return set({ mode: 'parts', ...(split.fixed ? {} : { count: c }) });
          const sum = resultTotal({ ...current(), mode: 'parts' });
          set(sum != null ? { mode: 'total', total: sum } : { mode: 'total' });
        },
        fk: `${fk}-count`,
      }),
    }),
    parts
      ? h(
          'div',
          // two or four in pairs, three, five or six in threes
          { class: n === 2 || n === 4 ? 'apl-grid-2' : 'apl-grid-3', dataset: { fk: `${fk}-parts` } },
          split.labels.map((label, i) => num(label, result.parts[i], part(i), `part${i + 1}`, showSum)),
        )
      : h(
          'div',
          { class: 'apl-grid-2' },
          num('Total score', result.total, (v) => ({ total: v }), 'total'),
          num('Arrows', result.arrows, (v) => ({ arrows: v }), 'arrows'),
        ),
    parts
      ? h(
          'div',
          { class: 'apl-grid-2' },
          sumField,
          num('Arrows', result.arrows, (v) => ({ arrows: v }), 'arrows'),
        )
      : null,
    h('div', { class: 'apl-grid-2 result-counts' }, ...counts),
    h(
      'p',
      { class: 'apl-cap' },
      [max ? `Best possible ${max}.` : null, '10s and 9s are optional.'].filter(Boolean).join(' '),
    ),
    problems.length
      ? h(
          'p',
          { class: 'apl-cap result-problem', role: 'alert', dataset: { fk: `${fk}-problem` } },
          problems.join(' · '),
        )
      : null,
  ];
}
