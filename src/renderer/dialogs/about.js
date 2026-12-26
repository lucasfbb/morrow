// About Sunup
import { t, getLang } from '../../core/i18n/index.js';
import { overlay } from './overlay.js';
import { checkForUpdates } from './update.js';
import { api, esc } from '../lib/dom.js';
import { newsDialog } from '../shell/news.js';
import { startTour } from '../shell/tour.js';

// ---- Sobre o Sunup (logo, versão instalada e links do projeto)
export async function aboutDialog() {
  const box = document.createElement('div');
  box.className = 'dialog about-dialog';
  let ver = '';
  try { ver = (await api.updateStatus()).current || ''; } catch { /* sem versão */ }
  box.innerHTML = `<img class="brand-logo brand-dark" src="assets/brand/logo-dark.png" alt="Sunup"><img class="brand-logo brand-light" src="assets/brand/logo-light.png" alt="Sunup">
    <p class="about-tag">${t('Organize hoje. Planeje amanhã.')}</p>
    <p class="about-ver">${t('Versão <b>{version}</b> · Windows · código aberto (MIT)', { version: esc(ver || '—') })}</p>
    <div class="about-links"><a data-link="https://github.com/lucasfbb/sunup${getLang() === 'en' ? '/blob/main/README.en.md' : ''}">${t('Projeto no GitHub')}</a><a data-act="news">${t('Novidades')}</a><a data-link="https://github.com/lucasfbb/sunup/issues">${t('Relatar um problema')}</a><a data-link="https://github.com/lucasfbb/sunup/blob/main/PRIVACY.md${getLang() === 'en' ? '#english' : ''}">${t('Privacidade')}</a><a data-act="tour">${t('Ver o tour')}</a></div>
    <p class="about-update" aria-live="polite"></p>
    <div class="actions"><button class="btn" data-act="check">${t('Procurar atualizações')}</button><button class="btn primary" data-act="close">${t('Fechar')}</button></div>`;
  const close = overlay(box);
  box.addEventListener('click', e => {
    const a = e.target.closest('[data-link]');
    if (a) { api.openLink(a.dataset.link); return; }
    if (e.target.closest('[data-act=check]')) { checkForUpdates({ btn: e.target.closest('[data-act=check]'), line: box.querySelector('.about-update'), close }); return; }
    if (e.target.closest('[data-act=news]')) { close(); newsDialog(); return; }
    if (e.target.closest('[data-act=tour]')) { close(); startTour(); return; }
    if (e.target.closest('[data-act=close]')) close();
  });
  box.querySelector('[data-act=close]').focus();
}
