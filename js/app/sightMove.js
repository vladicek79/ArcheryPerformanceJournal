// The sight move (CONTEXT.md › Sight move): the group of one pass of a scored session as the sight
// sees it. Which arrows count (the pass's, since its last "Sight moved: start again"), which are in
// view (a filter, a spot of the sheet), which are wild, the group centres and how far to move the
// sight, at the pass's own distance and face. The scoring screen and the session overview only draw
// what this answers.
import { allEnds, passes, sightResets, emptyArrow } from './sessionLogic.js';
import {
  groupArrows,
  groupCentre,
  groupSpots,
  matchesFilter,
  matchesSpot,
  sightCorrection,
  wildArrows,
} from './sessionInsights.js';
import { distanceMetres } from './sessionTypes.js';
import { eyeToPinOf, handOf } from './gearFields.js';

/**
 * The ends a pass counts: its own, and after a reset made in it only the arrows shot since (earlier
 * ends drop out; of the end the reset was made in, the slots shot before it are emptied). `since`:
 * the end the reset was made in (1-based), or null.
 */
function countedEnds(session, pass) {
  const ends = allEnds(session);
  const from = sightResets(session)
    .filter((r) => pass.at.includes(r.end))
    .reduce((last, r) => (last == null || r.end > last.end ? r : last), null);
  const counted = pass.at.flatMap((i) => {
    if (from == null || i > from.end || (i === from.end && !from.skip?.length)) return [ends[i]];
    if (i < from.end) return [];
    return [{ ...ends[i], arrows: ends[i].arrows.map((a, k) => (from.skip.includes(k) ? emptyArrow() : a)) }];
  });
  return { ends: counted, since: from ? from.end + 1 : null };
}

/**
 * The group of a session for its sight move.
 * `pass`: the index among passes(session) (default the first), or null for every pass together, which
 * has no sight move (no one distance holds for them) and leaves no arrow out. `setups`: the archer's
 * setups (the eye-to-pin length and the hand when the session's copy has none). `filter`, `spot`: the
 * arrows in view (sessionInsights GROUP_FILTERS; a spot of a multi-spot sheet, null for all).
 * Returns {
 *   target   { distance, distanceUnit, face } of the pass, or null for every pass together
 *   face     the face to draw the group on (the pass's, else the session's)
 *   arrows   the placed arrows counted: { x, y, v, m, s, last, spot, inView }
 *   total    the scored arrows counted, placed or not
 *   spots    the spots of the sheet with arrows on them (none on a single face); `spot` the one in view
 *   centre   the group centre of the arrows in view, wild ones left out (`centreCount` of them);
 *            `centreAll` of all the arrows counted, wild ones left out
 *   since    the end the pass's sight reset was made in (1-based), or null
 *   sight    null without a target or a distance, else { eyeToPinCm, hand, correction }: correction
 *            is sessionInsights.sightCorrection of the arrows in view, null without an eye-to-pin length
 * }
 */
export function sightMove(session, { pass = 0, setups = [], filter = 'all', spot = null } = {}) {
  const p = pass == null ? null : passes(session)[pass] ?? null;
  const target = p ? { distance: p.distance, distanceUnit: p.distanceUnit, face: p.face } : null;
  const { ends, since } = p ? countedEnds(session, p) : { ends: allEnds(session), since: null };
  const face = target?.face ?? session.face;
  const { arrows: placed, total } = groupArrows(ends);
  const spots = groupSpots(placed, face);
  if (!spots.includes(spot)) spot = null;
  const inView = (a) => matchesFilter(a, filter) && matchesSpot(a, spot);
  const shown = placed.filter(inView);
  // with a sight move, wild arrows are left out of the centres too: the cross is what the sight aims at
  const wildShown = new Set(target ? [...wildArrows(shown)].map((i) => shown[i]) : []);
  const wildAll = new Set(target ? [...wildArrows(placed)].map((i) => placed[i]) : []);
  const arrows = placed.map((a) => ({ ...a, inView: inView(a) }));
  const kept = shown.filter((a) => !wildShown.has(a));
  const distance = target ? distanceMetres(target) : null;
  const eyeToPinCm = eyeToPinOf(session, setups);
  const hand = handOf(session, setups);
  return {
    target,
    face,
    arrows,
    total,
    spots,
    spot,
    centre: groupCentre(kept),
    centreCount: kept.length,
    centreAll: groupCentre(placed.filter((a) => !wildAll.has(a))),
    since,
    sight:
      distance > 0
        ? { eyeToPinCm, hand, correction: sightCorrection(shown, { face, distance, eyeToPinCm, hand }) }
        : null,
  };
}
