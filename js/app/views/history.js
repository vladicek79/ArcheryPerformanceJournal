// History tab: training log list → session detail (HANDOFF §6), drawn with the APL components.
import { h, formatDate } from '../../core/dom.js';
import * as APL from '../../ui/apl/index.js';
import { confirmDialog } from './confirm.js';
import { sessionStats, fmt } from '../stats.js';
import { endsPart } from '../scoreOnly.js';
import { T } from '../strings.js';
import { icons } from '../icons.js';
import { isScored, sessionLabel, formSummary, setupSummary, newestFirst } from '../sessionTypes.js';
import { formSections } from './sessionForms.js';
import { allDrillTypes, withDrillNames } from '../catalog.js';
import { formatDuration } from '../sessionLogic.js';
import { competitionLogCard } from './competitionLog.js';
import { TRASH_DAYS } from '../../config.js';
import { renderOverview, renderFormOverview, formCard, watchEndsSection } from './sessionOverview.js';
import { historyCalendar } from './historyCalendar.js';

/** The finished session's questions to the archer (the `confirm` adapter of ctx.finished). */
export function askAboutFinishedSession(q) {
  if (q.kind === 'purge') {
    return confirmDialog({
      title: 'Delete for good?',
      message: 'The session is removed permanently. This cannot be undone.',
      confirmLabel: T.delete,
      danger: true,
    });
  }
  if (q.kind === 'delete-end') {
    return confirmDialog({
      title: `Delete end ${q.index + 1}?`,
      message: 'Its arrows, grades and let-downs are removed from the session. This cannot be undone.',
      confirmLabel: 'Delete end',
      danger: true,
    });
  }
  return confirmDialog({ title: 'Delete session?', message: T.confirmDeleteSession, confirmLabel: T.delete, danger: true });
}

export function renderHistory(ctx, params) {
  const id = params[0];
  if (id === 'deleted') return renderTrash(ctx);
  if (id) {
    const session = ctx.finished.get(id);
    if (session) return renderDetail(ctx, session, params[1] === 'review' && isScored(session.type) ? 'finished' : 'history');
  }
  return renderList(ctx);
}

const typeLabel = (ss) => sessionLabel(ss);

/** Date and start time on a list row: "Thu 12 Nov 2026 · 18:00". */
const listWhen = (ss) =>
  `${formatDate(ss.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}${ss.time ? ` · ${ss.time}` : ''}`;

/** The setup line of a scored session: competition, distance, face, ends, duration. */
const scoredSummary = (ss) =>
  [ss.competition?.event, setupSummary(ss, endsPart(ss), ss.minutes != null ? formatDuration(ss.minutes) : '')]
    .filter(Boolean)
    .join(' · ');

/** One session in the list. */
function sessionRow(ss) {
  const href = `#/history/${encodeURIComponent(ss.id)}`;
  if (!isScored(ss.type)) {
    const review = ss.review?.workOn?.trim();
    return APL.SessionRow({
      href,
      when: listWhen(ss),
      type: typeLabel(ss),
      summary: formSummary(ss) || '—',
      note: review ? `Improve: ${review}` : null,
      fk: `session-${ss.id}`,
    });
  }
  const st = sessionStats(ss);
  return APL.SessionRow({
    href,
    when: listWhen(ss),
    type: typeLabel(ss),
    summary: scoredSummary(ss),
    score: { total: st.total, max: st.max },
    stats: [
      ['M', fmt(st.avgM)],
      ['S', fmt(st.avgS)],
      ['Program', st.programPct == null ? '–' : `${st.programPct}%`],
    ],
    fk: `session-${ss.id}`,
  });
}

function renderList(ctx) {
  const sessions = ctx.finished.list();
  const binned = ctx.finished.deleted().length;
  // List | Calendar (a month of weeks, Monday to Sunday, with the week's totals)
  const calendar = ctx.ui.get().historyView === 'calendar';
  const viewSwitch = APL.SegmentedControl({
    label: 'History view',
    value: calendar ? 'calendar' : 'list',
    options: [
      { value: 'list', label: 'List' },
      { value: 'calendar', label: 'Calendar' },
    ],
    onChange: (v) => ctx.ui.set({ historyView: v }),
    fk: 'history-view',
  });
  return {
    content: h(
      'div',
      { class: 'apl-screen' },
      APL.ScreenHeader({
        title: T.trainingLog,
        trailing: h('span', { class: 'apl-cap13 apl-header-count' }, `${sessions.length} sessions`),
      }),
      h(
        'div',
        { class: ['apl-screen-body', calendar && 'apl-screen-body--wide'] },
        viewSwitch,
        calendar ? historyCalendar(ctx, sessions, { row: sessionRow }) : null,
        sessions.length || calendar ? null : h('p', { class: 'apl-cap13' }, T.noSessions),
        sessions.length && !calendar
          ? h(
              'ul',
              { class: 'apl-list plain-list' },
              sessions.map((ss) => h('li', null, sessionRow(ss))),
            )
          : null,
        binned && !calendar
          ? APL.NavRow({
              href: '#/history/deleted',
              icon: icons.trash(),
              title: 'Recently deleted',
              detail: `${binned} ${binned === 1 ? 'session' : 'sessions'}`,
              fk: 'trash-link',
            })
          : null,
        calendar ? null : competitionLogCard(ctx),
      ),
    ),
    // the calendar uses the full width of a desktop browser
    wide: calendar,
  };
}

