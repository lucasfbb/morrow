// "Button on the screen": the block in the Assistant dialog that turns the floating button on, and
// where the voice file is downloaded, changed or deleted. The button itself is in src/main/quick.
import { t } from '../../core/i18n/index.js';
import { api, esc } from '../lib/dom.js';
import { downloadError, voiceSlow } from './voice-text.js';

let state = null;
let repaint = null;
api.onQuickChanged(s => { state = s; if (repaint) repaint(); });
export const loadQuick = async () => { state = await api.quickGet(); };
export const watchQuick = fn => { repaint = fn; };

const other = id => (id === 'full' ? 'small' : 'full');
function voiceRow({ model, sizes, downloading, best, slow, error }) {
  if (downloading && downloading.preparing) return `<p class="ai-muted">${t('Preparando a voz neste computador')}. ${t('Falta pouco, e só acontece desta vez.')}</p>`;
  if (downloading) return `<p class="ai-muted">${t('Baixando a voz: {done} de {total} MB', downloading)}</p><div class="quick-bar"><i style="width:${downloading.pct}%"></i></div><div><button class="btn small" data-quick="cancel">${t('Cancelar')}</button></div>`;
  if (model) {
    const o = other(model);
    return `<p class="ai-muted">${model === 'full' ? t('Voz pronta, no arquivo completo ({mb} MB). O áudio não sai do computador.', { mb: sizes.full }) : t('Voz pronta, no arquivo menor ({mb} MB). O áudio não sai do computador.', { mb: sizes.small })}</p>
      ${slow ? `<p class="ai-muted">${esc(voiceSlow({ model, slow }))}</p>` : ''}
      <div class="quick-acts"><button class="btn small" data-quick="download" data-model="${o}">${o === 'small' ? t('Trocar pelo menor, {mb} MB', { mb: sizes.small }) : t('Trocar pelo completo, {mb} MB', { mb: sizes.full })}</button><button class="btn small" data-quick="remove">${t('Apagar o arquivo')}</button></div>
      ${error ? `<p class="g-error">${esc(downloadError(error))}</p>` : ''}`;
  }
  return `<p class="ai-muted">${t('Para falar em vez de escrever, baixe a voz uma vez só. Depois a sua fala vira texto aqui no computador, sem internet.')} ${best === 'small' ? t('Este é o tamanho certo para este computador. A completa acerta mais, mas é lenta sem uma placa de vídeo dedicada.') : t('A menor é para computadores mais simples e erra um pouco mais.')}</p>
    <div class="quick-acts"><button class="btn small" data-quick="download" data-model="${best}">${t('Baixar {mb} MB', { mb: sizes[best] })}</button><button class="btn small" data-quick="download" data-model="${other(best)}">${best === 'small' ? t('Versão completa, {mb} MB', { mb: sizes.full }) : t('Versão menor, {mb} MB', { mb: sizes.small })}</button></div>
    ${error ? `<p class="g-error">${esc(downloadError(error))}</p>` : ''}`;
}

export function quickBlock() {
  if (!state) return '';
  return `<div class="ai-sec" data-sec="button"><div class="ai-sec-t">${t('Botão na tela')}</div>
    <label class="ai-check"><input type="checkbox" data-quick="on"${state.on ? ' checked' : ''}> ${t('Mostrar o botão do Sunup na tela')}</label>
    <p class="ai-muted">${t('Fica por cima dos outros programas. Clique para escrever, segure para falar: o ChatGPT entende e o Sunup faz na hora, só nas áreas liberadas, e você pode desfazer. Some quando você compartilha a tela.')}</p>
    ${state.on ? `<p class="ai-muted">${state.keyOk ? t('{key} abre a caixa de texto de qualquer programa.', { key: `<kbd>${esc(state.key)}</kbd>` }) : t('Outro programa já usa {key}, então o atalho ficou desligado.', { key: `<kbd>${esc(state.key)}</kbd>` })} ${t('Arraste para qualquer lugar e puxe o cantinho para mudar o tamanho. O botão direito do mouse minimiza.')}</p>` : ''}
    ${state.on || state.voice.model || state.voice.downloading ? voiceRow(state.voice) : ''}</div>`;
}

// both return true when the event was theirs
export async function quickChange(el, paint) {
  if (el.dataset.quick !== 'on') return false;
  el.blur();
  state = await api.quickSet(el.checked);
  paint();
  return true;
}
export async function quickClick(el, paint) {
  const act = el && el.tagName === 'BUTTON' && el.dataset.quick;
  if (!act) return false;
  if (act === 'download') state = await api.voiceDownload(el.dataset.model);
  else if (act === 'cancel') state = await api.voiceCancel();
  else if (act === 'remove') {
    if (!await api.confirm(t('Apagar o arquivo da voz?'), t('O botão continua funcionando por texto. Para falar de novo, é preciso baixar outra vez.'), t('Apagar'))) return true;
    state = await api.voiceRemove();
  }
  paint();
  return true;
}
