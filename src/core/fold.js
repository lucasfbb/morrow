'use strict';
// Lowercase and strip accents without changing the length, so an index in the result is the same
// index in the original text (for text that is not in decomposed form).
const MARKS = /[̀-ͯ]/g;
const foldChar = c => {
  const f = c.normalize('NFD').replace(MARKS, '').toLowerCase();
  return f.length === 1 ? f : c;
};
const fold = s => Array.from(s, foldChar).join('').replace(MARKS, '');

module.exports = { fold };
