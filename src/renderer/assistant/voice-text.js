// Sentences about the voice file, for the panel and for the Assistant dialog.
import { t } from '../../core/i18n/index.js';

// v: { model, slow }. For the computers where the voice takes long
export const voiceSlow = v => (v.model === 'full'
  ? t('Neste computador, o arquivo completo leva uns {n} segundos para entender uma frase. O menor é bem mais rápido.', { n: v.slow })
  : t('Neste computador, a voz leva uns {n} segundos para entender uma frase. Escrever é mais rápido.', { n: v.slow }));
// why the file did not come down (codes from src/main/voice/download.js)
export const downloadError = code => ({
  no_space: t('Não há espaço no disco para o arquivo da voz.'),
  corrupt: t('O arquivo chegou diferente do original e foi apagado. Tente de novo.'),
}[code] || t('O download parou. Confira a internet: ele continua de onde estava.'));
