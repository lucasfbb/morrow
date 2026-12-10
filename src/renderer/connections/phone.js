// "Notify on my phone": the block in Issues and PRs. The settings live in the main process.
import { t } from '../../core/i18n/index.js';
import { api, esc, toast } from '../lib/dom.js';

let state = null;
export const loadPhone = async () => { state = await api.phoneGet(); };

const option = (value, label) => `<option value="${value}"${state.channel === value ? ' selected' : ''}>${label}</option>`;

export function phoneBlock() {
  if (!state) return '';
  const ntfy = state.channel === 'ntfy';
  return `<section class="src-card phone-card${state.channel === 'off' ? '' : ' on'}">
    <header><div class="src-id"><b>${t('Avisar no celular')}</b><span>${t('As mudanças de status também chegam ao seu telefone.')}</span></div>
      <select data-phone="channel" aria-label="${t('Avisar no celular')}">${option('off', t('Desligado'))}${option('ntfy', t('Pelo app ntfy'))}${option('url', t('Endereço próprio (avançado)'))}</select></header>
    ${state.channel === 'off' ? '' : `<div class="phone-body">
      ${ntfy ? `<ol class="phone-steps">
          <li>${t('Instale o app <b>ntfy</b> no celular (Android ou iPhone). Não precisa de conta.')}</li>
          <li>${t('No app, toque em + e assine este tópico:')}<span class="phone-topic"><code>${esc(state.topic)}</code><button class="btn small" data-phone="copy">${t('Copiar')}</button><button class="btn small" data-phone="new">${t('Gerar outro')}</button></span></li>
          <li>${t('Clique em “Enviar teste”.')}</li>
        </ol>
        <p class="g-note">${t('O nome do tópico funciona como senha: quem o souber lê os avisos. Eles passam pelo servidor do ntfy.sh.')}</p>
        <label class="conn-write"><input type="checkbox" data-phone="details"${state.details ? ' checked' : ''}><span><b>${t('Incluir cliente e título')}</b>${t('Desligado, saem do computador só o código da issue e o status novo.')}</span></label>`
      : `<label class="conn-field conn-filter">${t('Endereço')} <input type="text" data-phone="url" value="${esc(state.url)}" placeholder="https://…" spellcheck="false"></label>
        <label class="conn-field conn-filter">${t('Chave')} <input type="password" data-phone="key" placeholder="${state.hasKey ? t('guardada; digite para trocar') : t('opcional')}" autocomplete="off" spellcheck="false"></label>
        <p class="g-note">${t('O Morrow faz um POST com title, body, url e tag em JSON, e a chave em “Authorization: Bearer”. Vai com cliente e título.')}</p>`}
      <div class="phone-actions"><button class="btn small" data-phone="test">${t('Enviar teste')}</button></div>
      ${state.error ? `<p class="g-error">${esc(state.error)}</p>` : ''}
    </div>`}
  </section>`;
}

// both return true when the event was theirs
export async function phoneChange(el, paint) {
  const field = el.dataset.phone;
  if (!field) return false;
  const value = field === 'details' ? el.checked : el.value;
  el.blur();
  state = await api.phoneSet({ [field]: value });
  // repainting here would swallow a click on "Send test" that took the focus away
  if (field !== 'url' && field !== 'key') paint();
  return true;
}

export async function phoneClick(el, paint) {
  const act = el && el.dataset.phone;
  if (!act || el.tagName !== 'BUTTON') return false;
  if (act === 'copy') navigator.clipboard.writeText(state.topic).then(() => toast(t('Tópico copiado')), () => {});
  else if (act === 'new') { state = await api.phoneSet({ newTopic: true }); paint(); toast(t('Tópico novo: assine de novo no celular')); }
  else if (act === 'test') {
    el.disabled = true;
    const r = await api.phoneTest();
    state = r;
    paint();
    if (r.ok) toast(t('Enviado. Confira o celular.'));
  }
  return true;
}
