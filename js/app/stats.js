// Session statistics (HANDOFF §6). Pure functions returning numbers (null when undefined).
import { arrowValue, maxArrowValue } from './scoring.js';
import { endTarget } from './sessionLogic.js';
import { isScoreOnly, resultStats } from './scoreOnly.js';

export function sumArrows(arrows) {
  return arrows.reduce((t, a) => t + arrowValue(a?.v), 0);
}

function mean(values) {
  return values.length ? values.reduce((t, v) => t + v, 0) / values.length : null;
}

/**
 * `face`: the session's face, for the best possible score (10, 6 on a field face, 11 on a 3D animal
 * per arrow); or a function giving each end's face (sessionStats).
 */
export function computeStats(ends, face = null) {
  const faceOf = typeof face === 'function' ? face : () => face;
  const scored = (e) => e.arrows.filter((a) => a && a.v != null);
  const arrows = ends.flatMap(scored);
  const max = ends.reduce((t, e) => t + scored(e).length * (faceOf(e) ? maxArrowValue(faceOf(e)) : 10), 0);
  const total = sumArrows(arrows);
  const mGraded = arrows.filter((a) => a.m != null);
  const sGraded = arrows.filter((a) => a.s != null);
  const byM = {};
  for (const g of [1, 2, 3, 4, 5]) {
    const xs = arrows.filter((a) => a.m === g);
    byM[g] = { n: xs.length, avgArrow: xs.length ? sumArrows(xs) / xs.length : null };
  }
  return {
    arrows: arrows.length,
    total,
    max,
    avgArrow: arrows.length ? total / arrows.length : null,
    avgM: mean(mGraded.map((a) => a.m)),
    avgS: mean(sGraded.map((a) => a.s)),
    programPct: mGraded.length
      ? Math.round((mGraded.filter((a) => a.m <= 2).length / mGraded.length) * 100)
      : null,
    tens: arrows.filter((a) => a.v === 'X' || a.v === 10).length,
    xs: arrows.filter((a) => a.v === 'X').length,
    ld: ends.reduce((t, e) => t + (e.ld || 0), 0),
    cld: ends.reduce((t, e) => t + (e.cld || 0), 0),
    byM,
  };
}

/**
 * A session's statistics: in a round's session each end's best possible score is its own target's
 * face's. A session logged by its score only (no ends) takes them from its result.
 */
export const sessionStats = (ss) =>
  isScoreOnly(ss) ? resultStats(ss) : computeStats(ss.ends || [], (e) => endTarget(ss, e)?.face ?? ss.face);

/** Format a nullable number with fixed decimals, or an en dash. */
export function fmt(n, decimals = 1) {
  return n == null ? '–' : n.toFixed(decimals);
}
