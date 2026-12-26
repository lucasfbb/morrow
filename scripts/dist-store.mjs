// Builds the Microsoft Store package (.appx) in release/store/. Run after `npm run build`:
//   npm run dist:store
// It goes to Partner Center unsigned: Microsoft signs it. build/store.json has the identity Partner Center
// gives to the app (Product identity: Package/Identity/Name, Publisher and PublisherDisplayName). While it
// is empty, the package comes out with a test identity, which the Store refuses.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// The Store refuses a version that starts with 0 and keeps the fourth number for itself. The first number
// goes one up, always, so the order stays the same when the app gets to 1.0: 0.37.0 -> 1.37.0.0, 1.0.0 -> 2.0.0.0
export function storeVersion(version) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!m) throw new Error(`Version ${version} can't go to the Store: only x.y.z`);
  return `${+m[1] + 1}.${+m[2]}.${+m[3]}.0`;
}

export function withVersion(manifest, version) {
  const out = manifest.replace(/(<Identity\b[^>]*\bVersion=")[^"]*"/, `$1${storeVersion(version)}"`);
  if (out === manifest) throw new Error('No <Identity Version> in the package manifest');
  return out;
}

async function main() {
  const { build, Platform, Arch } = await import('electron-builder');
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const id = JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 'store.json'), 'utf8'));
  const missing = ['identityName', 'publisher', 'publisherDisplayName'].filter(k => !id[k]);
  if (missing.length) console.warn(`build/store.json without ${missing.join(', ')}: this package is only for testing`);
  const identity = missing.length ? { identityName: 'SunupTest', publisher: 'CN=SunupTest', publisherDisplayName: 'Sunup (test)' } : id;
  await build({
    projectDir: ROOT,
    targets: Platform.WINDOWS.createTarget('appx', Arch.x64),
    publish: 'never',
    config: {
      directories: { output: 'release/store' },
      toolsets: { winCodeSign: '1.1.0' }, // the older one needs permission to create links on Windows
      appx: {
        ...identity,
        applicationId: 'Sunup',
        displayName: 'Sunup',
        backgroundColor: 'transparent',
        languages: ['en-US', 'pt-BR'],
        minVersion: '10.0.19041.0', // the first Windows that passes "--hidden" to the startup task
        maxVersionTested: '10.0.26100.0',
        customManifestPath: 'store-manifest.xml',
        artifactName: `Sunup-Store-${missing.length ? 'TEST-' : ''}\${version}.\${ext}`,
      },
      appxManifestCreated: file => fs.writeFileSync(file, withVersion(fs.readFileSync(file, 'utf8'), version)),
    },
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
