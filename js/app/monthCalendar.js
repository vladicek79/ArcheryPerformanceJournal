// The month calendar of History: the finished sessions of one month laid out in Monday-first weeks,
// each day with its sessions and each week with its totals (sessions, arrows, time, points per
// arrow). Pure: no DOM, so the calendar view and the tests share it.
import { monthGrid, monthStart, addMonths } from '../core/calendar.js';
import { sessionStats } from './stats.js';
import { isScored, countsArrows, newestFirst } from './sessionTypes.js';

/** The arrows a session shot: a scored session's (its ends or its result), a blank bale's or a logged one's count. */
export function arrowsOf(s) {
  if (isScored(s.type)) return sessionStats(s).arrows;
  return countsArrows(s.type) ? s.arrows || 0 : 0;
}

/**
 * The totals of some sessions: how many, the arrows shot, the minutes (of those that have a
 * duration) and the points per arrow of the scored ones (null without scored arrows).
 */
export function totalsOf(sessions) {
  let arrows = 0;
  let minutes = 0;
  let points = 0;
  let scoredArrows = 0;
  for (const s of sessions) {
    arrows += arrowsOf(s);
    minutes += s.minutes || 0;
    if (isScored(s.type)) {
      const st = sessionStats(s);
      points += st.total;
      scoredArrows += st.arrows;
    }
  }
  return { sessions: sessions.length, arrows, minutes, avgArrow: scoredArrows ? points / scoredArrows : null };
}

/**
 * The month of `iso` as the calendar shows it: `month` (its first day), and its weeks, Monday to
 * Sunday, only those that have a day of the month. Each day: `iso`, `inMonth`, `today` and its
 * finished `sessions`, earliest first (days of the neighbouring months have theirs too, greyed by
 * the view). Each week: its `days` and the `totals` of its sessions (the whole week, across months).
 */
export function monthWeeks(sessions, iso, today) {
  const month = monthStart(iso);
  const prefix = month.slice(0, 7);
  const byDay = new Map();
  for (const s of sessions) {
    if (s.status !== 'finished' || s.deleted) continue;
    if (!byDay.has(s.date)) byDay.set(s.date, []);
    byDay.get(s.date).push(s);
  }
  // earliest first within a day (newestFirst sorts by date, start time, creation)
  for (const list of byDay.values()) list.sort((a, b) => newestFirst(b, a));
  const weeks = monthGrid(month)
    .filter((week) => week.some((d) => d.startsWith(prefix)))
    .map((week) => {
      const days = week.map((d) => ({ iso: d, inMonth: d.startsWith(prefix), today: d === today, sessions: byDay.get(d) || [] }));
      return { days, totals: totalsOf(days.flatMap((d) => d.sessions)) };
    });
  return { month, weeks };
}

/** The first day of the month `n` months from the month of `iso`. */
export const shiftMonth = (iso, n) => monthStart(addMonths(monthStart(iso), n));
