// New session, step 1 (what you do) and the Shooting page: training, competition and blank bale
// behind one switch. Every field starts from the last session of the kind shown (lastSetup.js);
// nothing starts until Start is tapped.
import { h } from '../../core/dom.js';
import * as APL from '../../ui/apl/index.js';
import { T } from '../strings.js';
import { icons } from '../icons.js';
import { lastSetupOf, SHOOTING_KINDS, ARROW_GOALS } from '../lastSetup.js';
import {
  ARROWS_PER_END_MIN,
  ARROWS_PER_END_MAX,
  isMultiSpot,
  spotLayout,
  spotOrderOf,
  isDefaultSpotOrder,
  spotOrderLabel,
  FACES,
} from '../scoring.js';
import { spotOrderEditor, spotOrderPicture } from './spotOrder.js';
import {
  TYPE_LABELS,
  setupSummary,
  emptyCompetition,
  CONDITIONS,
  parseConditions,
  joinConditions,
  toggleCondition,
  emptyFields,
  BOW_LABELS,
} from '../sessionTypes.js';
import {
  ROUND_GROUPS,
  roundsOf,
  roundByName,
  roundPlan,
  faceChoices,
  roundTotals,
  prescribedSpotOrder,
} from '../rounds.js';
import { faceLabel } from '../scoring.js';
import { setupState, whenSection, equipmentSection, chosenEquipment } from './sessionSetup.js';
import { resultFields } from './resultEditor.js';
import { emptyResult, resultProblems, storedResult, resultMax, resultSplit, fitParts, DEFAULT_RESULT_ARROWS } from '../scoreOnly.js';
import { formSections } from './sessionForms.js';
import {
  FACE_GROUPS,
  FACE_STANDARDS,
  isFaceStandard,
  inFaceStandard,
  sizesFor,
  sizeForStandard,
  DISTANCE_MIN,
  DISTANCE_MAX,
  STANDARD_DISTANCES,
  snapDistance,
  facesForSize,
  typeForSize,
  faceIdOf,
  pickOf,
  isInnerTen,
  pickLabel,
  arrowsPerEndFor,
} from './setupFaces.js';


export const KIND_LABELS = { training: 'Training', competition: 'Competition', blank: 'Blank bale' };
const START_LABELS = { training: 'Start training', competition: 'Start competition', blank: 'Start blank bale' };
const SAVE_LABELS = { training: 'Save training', competition: 'Save competition' };

// ---------------------------------------------------------------- step 1

/**
 * A card of step 1: an icon well, the title and its line, a chevron; `extra` below. `big`: the
 * highlighted card; `choice`: a card of a choice page (big text on the plain surface), `accent` its
 * well in the accent colours.
 */
function typeCard({ href, icon, title, detail, fk, extra = null, big = false, choice = false, accent = false }) {
  return h(
    'a',
    { href, class: ['ns-type', big && 'ns-type--big', choice && 'ns-type--choice'], dataset: { fk } },
    h(
      'span',
      { class: 'ns-type-row' },
      h('span', { class: ['ns-type-well', accent && 'ns-type-well--accent'], 'aria-hidden': 'true' }, icon),
      h(
        'span',
        { class: 'ns-type-text' },
        h('span', { class: 'ns-type-title' }, title),
        h('span', { class: 'ns-type-detail' }, detail),
      ),
      h('span', { class: 'ns-type-go', 'aria-hidden': 'true' }, icons.chevron()),
    ),
    extra,
  );
}

/**
 * Strength (#/new/strength-choice): SPT (its own page, #/new/strength) or Gym (#/new/gym). Opening
 * this page starts nothing.
 */
export function renderStrengthChoice(ctx) {
  const tags = (list) => h('span', { class: 'ns-type-tags' }, list.map((t) => h('span', { class: 'ns-type-tag' }, t)));
  return {
    content: h(
      'div',
      { class: 'apl-screen' },
      APL.ScreenHeader({
        title: 'Strength / technique',
        onBack: () => ctx.navigate('new'),
        backLabel: 'Back to session type',
      }),
      h(
        'nav',
        { class: 'apl-screen-body ns-types', 'aria-label': 'Strength or technique session' },
        typeCard({
          href: '#/new/strength',
          icon: APL.Icon({ name: 'stopwatch', size: 24 }),
          title: TYPE_LABELS.strength,
          detail: 'Archery-specific strength and technique with the bow',
          fk: 'strength-spt',
          extra: tags(['SPT holds', 'Draws with bow', 'Band draws', 'Interval timer']),
          choice: true,
          accent: true,
        }),
        typeCard({
          href: '#/new/gym',
          icon: icons.dumbbell(24),
          title: TYPE_LABELS.gym,
          detail: 'Exercises, sets and reps — or just a note',
          fk: 'strength-gym',
          extra: tags(['Upper body', 'Core', 'Cardio', 'Mobility']),
          choice: true,
        }),
      ),
    ),
  };
}

/**
 * Step 1: Shooting (training, competition, blank bale on one card), Strength / technique (SPT or
 * gym) and Mental. A shooting session already over is logged from Shooting too (a past start time),
 * by its score only or its volume (Training › Record).
 */
export function renderTypeChoice(ctx) {
  return {
    content: h(
      'div',
      { class: 'apl-screen' },
      APL.ScreenHeader({ title: 'New session', onBack: () => ctx.navigate('home'), backLabel: 'Back to dashboard' }),
      h(
        'nav',
        { class: 'apl-screen-body ns-types', 'aria-label': 'Session type' },
        typeCard({
          href: '#/new/shooting/training',
          icon: APL.Icon({ name: 'target', size: 26 }),
          title: 'Shooting',
          detail: 'Arrows at the target or the bale',
          fk: 'type-shooting',
          big: true,
          extra: h(
            'span',
            { class: 'ns-type-tags' },
            SHOOTING_KINDS.map((k) => h('span', { class: 'ns-type-tag' }, KIND_LABELS[k])),
          ),
        }),
        typeCard({
          href: '#/new/strength-choice',
          icon: icons.dumbbell(),
          title: 'Strength / technique',
          detail: 'SPT strength or technique drills, or a gym workout',
          fk: 'type-strength',
        }),
        typeCard({
          href: '#/new/mental',
          icon: icons.mental(),
          title: TYPE_LABELS.mental,
          detail: 'Visualisation, breathing, shot routine',
          fk: 'type-mental',
        }),
      ),
    ),
  };
}

// ---------------------------------------------------------------- the Shooting page

/** A kind's fields as the last session of that kind left them. */
function fromLast(settings, kind) {
  const last = lastSetupOf(settings, kind);
  if (kind === 'blank') return { goal: last.goal };
  // the face as the picker has it: one no longer offered takes its replacement (the 80 cm 10–6 → the
  // WA 6-ring face), a size the catalogue does not list falls back to the type's first size
  const pick = pickOf(last.face, last.bowType);
  const fields = {
    distance: Math.max(DISTANCE_MIN, Math.min(DISTANCE_MAX, last.distance)),
    distanceUnit: last.distanceUnit === 'yd' ? 'yd' : 'm',
    face: faceIdOf(pick),
    bowType: pick.bowType,
    // the standard the face picker was last limited to
    faceStandard: last.faceStandard,
    arrowsPerEnd: last.arrowsPerEnd,
    grading: last.grading,
    spotOrders: last.spotOrders || {},
  };
  if (kind !== 'competition') return fields;
  // the event is new every time; the round and the conditions are usually the same as last time
  const round = last.round || '';
  return {
    ...fields,
    // a round's face choice (the indoor triple, triangular or single face) is the face it last started on
    roundFace: last.face,
    // a WA field round's units (marked, unmarked or one of each), as last time
    roundVariant: last.roundVariant || null,
    startTarget: 0,
    competition: { event: '', round, conditions: last.conditions || '', otherRound: !!round && !roundByName(round), simulated: last.simulated === true },
  };
}

