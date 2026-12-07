// Date and time pickers: a field showing the value. The date field opens a month calendar below it,
// the time field a bottom sheet. Each manages its own DOM while open (paging, stepping, keyboard focus)
// and only calls `onChange` when a value is picked, so the page re-renders once, with the new value.
import { h, formatDate, todayIso } from '../../core/dom.js';
import {
  addDays,
  addMonths,
  monthGrid,
  monthStart,
  inRange,
  clampIso,
  weekdayMon,
} from '../../core/calendar.js';
import {
  parseTime,
  formatTime,
  timeOf,
  dateOf,
  addMinutes,
  addHours,
  withMinute,
  withHour,
  parseTyped,
  maxTime,
  isAfterMax,
  quickTimes,
  timeHint,
  dialValue,
  clampToMax,
  hourAllowed,
} from '../timeMath.js';
import { icons } from '../icons.js';
import { Icon } from '../../ui/apl/index.js';

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const WEEKDAYS_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const LONG_DATE = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };

let uid = 0;

/**
 * Field + popup panel of the date picker: opens on tap, closes on Escape, an outside tap or focus
 * leaving it. `render(focus)` fills the panel each time it opens.
 * The field is an APL FieldButton: `field` ({ icon, value, hint }) gives its accent-bright icon and
 * the value over the hint.
 */
function popupField({ fieldClass, ariaLabel, dialogLabel, fk, render, field }) {
  const id = `pk-${++uid}`;
  let open = false;
  const trigger = fieldButton({
    fieldClass,
    ariaLabel,
    fk,
    field,
    controls: id,
    onClick: () => (open ? close() : show()),
  });
  const panel = h('div', {
    class: 'picker-panel',
    id,
    role: 'dialog',
    'aria-label': dialogLabel,
    hidden: true,
  });
  const wrap = h('div', { class: 'picker' }, trigger, panel);

  const onDocPointer = (e) => {
    if (!wrap.isConnected) return detach();
    if (!wrap.contains(e.target)) close({ refocus: false });
  };
  const detach = () => document.removeEventListener('pointerdown', onDocPointer, true);
  wrap.addEventListener('focusout', (e) => {
    if (open && e.relatedTarget && !wrap.contains(e.relatedTarget)) close({ refocus: false });
  });
  panel.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    close();
  });

  function show() {
    open = true;
    trigger.setAttribute('aria-expanded', 'true');
    panel.hidden = false;
    panel.classList.remove('is-in');
    void panel.offsetWidth; // replay the opening animation
    panel.classList.add('is-in');
    document.addEventListener('pointerdown', onDocPointer, true);
    render({ focus: true });
    panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function close({ refocus = true } = {}) {
    if (!open) return;
    open = false;
    trigger.setAttribute('aria-expanded', 'false');
    panel.hidden = true;
    detach();
    // focus goes back to the field first, so the page's re-render keeps it there
    if (refocus) trigger.focus({ preventScroll: true });
  }

  return { wrap, panel, close };
}

/** The field button of a picker (an APL FieldButton): its accent-bright icon, the value over the hint. */
function fieldButton({ fieldClass, ariaLabel, fk, field, controls = null, onClick }) {
  return h(
    'button',
    {
      type: 'button',
      class: ['apl', 'apl-field', 'picker-apl', fieldClass],
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      'aria-controls': controls,
      'aria-label': ariaLabel,
      dataset: fk ? { fk } : undefined,
      onClick,
    },
    Icon({ name: field.icon }),
    h(
      'span',
      { class: 'apl-stack' },
      h('span', { class: 'apl-t' }, field.value),
      field.hint ? h('span', { class: 'apl-cap' }, field.hint) : null,
    ),
  );
}

/** The APL field of a date: "Today" / "Yesterday" over the day, or the day over its year. */
function aplDate(value, today) {
  const day = formatDate(value, { weekday: 'short', day: 'numeric', month: 'short' });
  const named = value === today ? 'Today' : value === addDays(today, -1) ? 'Yesterday' : null;
  return { icon: 'calendar', value: named || day, hint: named ? day : value.slice(0, 4) };
}

