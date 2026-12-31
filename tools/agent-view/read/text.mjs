// Small helpers for text that every reader uses.
export const clip = (s, n) => { s = String(s ?? '').slice(0, 20 * n).replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S{0,24}$/, '')}…` : s; };
// One way to write a path: forward slashes, and on Windows an upper-case drive, also for the /c/... of Git Bash.
const drive = (p) => process.platform === 'win32' ? p.replace(/^\/([a-z])\//i, '$1:/').replace(/^[a-z]:/, (d) => d.toUpperCase()) : p;
export const tidy = (p) => drive(String(p).replaceAll('\\', '/'));

// Markdown as plain sentences, because the page shows only a few lines of a text.
const MARKS = [
  [/^[ \t]*(```|~~~)[\s\S]*?(?:^[ \t]*\1[ \t]*$|(?![\s\S]))/gm, ''], // a block of code
  [/^[ \t]*\|.*$/gm, ''], // a table
  [/^[ \t]*([-*_])(?:[ \t]*\1){2,}[ \t]*$/gm, ''], // a line across the page
  [/!?\[([^\]\n]*)\]\((?:[^()\s]|\([^()\s]*\))*(?:\s+"[^"\n]*")?\)/g, '$1'], // a link keeps its words
  [/\*\*|`/g, ''],
  [/(^|[\s(])\*(\S(?:[^*\n]*\S)?)\*(?![\w*])/gm, '$1$2'], // italics
  [/^[ \t]*(?:#{1,6}|[-*+>])[ \t]+(.*?)[ \t]*$/gm, (_, line) => /(^|[.!?:,;…])$/.test(line) ? line : `${line}.`], // a heading or a point in a list
];
export const plain = (s) => MARKS.reduce((text, [mark, to]) => text.replace(mark, to), String(s ?? '').slice(0, 2e4)).trim();
// A name out of a longer text: its first sentence, and not more than two lines of it.
export const firstWords = (s) => s && clip(/^.{12,}?[.!?](?=\s|$)/.exec(s)?.[0].replace(/\.$/, '') ?? s, 70);
