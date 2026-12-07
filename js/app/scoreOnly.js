// Score only: a training or competition session logged by its result alone, when the arrows and
// ends are not known, only the numbers: the total, or its parts (the distances of a round, the units
// of a course, the halves, or as many parts as the archer splits it in) that add up to it, the
// number of arrows shot and, when known, the 10s and 9s. Such a session is a scored session with no
// ends and a `result`; everything that reads a session's score (sessionStats, History, Insights)
// takes its numbers from the result.
import { maxArrowValue } from './scoring.js';
import { roundTotals } from './rounds.js';

/**
 * How the result is typed: one total, or its parts (the total is their sum). 'halves' is how a
 * result was split before parts (two halves, stored as `halves: [a, b]`): still read, never written.
 */
export const RESULT_MODES = ['total', 'parts', 'halves'];

/** The most arrows a result may count (a 1440 is 144; a two-day event fits too). */
export const RESULT_ARROWS_MAX = 400;

/** Arrows a result starts with when no round says otherwise: two halves of 36 (a 72-arrow round). */
export const DEFAULT_RESULT_ARROWS = 72;

/** How many parts a result without a round may be split in (a round decides its own). */
export const PARTS_MIN = 2;
export const PARTS_MAX = 6;
/** The most parts a stored result may have. */
const PARTS_STORED_MAX = 12;