/**
 * A kind's fields with the equipment's bow type (none: as they are). The face follows it: a compound
 * bow takes the inner-10 version of the face where there is one, a recurve the full 10.
 */
export function withBowType(fields, bowType) {
  if (!bowType || !fields.face || fields.bowType === bowType) return fields;
  return { ...fields, bowType, face: faceIdOf({ ...pickOf(fields.face, fields.bowType), bowType }) };
}

/** The catalogue round a competition's fields are shot to (null: none picked, or one typed in). */
export const roundOfFields = (fields) =>
  fields.competition && !fields.competition.otherRound ? roundByName(fields.competition.round) : null;

/** What a session shot to the fields' round follows (rounds.js roundPlan), or null. */
export function planOfFields(fields) {
  const round = roundOfFields(fields);
  return round ? roundPlan(round, { bowType: fields.bowType, face: fields.roundFace, variant: fields.roundVariant }) : null;
}

/** The tabs Training | Competition | Blank bale; switching replaces the page in the history. */
function kindTabs(ctx, kind) {
  const go = (k) => k !== kind && ctx.navigate(`new/shooting/${k}`, { replace: true });
  const onKeydown = (e) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const n = SHOOTING_KINDS.length;
    const next = SHOOTING_KINDS[(SHOOTING_KINDS.indexOf(kind) + step + n) % n];
    // the new tab takes the focus first, so it keeps it when the page is drawn again
    e.currentTarget.querySelector(`[data-fk="kind-${next}"]`)?.focus();
    go(next);
  };
  return h(
    'div',
    {
      class: 'apl apl-seg ns-kinds',
      role: 'tablist',
      'aria-label': 'Kind of shooting',
      style: { '--apl-cols': String(SHOOTING_KINDS.length) },
      onKeydown,
    },
    SHOOTING_KINDS.map((k) =>
      h(
        'button',
        {
          type: 'button',
          role: 'tab',
          id: `kind-${k}`,
          'aria-selected': String(k === kind),
          'aria-controls': 'shooting-panel',
          tabindex: k === kind ? '0' : '-1',
          dataset: { fk: `kind-${k}` },
          onClick: () => go(k),
        },
        KIND_LABELS[k],
      ),
    ),
  );
}

// ---------------------------------------------------------------- the Competition tab
// When and Record (shared with Training), Event, Round (the round drives everything under it),
// Conditions, then the equipment. The round is picked in the Round sheet and the spot order set in the Spot order sheet;
// the page shows only what the round leaves open.

/** The round sheet's tabs: the picker groups of rounds.js, in the order an archer meets them. */
const ROUND_TABS = [
  { id: 'wa-indoor', label: 'Indoor' },
  { id: 'wa-outdoor', label: 'Outdoor' },
  { id: 'wa-field', label: 'Field' },
  { id: 'ifaa', label: 'IFAA' },
].filter((t) => ROUND_GROUPS.some((g) => g.id === t.id));

/** "18 m", "90/70/50/30 m", "25/18 m"; each unit once, in the order shot. */
function distancesText(ends) {
  const byUnit = [];
  for (const e of ends) {
    let u = byUnit.find((x) => x.unit === e.distanceUnit);
    if (!u) byUnit.push((u = { unit: e.distanceUnit, list: [] }));
    if (!u.list.includes(e.distance)) u.list.push(e.distance);
  }
  return byUnit.map((u) => `${u.list.join('/')} ${u.unit}`).join(' + ');
}

/**
 * A plan's two lines for the round card and the round rows: what is shot ("18 m · 40 cm · 20 ends
 * × 3"; a course "24 targets × 3 · 20–80 cm") and its totals ("60 arrows · max 600").
 */
export function roundLines(plan) {
  const { arrows, max } = roundTotals(plan);
  const sizes = [...new Set(plan.ends.map((e) => FACES[e.face]?.size).filter(Boolean))];
  const per = [...new Set(plan.ends.map((e) => e.arrowsPerEnd))];
  const each = per.length === 1 ? ` × ${per[0]}` : '';
  const n = plan.ends.length;
  const total = `${arrows} arrows · max ${max}`;
  if (plan.course) {
    const lo = Math.min(...sizes);
    const hi = Math.max(...sizes);
    const faces = sizes.length ? (lo === hi ? `${lo} cm` : `${lo}–${hi} cm`) : null;
    return { line: [`${n} targets${each}`, faces].filter(Boolean).join(' · '), total };
  }
  const faces = sizes.length ? `${sizes.join('/')} cm` : null;
  return { line: [distancesText(plan.ends), faces, `${n} ends${each}`].filter(Boolean).join(' · '), total };
}

/** A face id as the APL drawing ({ kind, inner10 }) the face picker draws it with. */
const faceDrawing = (face, bowType) => {
  const p = pickOf(face, bowType);
  return { kind: p.faceType, inner10: isInnerTen(p) };
};

/** The name of a round typed in (Other round), or ''. */
const otherRoundName = (fields) => (fields.competition?.otherRound ? (fields.competition.round || '').trim() : '');

/** Whether a competition can start: a round from the catalogue, or one typed in with its name. */
export const competitionReady = (fields) => !!planOfFields(fields) || !!otherRoundName(fields);

/** "WA 18 m · Recurve", "… · Score only": the bottom bar's summary of a competition. */
export function competitionSummary(fields) {
  const plan = planOfFields(fields);
  const score = fields.entry === 'score' ? ['Score only'] : [];
  if (plan) return [plan.name, BOW_LABELS[plan.bowType], ...score].join(' · ');
  const other = otherRoundName(fields);
  if (other) return [other, distanceText(fields), BOW_LABELS[pickFromFields(fields).bowType], ...score].join(' · ');
  return 'Pick a round to start';
}

/**
 * The Competition tab's sections after When, Record (and a score-only result): Event, Round and
 * Conditions. `open`: the sheets (round, spots, face).
 */
