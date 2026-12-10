'use strict';
// Which column of the Today board an issue goes to, and whether it is parked. Pure.
// Jira and Linear only say todo / doing / done, so the finer phase of what is under way comes from
// the status name (in Portuguese or English).
const PHASES = ['todo', 'doing', 'review', 'test', 'release'];
const BLOCKED = /block|bloque|imped/i;
const BY_NAME = [
  ['review', /review|revis/i],
  ['release', /deploy|release|publica/i],
  ['test', /\btest|teste|\bqa\b|homolog|valida/i],
];
const PARKED_DAYS = 14;

// a blocked issue stays in "doing", marked
function phaseOf(item) {
  const status = String(item.status || '');
  if (item.stage === 'done') return { phase: 'done', blocked: false };
  if (BLOCKED.test(status)) return { phase: 'doing', blocked: true };
  if (item.stage !== 'doing') return { phase: 'todo', blocked: false };
  const hit = BY_NAME.find(([, re]) => re.test(status));
  return { phase: hit ? hit[0] : 'doing', blocked: false };
}

// groups: what core/issue-groups.js returns. today: "YYYY-MM-DD"; now: ms.
// A card follows the story when it is yours; when only subtasks are, the one furthest behind
// that is already under way. Parked: nothing of it changed for 14 days and no deadline is due.
function boardCards(groups, today, now) {
  return groups.map(g => {
    const mine = [g.head, ...g.children].filter(Boolean);
    const lead = g.head
      || g.children.slice().sort((a, b) => rank(a) - rank(b))[0];
    const updated = Math.max(...mine.map(i => Date.parse(i.updated || '') || 0));
    const due = mine.some(i => i.due && i.due <= today);
    return { group: g, lead, ...phaseOf(lead), updated, parked: !due && updated > 0 && now - updated > PARKED_DAYS * 864e5 };
  }).filter(c => c.phase !== 'done');
}
function rank(item) {
  const { phase } = phaseOf(item);
  if (phase === 'done') return 99;
  return phase === 'todo' ? 50 : PHASES.indexOf(phase);
}

module.exports = { PHASES, PARKED_DAYS, phaseOf, boardCards };