/**
 * Date field with a month calendar.
 * @param {object} o
 * @param {string} o.value      selected ISO date
 * @param {(iso: string) => void} o.onChange  called with the picked date
 * @param {string} [o.min]      first pickable date
 * @param {string} [o.max]      last pickable date (e.g. today: sessions are not logged ahead)
 * @param {Set<string>} [o.marks] dates shown with a dot (days that already have a session)
 * @param {string} [o.label]    accessible name of the field
 * @param {string} [o.fk]       focus key, so focus returns to the field after the re-render
 */
export function datePicker({
  value,
  onChange,
  min = null,
  max = null,
  marks = new Set(),
  label = 'Date',
  fk,
}) {
  const today = todayIso();
  let view = monthStart(value || today); // first day of the month shown
  let focused = value || today; // the day with the roving tab stop

  const { wrap, panel, close } = popupField({
    fieldClass: 'date-field',
    ariaLabel: `${label}: ${formatDate(value, LONG_DATE)}`,
    dialogLabel: `Choose ${label.toLowerCase()}`,
    fk,
    field: aplDate(value, today),
    render: ({ focus }) => {
      view = monthStart(value || today);
      focused = clampIso(value || today, min, max);
      render({ focus });
    },
  });
  panel.classList.add('cal');

  function pick(iso) {
    if (!inRange(iso, min, max)) return;
    close();
    if (iso !== value) onChange(iso);
  }

  const canPrev = () => !min || addDays(view, -1) >= min;
  const canNext = () => !max || addMonths(view, 1) <= max;

  function page(n) {
    if ((n < 0 && !canPrev()) || (n > 0 && !canNext())) return;
    view = addMonths(view, n);
    focused = clampIso(addMonths(focused, n), min, max);
    render({ slide: n });
  }

  // keyboard: arrows move a day / week, Home / End to the week's ends, PageUp / PageDown a month
  panel.addEventListener('keydown', (e) => {
    const moves = {
      ArrowLeft: () => addDays(focused, -1),
      ArrowRight: () => addDays(focused, 1),
      ArrowUp: () => addDays(focused, -7),
      ArrowDown: () => addDays(focused, 7),
      Home: () => addDays(focused, -weekdayMon(focused)),
      End: () => addDays(focused, 6 - weekdayMon(focused)),
      PageUp: () => addMonths(focused, e.shiftKey ? -12 : -1),
      PageDown: () => addMonths(focused, e.shiftKey ? 12 : 1),
    };
    const move = moves[e.key];
    if (!move || !e.target.closest('.cal-grid')) return;
    e.preventDefault();
    const next = clampIso(move(), min, max);
    const slide = Math.sign(monthStart(next).localeCompare(view));
    focused = next;
    view = monthStart(next);
    render({ focus: true, slide });
  });

  function dayCell(iso) {
    const outside = iso.slice(0, 7) !== view.slice(0, 7);
    const selected = iso === value;
    const marked = marks.has(iso);
    return h(
      'button',
      {
        type: 'button',
        class: [
          'cal-day',
          outside && 'is-outside',
          iso === today && 'is-today',
          selected && 'is-selected',
          marked && 'has-mark',
        ],
        role: 'gridcell',
        tabindex: iso === focused ? '0' : '-1',
        disabled: !inRange(iso, min, max),
        'aria-selected': String(selected),
        'aria-current': iso === today ? 'date' : null,
        'aria-label': `${formatDate(iso, LONG_DATE)}${iso === today ? ', today' : ''}${marked ? ', has a session' : ''}`,
        dataset: { iso },
        onClick: () => pick(iso),
      },
      String(Number(iso.slice(8))),
      marked ? h('span', { class: 'cal-dot', 'aria-hidden': 'true' }) : null,
    );
  }

  const quick = (text, iso) =>
    h(
      'button',
      {
        type: 'button',
        class: ['picker-quick', iso === value && 'is-on'],
        disabled: !inRange(iso, min, max),
        onClick: () => pick(iso),
      },
      text,
    );

  function render({ focus = false, slide = 0 } = {}) {
    const title = formatDate(view, { month: 'long', year: 'numeric' });
    panel.replaceChildren(
      h(
        'div',
        { class: 'cal-head' },
        h(
          'button',
          {
            type: 'button',
            class: 'cal-nav',
            'aria-label': 'Previous month',
            disabled: !canPrev(),
            onClick: () => page(-1),
          },
          icons.back(),
        ),
        h('div', { class: 'cal-title', 'aria-live': 'polite' }, title),
        h(
          'button',
          {
            type: 'button',
            class: 'cal-nav',
            'aria-label': 'Next month',
            disabled: !canNext(),
            onClick: () => page(1),
          },
          icons.forward(),
        ),
      ),
      h(
        'div',
        {
          class: ['cal-grid', slide > 0 && 'slide-next', slide < 0 && 'slide-prev'],
          role: 'grid',
          'aria-label': title,
        },
        h(
          'div',
          { class: 'cal-row cal-weekdays', role: 'row' },
          WEEKDAYS.map((d, i) =>
            h(
              'span',
              {
                class: ['cal-weekday', i > 4 && 'is-weekend'],
                role: 'columnheader',
                title: WEEKDAYS_FULL[i],
              },
              d,
            ),
          ),
        ),
        monthGrid(view).map((week) => h('div', { class: 'cal-row', role: 'row' }, week.map(dayCell))),
      ),
      h('div', { class: 'picker-foot' }, quick('Today', today), quick('Yesterday', addDays(today, -1))),
    );
    if (focus) panel.querySelector(`[data-iso="${focused}"]`)?.focus({ preventScroll: true });
  }

  return wrap;
}