function competitionSections(fields, { setKind, quietKind, open, scoreOnly, bow }) {
  const comp = fields.competition;
  const setComp = (patch) => setKind({ competition: { ...comp, ...patch } });
  const typed = (patch) => quietKind({ competition: Object.assign(comp, patch) });
  const { chips, rest } = parseConditions(comp.conditions);

  const event = APL.Section({
    label: 'Event',
    id: 'setup-event',
    children: [
      APL.TextField({
        label: 'Event',
        hideLabel: true,
        placeholder: 'Event name, e.g. Indoor Cup Bratislava',
        value: comp.event,
        fk: 'comp-event',
        onInput: (e) => typed({ event: e.target.value }),
      }),
      // a real competition, or one simulated in training (remembered for the next one)
      APL.Switch({
        title: 'Simulated',
        detail: 'Shot in training as if it were a competition',
        checked: comp.simulated === true,
        onChange: (on) => setComp({ simulated: on }),
        fk: 'comp-simulated',
      }),
      // a score-only session has no arrows to grade
      scoreOnly
        ? null
        : APL.Switch({
            title: 'Mental grading',
            detail: 'Grade each arrow: mental program (M) and shooting cycle (S)',
            checked: fields.grading !== false,
            onChange: (on) => setKind({ grading: on }),
            fk: 'grading',
          }),
    ],
  });

  const conditions = APL.Section({
    label: 'Conditions',
    id: 'setup-cond',
    accessory: h('span', { class: 'apl-cap' }, 'optional'),
    children: [
      APL.OptionPills({
        label: 'Conditions',
        multiple: true,
        value: chips,
        options: CONDITIONS.map((c) => ({ value: c, label: c })),
        onChange: (c) => setComp({ conditions: toggleCondition(comp.conditions, c) }),
        fk: 'comp-cond',
      }),
      // conditions typed before the chips existed stay editable as text
      rest
        ? APL.TextField({
            label: 'Other conditions',
            value: rest,
            fk: 'comp-cond-text',
            onInput: (e) => typed({ conditions: joinConditions(chips, e.target.value) }),
          })
        : null,
    ],
  });

  return [event, roundSection(fields, setKind, open, { scoreOnly, bow }), conditions];
}

/**
 * The card of a sheet's spot order: a small picture of the order and the order spelled out. Its
 * picture is as big as the face's above it: the face card's, or with `small` the face tiles'.
 */
function spotOrderCard(fields, face, openSpots, { small = false } = {}) {
  const order = spotOrderOf(face, fields.spotOrders?.[spotLayout(face)]);
  const text = spotOrderLabel(face, order);
  const card = APL.SummaryCard({
    compact: true,
    leading: spotOrderPicture(face, order),
    title: 'Spot order',
    subtitle: text,
    label: `Spot order: ${text}. Change`,
    onClick: () => openSpots(face, order),
    fk: 'spot-order-card',
  });
  if (small) card.classList.add('apl-summary--small');
  return card;
}

/**
 * Round: one card that opens the Round sheet, then only what the round leaves open (the bow type,
 * the face where it allows several, the spot order of a sheet, the units of a WA field round, the
 * target a course starts at). A round typed in (Other): the distance, the face and arrows per end.
 */
function roundSection(fields, setKind, open, { scoreOnly, bow = {} }) {
  const comp = fields.competition;
  const round = roundOfFields(fields);
  const plan = planOfFields(fields);
  const target = () => APL.Icon({ name: 'target', size: 26 });
  const children = [];

  if (plan) {
    const { line, total } = roundLines(plan);
    const first = faceDrawing(plan.ends[0].face, plan.bowType);
    const roundCard = APL.SummaryCard({
      leading: APL.TargetFace({ kind: first.kind, size: 52, inner10: first.inner10 }),
      title: plan.name,
      subtitle: line,
      meta: total,
      label: `Round: ${plan.name}, ${line}, ${total}. Change`,
      onClick: open.round,
      fk: 'round-card',
    });
    // its title as big as the other cards' ("Spot order", "40 cm")
    roundCard.classList.add('apl-summary--bigtitle');
    children.push(roundCard);
    // the bow type: the round's own, else the equipment's; asked only when neither says
    if (!round.bowType && !bow.fixed) {
      children.push(
        APL.FieldGroup({
          label: 'Bow type',
          id: 'setup-bow',
          children: [
            bowTypeControl(plan.bowType, (b) => setKind({ bowType: b }), 'round-bow'),
            bow.note ? bowNote(bow.note) : null,
          ],
        }),
      );
    }
    const choices = faceChoices(round, fields.bowType);
    if (choices && choices.length > 1) {
      children.push(
        APL.FieldGroup({
          label: T.targetFace,
          id: 'setup-round-face',
          children: APL.FaceTiles({
            label: 'Target face',
            value: plan.ends.map((e) => e.face).find((f) => choices.includes(f)),
            options: choices.map((f) => {
              const d = faceDrawing(f, plan.bowType);
              return { value: f, kind: d.kind, inner10: d.inner10, label: APL.FACE_NAMES[d.kind] || faceLabel(f) };
            }),
            onChange: (f) => setKind({ roundFace: f }),
            fk: 'round-face',
          }),
        }),
      );
    }
    // a sheet: the spot order the archer picks, or the one the rules set
    const sheet = plan.ends.find((e) => isMultiSpot(e.face));
    if (sheet && !scoreOnly) {
      const prescribed = prescribedSpotOrder(round, sheet.face);
      children.push(
        prescribed
          ? APL.FieldGroup({
              label: 'Spot order',
              id: 'setup-spot-order',
              children: h(
                'div',
                { class: 'so-rule' },
                h('p', { class: 'so-now', dataset: { fk: 'spot-order-rule' } }, spotOrderLabel(sheet.face, prescribed)),
                h('span', { class: 'apl-cap' }, 'set by the rules'),
              ),
            })
          : spotOrderCard(fields, sheet.face, open.spots, { small: true }),
      );
    }
    if (round.variants) {
      children.push(
        APL.FieldGroup({
          label: 'Units',
          id: 'setup-round-variant',
          children: APL.SegmentedControl({
            label: 'Units',
            value: plan.variant,
            options: round.variants.map((v) => ({ value: v.id, label: v.id === 'mixed' ? 'One of each' : v.label })),
            onChange: (v) => setKind({ roundVariant: v, startTarget: 0 }),
            fk: 'round-variant',
          }),
        }),
      );
    }
    if (plan.course && !scoreOnly) {
      const start = Math.min(fields.startTarget || 0, plan.ends.length - 1);
      children.push(
        APL.InlineField({
          label: 'Starting target',
          children: APL.Stepper({
            label: 'starting target',
            value: start + 1,
            min: 1,
            max: plan.ends.length,
            display: `${start + 1} of ${plan.ends.length}`,
            onChange: (n) => setKind({ startTarget: n - 1 }),
            fk: 'start-target',
          }),
        }),
      );
    }
  } else if (comp.otherRound) {
    // a round typed in: the archer sets the distance, the face and the arrows per end
    const p = pickFromFields(fields);
    const name = otherRoundName(fields);
    children.push(
      APL.SummaryCard({
        leading: target(),
        title: name || 'Other round',
        subtitle: 'Other round',
        label: `Round: ${name || 'other round'}, other round. Change`,
        onClick: open.round,
        fk: 'round-card',
      }),
      APL.FieldGroup({ label: T.distance, id: 'setup-dist', children: distanceCard(fields, open.distance) }),
      APL.FieldGroup({
        label: T.targetFace,
        id: 'setup-face',
        children: APL.FaceCard({
          kind: p.faceType,
          size: p.faceSize,
          inner10: isInnerTen(p),
          meta: BOW_LABELS[p.bowType],
          label: `Target face: ${pickLabel(p)}, ${BOW_LABELS[p.bowType]}. Change`,
          onClick: open.face,
          fk: 'face-card',
        }),
      }),
    );
    if (isMultiSpot(fields.face) && !scoreOnly) children.push(spotOrderCard(fields, fields.face, open.spots));
    if (!scoreOnly) {
      children.push(APL.FieldGroup({ label: T.arrowsPerEnd, id: 'setup-n', children: arrowsCard(fields, open.arrows) }));
    }
  } else {
    children.push(
      APL.SummaryCard({
        leading: target(),
        title: 'Pick a round',
        subtitle: 'WA, field or IFAA — or your own',
        label: 'Pick a round',
        onClick: open.round,
        fk: 'round-card',
      }),
    );
  }
  return APL.Section({ label: 'Round', id: 'setup-round', children });
}

