// History's Calendar: one month, a row for each week from Monday to Sunday and the week's totals
// as the last column. Each day shows its sessions as small cards in their type's colour; on a
// phone the cards shrink to coloured bars, and a tapped day lists its sessions under the month.
import { h, formatDate, todayIso } from '../../core/dom.js';
import * as APL from '../../ui/apl/index.js';
import { monthWeeks, shiftMonth, arrowsOf } from '../monthCalendar.js';
import { sessionStats, fmt } from '../stats.js';
import { isScored, sessionLabel, isSimulated } from '../sessionTypes.js';
import { formatDuration } from '../sessionLogic.js';
import { TYPE_COLORS } from './typeColors.js';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** "2:29" (hours:minutes), for the narrow week column; "–" for none. */
const clock = (minutes) => (minutes ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}` : '–');

/** The number a day's card shows for a session: a scored one's score, else its arrows or minutes. */
function cardFigure(s) {
  if (isScored(s.type)) return String(sessionStats(s).total);
  const arrows = arrowsOf(s);
  if (arrows) return `${arrows} arrows`;
  return s.minutes ? `${s.minutes} min` : '';
}

/** One session on a day: a link in its type's colour (a simulated competition's is dashed). */
function sessionCard(s) {
  const label = sessionLabel(s);
  const figure = cardFigure(s);
  return h(
    'a',
    {
      href: `#/history/${encodeURIComponent(s.id)}`,
      class: ['hcal-card', isSimulated(s) && 'hcal-card--sim'],
      style: { '--hcal-type': TYPE_COLORS[s.type] || 'var(--muted)' },
      'aria-label': [label, s.time, figure].filter(Boolean).join(', '),
      dataset: { fk: `hcal-session-${s.id}` },
    },
    h('span', { class: 'hcal-card-type' }, label),
    figure ? h('span', { class: 'hcal-card-fig' }, figure) : null,
  );
}

/** The totals column of a week: sessions, arrows, time and points per arrow. */
function weekTotals(t) {
  const item = (label, value, compact, cls = null) =>
    h(
      'div',
      { class: ['hcal-total', cls] },
      h('span', { class: 'hcal-total-l' }, label),
      h('span', { class: 'hcal-total-v' }, h('span', { class: 'hcal-wide' }, value), h('span', { class: 'hcal-narrow' }, compact)),
    );
  return h(
    'div',
    // an empty week's totals are faded
    { class: ['hcal-week-totals', !t.sessions && 'hcal-week-totals--empty'], role: 'cell', 'aria-label': `Week: ${t.sessions} sessions, ${t.arrows} arrows, ${formatDuration(t.minutes || null)}` },
    item('Sessions', String(t.sessions), String(t.sessions), 'hcal-total--sessions'),
    item('Arrows', String(t.arrows), String(t.arrows)),
    item('Time', t.minutes ? formatDuration(t.minutes) : '–', clock(t.minutes)),
    item('Avg arrow', fmt(t.avgArrow, 2), fmt(t.avgArrow, 1), 'hcal-total--avg'),
  );
}

/**
 * The calendar of the finished `sessions`. `row(session)` draws a session as in the list (for the
 * tapped day's sessions). Which month and day are open lives in the ui state (`cal`).
 */
export function historyCalendar(ctx, sessions, { row }) {
  const today = todayIso();
  const cal = ctx.ui.get().cal || {};
  const month = cal.month || shiftMonth(today, 0);
  const set = (patch) => ctx.ui.set({ cal: { ...cal, ...patch } });
  const { weeks } = monthWeeks(sessions, month, today);
  const thisMonth = shiftMonth(today, 0);
  // the tapped day: any day in the grid, the neighbouring months' greyed days too
  const shownDay = cal.day ? weeks.flatMap((w) => w.days).find((d) => d.iso === cal.day) : null;
  const day = shownDay ? shownDay.iso : null;
  const dayList = shownDay ? shownDay.sessions : [];
  const monthTitle = formatDate(month, { month: 'long', year: 'numeric' });

  const nav = h(
    'div',
    { class: 'hcal-nav' },
    APL.IconButton({ icon: 'back', label: 'Previous month', onClick: () => set({ month: shiftMonth(month, -1), day: null }), fk: 'hcal-prev' }),
    h('h2', { class: 'hcal-title', 'aria-live': 'polite', dataset: { fk: 'hcal-title' } }, monthTitle),
    APL.IconButton({ icon: 'chevron', label: 'Next month', onClick: () => set({ month: shiftMonth(month, 1), day: null }), fk: 'hcal-next' }),
    month === thisMonth
      ? null
      : h(
          'button',
          { type: 'button', class: 'btn btn-text btn-sm hcal-today', onClick: () => set({ month: thisMonth, day: null }), dataset: { fk: 'hcal-today' } },
          'This month',
        ),
  );

  const head = h(
    'div',
    { class: 'hcal-row hcal-head', role: 'row' },
    WEEKDAYS.map((d) => h('span', { class: 'hcal-wd', role: 'columnheader' }, d)),
    h('span', { class: 'hcal-wd hcal-wd--week', role: 'columnheader' }, 'Week'),
  );

  const dayCell = (d) => {
    const n = Number(d.iso.slice(8));
    const named = formatDate(d.iso, { weekday: 'long', day: 'numeric', month: 'long' });
    const count = d.sessions.length;
    return h(
      'div',
      {
        class: ['hcal-day', !d.inMonth && 'hcal-day--out', d.today && 'hcal-day--today', d.iso === day && 'is-selected'],
        role: 'cell',
      },
      // the whole day is a button (it lists the day's sessions under the month); the cards above it
      // open their session where they are wide enough to tap
      h(
        'button',
        {
          type: 'button',
          class: 'hcal-day-btn',
          'aria-label': `${named}: ${count ? `${count} ${count === 1 ? 'session' : 'sessions'}` : 'no sessions'}`,
          'aria-pressed': String(d.iso === day),
          onClick: () => set({ day: d.iso === day ? null : d.iso }),
          dataset: { fk: `hcal-day-${d.iso}` },
        },
        h('span', { class: 'hcal-day-n' }, String(n)),
      ),
      count ? h('div', { class: 'hcal-cards' }, d.sessions.map(sessionCard)) : null,
    );
  };

  const grid = h(
    'div',
    { class: 'hcal-grid', role: 'table', 'aria-label': `Sessions in ${monthTitle}` },
    head,
    weeks.map((w) => h('div', { class: 'hcal-row', role: 'row' }, w.days.map(dayCell), weekTotals(w.totals))),
  );

  const dayPanel = day
    ? h(
        'section',
        { class: 'hcal-day-list', 'aria-labelledby': 'hcal-day-title' },
        h('h3', { class: 'apl-label', id: 'hcal-day-title' }, formatDate(day, { weekday: 'long', day: 'numeric', month: 'long' })),
        dayList.length
          ? h('ul', { class: 'apl-list plain-list' }, dayList.map((s) => h('li', null, row(s))))
          : h('p', { class: 'apl-cap13' }, 'No sessions on this day.'),
      )
    : null;

  return h('div', { class: 'hcal', dataset: { fk: 'history-calendar' } }, nav, grid, dayPanel);
}
