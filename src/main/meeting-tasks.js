'use strict';
// Asks ChatGPT which next steps of a meeting are the user's. Off until turned on in the Assistant,
// and only for areas the AI is allowed to read.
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

// positions (in core.openTasks) of the steps that are not the user's; null when it doesn't apply
async function sortTasks({ content, area, me }) {
  if (!ctx.config.aiMeetingTasks || !ctx.ai || !allowed(area)) return null;
  const st = ctx.ai.status();
  if (!st.connected || !st.plan || !core.openTasks(content).length) return null;
  const answer = await ctx.ai.ask({ ...core.buildPrompt({ content, me }), model: await modelToUse(), timeout: 90000 });
  return core.readAnswer(answer, content, me);
}

module.exports = { sortTasks };