/**
 * The Round sheet: Indoor · Outdoor · Field · IFAA, the tab's rounds (tapping one picks it and
 * closes the sheet), and Other round at the end, which asks for the round's name (Done). `draft`:
 * { tab, other, name }, taken when the sheet opened.
 */
function roundSheet(draft, fields, { setDraft, quietDraft, onPick, onOther, onClose }) {
  const current = roundOfFields(fields);
  const tab = ROUND_TABS.find((t) => t.id === draft.tab) || ROUND_TABS[0];
  const done = APL.Button({
    children: 'Done',
    disabled: !(draft.name || '').trim(),
    onClick: () => (draft.name || '').trim() && onOther(draft.name.trim()),
    fk: 'round-done',
  });
  const row = (r) => {
    const { line, total } = roundLines(roundPlan(r, { bowType: fields.bowType }));
    return APL.RoundRow({
      name: r.name,
      caption: `${line} · ${total}`,
      badge: r.bowType ? BOW_LABELS[r.bowType] : null,
      selected: current === r,
      onClick: () => onPick(r),
      fk: `round-${r.id}`,
    });
  };
  return {
    onClose,
    returnFk: 'round-card',
    node: APL.Dialog({
      sheet: true,
      pinned: true,
      sheetClass: 'apl-dialog--rise',
      title: 'Round',
      idPrefix: 'round-picker',
      onClose,
      closeLabel: 'Close',
      footer: draft.other ? [done] : null,
      children: [
        APL.SegmentedControl({
          label: 'Round group',
          value: draft.other ? null : tab.id,
          options: ROUND_TABS.map((t) => ({ value: t.id, label: t.label })),
          onChange: (id) => setDraft({ tab: id, other: false }),
          fk: 'round-tab',
        }),
        draft.other
          ? APL.Section({
              label: 'Other round',
              id: 'round-other',
              children: [
                APL.TextField({
                  label: 'Round name',
                  placeholder: 'e.g. Indoor 2 × 30',
                  value: draft.name,
                  // the same key as the Other round button, so the field takes the focus it had
                  fk: 'round-other',
                  onInput: (e) => {
                    quietDraft({ name: e.target.value });
                    done.disabled = !e.target.value.trim();
                  },
                }),
                h('p', { class: 'apl-cap13 ns-note' }, 'You set the distance, target face and arrows per end yourself.'),
              ],
            })
          : [
              h(
                'div',
                { class: 'apl-facelist', role: 'radiogroup', 'aria-label': `${tab.label} rounds` },
                roundsOf(tab.id).map(row),
              ),
              APL.AddButton({ children: 'Other round', onClick: () => setDraft({ other: true }), fk: 'round-other' }),
            ],
      ],
    }),
  };
}

/**
 * The Spot order sheet: a large numbered picture of the sheet (tap a spot, then another, to swap;
 * dragging works too), the order spelled out and Back to default. `draft`: { face, order }; Done
 * saves it, the X, the scrim and Escape close it without saving.
 */
function spotOrderSheet(draft, { setDraft, onDone, onClose }) {
  return {
    onClose,
    returnFk: 'spot-order-card',
    node: APL.Dialog({
      sheet: true,
      sheetClass: 'apl-dialog--rise apl-dialog--fit',
      title: 'Spot order',
      idPrefix: 'spot-order-sheet',
      onClose,
      closeLabel: 'Close without saving',
      footer: [APL.Button({ children: 'Done', onClick: onDone, fk: 'spot-done' })],
      children: spotOrderEditor(draft.face, draft.order, (o) => setDraft({ order: o }), 'spot-order', {
        large: true,
        hint: 'Tap a spot, then another, to swap their numbers',
      }),
    }),
  };
}

/** The pick of the face picker ({ faceType, faceSize, bowType }) a kind's fields stand for. */
const pickFromFields = (fields) => pickOf(fields.face, fields.bowType);

/** "18 m", "20 yd". */
const distanceText = (fields) => `${fields.distance} ${fields.distanceUnit === 'yd' ? 'yd' : 'm'}`;

/** "18 m · 40 cm · WA vertical triple · 3 arrows/end · Recurve": the bottom bar's summary. */
export const scoredSummary = (fields) => {
  const plan = planOfFields(fields);
  if (plan) return [plan.name, `${roundTotals(plan).arrows} arrows`, BOW_LABELS[plan.bowType]].join(' · ');
  const p = pickFromFields(fields);
  const entry = entryOf(fields, 'training');
  if (entry === 'volume') return [distanceText(fields), pickLabel(p), 'Volume', BOW_LABELS[p.bowType]].join(' · ');
  const count = entry === 'score' ? 'Score only' : `${fields.arrowsPerEnd} arrows/end`;
  return [distanceText(fields), pickLabel(p), count, BOW_LABELS[p.bowType]].join(' · ');
};

/**
 * The standard the face picker opens limited to: the one remembered with the setup while the face
 * belongs to it, else all.
 */
const standardFromFields = (fields, pick) =>
  isFaceStandard(fields.faceStandard) && inFaceStandard(pick.faceType, fields.faceStandard)
    ? fields.faceStandard
    : 'all';

/**
 * Distance (− / + through the standard distances, m / yd), Target face (one card that opens the face
 * picker, and under it the card of a triple or Vegas sheet's spot order, which opens the Spot order
 * sheet), and arrows per end of a scored kind (its grading is under When).
 * `scoreOnly`: no ends are shot, so neither the arrows per end nor the spot order is asked.
 */
function scoredSections(fields, setKind, { openPicker, openSpots, openDistance, openArrows }, { scoreOnly = false } = {}) {
  const p = pickFromFields(fields);
  return [
    APL.Section({ label: T.distance, id: 'setup-dist', children: distanceCard(fields, openDistance) }),
    APL.Section({
      label: T.targetFace,
      id: 'setup-face',
      children: [
        APL.FaceCard({
          kind: p.faceType,
          size: p.faceSize,
          inner10: isInnerTen(p),
          // the drawing names the face; the bow type goes under the size
          meta: BOW_LABELS[p.bowType],
          label: `Target face: ${pickLabel(p)}, ${BOW_LABELS[p.bowType]}. Change`,
          onClick: openPicker,
          fk: 'face-card',
        }),
        // triple / Vegas: the order the spots are shot in, set in the Spot order sheet
        isMultiSpot(fields.face) && !scoreOnly ? spotOrderCard(fields, fields.face, openSpots) : null,
      ],
    }),
    scoreOnly ? null : APL.Section({ label: T.arrowsPerEnd, id: 'setup-n', children: arrowsCard(fields, openArrows) }),
  ];
}

