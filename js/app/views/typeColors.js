// One fixed colour per session type: the series-1…7 data tokens, validated as a set. Insights (the
// load chart, the sessions table) and the History calendar draw each type in its colour.
export const TYPE_COLORS = {
  training: 'var(--series-1)',
  competition: 'var(--series-2)',
  strength: 'var(--series-3)',
  mental: 'var(--series-4)',
  blank: 'var(--series-5)',
  manual: 'var(--series-6)',
  gym: 'var(--series-7)',
};
