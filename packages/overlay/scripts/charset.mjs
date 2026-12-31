// Code points kept in the shipped substitute fonts: chord glyphs, key labels, ASCII punctuation,
// Latin-1 (U+00A0-U+00FF), typographic quotes (U+201C/D, U+2018/9, U+201E, U+201A, present in all
// eight sources) and the dashes/ellipsis common in song titles. ♭ and ♯ are not here: they come
// from CifrasSymbols-Regular.ttf (see subset-fonts.mjs).
const LATIN1 = Array.from({ length: 0x100 - 0xa0 }, (_, i) => String.fromCodePoint(0xa0 + i)).join(
  '',
);

export const SUBSET_CHARSET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789#()/+-°ºø:[]|.,; '" +
  LATIN1 +
  '“”‘’„‚–—…';