const SWIPE_CLOSE_PX = 80; // dragging the sheet's top down this far cancels it
const DIAL_R = 128; // the clock dial's radius (256 px across)
const DIAL_OUTER = DIAL_R - 24; // where the outer labels sit: hours 1–12, the minutes
const DIAL_INNER = DIAL_R - 62; // where the inner hour labels sit: 13–23 and 00
const SVG_NS = 'http://www.w3.org/2000/svg';
const pad2 = (n) => String(n).padStart(2, '0');

/** "Today · Mon 16 Nov", "Yesterday · Sun 15 Nov", or "Sun 8 Nov 2026". */
function dateContext(date, now) {
  if (!date) return '';
  const today = dateOf(now);
  const day = formatDate(date, { weekday: 'short', day: 'numeric', month: 'short' });
  const named = date === today ? 'Today' : date === addDays(today, -1) ? 'Yesterday' : null;
  return named
    ? `${named} · ${day}`
    : formatDate(date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

/** An SVG element (`h()` makes HTML ones). */
function svg(tag, attrs, text = null) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  if (text != null) el.textContent = text;
  return el;
}

/** Where the i-th twelfth of the dial (clockwise from the top) lies at radius r. */
function dialPos(i, r) {
  const a = (i * 30 * Math.PI) / 180;
  return { x: DIAL_R + Math.sin(a) * r, y: DIAL_R - Math.cos(a) * r };
}

/**
 * The clock dial's picture in `mode` ('h': hours, 'm': minutes) for the time `min`: the face, the
 * hand ending in a dot under the number picked, and the labels, those later than `max` drawn off.
 */
function dialPicture(mode, min, max) {
  const hh = Math.floor(min / 60);
  const mm = min % 60;
  const labels = [];
  let end;
  if (mode === 'h') {
    for (let i = 0; i < 12; i++) {
      const outer = i === 0 ? 12 : i;
      const inner = i === 0 ? 0 : i + 12;
      labels.push({
        ...dialPos(i, DIAL_OUTER),
        t: String(outer),
        on: hh === outer,
        off: !hourAllowed(outer, max),
      });
      labels.push({
        ...dialPos(i, DIAL_INNER),
        t: pad2(inner),
        on: hh === inner,
        off: !hourAllowed(inner, max),
        small: true,
      });
    }
    end = dialPos(hh % 12, hh === 0 || hh > 12 ? DIAL_INNER : DIAL_OUTER);
  } else {
    for (let i = 0; i < 12; i++) {
      const at = i * 5;
      labels.push({
        ...dialPos(i, DIAL_OUTER),
        t: pad2(at),
        on: mm === at,
        off: isAfterMax(formatTime(hh * 60 + at), max),
      });
    }
    end = dialPos(mm / 5, DIAL_OUTER);
  }
  const text = (l) =>
    svg(
      'text',
      {
        x: l.x,
        y: l.y + (l.small ? 4 : 5),
        'text-anchor': 'middle',
        class: ['tp-clock-num', l.small && 'is-small', l.on ? 'is-on' : l.off && 'is-off']
          .filter(Boolean)
          .join(' '),
      },
      l.t,
    );
  // the labels, then the hand over them (a number it half covers stays under the dot), then the one picked
  return [
    svg('circle', { cx: DIAL_R, cy: DIAL_R, r: DIAL_R - 0.5, class: 'tp-clock-face' }),
    ...labels.filter((l) => !l.on).map(text),
    svg('line', { x1: DIAL_R, y1: DIAL_R, x2: end.x, y2: end.y, class: 'tp-clock-hand' }),
    svg('circle', { cx: DIAL_R, cy: DIAL_R, r: 4, class: 'tp-clock-dot' }),
    svg('circle', { cx: end.x, cy: end.y, r: 20, class: 'tp-clock-dot' }),
    // a minute between the labelled fives: a small dot inside the hand's end
    mode === 'm' && mm % 5 ? svg('circle', { cx: end.x, cy: end.y, r: 3, class: 'tp-clock-pip' }) : null,
    ...labels.filter((l) => l.on).map(text),
  ].filter(Boolean);
}

/**
 * Time field (24-hour) that opens a bottom sheet: quick chips (Now · −15 min · −30 min · −1 h), the
 * time as HH : MM (tap a part to pick it on the dial; a digit or Enter types the time instead), a
 * clock dial (tap or drag the hour, it flips to minutes), a hint and Cancel / Set. Esc, a tap on the
 * scrim or a swipe down cancels; focus returns to the field.
 * @param {object} o
 * @param {string} o.value      'HH:MM', or '' / null for no time
 * @param {(time: string|null) => void} o.onChange  the time set, or null when cleared
 * @param {boolean} [o.clearable] offer "Clear time" (the time is optional)
 * @param {string} [o.label]    the field's name and the sheet's title
 * @param {string} [o.fk]       focus key, so focus returns to the field after the re-render
 * @param {string} [o.hint]     the line under the time in the field ("Now", "Start time")
 * @param {string} [o.date]     ISO date the time belongs to; today: quick chips relative to now, and
 *                              times later than now are blocked
 * @param {string} [o.max]      latest time allowed, 'HH:MM' (default: now when `date` is today)
 * @param {boolean} [o.quick]   show the quick chips (only ever for today)
 * @param {boolean} [o.timer]   the page starts a session timer from this time: the hint says where
 *                              it starts (false: the hint only says how long ago)
 */
export function timePicker({
  value,
  onChange,
  clearable = false,
  label = 'Start time',
  fk,
  hint = 'Start time',
  date = null,
  max = null,
  quick = true,
  timer = true,
}) {
  const trigger = fieldButton({
    fieldClass: ['time-field', !value && 'is-empty'],
    ariaLabel: `${label}: ${value || 'not set'}`,
    fk,
    field: { icon: 'clock', value: value || 'No time', hint },
    onClick: () => openSheet(),
  });

  function openSheet() {
    const id = `tp-${++uid}`;
    const now = () => new Date();
    let draft = parseTime(value) ?? parseTime(timeOf(now()));
    let mode = 'h'; // the part the dial picks: 'h' hours, 'm' minutes
    let typing = false;
    let typedError = false;
    let result; // undefined: cancelled; a time, or null (cleared): picked

    const set = (min) => {
      draft = min;
      typedError = false;
      update();
    };
    const setMode = (m) => {
      mode = m;
      update();
    };
    const bound = () => maxTime(date, max, now());
    const tooLate = () => isAfterMax(formatTime(draft), bound());

    // ---- header
    const title = h('h2', { class: 'tp-title', id: `${id}-title` }, label);
    const context = dateContext(date, now());
    const head = h(
      'div',
      { class: 'tp-head' },
      title,
      context ? h('span', { class: 'tp-date' }, context) : null,
    );

    // ---- quick chips (today only)
    const showQuick = quick && !!date && date === dateOf(now());
    const quickBtns = showQuick
      ? quickTimes(formatTime(draft), now()).map((q, i) =>
          h(
            'button',
            {
              type: 'button',
              class: 'tp-chip',
              'aria-pressed': 'false',
              onClick: () => set(parseTime(quickTimes(formatTime(draft), now())[i].time)),
            },
            q.label,
          ),
        )
      : [];
    const quickRow = showQuick
      ? h('div', { class: 'tp-quick', role: 'group', 'aria-label': 'Quick times' }, quickBtns)
      : null;

    // ---- HH : MM readout: a tap picks the part on the dial; a digit (or Enter) types the time instead
    const typeKeys = (e) => {
      if (e.key === 'Enter' || /^\d$/.test(e.key)) {
        e.preventDefault();
        startTyping(/^\d$/.test(e.key) ? e.key : null);
      }
    };
    const part = (m) => {
      const el = h('button', {
        type: 'button',
        class: 'tp-seg',
        'aria-describedby': `${id}-hint`,
        onClick: () => setMode(m),
      });
      el.addEventListener('keydown', typeKeys);
      return el;
    };
    const hourSeg = part('h');
    const minuteSeg = part('m');
    const colon = h('span', { class: 'tp-colon', 'aria-hidden': 'true' }, ':');
    const typed = h('input', {
      class: 'tp-type',
      type: 'text',
      inputmode: 'numeric',
      autocomplete: 'off',
      enterkeyhint: 'done',
      maxlength: '5',
      'aria-label': `${label}, type hours and minutes`,
      'aria-describedby': `${id}-hint`,
      hidden: true,
    });
    const readout = h('div', { class: 'tp-readout' }, hourSeg, colon, minuteSeg, typed);

    function startTyping(first = null) {
      typing = true;
      typed.value = first ?? formatTime(draft);
      update();
      typed.focus({ preventScroll: true });
      if (first == null) typed.select();
    }
    /** Ends typing: a real time is taken; anything else keeps the time and says how to type one. */
    function endTyping({ keep = true } = {}) {
      if (!typing) return;
      typing = false;
      const t = keep ? parseTyped(typed.value) : null;
      if (t != null) draft = t;
      typedError = keep && t == null && typed.value.trim() !== '';
      update();
    }
    typed.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        endTyping();
        hourSeg.focus({ preventScroll: true });
      } else if (e.key === 'Escape') {
        e.preventDefault(); // leaves typing, not the sheet
        e.stopPropagation();
        endTyping({ keep: false });
        hourSeg.focus({ preventScroll: true });
      }
    });
    typed.addEventListener('blur', () => endTyping());

    // ---- the clock dial: the whole disc is the hit area; the picture is drawn anew on each change
    const face = svg('svg', {
      width: 2 * DIAL_R,
      height: 2 * DIAL_R,
      viewBox: `0 0 ${2 * DIAL_R} ${2 * DIAL_R}`,
      'aria-hidden': 'true',
      focusable: 'false',
    });
    const dial = h(
      'div',
      { class: 'tp-clock', role: 'slider', tabindex: '0', 'aria-describedby': `${id}-hint` },
      face,
    );
    let dragging = false;
    const pick = (e) => {
      const r = dial.getBoundingClientRect();
      const radius = r.width / 2;
      const v = dialValue(e.clientX - r.left - radius, e.clientY - r.top - radius, radius, mode);
      draft = mode === 'h' ? withHour(draft, v) : withMinute(draft, v);
      typedError = false;
    };
    dial.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault(); // no text selection, and no focus ring on the disc under a finger
      if (typing) typed.blur(); // takes what was typed
      dial.setPointerCapture?.(e.pointerId);
      dragging = true;
      pick(e);
      update();
    });
    dial.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      pick(e);
      update();
    });
    /** A drag ends: a time after the bound comes back to it, and a picked hour flips to minutes. */
    const release = (e, picked) => {
      if (!dragging) return;
      dragging = false;
      if (picked) pick(e);
      draft = clampToMax(draft, bound());
      if (picked && mode === 'h') mode = 'm';
      update();
    };
    dial.addEventListener('pointerup', (e) => release(e, true));
    dial.addEventListener('pointercancel', (e) => release(e, false));
    dial.addEventListener('keydown', (e) => {
      const hours = mode === 'h';
      const step = {
        ArrowUp: (d) => (hours ? addHours(d, 1) : addMinutes(d, 1)),
        ArrowRight: (d) => (hours ? addHours(d, 1) : addMinutes(d, 1)),
        ArrowDown: (d) => (hours ? addHours(d, -1) : addMinutes(d, -1)),
        ArrowLeft: (d) => (hours ? addHours(d, -1) : addMinutes(d, -1)),
        PageUp: (d) => addMinutes(d, 10),
        PageDown: (d) => addMinutes(d, -10),
        Home: (d) => (hours ? withHour(d, 0) : withMinute(d, 0)),
        End: (d) => (hours ? withHour(d, 23) : withMinute(d, 59)),
      }[e.key];
      if (step) {
        e.preventDefault();
        set(step(draft));
      } else if (e.key === 'Enter' && hours) {
        e.preventDefault();
        setMode('m');
      } else if (/^\d$/.test(e.key)) {
        typeKeys(e);
      }
    });

    // ---- hint, clear, footer
    const hintLine = h('p', { class: 'tp-hint', id: `${id}-hint`, 'aria-live': 'polite' });
    const clear =
      clearable && value
        ? h('button', { type: 'button', class: 'tp-clear', onClick: () => close(null) }, 'Clear time')
        : null;
    const cancelBtn = h('button', { type: 'button', class: 'tp-btn', onClick: () => close() }, 'Cancel');
    const setBtn = h('button', {
      type: 'button',
      class: 'tp-btn is-primary',
      onClick: () => {
        endTyping();
        if (!tooLate()) close(formatTime(draft));
      },
    });

    const sheet = h(
      'dialog',
      { class: 'apl tp-sheet', 'aria-labelledby': title.id },
      h('span', { class: 'tp-grab', 'aria-hidden': 'true' }),
      head,
      quickRow,
      readout,
      dial,
      hintLine,
      clear,
      h('div', { class: 'tp-foot' }, cancelBtn, setBtn),
    );

    function update() {
      const t = formatTime(draft);
      const [hh, mm] = t.split(':');
      const hours = mode === 'h';
      hourSeg.textContent = hh;
      hourSeg.setAttribute('aria-label', `Hour ${hh}`);
      hourSeg.setAttribute('aria-pressed', String(hours));
      minuteSeg.textContent = mm;
      minuteSeg.setAttribute('aria-label', `Minute ${mm}`);
      minuteSeg.setAttribute('aria-pressed', String(!hours));
      hourSeg.hidden = typing;
      minuteSeg.hidden = typing;
      colon.hidden = typing;
      typed.hidden = !typing;
      dial.setAttribute('aria-label', hours ? 'Hour' : 'Minute');
      dial.setAttribute('aria-valuemin', '0');
      dial.setAttribute('aria-valuemax', hours ? '23' : '59');
      dial.setAttribute('aria-valuenow', String(Number(hours ? hh : mm)));
      dial.setAttribute(
        'aria-valuetext',
        hours ? `${Number(hh)} hours, ${t}` : `${Number(mm)} minutes, ${t}`,
      );
      face.replaceChildren(...dialPicture(mode, draft, bound()));
      if (showQuick) {
        quickTimes(t, now()).forEach((q, i) => {
          quickBtns[i].setAttribute('aria-pressed', String(q.selected));
          quickBtns[i].disabled = q.disabled;
        });
      }
      const line = typedError
        ? { text: 'Type a time like 15:45', warn: true }
        : timeHint({ date, time: t, max: bound(), now: now(), timer });
      const text =
        hours && !line.warn ? ['Tap or drag the hour', line.text].filter(Boolean).join(' · ') : line.text;
      if (hintLine.textContent !== text) hintLine.textContent = text;
      hintLine.classList.toggle('is-warn', line.warn);
      setBtn.textContent = `Set ${t}`;
      setBtn.disabled = tooLate();
    }

    function close(picked) {
      result = picked;
      sheet.close();
      done(); // at once: the 'close' event is queued, and late in a page running in the background
    }

    let finished = false;
    /** Removes the sheet, returns focus to the field and reports the time picked (once). */
    function done() {
      if (finished) return;
      finished = true;
      sheet.remove();
      trigger.setAttribute('aria-expanded', 'false');
      // focus goes back to the field first, so the page's re-render keeps it there
      const field = trigger.isConnected
        ? trigger
        : fk && document.querySelector(`[data-fk="${CSS.escape(fk)}"]`);
      field?.focus({ preventScroll: true });
      if (result !== undefined && result !== (value || null)) onChange(result);
    }
    sheet.addEventListener('close', done);
    // Escape cancels (and is kept from the app's overlay layer, which may be open under the sheet)
    sheet.addEventListener('cancel', (e) => {
      e.preventDefault();
      close();
    });
    sheet.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') e.stopPropagation();
    });
    // a tap on the scrim (outside the sheet's box) cancels
    sheet.addEventListener('click', (e) => {
      if (e.target !== sheet) return;
      const r = sheet.getBoundingClientRect();
      if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) close();
    });
    swipeDown(sheet, () => close());

    update();
    document.body.append(sheet);
    sheet.showModal();
    trigger.setAttribute('aria-expanded', 'true');
    hourSeg.focus({ preventScroll: true });
  }

  return h('div', { class: 'picker' }, trigger);
}

/** Drag the sheet's top area (the grab bar and the title) down to cancel it. */
function swipeDown(sheet, cancel) {
  let startY = null;
  sheet.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, input, [role="slider"]')) return;
    const fromTop = e.clientY - sheet.getBoundingClientRect().top;
    if (fromTop < 0 || fromTop > 72) return; // the scrim, or below the title
    startY = e.clientY;
    sheet.setPointerCapture?.(e.pointerId);
  });
  sheet.addEventListener('pointermove', (e) => {
    if (startY == null) return;
    sheet.style.transform = `translateY(${Math.max(0, e.clientY - startY)}px)`;
  });
  const end = (e) => {
    if (startY == null) return;
    const dy = e.clientY - startY;
    startY = null;
    sheet.style.transform = '';
    if (dy > SWIPE_CLOSE_PX) cancel();
  };
  sheet.addEventListener('pointerup', end);
  sheet.addEventListener('pointercancel', end);
}
