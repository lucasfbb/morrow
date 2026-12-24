// Gera os assets da marca usados pelo app a partir dos originais do kit em docs/brand/.
// Não redesenha nada: só reduz.
// Rodar com: npm run icon
const { app, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const src = (...p) => path.join(root, 'docs', 'brand', ...p);
const out = (...p) => path.join(root, ...p);

function save(img, file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, img.toPNG());
  const { width, height } = img.getSize();
  console.log(path.relative(root, file), `${width}x${height}`, `${Math.round(fs.statSync(file).size / 1024)} KB`);
}
const load = f => {
  const img = nativeImage.createFromPath(f);
  if (img.isEmpty()) throw new Error('não abriu ' + f);
  return img;
};

app.whenReady().then(() => {
  // logo completo (símbolo + sunup): 2x da altura usada na tela
  const H = 104;
  save(load(src('logos', 'logo-fundo-escuro.png')).resize({ height: H, quality: 'best' }), out('assets', 'brand', 'logo-dark.png'));
  save(load(src('logos', 'logo-fundo-claro.png')).resize({ height: H, quality: 'best' }), out('assets', 'brand', 'logo-light.png'));

  // símbolo: 2x da largura usada na tela (até 64 px)
  const W = 128;
  save(load(src('logos', 'simbolo-fundo-escuro.png')).resize({ width: W, quality: 'best' }), out('assets', 'brand', 'symbol-dark.png'));
  save(load(src('logos', 'simbolo-fundo-claro.png')).resize({ width: W, quality: 'best' }), out('assets', 'brand', 'symbol-light.png'));

  // bandeja: a versão simples do ícone, já no tamanho de cada escala do Windows
  for (const s of [16, 20, 24, 32]) fs.copyFileSync(src('icons', `app-icon-${s}.png`), out('assets', 'brand', `tray-${s}.png`));

  // ícone do app: janela e notificações (PNG) e executável/instalador (ICO com 16 a 256 px)
  fs.copyFileSync(src('icons', 'app-icon-512.png'), out('build', 'icon.png'));
  fs.copyFileSync(src('icons', 'sunup.ico'), out('build', 'icon.ico'));
  console.log('build/icon.png e build/icon.ico copiados do kit');
  app.quit();
});
