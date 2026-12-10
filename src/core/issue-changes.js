'use strict';
// What changed status between two syncs of a Jira or Linear account. Pure.

const sameStatus = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

// changed: still in the list with another status. gone: no longer in the list (done, moved out of
// the states we read, or given to someone else): the caller asks the service where each one is now.
function compare(prev, next) {
  const now = new Map(next.map(i => [i.key, i]));
  const changed = [];
  const gone = [];
  for (const old of prev) {
    const item = now.get(old.key);
    if (!item) gone.push(old);
    else if (!sameStatus(old.status, item.status)) changed.push(change(old, item));
  }
  return { changed, gone };
}

// found: what the service says now about the ones that left the list
function goneChanges(gone, found) {
  const now = new Map(found.map(i => [i.key, i]));
  return gone.filter(old => now.get(old.key) && !sameStatus(old.status, now.get(old.key).status))
    .map(old => change(old, now.get(old.key)));
}

function change(old, item) {
  return { key: old.key, title: item.title || old.title, from: old.status || '', to: item.status || '', url: item.url || old.url || '' };
}

module.exports = { compare, goneChanges };