const UNIT_NAMES = { m: 'Metres', yd: 'Yards' };

/** The Distance card: the distance big ("18 m"), the unit under it; it opens the Distance sheet. */
function distanceCard(fields, openDistance) {
  const unit = fields.distanceUnit === 'yd' ? 'yd' : 'm';
  return APL.PickerCard({
    leading: APL.Icon({ name: 'distance', size: 44, strokeWidth: 1.8 }),
    value: `${fields.distance} ${unit}`,
    meta: UNIT_NAMES[unit],
    label: `Distance: ${fields.distance} ${unit}. Change`,
    onClick: openDistance,
    fk: 'dist-card',
  });
}

/**
 * The "Distance" sheet: metres or yards, then the unit's standard distances (and the one set, when
 * it is not one of them). It edits `draft` ({ unit, distance }, a copy taken when it opened); Done
 * saves it, the X, the scrim and Escape close it without saving. A new unit moves the distance to
 * its nearest standard one (the number is never converted).
 */
function distancePickerSheet(draft, { setDraft, onDone, onClose }) {
  const { unit, distance } = draft;
  const list = STANDARD_DISTANCES[unit] || STANDARD_DISTANCES.m;
  const values = list.includes(distance) ? list : [...list, distance].sort((a, b) => a - b);
  return {
    onClose,
    returnFk: 'dist-card',
    node: APL.Dialog({
      sheet: true,
      // both units' lists fill three rows of five: the sheet keeps its height when the unit changes
      sheetClass: 'apl-dialog--rise apl-dialog--fit',
      title: T.distance,
      idPrefix: 'dist-picker',
      onClose,
      closeLabel: 'Close without saving',
      // the chosen chip already shows the distance: Done alone
      footer: [APL.Button({ children: 'Done', onClick: onDone, fk: 'dist-done' })],
      children: [
        APL.Section({
          label: 'Unit',
          children: APL.SegmentedControl({
            label: 'Distance unit',
            value: unit,
            options: [
              { value: 'm', label: UNIT_NAMES.m },
              { value: 'yd', label: UNIT_NAMES.yd },
            ],
            onChange: (u) => u !== unit && setDraft({ unit: u, distance: snapDistance(u, distance) }),
            fk: 'dist-unit',
          }),
        }),
        APL.Section({
          // spelled out: the label is drawn in capitals ("m" would read "M")
          label: `Distance in ${UNIT_NAMES[unit].toLowerCase()}`,
          children: APL.ChipGrid({
            label: 'Distance',
            columns: 5,
            numeric: true,
            value: distance,
            options: values.map((d) => ({ value: d, label: String(d) })),
            onChange: (d) => setDraft({ distance: d }),
            fk: 'dist',
          }),
        }),
      ],
    }),
  };
}

/** "3 arrows", "1 arrow". */
const arrowsText = (n) => `${n} ${n === 1 ? 'arrow' : 'arrows'}`;

/** The Arrows per end card: the count big ("3 arrows"), "per end" under it; it opens its sheet. */
function arrowsCard(fields, openArrows) {
  return APL.PickerCard({
    leading: APL.Icon({ name: 'arrows', size: 44, strokeWidth: 1.8 }),
    value: arrowsText(fields.arrowsPerEnd),
    meta: 'per end',
    label: `Arrows per end: ${fields.arrowsPerEnd}. Change`,
    onClick: openArrows,
    fk: 'n-card',
  });
}

/**
 * The "Arrows per end" sheet: 1 to 12 in two rows of six. It edits `draft` ({ n }, taken when it
 * opened); Done saves it, the X, the scrim and Escape close it without saving.
 */
function arrowsPickerSheet(draft, { setDraft, onDone, onClose }) {
  const values = [];
  for (let n = ARROWS_PER_END_MIN; n <= ARROWS_PER_END_MAX; n += 1) values.push(n);
  return {
    onClose,
    returnFk: 'n-card',
    node: APL.Dialog({
      sheet: true,
      sheetClass: 'apl-dialog--rise apl-dialog--fit',
      title: T.arrowsPerEnd,
      idPrefix: 'n-picker',
      onClose,
      closeLabel: 'Close without saving',
      footer: [APL.Button({ children: 'Done', onClick: onDone, fk: 'n-done' })],
      children: APL.ChipGrid({
        label: 'Arrows per end',
        columns: 6,
        numeric: true,
        value: draft.n,
        options: values.map((n) => ({ value: n, label: String(n) })),
        onChange: (n) => setDraft({ n }),
        fk: 'n',
      }),
    }),
  };
}

/** Recurve | Compound, for when the equipment does not say (none chosen, or a setup without one). */
const bowTypeControl = (value, onChange, fk) =>
  APL.SegmentedControl({
    label: 'Bow type',
    value,
    options: [
      { value: 'recurve', label: BOW_LABELS.recurve },
      { value: 'compound', label: BOW_LABELS.compound },
    ],
    onChange,
    fk,
  });

/** Under the bow type when the chosen setup has none: set it there once and it is not asked again. */
const bowNote = (setupName) =>
  h('p', { class: 'apl-cap ns-note', dataset: { fk: 'bow-note' } }, `Set the bow type in ${setupName} (Gear › Bow) and it is taken from there.`);

/**
 * The "Target face" sheet: the standard (All, WA, NFAA, IFAA) that limits the sizes and faces shown,
 * the face size, the bow type and the faces that come in that size, grouped Regular / Field /
 * Hunter / 3D. It edits `draft` ({ standard, faceType, faceSize, bowType }, a copy taken when it
 * opened); Done saves it, the X, the scrim and Escape close it without saving. A new bow type keeps
 * the face; a size or a standard the face does not come in moves it to the first face that does.
 * `bow`: { fixed } when the equipment sets the bow type (no choice shown), { note } to say where to set it.
 */
