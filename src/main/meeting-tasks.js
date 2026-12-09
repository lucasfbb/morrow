'use strict';
// Which next steps of a meeting are the user's. Off until turned on in the Assistant. A step with another
// person's name on it is decided here, with no data leaving the computer; for the rest, ChatGPT is asked,
// only for areas the AI is allowed to read.
const { ctx } = require('./context');
const core = require('../core/meeting-tasks');

const GERAL = '__geral__'; // same key as the Assistant's list of areas (src/renderer/assistant/state.js)
const allowed = area => (((ctx.config.aiAreas || {})[String(ctx.root || '').toLowerCase()]) || []).includes(area || GERAL);

async function modelToUse() {
  if (ctx.config.aiTaskModel) return ctx.config.aiTaskModel;
  const st = ctx.ai.status();
  const list = st.models.length ? st.models : await ctx.ai.models();
  return core.cheapModel(list, st.model);
}

// { others, final }: positions (in core.openTasks) of the steps that are not the user's; final is false
// when some step was left without asking the AI (so a later try, with the AI on, can still decide it).
// null when it doesn't apply.
async function sortTasks({ content, area, me }) {
  if (!ctx.config.aiMeetingTasks) return null;
  const tasks = core.openTasks(content);
  if (!tasks.length) return null;
  const sure = core.sureOthers(content, me);
  const undecided = tasks.filter((x, i) => !sure.includes(i) && !core.hasMyName(x.text, me));
  if (!undecided.length) return { others: sure, final: true };
  const st = ctx.ai ? ctx.ai.status() : { connected: false };
  if (!ctx.ai || !allowed(area) || !st.connected || !st.plan) return { others: sure, final: false };
  const answer = await ctx.ai.ask({ ...core.buildPrompt({ content, me }), model: await modelToUse(), timeout: 90000 });
  const asked = core.readAnswer(answer, content, me);
  if (!asked) return { others: sure, final: false };
  return { others: [...new Set([...sure, ...asked])].sort((a, b) => a - b), final: true };
}

module.exports = { sortTasks };