/** A part's name by its place: 1st, 2nd, 3rd, 4th� */
const ordinal = (n) =>
  `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
const ordinals = (n) => Array.from({ length: n }, (_, i) => ordinal(i + 1));
const HALF_LABELS = ordinals(2);

/** An empty result: nothing typed yet, `arrows` as the round or the setup gives them. */
export const emptyResult = (arrows = DEFAULT_RESULT_ARROWS, mode = 'total') => ({
  mode,
  total: null,
  parts: [],
  // the number of parts when no round decides it
  count: PARTS_MIN,
  arrows,
  tens: null,
  nines: null,
});

/** Whether a session was logged by its result alone (no ends). */
export const isScoreOnly = (session) => !!session?.result && !(session.ends?.length > 0);

const isInt = (v) => Number.isInteger(v) && v >= 0;
const clampCount = (n) => Math.max(PARTS_MIN, Math.min(PARTS_MAX, Number.isInteger(n) ? n : PARTS_MIN));

/** The first half of a list of ends and the rest (an odd one goes to the first). */
const halvesOf = (ends) => {
  const n = Math.ceil(ends.length / 2);
  return [ends.slice(0, n), ends.slice(n)];
};
const maxOf = (ends) => roundTotals({ ends }).max;

/**
 * How a result splits into parts. A round's plan decides: a round of several distances by distance
 * (a 1440 in four, a 900 in three), a course by its two units, a round at one distance in halves.
 * Without one, `count` parts (two are the halves). Returns { kind ('distance' / 'unit' / 'half' /
 * 'part'), labels, maxes (each part's best possible score; null without a round), fixed (the round
 * decides the count) }.
 */
export function resultSplit(plan = null, count = PARTS_MIN) {
  const ends = plan?.ends || [];
  if (ends.length) {
    if (plan.course)
      return {
        kind: 'unit',
        labels: ['1st unit', '2nd unit'],
        maxes: halvesOf(ends).map(maxOf),
        fixed: true,
      };
    // the round's passes, in order: one part per distance
    const passes = [];
    for (const e of ends) {
      const last = passes[passes.length - 1];
      if (last && last.pass === e.pass) last.ends.push(e);
      else passes.push({ pass: e.pass, ends: [e] });
    }
    if (passes.length > 1) {
      return {
        kind: 'distance',
        labels: passes.map((p) => `${p.ends[0].distance} ${p.ends[0].distanceUnit || 'm'}`),
        maxes: passes.map((p) => maxOf(p.ends)),
        fixed: true,
      };
    }
    return { kind: 'half', labels: HALF_LABELS, maxes: halvesOf(ends).map(maxOf), fixed: true };
  }
  const n = clampCount(count);
  return {
    kind: n === 2 ? 'half' : 'part',
    labels: ordinals(n),
    maxes: null,
    fixed: false,
  };
}

/** A part's score, from a stored part ({ label, score }) or a typed one (a number). */
const scoreOf = (p) => (p && typeof p === 'object' ? p.score : p);

/** The scores of a result's parts (an older result's halves too); [] for a total. */
export function partScores(r) {
  if (r?.mode === 'halves') return Array.isArray(r.halves) ? r.halves : [];
  if (r?.mode === 'parts') return Array.isArray(r.parts) ? r.parts.map(scoreOf) : [];
  return [];
}

/**
 * A stored result's parts as { label, score } (an older result's halves as "1st", "2nd"),
 * or null when it is a total.
 */
export function resultParts(r) {
  if (r?.mode === 'halves' && Array.isArray(r.halves))
    return r.halves.map((score, i) => ({ label: HALF_LABELS[i], score }));
  if (r?.mode === 'parts' && Array.isArray(r.parts))
    return r.parts.map((p) => ({ label: p?.label ?? '', score: scoreOf(p) }));
  return null;
}

/** An editable result with exactly the split's number of parts (what was typed kept by position). */
export function fitParts(r, split) {
  const n = split.labels.length;
  const typed = r.parts || [];
  return { ...r, parts: Array.from({ length: n }, (_, i) => scoreOf(typed[i]) ?? null) };
}

/** The result's total: the sum of the parts when all are typed (split), else the total typed. */
export function resultTotal(r) {
  if (!r) return null;
  if (r.mode === 'parts' || r.mode === 'halves') {
    const scores = partScores(r);
    return scores.length >= 2 && scores.every(isInt) ? scores.reduce((t, s) => t + s, 0) : null;
  }
  return isInt(r.total) ? r.total : null;
}

/** The best possible score of a session's result: its round's, else arrows × the face's best arrow. */
export function resultMax(session) {
  const arrows = session?.result?.arrows;
  if (!isInt(arrows)) return 0;
  if (session.round?.ends?.length) {
    const t = roundTotals(session.round);
    // a round shot in full; any other count at the round's average best arrow
    return t.arrows === arrows ? t.max : Math.round((t.max / t.arrows) * arrows);
  }
  return arrows * maxArrowValue(session.face);
}

/**
 * What is wrong with a result as typed (empty when it can be saved), against its best possible
 * score `max` (0: not checked) and its `split` (each part against its own best, else an even share
 * of `max`). Messages are the archer's to read.
 */
export function resultProblems(r, max = 0, split = null) {
  const errs = [];
  if (!r || typeof r !== 'object') return ['Enter the result'];
  if (!isInt(r.arrows) || r.arrows < 1 || r.arrows > RESULT_ARROWS_MAX)
    errs.push(`Arrows: 1 to ${RESULT_ARROWS_MAX}`);
  const split_ =
    r.mode === 'parts' || r.mode === 'halves'
      ? split || resultSplit(null, partScores(r).length || PARTS_MIN)
      : null;
  const total = resultTotal(r);
  if (total == null)
    errs.push(
      !split_ ? 'Enter the total' : split_.labels.length === 2 ? 'Enter both parts' : 'Enter every part',
    );
  else if (max && total > max) errs.push(`The total is more than the best possible ${max}`);
  if (split_) {
    const scores = partScores(r);
    const best = (i) => split_.maxes?.[i] ?? (max ? Math.ceil(max / split_.labels.length) : 0);
    const over = scores.findIndex((s, i) => isInt(s) && best(i) && s > best(i));
    if (over >= 0) errs.push(`${split_.labels[over]} is more than the best possible ${best(over)}`);
  }
  if (r.tens != null && !isInt(r.tens)) errs.push('10s: a whole number');
  if (r.nines != null && !isInt(r.nines)) errs.push('9s: a whole number');
  if (isInt(r.arrows) && isInt(r.tens) && r.tens > r.arrows) errs.push('More 10s than arrows');
  if (isInt(r.arrows) && isInt(r.nines) && (r.tens || 0) + r.nines > r.arrows)
    errs.push('More 10s and 9s than arrows');
  return errs;
}

/**
 * The result as stored: the total always (the parts' sum when split), the parts with their labels
 * only when split (`split` names them), 10s and 9s only when typed (Xs are no longer asked: an older
 * result's are dropped).
 */
export function storedResult(r, split = null) {
  const parts = r.mode === 'parts' || r.mode === 'halves';
  const scores = partScores(r);
  const labels = (split || resultSplit(null, scores.length)).labels;
  return {
    mode: parts ? 'parts' : 'total',
    total: resultTotal(r),
    ...(parts ? { parts: scores.map((score, i) => ({ label: labels[i] ?? ordinal(i + 1), score })) } : {}),
    arrows: r.arrows,
    ...(isInt(r.tens) ? { tens: r.tens } : {}),
    ...(isInt(r.nines) ? { nines: r.nines } : {}),
  };
}

/** A stored result back into the editable shape (an older result's halves become two parts). */
export function editableResult(r) {
  const scores = partScores(r);
  const split = scores.length > 0;
  const { halves: _h, ...rest } = r || {};
  return {
    ...emptyResult(r?.arrows),
    ...rest,
    mode: split ? 'parts' : 'total',
    parts: scores,
    count: split ? clampCount(scores.length) : PARTS_MIN,
  };
}

/** What is wrong with a stored result (collections.js validation). */
export function resultErrors(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return ['invalid result'];
  const errs = [];
  if (!RESULT_MODES.includes(r.mode)) errs.push('invalid result mode');
  if (!isInt(r.total)) errs.push('invalid result total');
  if (!(isInt(r.arrows) && r.arrows >= 1 && r.arrows <= RESULT_ARROWS_MAX))
    errs.push('invalid result arrows');
  if (r.mode === 'halves') {
    if (!(Array.isArray(r.halves) && r.halves.length === 2 && r.halves.every(isInt)))
      errs.push('invalid result halves');
    else if (r.halves[0] + r.halves[1] !== r.total) errs.push('result halves do not add up to the total');
  }
  if (r.mode === 'parts') {
    const ok =
      Array.isArray(r.parts) &&
      r.parts.length >= 2 &&
      r.parts.length <= PARTS_STORED_MAX &&
      r.parts.every(
        (p) =>
          p && typeof p === 'object' && typeof p.label === 'string' && p.label.length <= 40 && isInt(p.score),
      );
    if (!ok) errs.push('invalid result parts');
    else if (r.parts.reduce((t, p) => t + p.score, 0) !== r.total)
      errs.push('result parts do not add up to the total');
  }
  if (r.tens != null && !isInt(r.tens)) errs.push('invalid result 10s');
  // Xs are no longer asked; a result saved before may still have them
  if (r.xs != null && !isInt(r.xs)) errs.push('invalid result Xs');
  if (r.nines != null && !isInt(r.nines)) errs.push('invalid result 9s');
  return errs;
}

/**
 * The statistics of a score-only session, in the shape of computeStats (stats.js): the numbers the
 * result has, null for what only arrows would tell (grades), 0 for let-downs.
 */
export function resultStats(session) {
  const r = session.result;
  const arrows = r.arrows || 0;
  const total = resultTotal(r) ?? 0;
  return {
    arrows,
    total,
    max: resultMax(session),
    avgArrow: arrows ? total / arrows : null,
    avgM: null,
    avgS: null,
    programPct: null,
    tens: r.tens ?? null,
    xs: null,
    nines: r.nines ?? null,
    ld: 0,
    cld: 0,
    byM: Object.fromEntries([1, 2, 3, 4, 5].map((g) => [g, { n: 0, avgArrow: null }])),
    scoreOnly: true,
  };
}

/** How a score-only session's result is described in a line: "312 + 318" (its parts) or "score only". */
export const resultLine = (r) => {
  const scores = partScores(r);
  return scores.length ? scores.join(' + ') : 'score only';
};

/** The part of a scored session's summary line that counts what it has: "12 ends", or its result. */
export const endsPart = (session) =>
  isScoreOnly(session)
    ? `${session.result.arrows} arrows · ${resultLine(session.result)}`
    : `${session.ends.length} ends`;