function facePickerSheet(draft, { setDraft, onDone, onClose, bow = {} }) {
  const { standard } = draft;
  const is3d = draft.faceType === 'animal';
  const size = sizeForStandard(standard, draft.faceSize ?? 40);
  const setSize = (v) => setDraft({ faceSize: v, faceType: typeForSize(is3d ? 'full' : draft.faceType, v, standard) });
  const setStandard = (std) => {
    // 3D stays picked where the standard has it; otherwise the face follows the size
    if (is3d && inFaceStandard('animal', std)) return setDraft({ standard: std });
    const v = sizeForStandard(std, draft.faceSize ?? 40);
    setDraft({ standard: std, faceSize: v, faceType: typeForSize(is3d ? 'full' : draft.faceType, v, std) });
  };
  // 3D has no size: picking it keeps the last size for when a sized face is picked again
  const pickFace = (type) => setDraft({ faceType: type, faceSize: size });
  const sizes = sizesFor(standard);
  return {
    onClose,
    returnFk: 'face-card',
    node: APL.Dialog({
      sheet: true,
      sheetClass: 'apl-dialog--rise',
      title: T.targetFace,
      idPrefix: 'face-picker',
      onClose,
      closeLabel: 'Close without saving',
      // what Done saves, kept up to date with every choice in the sheet
      footer: [
        h(
          'p',
          { class: 'apl-sheet-summary', 'aria-live': 'polite', dataset: { fk: 'face-summary' } },
          [pickLabel({ ...draft, faceSize: size }), BOW_LABELS[draft.bowType]].join(' · '),
        ),
        APL.Button({ children: 'Done', onClick: onDone, fk: 'face-done' }),
      ],
      children: [
        APL.Section({
          label: 'Standard',
          children: APL.SegmentedControl({
            label: 'Standard',
            value: standard,
            options: FACE_STANDARDS.map((o) => ({ value: o.id, label: o.label })),
            onChange: setStandard,
            fk: 'face-std',
          }),
        }),
        APL.Section({
          label: 'Face size (cm)',
          // up to five sizes in one row; all eight in two rows of four (one row would leave each
          // under 44 px at 360 px)
          children: APL.ChipGrid({
            label: 'Face size',
            columns: sizes.length <= 5 ? sizes.length : 4,
            numeric: true,
            // 3D has no size: no size is on
            value: is3d ? null : size,
            options: sizes.map((v) => ({ value: v, label: String(v) })),
            onChange: setSize,
            fk: 'face-size',
          }),
        }),
        bow.fixed
          ? null
          : APL.Section({
              label: 'Bow type',
              children: [
                bowTypeControl(draft.bowType, (b) => setDraft({ bowType: b }), 'face-bow'),
                bow.note ? bowNote(bow.note) : null,
              ],
            }),
        ...FACE_GROUPS.map((g) => {
          const list = facesForSize(size, standard).filter((f) => f.group === g.id);
          if (!list.length) return null;
          return APL.Section({
            label: g.label,
            children: h(
              'div',
              { class: 'apl-facelist', role: 'radiogroup', 'aria-label': `${g.label} faces` },
              list.map((f) =>
                APL.FaceRow({
                  kind: f.id,
                  selected: draft.faceType === f.id,
                  inner10: isInnerTen({ ...draft, faceType: f.id, faceSize: size }),
                  onClick: () => pickFace(f.id),
                  fk: `face-${f.id}`,
                }),
              ),
            ),
          });
        }),
      ],
    }),
  };
}

/** How a kind's fields are recorded: 'arrows', 'score' or (a training only) 'volume'. */
export const entryOf = (fields, kind) =>
  fields.entry === 'score' || (fields.entry === 'volume' && kind === 'training') ? fields.entry : 'arrows';

/**
 * How a training or competition is recorded: arrow by arrow (the scoring screen), by its score only
 * (scoreOnly.js), when only the result is known, or (a training) by its volume, the number of
 * arrows shot with no score (a session of the stored type 'manual'). The last two are saved
 * straight to History.
 */
function entrySection(fields, setKind, kind) {
  const entry = entryOf(fields, kind);
  return APL.Section({
    label: 'Record',
    id: 'setup-entry',
    children: [
      APL.SegmentedControl({
        label: 'Record',
        value: entry,
        options: [
          { value: 'arrows', label: 'Arrow by arrow' },
          { value: 'score', label: 'Score only' },
          ...(kind === 'training' ? [{ value: 'volume', label: 'Volume' }] : []),
        ],
        onChange: (v) => setKind({ entry: v }),
        fk: 'entry',
      }),
      entry === 'score' ? h('p', { class: 'apl-cap' }, 'No ends or arrows: just the result, as a total or in parts.') : null,
      entry === 'volume' ? h('p', { class: 'apl-cap' }, 'No score: just how many arrows were shot, and for how long.') : null,
    ],
  });
}