/** The gym sessions before this one, newest first, for an exercise's "last time" line. */
function gymBefore(ctx, ss) {
  const all = ctx.repo.list('sessions', { sort: newestFirst }).filter((s) => s.type === 'gym');
  return all.slice(all.findIndex((s) => s.id === ss.id) + 1);
}

/** Strength / gym / mental session: its form (editable, saved as you go), the review and delete. */
function renderFormDetail(ctx, ss) {
  const settings = ctx.repo.getSettings();
  const types = allDrillTypes(settings);
  // drills keep their type's name, as on a newly saved SPT session (catalog.withDrillNames)
  const named = (update) => (cur) => {
    const patch = update(cur);
    return patch.drills ? { ...patch, drills: withDrillNames(patch.drills, types) } : patch;
  };
  const change = (update, { rerender = true } = {}) => {
    if (ctx.finished.change(ss.id, named(update)).status === 'saved' && rerender) ctx.rerender();
  };
  // the scored session's page is the template: header with ⋯, cards, the review, Details
  return renderFormOverview(ctx, ss, {
    title: `${typeLabel(ss)} session`,
    cards: [
      ss.type === 'gym'
        ? // its exercises are cards inside the card, spaced as on the running gym session
          formCard(formSections('gym', ss, change, { ui: ctx.ui, pastSessions: gymBefore(ctx, ss), settings }), 'gym-body')
        : formCard(formSections(ss.type, ss, change, { settings })),
      // a blank bale shot with the watch: its ends from the watch (heart rate, shot cycle, grades)
      ss.type === 'blank' ? watchEndsSection(ss.watchEnds) : null,
    ].filter(Boolean),
    // equipment is not asked for mental, SPT and gym sessions
    gear: !['mental', 'strength', 'gym'].includes(ss.type),
  });
}

function renderDetail(ctx, ss, mode) {
  if (!isScored(ss.type)) return renderFormDetail(ctx, ss);
  return renderOverview(ctx, ss, { mode });
}

/** Recently deleted: sessions kept TRASH_DAYS after Delete, to restore or delete for good. */
function renderTrash(ctx) {
  const items = ctx.finished.deleted();
  const left = (days) => (days <= 1 ? 'Removed within a day' : `Removed in ${days} days`);
  const summary = (ss) =>
    isScored(ss.type) ? setupSummary(ss, endsPart(ss), `${sessionStats(ss).total} points`) : formSummary(ss) || '—';
  const restore = (ss) => {
    const { status } = ctx.finished.restore(ss.id);
    if (status === 'restored') ctx.toast('Session restored.');
    if (status === 'restored' || status === 'none') ctx.rerender();
  };
  const purge = async (ss) => {
    const { status } = await ctx.finished.purge(ss.id);
    if (status === 'purged' || status === 'none') ctx.rerender();
  };
  return {
    content: h(
      'div',
      { class: 'apl-screen' },
      APL.ScreenHeader({ title: 'Recently deleted', onBack: () => ctx.navigate('history'), backLabel: 'Back to history' }),
      h(
        'div',
        { class: 'apl-screen-body' },
        h('p', { class: 'apl-cap13' }, `Deleted sessions are kept here for ${TRASH_DAYS} days, then removed for good.`),
        items.length ? null : h('p', { class: 'apl-cap13' }, 'Nothing here.'),
        items.length
          ? h(
              'ul',
              { class: 'apl-list plain-list' },
              items.map(({ session: ss, daysLeft }) =>
                h(
                  'li',
                  null,
                  APL.SessionRow({
                    when: listWhen(ss),
                    type: typeLabel(ss),
                    summary: summary(ss),
                    foot: left(daysLeft),
                    actions: [
                      APL.Button({ children: 'Restore', variant: 'secondary', onClick: () => restore(ss), fk: `restore-${ss.id}` }),
                      h(
                        'button',
                        { type: 'button', class: 'btn btn-text danger', onClick: () => purge(ss), dataset: { fk: `purge-${ss.id}` } },
                        'Delete now',
                      ),
                    ],
                  }),
                ),
              ),
            )
          : null,
      ),
    ),
  };
}
