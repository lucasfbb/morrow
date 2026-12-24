// What the button and the panel share: language, theme and the bridge to the main process.
import { setLang, getLang } from '../../core/i18n/index.js';
import { themeById, themeVars } from '../theme/themes.js';

export const quick = window.quick;
setLang(quick.lang);
document.documentElement.lang = getLang();

const root = document.documentElement;
let applied = [];
quick.on('look', ({ theme, side }) => {
  const th = themeById(theme);
  for (const k of applied) root.style.removeProperty(k);
  applied = [];
  if (th.type === 'auto') delete root.dataset.theme; else root.dataset.theme = th.type;
  for (const [k, v] of Object.entries(themeVars(th) || {})) { root.style.setProperty(k, v); applied.push(k); }
  document.body.dataset.side = side;
});