/** A whole number typed in (blank or not a number: null). */
const typedCount = (v) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** Volume: the arrows shot and the duration, typed in (kept in the training's fields as `volume`). */
function volumeSection(fields, quietKind) {
  const volume = fields.volume || {};
  const field = (label, key, { suffix = null, fk } = {}) =>
    APL.TextField({
      label,
      type: 'number',
      inputmode: 'numeric',
      min: 0,
      suffix,
      value: volume[key] ?? '',
      fk,
      onInput: (e) => quietKind({ volume: { ...(fields.volume || {}), [key]: typedCount(e.target.value) } }),
    });
  return APL.Section({
    label: 'Volume',
    id: 'setup-volume',
    children: h(
      'div',
      { class: 'apl-grid-2' },
      field('Arrows shot', 'arrows', { fk: 'volume-arrows' }),
      field('Duration', 'minutes', { suffix: 'min', fk: 'volume-minutes' }),
    ),
  });
}

/**
 * The score-only result of the fields as typed so far, with the arrows the round gives (else 72)
 * until arrows are typed, its best possible score and how it splits (the round's distances, units
 * or halves; without a round, the parts the archer asks for), with that many parts.
 */
function resultOfFields(fields, plan) {
  const arrows = fields.result?.arrows ?? (plan ? roundTotals(plan).arrows : DEFAULT_RESULT_ARROWS);
  const typed = { ...emptyResult(arrows), ...fields.result, arrows };
  // a draft typed before results had parts: its halves are the first two
  if (typed.mode === 'halves') Object.assign(typed, { mode: 'parts', parts: typed.halves || [] });
  const split = resultSplit(plan, typed.count);
  const result = fitParts(typed, split);
  return { result, split, max: resultMax({ result, round: plan, face: fields.face }) };
}

/** Whether a scored kind is graded (M / S per arrow); shown right under When. */
function gradingSection(fields, setKind) {
  return APL.Section({
    label: 'Grading',
    id: 'setup-grading',
    children: APL.Switch({
      title: 'Mental grading',
      detail: 'Grade each arrow on the mental program (M) and the shooting cycle (S)',
      checked: fields.grading !== false,
      onChange: (on) => setKind({ grading: on }),
      fk: 'grading',
    }),
  });
}

/**
 * Blank bale: an optional arrow goal. Logged afterwards (a past start): the count,
 * the duration and a note, typed in here (no running page).
 */
function blankSections(fields, setKind, { past, quietKind }) {
  const form = fields.form || emptyFields('blank');
  // typing stores without re-rendering; taps (+1, −1) re-render
  const change = (update, { rerender = true } = {}) => {
    const next = { ...form, ...update(form) };
    if (rerender) setKind({ form: next });
    else quietKind({ form: Object.assign(form, next) });
  };
  return [
    APL.Section({
      label: 'Arrow goal',
      id: 'setup-goal',
      accessory: h('span', { class: 'apl-cap' }, 'optional'),
      children: APL.ChipGrid({
        label: 'Arrow goal',
        columns: 5,
        value: fields.goal ?? 0,
        options: [{ value: 0, label: 'None' }, ...ARROW_GOALS.map((g) => ({ value: g, label: String(g) }))],
        onChange: (g) => setKind({ goal: g || null }),
        fk: 'goal',
      }),
    }),
    ...(past ? formSections('blank', form, change) : []),
  ];
}

/**
 * Step 2 for shooting (#/new/shooting/<kind>): one page for training, competition and blank bale,
 * switched by the tabs at the top. When and the equipment stay when the kind is switched.
 */
export function renderShootingSetup(ctx, kind) {
  const st = setupState(ctx);
  const { settings, setup, set } = st;
  const blank = kind === 'blank';
  // the bow type is the equipment's (Gear › Bow): asked on the page only when the equipment has none
  const gearBow = blank ? null : chosenEquipment(ctx, st, kind).bowType;
  const fields = withBowType(setup.kinds?.[kind] || fromLast(settings, kind), gearBow);
  const setKind = (patch) => set({ kinds: { ...setup.kinds, [kind]: { ...fields, ...patch } } });
  const quietKind = (patch) => st.quiet({ kinds: { ...setup.kinds, [kind]: Object.assign(fields, patch) } });
  const active = blank ? null : ctx.ongoing.running.get();

  // Volume: the arrows and the duration are typed in its own section, not under When
  const volume = !blank && entryOf(fields, kind) === 'volume';
  const { section: when, whenDate, whenTime, past, startTime } = whenSection(ctx, st, { duration: !blank && !volume });
  // sight marks are kept in metres: a distance in yards looks none up
  // (a round's: its first target's)
  const at = (!blank && planOfFields(fields)?.ends[0]) || fields;
  const markDistance = blank || (at.distanceUnit && at.distanceUnit !== 'm') ? null : at.distance;
  // the equipment as one card that opens the Equipment sheet, as the distance and the face do
  const equipment = equipmentSection(ctx, st, { kind, distance: markDistance, sheet: true });
  // the bow type: the equipment's (no choice on the page), else asked, with where to set it once
  const bow = gearBow ? { fixed: true } : { note: equipment.gearName || null };

  // the Distance & target face sheet: a draft copied from the fields when it opens; Done saves it
  const draft = blank ? null : setup.faceDraft || null;
  const openPicker = () => {
    const pick = pickFromFields(fields);
    set({ faceDraft: { ...pick, standard: standardFromFields(fields, pick) } });
  };
  const facePicker = draft
    ? facePickerSheet(draft, {
        setDraft: (patch) => set({ faceDraft: { ...draft, ...patch } }),
        onClose: () => set({ faceDraft: null }),
        bow,
        onDone: () => {
          const face = faceIdOf({ ...draft, faceSize: sizeForStandard(draft.standard, draft.faceSize ?? 40) });
          set({
            kinds: {
              ...setup.kinds,
              [kind]: {
                ...fields,
                face,
                bowType: draft.bowType,
                faceStandard: draft.standard,
                // the IFAA 4-spot square: one arrow at each spot (it can still be changed after)
                arrowsPerEnd: arrowsPerEndFor(face, fields.arrowsPerEnd),
              },
            },
            faceDraft: null,
          });
        },
      })
    : null;

  // the Distance sheet: a draft copied from the fields when it opens; Done saves it
  const distDraft = blank ? null : setup.distDraft || null;
  const openDistance = () => set({ distDraft: { unit: fields.distanceUnit === 'yd' ? 'yd' : 'm', distance: fields.distance } });
  // the Arrows per end sheet, the same way
  const arrowsDraft = blank ? null : setup.arrowsDraft || null;
  const openArrows = () => set({ arrowsDraft: { n: fields.arrowsPerEnd } });

  // the Round sheet (a competition's) and the Spot order sheet: a draft taken when each opens
  const isComp = kind === 'competition';
  const putKind = (patch, extra) => set({ kinds: { ...setup.kinds, [kind]: { ...fields, ...patch } }, ...extra });
  const roundDraft = isComp ? setup.roundDraft || null : null;
  // the Spot order sheet serves training and competition alike (remembered per layout, per kind)
  const spotDraft = blank ? null : setup.spotDraft || null;
  const openRound = () => {
    const c = fields.competition;
    set({ roundDraft: { tab: roundOfFields(fields)?.group || 'wa-indoor', other: !!c.otherRound, name: c.otherRound ? c.round : '' } });
  };
  const openSpots = (face, order) => set({ spotDraft: { face, order } });
  const roundPicker = roundDraft
    ? roundSheet(roundDraft, fields, {
        setDraft: (patch) => set({ roundDraft: { ...roundDraft, ...patch } }),
        quietDraft: (patch) => st.quiet({ roundDraft: Object.assign(roundDraft, patch) }),
        // a round for one bow type sets it; the course starts again at its first target
        onPick: (r) =>
          putKind(
            {
              competition: { ...fields.competition, round: r.name, otherRound: false },
              startTarget: 0,
              ...(r.bowType ? { bowType: r.bowType } : {}),
            },
            { roundDraft: null },
          ),
        onOther: (name) => putKind({ competition: { ...fields.competition, round: name, otherRound: true } }, { roundDraft: null }),
        onClose: () => set({ roundDraft: null }),
      })
    : null;
  const distPicker = distDraft
    ? distancePickerSheet(distDraft, {
        setDraft: (patch) => set({ distDraft: { ...distDraft, ...patch } }),
        onClose: () => set({ distDraft: null }),
        onDone: () => putKind({ distanceUnit: distDraft.unit, distance: distDraft.distance }, { distDraft: null }),
      })
    : null;
  const arrowsPicker = arrowsDraft
    ? arrowsPickerSheet(arrowsDraft, {
        setDraft: (patch) => set({ arrowsDraft: { ...arrowsDraft, ...patch } }),
        onClose: () => set({ arrowsDraft: null }),
        onDone: () => putKind({ arrowsPerEnd: arrowsDraft.n }, { arrowsDraft: null }),
      })
    : null;
  const spotPicker = spotDraft
    ? spotOrderSheet(spotDraft, {
        setDraft: (patch) => set({ spotDraft: { ...spotDraft, ...patch } }),
        onClose: () => set({ spotDraft: null }),
        // remembered per layout, as the inline editor does (the default is not stored)
        onDone: () => {
          const { face, order } = spotDraft;
          const layout = spotLayout(face);
          const { [layout]: _old, ...rest } = fields.spotOrders || {};
          putKind({ spotOrders: isDefaultSpotOrder(face, order) ? rest : { ...rest, [layout]: order } }, { spotDraft: null });
        },
      })
    : null;

  // Score only: the session is logged by its result (scoreOnly.js), saved straight to History
  const scoreOnly = !blank && entryOf(fields, kind) === 'score';
  const { result, max: resultMaxScore, split } = scoreOnly
    ? resultOfFields(fields, kind === 'competition' ? planOfFields(fields) : null)
    : { result: null, max: 0, split: null };
  const currentResult = () => fitParts({ ...result, ...fields.result, arrows: fields.result?.arrows ?? result.arrows }, split);
  const resultSection = scoreOnly
    ? APL.Section({
        label: 'Result',
        id: 'setup-result',
        children: resultFields(result, {
          current: currentResult,
          quiet: (patch) => quietKind({ result: { ...currentResult(), ...patch } }),
          set: (patch) => setKind({ result: { ...currentResult(), ...patch } }),
          max: resultMaxScore,
          split,
        }),
      })
    : null;

  /** What a scored session of the fields is started or logged with (a round's first target's setup). */
  const scoredSetup = () => {
    const { faceStandard = 'all', grading, competition: comp, spotOrders = {} } = fields;
    // a competition to a catalogue round: the round decides the distance, face and arrows (its first
    // target's start the session) and the session follows it end by end
    const plan = kind === 'competition' ? planOfFields(fields) : null;
    const startTarget = plan ? Math.min(fields.startTarget || 0, plan.ends.length - 1) : 0;
    const first = plan ? plan.ends[startTarget] : fields;
    const { distance, distanceUnit = 'm', face, arrowsPerEnd } = first;
    const bowType = plan ? plan.bowType : fields.bowType;
    return {
      date: whenDate,
      time: past ? whenTime : startTime(),
      pastMinutes: past ? (setup.pastMinutes ?? 0) : null,
      distance,
      distanceUnit,
      face,
      bowType,
      faceStandard,
      arrowsPerEnd,
      grading: grading !== false,
      spotOrder: (!first.spotOrder && spotOrders[spotLayout(face)]) || null,
      spotOrders,
      ...(plan ? { round: plan, startTarget } : {}),
      competition:
        kind === 'competition'
          ? { ...emptyCompetition(), event: comp.event, round: comp.round, conditions: comp.conditions, ...(comp.simulated ? { simulated: true } : {}) }
          : null,
      // remembered with the competition's last setup
      roundVariant: plan?.variant ?? null,
      ...equipment.chosenGear(),
    };
  };

  const startScored = async () => {
    // only one session runs at a time: the ongoing sessions ask about the one in progress
    const res = await ctx.ongoing.start(kind, scoredSetup());
    if (res.status === 'cancelled') return;
    ctx.ui.quietSet({ setup: null });
    if (res.status === 'started') ctx.navigate(res.next, { replace: true });
  };

  // Score only: saved straight to History (a running session is left as it is); a duration only
  // when the start is in the past and one was typed
  const logResult = () => {
    const r = currentResult();
    const problems = resultProblems(r, resultMaxScore, split);
    if (problems.length) {
      setKind({ result: r });
      ctx.toast(problems[0]);
      return;
    }
    const res = ctx.ongoing.logResult(kind, {
      ...scoredSetup(),
      pastMinutes: past ? (setup.pastMinutes ?? null) : null,
      result: storedResult(r, split),
    });
    if (res.status !== 'finished') return;
    ctx.ui.quietSet({ setup: null });
    ctx.navigate(res.next, { replace: true });
  };

  // Volume: saved straight to History as a session of arrows shot (stored type 'manual'), with the
  // distance and face it was shot at; a running session is left as it is
  const logVolume = async () => {
    const { arrows = null, minutes = null } = fields.volume || {};
    if (!arrows && !minutes) {
      ctx.toast('Type the arrows shot or the duration.');
      return;
    }
    const res = await ctx.ongoing.finish('manual', {
      fields: {
        ...emptyFields('manual'),
        arrows,
        minutes,
        distance: fields.distance,
        distanceUnit: fields.distanceUnit === 'yd' ? 'yd' : 'm',
        face: fields.face,
      },
      date: whenDate,
      time: whenTime,
      past: true,
      close: false,
      gear: equipment.chosenGear(),
      confirmed: true,
    });
    if (!res.next) return;
    ctx.ui.quietSet({ setup: null });
    ctx.navigate(res.next, { replace: true });
  };

  // Start: the blank bale's timer starts now, or at the start time picked a few minutes ago (nothing
  // ran while the setup was open); one already open goes on as it is
  const blankOpen = blank && !!ctx.ongoing.find('blank');
  const startBlank = async () => {
    const when = { date: whenDate, time: startTime() };
    const res = await ctx.ongoing.start('blank', { goal: fields.goal ?? null, gear: equipment.choice, when });
    ctx.ui.quietSet({ setup: null });
    ctx.navigate(res.next, { replace: true });
  };
  // a past start: saved straight to History (an open blank bale is left running)
  const logBlank = async () => {
    const form = fields.form || emptyFields('blank');
    const res = await ctx.ongoing.finish('blank', {
      fields: { ...form, ...(fields.goal ? { goal: fields.goal } : {}) },
      date: whenDate,
      time: whenTime,
      past: true,
      close: false,
      gear: equipment.chosenGear(),
    });
    // remembered as the last blank bale setup by the ongoing sessions, as a started one is
    if (!res.next) return;
    ctx.ui.quietSet({ setup: null });
    ctx.navigate(res.next, { replace: true });
  };

  const body = h(
    'div',
    { class: 'apl-screen-body', role: 'tabpanel', id: 'shooting-panel', 'aria-labelledby': `kind-${kind}` },
    blankOpen
      ? APL.Banner({ title: 'A blank bale session is running', action: { label: T.continueSession, href: '#/blank' } })
      : null,
    active
      ? APL.Banner({
          title: T.inProgress(setupSummary(active), active.ends.length),
          action: { label: T.continueSession, href: '#/log' },
        })
      : null,
    ...(isComp
      ? // When and Record first, as in Training (a score-only result right under Record, where it is
        // seen); then the event and the round (it decides almost everything else); the equipment last
        [
          when,
          entrySection(fields, setKind, kind),
          resultSection,
          ...competitionSections(fields, {
            setKind,
            quietKind,
            open: { round: openRound, spots: openSpots, face: openPicker, distance: openDistance, arrows: openArrows },
            scoreOnly,
            bow,
          }),
        ]
      : [
          when,
          blank ? null : entrySection(fields, setKind, kind),
          // Score only: the result right under Record, where it is seen as soon as it is picked
          resultSection,
          // Volume: the arrows and the duration, also right under Record
          volume ? volumeSection(fields, quietKind) : null,
          // a score-only or volume session has no arrows to grade
          blank || scoreOnly || volume ? null : gradingSection(fields, setKind),
          ...(blank
            ? blankSections(fields, setKind, { past, quietKind })
            : scoredSections(fields, setKind, { openPicker, openSpots, openDistance, openArrows }, { scoreOnly: scoreOnly || volume })),
        ]),
    equipment.section,
  );
  // a competition starts once it has a round
  const ready = !isComp || competitionReady(fields);

  return {
    content: h(
      'div',
      { class: 'apl-screen' },
      APL.ScreenHeader({
        title: 'Shooting',
        // going back gives the setup up (what was picked is forgotten)
        onBack: () => {
          ctx.ui.quietSet({ setup: null });
          ctx.navigate('new', { replace: true });
        },
        backLabel: 'Back to session types',
      }),
      kindTabs(ctx, kind),
      body,
      APL.BottomBar({
        summary: blank ? null : isComp ? competitionSummary(fields) : scoredSummary(fields),
        children: volume
          ? APL.Button({ children: 'Save volume', onClick: logVolume, fk: 'setup-save-volume' })
          : scoreOnly
          ? APL.Button({ children: SAVE_LABELS[kind], onClick: logResult, disabled: !ready, fk: 'setup-save-result' })
          : APL.Button({
              children: blank && past ? 'Save blank bale' : blankOpen ? 'Continue blank bale' : START_LABELS[kind],
              trailingIcon: blank && past ? null : 'arrowRight',
              onClick: !blank ? startScored : past ? logBlank : startBlank,
              disabled: !ready,
              fk: 'setup-start',
            }),
      }),
    ),
    overlay: facePicker || distPicker || arrowsPicker || roundPicker || spotPicker || equipment.overlay,
  };
}
