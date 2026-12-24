'use strict';
// "What's new" comes from CHANGELOG.md: the items under "### New" (English) and "### Novidades"
// (the same ones, in the same order, in Portuguese). Pure, so it can be tested.
// Each English item says where it lives with a comment, <!-- news: today -->, or <!-- news: skip -->
// when it is not worth announcing.

// releases before this one are not announced
const FROM = '0.28.0';
// the app's name until 0.34: older items are shown with the current one
const RENAMED = '0.35.0';
const PLACES = ['issues', 'today', 'claude', 'meetings', 'artifacts', 'office', 'skills', 'sessions'];
const MAX = 6;

const older = (a, b) => {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0);
  return false;
};

// "- **Title.** body <!-- news: x -->" -> { title, text, tag }
function item(line) {
  const tag = (line.match(/<!--\s*news:\s*([\w-]+)\s*-->/) || [])[1] || null;
  const clean = line.replace(/<!--[\s\S]*?-->/g, '').replace(/^- /, '').trim();
  const m = clean.match(/^\*\*(.+?)\*\*\s*(.*)$/);
  if (!m) return null;
  return { tag, title: m[1].replace(/\.$/, ''), text: m[2].replace(/\*\*|`/g, '').trim() };
}

// every announced-or-skipped item, newest release first
function releaseItems(markdown) {
  const out = [];
  let release = null;
  let list = null;
  const close = () => {
    if (!release || older(release.version, FROM)) return;
    release.en.forEach((en, i) => out.push({ id: `${release.version}#${i}`, version: release.version, date: release.date, tag: en.tag, en, pt: release.pt[i] || null }));
  };
  for (const line of String(markdown).split(/\r?\n/)) {
    if (line.startsWith('## ')) {
      close();
      const [version, , ...date] = line.slice(3).trim().split(' ');
      release = { version, date: date.join(' '), en: [], pt: [] };
      list = null;
    } else if (line.startsWith('### ')) {
      const head = line.slice(4).trim();
      list = !release ? null : head === 'New' ? release.en : head === 'Novidades' ? release.pt : null;
    } else if (list && line.startsWith('- ')) {
      const it = item(line);
      if (it) list.push(it);
    }
  }
  close();
  return out;
}

// what the app announces, in the given language; go is where "Try it" takes you (or null)
function newsFrom(markdown, lang = 'pt-BR') {
  return releaseItems(markdown).filter(r => r.tag !== 'skip').slice(0, MAX).map(r => {
    const side = lang === 'en' || !r.pt ? r.en : r.pt;
    const name = s => (older(r.version, RENAMED) ? s.replace(/\bMorrow\b/g, 'Sunup') : s);
    return { id: r.id, version: r.version, date: r.date, go: PLACES.includes(r.tag) ? r.tag : null, title: name(side.title), text: name(side.text) };
  });
}

module.exports = { FROM, PLACES, releaseItems, newsFrom };
