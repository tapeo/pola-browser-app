export const SIZES_PX = [15, 17, 19, 21, 24, 28]

const DARK = '--bg: #1c1c1e; --text: #e6e6e8; --muted: #9a9aa0; --link: #7ab4ff; --line: #38383a; --surface: #2c2c2e; color-scheme: dark;'

const SIZE_RULES = SIZES_PX.map((size, index) => `.reader[data-size="${index}"] .article { font-size: ${size}px; }`).join('\n')

export const READER_CSS = `
:host {
  all: initial !important;
  display: contents !important;
}
.reader::backdrop { display: none; }
.reader {
  --bg: #ffffff; --text: #1c1c1e; --muted: #6b6b70; --link: #0a5ec2; --line: #e3e3e6; --surface: #f5f5f7;
  color-scheme: light;
  display: block;
  position: fixed;
  inset: 0;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  margin: 0;
  border: 0;
  padding: 0;
  overflow: auto;
  overscroll-behavior: contain;
  background: var(--bg);
  color: var(--text);
  outline: none;
}
.reader[data-theme="sepia"] {
  --bg: #f4ecd8; --text: #433422; --muted: #75654e; --link: #8a4b12; --line: #ddd0b4; --surface: #ebe1c8;
}
.reader[data-theme="dark"] { ${DARK} }
@media (prefers-color-scheme: dark) {
  .reader[data-theme="auto"] { ${DARK} }
}
.bar {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  justify-content: space-between;
  padding: 10px 16px;
  background: var(--bg);
  font: 13px system-ui, sans-serif;
}
.menu {
  position: absolute;
  top: 46px;
  right: 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
}
.menu[hidden] { display: none; }
.row { display: flex; gap: 6px; }
.button {
  flex: 1 0 auto;
  min-width: 36px;
  padding: 6px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--bg);
  color: var(--text);
  font: 13px system-ui, sans-serif;
  cursor: pointer;
}
.bar > .button { flex: 0 0 auto; }
.button[aria-pressed="true"] { border-color: var(--text); background: var(--text); color: var(--bg); }
.button:disabled { opacity: 0.4; cursor: default; }
.button:focus-visible, a:focus-visible, summary:focus-visible { outline: 2px solid var(--link); outline-offset: 2px; }
.article {
  box-sizing: content-box;
  max-width: 32em;
  margin: 0 auto;
  padding: 24px 24px 96px;
  font-family: ui-serif, Georgia, "Times New Roman", serif;
  line-height: 1.65;
  overflow-wrap: break-word;
}
.reader[data-font="sans"] .article { font-family: system-ui, sans-serif; }
${SIZE_RULES}
h1 { margin: 0 0 0.4em; font-size: 1.8em; line-height: 1.2; }
h2, h3, h4 { line-height: 1.3; }
.meta { margin: 0 0 2em; color: var(--muted); font: 13px system-ui, sans-serif; }
a { color: var(--link); }
img, video { max-width: 100%; height: auto; }
audio { width: 100%; }
iframe { width: 100%; height: auto; aspect-ratio: 16 / 9; border: 0; }
figure { margin: 1.5em 0; }
figcaption { color: var(--muted); font-size: 0.85em; }
blockquote { margin: 1.5em 0; padding-left: 1em; border-left: 3px solid var(--line); color: var(--muted); }
pre { overflow: auto; padding: 12px; border-radius: 8px; background: var(--surface); font-size: 0.85em; }
code, kbd, samp { font-family: ui-monospace, Menlo, Consolas, monospace; }
table { display: block; overflow-x: auto; border-collapse: collapse; }
td, th { padding: 6px 10px; border: 1px solid var(--line); }
hr { border: 0; border-top: 1px solid var(--line); }
`

export const TOAST_CSS = `
:host {
  all: initial !important;
  position: fixed !important;
  inset: auto 0 24px 0 !important;
  display: flex !important;
  justify-content: center !important;
  pointer-events: none !important;
}
.toast {
  padding: 10px 16px;
  border-radius: 10px;
  background: #1c1c1e;
  color: #ffffff;
  font: 13px system-ui, sans-serif;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
}
`
