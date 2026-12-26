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

// a smaller drawing in the middle of a transparent image (the tiles of the Microsoft Store package)
function centered(img, w, h, inner) {
  const pic = img.resize({ width: inner, height: inner, quality: 'best' }).toBitmap();
  const all = Buffer.alloc(w * h * 4);
  const x = Math.round((w - inner) / 2), y = Math.round((h - inner) / 2);
  for (let r = 0; r < inner; r++) pic.copy(all, ((y + r) * w + x) * 4, r * inner * 4, (r + 1) * inner * 4);
  return nativeImage.createFromBitmap(all, { width: w, height: h });
}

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

  // Microsoft Store package (scripts/dist-store.mjs): the names and sizes Windows asks for
  const big = load(src('icons', 'app-icon-1024.png'));
  const appx = (name, w, h, inner) => save(centered(big, w, h, inner), out('build', 'appx', `${name}.png`));
  for (const [suffix, k] of [['', 1], ['.scale-200', 2]]) {
    appx(`StoreLogo${suffix}`, 50 * k, 50 * k, 50 * k);
    appx(`Square44x44Logo${suffix}`, 44 * k, 44 * k, 44 * k);
    appx(`Square150x150Logo${suffix}`, 150 * k, 150 * k, 96 * k);
    appx(`Wide310x150Logo${suffix}`, 310 * k, 150 * k, 96 * k);
  }
  // taskbar and Start menu, without the colored plate Windows puts behind; the small ones are the kit's simple version
  for (const s of [16, 24, 32, 48, 256]) {
    for (const form of ['unplated', 'lightunplated']) {
      const file = out('build', 'appx', `Square44x44Logo.targetsize-${s}_altform-${form}.png`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.copyFileSync(src('icons', `app-icon-${s}.png`), file);
    }
  }
  app.quit();
});
