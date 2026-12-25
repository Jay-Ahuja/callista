#!/usr/bin/env node
// Draws the README's banner, logo and diagrams, in light and dark, into .github/assets/.
// To change a picture, edit it here and run: node scripts/template/readme-art.mjs
//
// Colours are fixed in each file because an SVG shown as an image can't read GitHub's theme; the README picks the
// file with <picture>. Text uses system fonts, like GitHub. Only the word "Callista" is an outline, because GitHub
// can't load its font (Familjen Grotesk Bold, SIL Open Font License).
import fs from "node:fs";
import path from "node:path";

const OUT = path.resolve(import.meta.dirname, "../../.github/assets");
const THEMES = {
  light: {
    bg: "#ffffff",
    ink: "#101a3c",
    muted: "#59636e",
    line: "#d1d9e0",
    blue: "#2f5bff",
    soft: "#e9eeff",
    pass: "#14804a",
    stop: "#c9372c",
    ask: "#9a6200",
    idle: "#b4bfde",
    banner: "#e8edfd",
    moon: "#b9c8ff",
  },
  dark: {
    bg: "#0d1117",
    ink: "#eef2ff",
    muted: "#9198a1",
    line: "#3d444d",
    blue: "#6f92ff",
    soft: "#16204a",
    pass: "#3ecf82",
    stop: "#ff7b6e",
    ask: "#e3b341",
    idle: "#3d4872",
    banner: "#0f1738",
    moon: "#33468f",
  },
};
const WORDMARK =
  "M44.5 1.7L44.5 1.7Q25.0 1.7 14.2-10.6Q3.5-22.9 3.5-44.9L3.5-44.9Q3.5-66.6 14.0-79.0Q24.6-91.4 44.4-91.4L44.4-91.4Q56.2-91.4 64.6-87.0Q73.0-82.6 77.7-74.8Q82.5-66.9 83.3-56.8L83.3-56.8L64.1-56.8Q63.1-66.2 58.0-71.6Q52.8-76.9 44.5-76.9L44.5-76.9Q34.0-76.9 28.8-68.5Q23.5-60.1 23.5-44.7L23.5-44.7Q23.5-28.8 28.9-20.8Q34.4-12.8 44.4-12.8L44.4-12.8Q53.0-12.8 58.1-18.3Q63.3-23.8 64.1-32.9L64.1-32.9L83.3-32.9Q82.5-22.8 77.7-15.0Q73.0-7.1 64.7-2.7Q56.4 1.7 44.5 1.7ZM115.2 1.4L115.2 1.4Q105.5 1.4 99.3-3.3Q93.1-7.9 90.1-16.1Q87.1-24.3 87.1-34.6L87.1-34.6Q87.1-45.3 90.2-53.4Q93.2-61.4 99.4-65.9Q105.6-70.4 115.1-70.4L115.1-70.4Q122.3-70.4 127.0-67.6Q131.6-64.7 134.0-60.0L134.0-60.0L136.8-60.0L136.8-69L154.1-69L154.1 0L136.8 0L136.8-9.0L134.0-9.0Q131.6-4.6 127.0-1.6Q122.4 1.4 115.2 1.4ZM120.0-11.7L120.0-11.7Q127.0-11.7 131.2-17.9Q135.4-24.0 135.4-34.5L135.4-34.5Q135.4-45.1 131.2-51.2Q127.0-57.3 120.0-57.3L120.0-57.3Q113.7-57.3 110.1-51.6Q106.4-45.9 106.4-34.5L106.4-34.5Q106.4-23.1 110.1-17.4Q113.7-11.7 120.0-11.7ZM193.6 0L173.7 0Q170.5-3.7 169.1-8.3Q167.8-13.0 167.8-20.6L167.8-20.6L167.8-92L186.4-92L186.4-22.5Q186.4-13.8 188.4-8.9Q190.3-4.0 193.6-0.7L193.6-0.7L193.6 0ZM226.6 0L206.7 0Q203.5-3.7 202.2-8.3Q200.9-13.0 200.9-20.6L200.9-20.6L200.9-92L219.5-92L219.5-22.5Q219.5-13.8 221.5-8.9Q223.4-4.0 226.6-0.7L226.6-0.7L226.6 0ZM252.8 0L234.2 0L234.2-69L252.8-69L252.8 0ZM243.5-76.9L243.5-76.9Q238.6-76.9 236.0-79.5Q233.5-82.1 233.5-86.3L233.5-86.3Q233.5-90.4 236.0-93.0Q238.6-95.6 243.5-95.6L243.5-95.6Q248.4-95.6 251.0-93.0Q253.5-90.4 253.5-86.3L253.5-86.3Q253.5-82.1 251.0-79.5Q248.4-76.9 243.5-76.9ZM292.6 1.7L292.6 1.7Q281.1 1.7 274.2-1.9Q267.4-5.5 264.2-11.0Q261.1-16.6 260.6-22.1L260.6-22.1L278.3-22.1Q278.9-19.1 280.8-16.6Q282.7-14.1 285.8-12.8Q289.0-11.4 293.5-11.4L293.5-11.4Q299-11.4 301.4-13.3Q303.8-15.2 303.8-18.2L303.8-18.2Q303.8-20.9 301.6-22.8Q299.3-24.7 294.3-26.3L294.3-26.3L286.0-29.1Q280.0-31.2 275.0-33.6Q269.9-36.1 266.9-40.0Q263.8-43.9 263.8-50.1L263.8-50.1Q263.8-59.3 270.8-65.0Q277.8-70.7 290.7-70.7L290.7-70.7Q300.0-70.7 306.0-67.9Q311.9-65.0 314.9-60.2Q317.9-55.4 318.3-49.7L318.3-49.7L301.3-49.7Q300.7-53.8 297.9-56.1Q295.0-58.3 290.0-58.3L290.0-58.3Q285.5-58.3 283.3-56.6Q281.1-54.9 281.1-51.9L281.1-51.9Q281.1-48.9 283.5-46.9Q285.9-45.0 290.8-43.4L290.8-43.4L299.1-40.7Q305.1-38.9 310.1-36.4Q315.1-33.9 318.1-30.0Q321.1-26.0 321.1-19.7L321.1-19.7Q321.1-10.0 313.8-4.1Q306.5 1.7 292.6 1.7ZM359.2 0L339.4 0Q336.8-3.1 335.2-7.5Q333.7-11.8 333.7-20.6L333.7-20.6L333.7-55.9L324.3-55.9L324.3-69L333.9-69L333.9-86.3L352.2-86.3L352.2-69L363.4-69L363.4-55.9L352.2-55.9L352.2-22.5Q352.2-13.5 354.3-8.6Q356.3-3.8 359.2-0.7L359.2-0.7L359.2 0ZM395.7 1.4L395.7 1.4Q386.1 1.4 379.9-3.3Q373.7-7.9 370.7-16.1Q367.7-24.3 367.7-34.6L367.7-34.6Q367.7-45.3 370.7-53.4Q373.8-61.4 380.0-65.9Q386.2-70.4 395.6-70.4L395.6-70.4Q402.9-70.4 407.5-67.6Q412.2-64.7 414.6-60.0L414.6-60.0L417.4-60.0L417.4-69L434.6-69L434.6 0L417.4 0L417.4-9.0L414.6-9.0Q412.2-4.6 407.6-1.6Q403.0 1.4 395.7 1.4ZM400.6-11.7L400.6-11.7Q407.6-11.7 411.8-17.9Q416.0-24.0 416.0-34.5L416.0-34.5Q416.0-45.1 411.8-51.2Q407.6-57.3 400.6-57.3L400.6-57.3Q394.2-57.3 390.6-51.6Q387.0-45.9 387.0-34.5L387.0-34.5Q387.0-23.1 390.6-17.4Q394.2-11.7 400.6-11.7Z";

// --- helpers ---
const esc = (s) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
const t = (x, y, text, cls = "", extra = "") =>
  `<text x="${x}" y="${y}"${cls && ` class="${cls}"`}${extra && ` ${extra}`}>${esc(text)}</text>`;
const lines = (x, y, rows, cls = "", step = 19) => rows.map((r, i) => t(x, y + i * step, r, cls)).join("");
const box = (x, y, w, h, stroke, fill, width = 1.5) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const arrow = (d, color, width = 2) => {
  const [, x, y, dir] = /([\d.]+) ([\d.]+) ([rd])$/.exec(d);
  const [X, Y] = [Number(x), Number(y)];
  const head = dir === "r" ? `M${X} ${Y - 5}l9 5l-9 5z` : `M${X - 5} ${Y}l5 9l5 -9z`;
  return `<path d="${d.replace(/ ([\d.]+) ([\d.]+) [rd]$/, " L$1 $2")}" fill="none" stroke="${color}" stroke-width="${width}"/><path d="${head}" fill="${color}"/>`;
};
const svg = (w, h, width, title, c, body, css = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${width}" role="img" aria-label="${esc(title)}">
<style>text{font:15px -apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans",Helvetica,Arial,sans-serif;fill:${c.ink}}.b{font-weight:600}.h{font-size:16px;font-weight:600}.s{font-size:13.5px}.mu{fill:${c.muted}}.m{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;font-weight:600}${css}</style>
${body}
</svg>
`;

// --- logo: a C with one slash cut through both arms ---
const mark = (c, id) => `<clipPath id="${id}l"><path d="M-9 -9H44.9L16.4 73H-9Z"/></clipPath>
<clipPath id="${id}r"><path d="M51.3 -9H80V18.7H41.2ZM31.9 45.3H80V73H21.7Z"/></clipPath>
<g fill="none" stroke-width="15"><circle cx="32" cy="32" r="21" stroke="${c.ink}" clip-path="url(#${id}l)"/><circle cx="32" cy="32" r="21" stroke="${c.blue}" clip-path="url(#${id}r)"/></g>`;
const logo = (c) => svg(64, 64, 256, "Callista", c, mark(c, "a"));

// --- banner ---
function moon(cx, cy, R, step, max) {
  const craters = [
    [-0.45, -0.1, 0.2],
    [0.05, 0.38, 0.24],
    [0.1, -0.45, 0.15],
    [-0.3, 0.55, 0.11],
    [0.45, 0.02, 0.14],
  ];
  let out = "";
  for (let y = cy - R, j = 0; y <= cy + R; y += step * 0.87, j++)
    for (let x = cx - R + ((j % 2) * step) / 2; x <= cx + R; x += step) {
      const [u, v] = [(x - cx) / R, (y - cy) / R];
      if (u * u + v * v > 1) continue;
      let k = 0.95 - 0.62 * (u + 0.25) - 0.3 * (v + 0.2);
      for (const [a, b, r] of craters) if ((u - a) ** 2 + (v - b) ** 2 < r * r) k *= 0.45;
      const r = max * Math.max(0, Math.min(1, k));
      if (r > max * 0.12) out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}"/>`;
    }
  return out;
}
function banner(c) {
  const gates = [
    [112, "interview", 0.9],
    [368, "bootstrap", 1.75],
    [624, "build", 2.4],
    [838, "polish", 3.05],
    [1064, "deploy", 3.8],
  ];
  // Plays once and rests on the finished picture, which is also what shows with reduced motion.
  const css = `.m{font-size:29px}@media (prefers-reduced-motion:no-preference){.run{stroke-dasharray:1180;animation:run 4.6s cubic-bezier(.45,.05,.4,1) .3s both}.g{animation:pass .35s both}@keyframes run{from{stroke-dashoffset:1180}to{stroke-dashoffset:0}}@keyframes pass{from{stroke:${c.idle}}}}`;
  return svg(
    1280,
    386,
    1280,
    "Callista: interview, bootstrap, build, polish, deploy",
    c,
    `<clipPath id="f"><rect width="1280" height="386" rx="16"/></clipPath>
<rect width="1280" height="386" rx="16" fill="${c.banner}"/>
<g fill="${c.moon}" clip-path="url(#f)">${moon(1128, 66, 142, 12, 6.1)}</g>
<g transform="translate(58 46) scale(2.0625)">${mark(c, "a")}</g>
<path transform="translate(222 156)" d="${WORDMARK}" fill="${c.ink}"/>
<path d="M50 260H1230" stroke="${c.idle}" stroke-width="6"/><path class="run" d="M50 260H1230" stroke="${c.blue}" stroke-width="6"/>
<g stroke="${c.blue}" stroke-width="15">${gates.map(([x, , s]) => `<path class="g" style="animation-delay:${s}s" d="M${x} 300L${x + 30} 220"/>`).join("")}</g>
${gates.map(([x, name]) => t(x - 20, 346, name, "m")).join("")}`,
    css,
  );
}

// --- the five commands, and the loop back through /retro ---
function steps(c) {
  const rows = [
    [
      "/interview",
      "optional for small apps",
      ["A written spec with", "every decision made"],
      ["You approve the spec"],
    ],
    [
      "/bootstrap-project",
      "once per app",
      ["A running app with tests,", "sample data and CI"],
      ["Every command passes", "in a fresh clone"],
    ],
    [
      "/build",
      "once per milestone",
      ["One working slice,", "tested and committed"],
      ["A second agent reviews", "it, blockers are fixed"],
    ],
    [
      "/polish",
      "",
      ["Every screen checked on", "phone and desktop"],
      ["Checks and browser", "tests pass again"],
    ],
    ["/deploy", "", ["A live URL"], ["You approve the push,", "then live tests pass"]],
  ];
  const row = ([cmd, note, get, gate], y) =>
    `${t(58, note ? y : y + 9, cmd, "m")}${note && t(58, y + 19, note, "s mu")}${lines(262, get.length > 1 ? y : y + 9, get)}${lines(482, gate.length > 1 ? y : y + 9, gate, "b")}`;
  const retro = [
    "/retro",
    "after a milestone",
    ["Fixes to the rules,", "commands and tests"],
    ["You choose which", "fixes to apply"],
  ];
  return svg(
    704,
    482,
    760,
    "Five commands and a loop. Interview gives you a spec, and you approve it. Bootstrap gives you a running app, and every command must pass in a fresh clone. Build gives you one tested slice, and a second agent reviews it. Polish checks every screen, and tests must pass again. Deploy gives you a live URL, after you approve the push and live tests pass. Then retro proposes fixes to the rules, commands and tests, you choose which to apply, and the next run starts with them.",
    c,
    `<g transform="translate(24 0)">${t(58, 18, "You run", "s mu")}${t(262, 18, "You get", "s mu")}${t(482, 18, "Before moving on", "s mu")}
<rect x="42" y="398" width="638" height="76" rx="6" fill="${c.soft}"/>
<path d="M20 36V436H-16V62" fill="none" stroke="${c.blue}" stroke-width="3" stroke-linejoin="round"/>${arrow("M-16 62 4 62 r", c.blue, 3)}
${rows
  .map((r, i) => {
    const y = 58 + i * 72;
    return `${i ? `<path d="M58 ${y - 32}H680" stroke="${c.line}"/>` : ""}<path d="M13 ${y + 20}L27 ${y - 12}" stroke="${c.blue}" stroke-width="7"/>${row(r, y)}`;
  })
  .join("\n")}
${row(retro, 432)}</g>`,
  );
}

// --- inside one /build ---
function build(c) {
  const cells = [
    [1, 56, "Plan", "stops if it's big"],
    [178, 56, "Red", "the test fails first", c.stop],
    [355, 56, "Green", "least code to pass", c.pass],
    [532, 56, "Tidy up", "and commit locally"],
    [1, 189, "Test the guards", "break each one once"],
    [178, 189, "Browser tests", "the suite, run twice"],
    [355, 189, "Second agent", "a fresh reviewer"],
    [532, 189, "Fix and commit", "then report to you"],
  ];
  const flow = [88, 221].flatMap((y) =>
    [149, 326, 503].map((x) => arrow(`M${x} ${y} ${x + 17} ${y} r`, c.muted)),
  );
  return svg(
    680,
    256,
    760,
    "One build: plan; then write a failing test, make it pass and tidy up, once per behaviour; then break each guard, run the browser tests, have a second agent review, and fix and commit.",
    c,
    `${flow.join("")}${arrow("M605 55 L605 26 L251 26 251 45 d", c.muted)}${arrow("M605 121 L605 154 L74 154 74 178 d", c.muted)}
<rect x="368" y="14" width="120" height="24" fill="${c.bg}"/>${t(428, 31, "next behaviour", "s mu", 'text-anchor="middle"')}
${cells.map(([x, y, h, s, col]) => `${box(x, y, 147, 64, col ?? c.line, c.bg, col ? 2.5 : 1.5)}${t(x + 12, y + 28, h, "h", col ? `style="fill:${col}"` : "")}${t(x + 12, y + 48, s, "s mu")}`).join("\n")}`,
  );
}

// --- git-guard ---
function guard(c) {
  const rows = [
    [60, "git commit -m 'feat: x'", 222, 512, c.blue, "runs", true],
    [110, "git push origin main", 196, 396, c.ask, "asks you first"],
    [160, "bash -c 'git push --force'", 250, 377, c.stop, "blocked"],
  ];
  return svg(
    680,
    192,
    760,
    "git-guard lets a commit run, asks you before a push, and blocks a force-push hidden inside another command.",
    c,
    `${t(420, 18, "git-guard", "m", 'text-anchor="middle"')}
${rows.map(([y, cmd, from, to, col, result, go]) => `${t(0, y + 5, cmd, "m", 'style="font-weight:500"')}${go ? arrow(`M${from} ${y} ${to} ${y} r`, col, 3) : `<path d="M${from} ${y}H${to}" stroke="${col}" stroke-width="3"/>`}${t(538, y + 6, result, "h", `style="fill:${col}"`)}`).join("\n")}
<path d="M380 186L440 30" stroke="${c.ink}" stroke-width="7"/>`,
  );
}

// --- how a mistake becomes a rule ---
function learn(c) {
  const cards = [
    [1, "One app", ["Save stored words", "that were removed", "from the list"], c.line, c.bg],
    [259, "The template", ["New rule: don't act", "on a result that is", "out of date"], c.blue, c.soft],
    [517, "Your other apps", ["The rule arrives,", "and your own edits", "are kept"], c.line, c.bg],
  ];
  return svg(
    680,
    132,
    760,
    "A mistake found in one app goes through retro and becomes a rule in the template. template-sync then brings the rule to your other apps and keeps your edits.",
    c,
    `${arrow("M164 70 246 70 r", c.blue, 2.5)}${arrow("M422 70 504 70 r", c.blue, 2.5)}
${t(208, 58, "/retro", "m s", 'text-anchor="middle"')}${t(466, 43, "/template", "m s", 'text-anchor="middle"')}${t(466, 58, "-sync", "m s", 'text-anchor="middle"')}
${cards.map(([x, h, rows, stroke, fill]) => `${box(x, 8, 162, 116, stroke, fill, stroke === c.blue ? 2 : 1.5)}${t(x + 14, 36, h, "h")}${lines(x + 14, 62, rows)}`).join("\n")}`,
  );
}

// --- the 30-second replay at the top of the README ---
// A terminal on the left and the app on the right, through all five commands and /retro.
// Every terminal line is copied from the Claude Code sessions that built Hanzi Writer, cut down to fit, in the order
// it happened; only the live address is changed, to a placeholder. The app on the right is a drawing of its real screens. If a skill's output changes, copy the new lines
// in: don't write lines the tools never printed.
// One 30 s timeline loops. To look at one moment: node scripts/template/readme-art.mjs --frame <seconds> <out.svg> [dark]
const LOOP = 30;
function demo(c, at = null) {
  // --- timing ---
  const pc = (s) => `${+((s / LOOP) * 100).toFixed(2)}%`;
  const frames = new Map(); // keyframes, so equal ones share a rule
  // A track is [[seconds, css], …]: hold the first value until its time, move between the rest, hold the last.
  const track = (stops) => {
    const rule = stops
      .map(
        ([s, css], i) =>
          `${i === 0 && s > 0 ? "0%," : ""}${pc(s)}${i === stops.length - 1 && s < LOOP ? ",100%" : ""}{${css}}`,
      )
      .join("");
    if (!frames.has(rule)) frames.set(rule, `k${frames.size}`);
    return frames.get(rule);
  };
  const an = (name, cls = "") => `class="an${cls && ` ${cls}`}" style="animation-name:${name}"`;
  const show = (s) =>
    track([
      [s, "opacity:0;transform:translateY(5px)"],
      [s + 0.22, "opacity:1;transform:none"],
    ]);
  const during = (a, b, fade = 0.25) =>
    track([
      ...(a > 0 ? [[a, "opacity:0"]] : []),
      [a > 0 ? a + fade : 0, "opacity:1"],
      [b - fade, "opacity:1"],
      [b, "opacity:0"],
    ]);
  const draw = (s, secs) =>
    track([
      [s, "stroke-dashoffset:1"],
      [s + secs, "stroke-dashoffset:0"],
    ]);
  const turn = (s, from, to) =>
    track([
      [s, from],
      [s + 0.3, to],
    ]);
  const last = (b) => (b === LOOP ? " end" : ""); // what shows when nothing moves

  // --- the terminal ---
  const [X, TOP, STEP, CW, EDGE] = [34, 100, 22, 7.83, 548]; // left, first baseline, line height, one character, right
  const plain = (parts) => parts.map((p) => (typeof p === "string" ? p : p[0])).join("");
  const span = (p) =>
    typeof p === "string"
      ? esc(p)
      : `<tspan style="${p[1] ? `fill:${p[1]};` : ""}${p[2] ? "font-weight:600" : ""}">${esc(p[0])}</tspan>`;
  const text = (x, y, parts, extra = "") => {
    if (x + plain(parts).length * CW > EDGE)
      throw new Error(`readme-art: too long for the terminal: ${plain(parts)}`);
    return `<text x="${x}" y="${y}" class="t"${extra}>${parts.map(span).join("")}</text>`;
  };
  const dot = (y, col) => `<circle cx="${X + 4}" cy="${y - 4.5}" r="3.5" fill="${col}"/>`;
  const elbow = (y) =>
    `<path d="M${X + 21} ${y - 12}v8h8" fill="none" stroke="${c.muted}" stroke-width="1.3"/>`;
  const prompt = (y, words) => `${text(X, y, [[">", c.muted]])}${text(X + 18, y, [[words, c.ink, true]])}`;
  const kinds = {
    // > a command the user typed, one character at a time
    type: (y, parts, s, secs) => {
      const n = plain(parts).length;
      const [w, end] = [(n * CW + 12).toFixed(1), `transform:translateX(${(n * CW).toFixed(1)}px)`];
      const start = `transform:translateX(0);animation-timing-function:steps(${n},end)`;
      const cover = track([
        [s, start],
        [s + secs, end],
      ]);
      const cursor = track([
        [s, start],
        [s + secs, `${end};opacity:1`],
        [s + secs + 0.4, `${end};opacity:1`],
        [s + secs + 0.5, `${end};opacity:0`],
      ]);
      // The cover slides off the text one character at a time; the clip stops it from showing past the line's end.
      return `${prompt(y, plain(parts)).replace('class="t"><tspan style="fill:' + c.ink, `class="t" textLength="${(n * CW).toFixed(1)}"><tspan style="fill:${c.ink}`)}<clipPath id="y${y}s${Math.round(s * 10)}"><rect x="${X + 18}" y="${y - 15}" width="${w}" height="21"/></clipPath><g clip-path="url(#y${y}s${Math.round(s * 10)})"><rect x="${X + 18}" y="${y - 15}" width="${w}" height="21" fill="${c.bg}" ${an(cover, "cv")}/><rect x="${X + 19}" y="${y - 13}" width="8" height="17" fill="${c.blue}" ${an(cursor, "cv")}/></g>`;
    },
    you: (y, parts) => prompt(y, plain(parts)), // what the user answered
    say: (y, parts) => `${dot(y, c.ink)}${text(X + 18, y, parts)}`, // what the agent wrote
    tool: (y, parts) => `${dot(y, c.pass)}${text(X + 18, y, parts)}`, // a tool call
    out: (y, parts) => `${elbow(y)}${text(X + 38, y, parts)}`, // what came back
    more: (y, parts) => text(X + 18, y, parts), // a second line of say
    more2: (y, parts) => text(X + 38, y, parts), // a second line of out
    line: (y, parts) => text(X, y, parts),
  };
  const call = (name, args) => [
    [name, c.ink, true],
    [`(${args})`, c.muted],
  ];
  const commit = (hash, words) => [[hash, c.blue], ` ${words}`];
  const cut = (words, n) => (words.length > n ? `${words.slice(0, n).trimEnd()} …` : words);
  // One of /interview's questions: the choices, a marker that moves down them, and a tick on the answer.
  const question = (a, b, head, asks, options, picked, when, moves) => {
    const row = (k) => TOP + STEP * (k + 2);
    return `<g ${an(during(a, b), "sc")}><rect x="${X}" y="${TOP + STEP - 6}" width="500" height="${STEP * 5 + 18}" rx="6" fill="none" stroke="${c.line}"/>
<rect x="${X + 12}" y="${row(0) - 14}" width="${(head.length * CW + 14).toFixed(1)}" height="19" rx="4" fill="${c.soft}"/>${text(X + 19, row(0), [[head, c.blue, true]])}${text(X + 12, row(1), [[asks, c.ink, true]])}
<g${moves ? ` ${an(track(moves))}` : ""}><rect x="${X + 6}" y="${row(2) - 15}" width="488" height="21" rx="4" fill="${c.soft}"/><path d="M${X + 14} ${row(2) - 9}l6 4.5l-6 4.5z" fill="${c.blue}"/></g>
${options.map((o, k) => text(X + 30, row(2 + k), [o])).join("")}
<g ${an(show(when))}><path d="M${(X + 42 + options[picked].length * CW).toFixed(1)} ${row(2 + picked) - 5}l4 4l7 -9" fill="none" stroke="${c.pass}" stroke-width="2.2"/></g></g>`;
  };
  // [seconds, kind, parts, typing seconds]. A row with no time appears with the row above it; ["skip", n] leaves rows empty.
  const terminal = [
    [
      0,
      5.5,
      [
        [0.2, "type", ["/interview I want to make an app similar to skitter / pleco …"], 1.1],
        ["skip", 7],
        [4.5, "say", ["I wrote the full spec to docs/specs/01-handwriting-srs.md"]],
        [null, "more", ["and added 22 terms to docs/GLOSSARY.md."]],
      ],
    ],
    [
      5.5,
      9.5,
      [
        [5.6, "type", ["/bootstrap-project"], 0.5],
        [6.4, "say", ["Scaffolding with Vite into a temp dir, then moving files in …"]],
        [7.1, "say", ["Green. Now proving the harness can fail: temporarily making"]],
        [null, "more", ["the home page ignore the database."]],
        [7.9, "say", ["Live-data test goes red as expected."]],
        [8.5, "say", ["The project is set up and passes every check from a fresh"]],
        [null, "more", ["clone."]],
      ],
    ],
    [
      9.5,
      12.5,
      [
        [9.6, "type", ["/build docs/specs/01-handwriting-srs.md milestone 1"], 0.7],
        [
          10.4,
          "more",
          commit(
            "472c8d2",
            cut("feat: writing screen with stroke-by-stroke quiz, grading and next due card", 50),
          ),
        ],
        [
          11.0,
          "more",
          commit("3890339", cut("feat: hints, reveal, result screen with tone colours and replay", 50)),
        ],
        [
          11.6,
          "more",
          commit("15b7a09", cut("feat: home with per-deck counts and study, HSK picker, prompt modes", 50)),
        ],
        [
          12.15,
          "more",
          commit("d91debd", cut("feat: new-word intro: watch, trace, then write from memory (AC11)", 50)),
        ],
      ],
    ],
    [
      12.5,
      18,
      [
        [12.6, "type", ["/build docs/specs/01-handwriting-srs.md milestone 5"], 0.6],
        [13.4, "tool", call("Bash", "npx vitest run scripts/lib/cedict.test.ts …")],
        [13.8, "out", [["Test Files  2 failed (2)", c.stop, true]]],
        [14.4, "tool", call("Bash", "npx vitest run src/domain/paste.test.ts …")],
        [14.7, "out", [["Tests  24 passed (24)", c.pass, true]]],
        [15.2, "tool", call("reviewer", "Review milestone 5 custom decks")],
        [15.6, "out", [["Verdict: fix first.", c.ink, true], " There are no blockers."]],
        [16.0, "more2", [["1. should-fix: Save uses the last lookup's drafts, not", c.ask, true]]],
        [null, "more2", [["the text now in the box", c.ask, true]]],
        [17.0, "out", commit("9cf5ac9", "fix: review findings for custom decks (milestone 5)")],
      ],
    ],
    [
      18,
      21.8,
      [
        [18.1, "type", ["/polish"], 0.3],
        [18.6, "say", ["I captured the main screens at 375px and 1280px, in light"]],
        [null, "more", ["and dark …"]],
        [19.2, "say", ["All 375 unit tests and 133 e2e tests pass"]],
        [19.6, "say", ["Phone overflow: long deck names … no longer push the page"]],
        [null, "more", ["sideways."]],
        [20.5, "say", ["Contrast: the first-tone red was just under the readable"]],
        [null, "more", ["minimum. I darkened it …"]],
      ],
    ],
    [
      21.8,
      25.3,
      [
        [21.9, "type", ["/deploy"], 0.3],
        [22.3, "you", ["Approve the push …"]],
        [22.7, "tool", call("Bash", "git push origin main")],
        [23.0, "out", [['git-guard: "git push origin main" pushes to the remote.', c.ask, true]]],
        [23.6, "say", ["The app is live and works offline:"]],
        [null, "more", [["hanzi-writer.example.dev", c.blue, true]]],
        [24.2, "say", ["All four live tests pass on the real site, including writing"]],
        [null, "more", ["a new word with the network off."]],
      ],
    ],
    [
      25.3,
      LOOP,
      [
        [25.4, "type", ["/retro"], 0.3],
        [26.0, "say", ["I found one real bug on main plus four environment fixes."]],
        [26.6, "more", [["3. Medium (template): actions on stale results.", c.ask, true]]],
        [null, "more", ["Save worked even after the pasted text had changed since"]],
        [null, "more", ["the last Look up."]],
        [
          27.5,
          "line",
          [
            ["Callista pull request #10", c.ink, true],
            ["  merged", c.pass, true],
          ],
        ],
        [28.0, "line", [["+ Results go stale. An action that depends on a derived result", c.pass]]],
        [null, "line", [["+ (a lookup, validation or preview) refuses or derives again", c.pass]]],
        [null, "line", [["+ when its input changed since; test editing after the result", c.pass]]],
        [null, "line", [["+ appears.", c.pass]]],
      ],
    ],
  ];
  const captions = [
    [0, 5.5, "/interview asks until every decision is made."],
    [5.5, 9.5, "/bootstrap-project sets up a running app with tests."],
    [9.5, 15.1, "/build goes test first, one milestone at a time."],
    [15.1, 18, "A second agent reviews what it didn't write."],
    [18, 21.8, "/polish checks every screen, on phone and desktop."],
    [21.8, 25.3, "/deploy asks before it pushes, then tests the live site."],
    [25.3, LOOP, "/retro turns the mistake into a rule for the next app."],
  ];

  // --- the rail: each command lights up when its turn comes, and /retro loops back to the start ---
  const turns = [
    ["/interview", 0],
    ["/bootstrap-project", 5.5],
    ["/build", 9.5],
    ["/polish", 18],
    ["/deploy", 21.8],
    ["/retro", 25.3],
  ];
  let x = X;
  const rail = turns.map(([name, s], i) => {
    if (i === 5) x += 36;
    const here = x;
    const [from, to] = [here + 16, here + 16 + name.length * 8.5];
    x = to + 24;
    const until = turns[i + 1]?.[1] ?? LOOP;
    const lit = (what, off, on, cls = "") =>
      s > 0 ? an(turn(s, `${what}:${off}`, `${what}:${on}`), cls) : `class="${cls}"`;
    return {
      from,
      to,
      svg: `<path d="M${here} 49L${here + 8} 31" stroke="${c.blue}" stroke-width="5" ${lit("stroke", c.idle, c.blue)}/><text x="${from}" y="46" ${lit("fill", c.muted, c.ink, "m r")}>${name}</text><rect x="${from}" y="53" width="${(to - from).toFixed(1)}" height="3" fill="${c.blue}" ${an(during(s, until), `sc${last(until)}`)}/>`,
    };
  });
  const back = rail[5].to + 14; // where the loop leaves /retro
  const loop = `<path d="M${rail[5].to + 4} 42H${back}V64H22V52" fill="none" stroke="${c.blue}" stroke-width="2" stroke-linejoin="round" pathLength="1" stroke-dasharray="1" ${an(draw(26.6, 2))}/><g ${an(show(28.6))}><path d="M17 53l5 -9l5 9z" fill="${c.blue}"/></g>
<g ${an(
    track([
      [26.6, `opacity:0;transform:translateX(${back - 120}px)`],
      [26.8, `opacity:1;transform:translateX(${back - 120}px)`],
      [28.5, "opacity:1;transform:none"],
    ]),
  )}><rect x="46" y="55" width="66" height="18" rx="9" fill="${c.blue}"/><text x="79" y="68" text-anchor="middle" style="font-size:11px;font-weight:600;fill:${c.bg}">new rule</text></g>`;

  // --- the right side: the spec, then the app ---
  const ui = (px, py, words, size, fill, weight = 400, anchor = "") =>
    `<text x="${px}" y="${py}"${anchor && ` text-anchor="${anchor}"`} style="font-size:${size}px;font-weight:${weight};fill:${fill}">${esc(words)}</text>`;
  const tick = (px, py) =>
    `<circle cx="${px}" cy="${py}" r="6" fill="${c.pass}"/><path d="M${px - 3} ${py}l2.2 2.4l3.8 -4.6" fill="none" stroke="${c.bg}" stroke-width="1.6"/>`;
  const decided = (py, words, s) =>
    `<g ${an(show(s))}>${tick(612, py - 4)}${ui(626, py, words, 11, c.ink)}</g>`;
  const spec = `<g ${an(during(0, 5.5), "sc")}><rect x="592" y="90" width="240" height="274" rx="6" fill="${c.bg}" stroke="${c.line}" stroke-width="1.5"/>
<text x="606" y="113" class="t" style="font-size:10.5px;font-weight:600">docs/specs/01-handwriting-srs.md</text><path d="M592 124H832" stroke="${c.line}"/>
${ui(606, 146, "Decisions", 11.5, c.muted, 600)}${decided(168, "Users: just me", 2.2)}${decided(190, "Script: both, chosen per deck", 3.9)}${decided(212, "Scheduler: FSRS", 4.2)}
${ui(606, 246, "Milestones", 11.5, c.muted, 600)}${[...Array(8)].map((_, k) => `<g ${an(show(4.4 + k * 0.07))}><rect x="${606 + k * 27}" y="256" width="21" height="21" rx="4" fill="${c.soft}"/>${ui(616.5 + k * 27, 271, String(k + 1), 11, c.blue, 600, "middle")}</g>`).join("")}
<g ${an(show(5.0))}><rect x="606" y="300" width="80" height="24" rx="5" fill="none" stroke="${c.pass}" stroke-width="1.5"/>${ui(646, 316.5, "approved", 12, c.pass, 600, "middle")}</g></g>`;

  // The app keeps its own colours in both README themes: it has a light and a dark theme of its own.
  const APP = {
    light: {
      bg: "#ffffff",
      ink: "#1b1b1b",
      mut: "#666666",
      card: "#f1f1f1",
      line: "#c4c4c4",
      blue: "#2f5bd8",
      red: "#c1271c",
      grid: "#f0a3a3",
      on: "#ffffff",
    },
    dark: {
      bg: "#15171c",
      ink: "#f2f2f2",
      mut: "#a3a3a3",
      card: "#262930",
      line: "#4b505a",
      blue: "#7d9cff",
      red: "#ff8a7d",
      grid: "#7a3f3f",
      on: "#15171c",
    },
  };
  const [PX, PY, PW, PH] = [572, 88, 168, 276];
  const button = (p, bx, by, w, words, solid = false) =>
    `<rect x="${bx}" y="${by}" width="${w}" height="20" rx="4" fill="${solid ? p.blue : "none"}" stroke="${solid ? p.blue : p.line}"/>${ui(bx + w / 2, by + 13.5, words, 9.5, solid ? p.on : p.ink, solid ? 600 : 400, "middle")}`;
  const deck = (p, dy, names, count, s) =>
    `<g${s ? ` ${an(show(s))}` : ""}><rect x="12" y="${dy}" width="${Math.max(...names.map((n) => n.length)) * 5.3 + 16}" height="${8 + names.length * 13}" rx="5" fill="none" stroke="${p.line}"/>${names.map((n, k) => ui(20, dy + 14.5 + k * 13, n, 10, p.ink, 600)).join("")}${ui(12, dy + 21 + names.length * 13, count, 9, p.mut)}</g>`;
  const home = (p, { decks, study = true, title = 0, live = 0 }) =>
    `<rect width="${PW}" height="${PH}" fill="${p.bg}"/>${live ? `<g ${an(show(live))}><rect x="10" y="9" width="148" height="17" rx="8.5" fill="${p.card}"/><circle cx="21" cy="17.5" r="3.5" fill="${c.pass}"/>${ui(90, 21, "hanzi-writer.example.dev", 8.5, p.mut, 400, "middle")}</g>` : ""}
<g${title ? ` ${an(show(title))}` : ""}>${ui(12, 52, "Hanzi Writer", 15, p.ink, 700)}</g>${study ? `${ui(12, 77, "5 due · 0 new", 10, p.ink)}${button(p, 116, 63, 40, "Study", true)}` : ""}
${decks.map(([names, count, s], k) => deck(p, (study ? 96 : 68) + decks.slice(0, k).reduce((h, d) => h + 33 + d[0].length * 13, 0), names, count, s)).join("")}`;
  const HSK = [["HSK 1 sample"], "5 words"];
  const LONG = [["Restaurant chapter:", "food, drink and ordering"], "8 words"];
  const WIDE = [["Restaurant chapter: food, drink and ordering"], "8 words"]; // before /polish: one line, off the screen
  // The writing screen: 老 (lǎo, of 老师, teacher) written stroke by stroke. The strokes are drawn here, not copied.
  const strokes = [
    "M31 30H67",
    "M48 15V50",
    "M11 52H90",
    "M73 21Q60 56 13 89",
    "M77 62Q63 70 47 73",
    "M43 60V85Q43 93 52 93H74Q81 93 81 81",
  ];
  const writing = (p) =>
    `<rect width="${PW}" height="${PH}" fill="${p.bg}"/><rect x="10" y="30" width="148" height="60" rx="8" fill="${p.card}"/>${ui(18, 45, "HSK 1 sample", 8.5, p.mut)}${ui(150, 45, "1 / 5", 8.5, p.mut, 400, "end")}${ui(84, 66, "teacher", 14, p.ink, 700, "middle")}${ui(84, 81, "lǎoshī", 10.5, p.ink, 400, "middle")}
<rect x="64" y="97" width="17" height="17" rx="3" fill="none" stroke="${p.blue}" stroke-width="1.5"/><rect x="87" y="97" width="17" height="17" rx="3" fill="none" stroke="${p.line}"/>
<g transform="translate(24 121) scale(1.2)"><path d="M0 0H100V100H0Z" fill="none" stroke="${p.grid}"/><path d="M50 0V100M0 50H100M0 0L100 100M100 0L0 100" stroke="${p.grid}" stroke-width=".7" stroke-dasharray="3 3"/>
<g fill="none" stroke="${p.ink}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round">${strokes.map((d, k) => `<path d="${d}" pathLength="1" stroke-dasharray="1" ${an(draw(10.2 + k * 0.33, 0.28))}/>`).join("")}</g></g>
${button(p, 10, 248, 70, "Hint")}${button(p, 88, 248, 70, "Reveal")}`;
  // The New deck screen, and the bug the reviewer found: a word is deleted after Look up, and Save must refuse.
  const found = (py, hanzi, rest, s) =>
    `<g ${an(show(s))}><rect x="12" y="${py}" width="144" height="20" rx="4" fill="none" stroke="${p_line}"/>${ui(19, py + 14.5, hanzi, 12, p_ink)}${ui(50, py + 14, rest, 9.5, p_mut)}</g>`;
  const [p_line, p_ink, p_mut] = [APP.light.line, APP.light.ink, APP.light.mut];
  const newDeck = (p) =>
    `<rect width="${PW}" height="${PH}" fill="${p.bg}"/>${ui(12, 52, "New deck", 15, p.ink, 700)}${ui(12, 70, "Words, one per line", 9.5, p.ink)}<rect x="12" y="76" width="144" height="42" rx="4" fill="none" stroke="${p.line}"/>
<g ${an(show(13.0))}>${ui(19, 92, "老师", 12, p.ink)}<g ${an(
      track([
        [16.0, "opacity:1"],
        [16.2, "opacity:0"],
      ]),
    )}>${ui(19, 109, "喝茶", 12, p.ink)}</g></g>${button(p, 12, 124, 52, "Look up")}
${found(152, "老师", "lǎo shī · teacher", 14.5)}${found(176, "喝茶", "hē chá · to drink tea", 14.7)}<g ${an(show(16.0))}><rect x="10" y="174" width="148" height="24" rx="5" fill="none" stroke="${c.ask}" stroke-width="2" stroke-dasharray="4 3"/></g>
<g ${an(show(17.0))}>${ui(12, 214, "Press Look up to check these", 9.5, p.red)}${ui(12, 227, "words before saving", 9.5, p.red)}</g>${button(p, 100, 244, 56, "Save deck", true)}`;
  const screen = (a, b, svgText) => `<g ${an(during(a, b), `sc${last(b)}`)}>${svgText}</g>`;
  const mine = [["Food and drink"], "2 words"];
  const phone = `<g ${an(during(5.6, LOOP), "sc end")}><clipPath id="ph"><rect width="${PW}" height="${PH}" rx="17"/></clipPath>
<g transform="translate(${PX} ${PY})"><g clip-path="url(#ph)"><rect width="${PW}" height="${PH}" fill="${APP.light.bg}"/>
${screen(5.8, 9.5, home(APP.light, { decks: [[...HSK, 7.3]], study: false, title: 6.4 }))}
${screen(9.5, 12.5, writing(APP.light))}
${screen(12.5, 17.6, newDeck(APP.light))}
${screen(17.6, 18.6, home(APP.light, { decks: [HSK, mine] }))}
${screen(18.6, 19.6, home(APP.light, { decks: [WIDE, HSK] }))}
${screen(19.6, 20.5, home(APP.light, { decks: [LONG, HSK] }))}
${screen(20.5, 21.8, home(APP.dark, { decks: [LONG, HSK] }))}
${screen(21.8, LOOP, home(APP.light, { decks: [HSK, mine], live: 23.6 }))}</g>
<g ${an(during(18.6, 19.6, 0.15), "sc")}><rect x="12" y="96" width="250" height="21" rx="5" fill="${APP.light.bg}" stroke="${c.stop}" stroke-width="1.5" stroke-dasharray="4 3"/>${ui(20, 110.5, "Restaurant chapter: food, drink and ordering", 10, APP.light.ink, 600)}</g>
<rect width="${PW}" height="${PH}" rx="17" fill="none" stroke="${c.muted}" stroke-width="2"/></g></g>`;

  // Beside the phone: what has been checked so far, and which milestone is being built.
  const [SX, SW] = [752, 106];
  const checks = (a, b, list) =>
    `<g ${an(during(a, b), `sc${last(b)}`)}>${list.map(([words, s], k) => `<g ${an(show(s))}><rect x="${SX}" y="${340 - (list.length - 1 - k) * 28}" width="${SW}" height="22" rx="11" fill="${c.bg}" stroke="${c.line}"/>${tick(SX + 12, 351 - (list.length - 1 - k) * 28)}${ui(SX + 23, 355 - (list.length - 1 - k) * 28, words, 10.5, c.ink)}</g>`).join("")}</g>`;
  const starts = [9.5, 10.9, 11.5, 12.1, 12.6, 17.2, 17.5, 17.75, 18]; // when each milestone starts, and the scene's end
  const counter = `<g ${an(during(9.5, 18), "sc")}>${ui(SX + SW / 2, 112, "milestone", 11, c.muted, 400, "middle")}${ui(SX + SW / 2, 172, "of 8", 11, c.muted, 400, "middle")}
${starts
  .slice(0, 8)
  .map(
    (s, k) =>
      `<g ${an(during(s, starts[k + 1], 0.04), "sc")}>${ui(SX + SW / 2, 152, String(k + 1), 36, c.ink, 700, "middle")}</g><circle cx="${SX + SW / 2 - 42 + k * 12}" cy="188" r="4" fill="${c.blue}" ${an(turn(starts[k + 1] - 0.3, `fill:${c.idle}`, `fill:${c.blue}`))}/>`,
  )
  .join("")}</g>`;
  const side = `${checks(5.5, 9.5, [
    ["unit tests", 7.2],
    ["browser tests", 7.9],
    ["sample data", 8.2],
    ["CI", 8.5],
  ])}${counter}${checks(9.5, 18, [
    ["test first", 13.8],
    ["second agent", 15.6],
  ])}
${checks(18, 21.8, [
  ["375 px", 18.8],
  ["1280 px", 19.0],
  ["light", 19.3],
  ["dark", 20.6],
])}${checks(21.8, 25.3, [
    ["you approved", 23.2],
    ["live tests 4/4", 24.2],
    ["works offline", 24.5],
  ])}${checks(25.3, LOOP, [
    ["rule added", 27.0],
    ["PR #10 merged", 27.6],
  ])}`;

  const rows = (list) => {
    let [s, j] = [0, 0];
    return list
      .map(([when, kind, parts, secs]) => {
        if (when === "skip") return ((j += kind), "");
        s = when ?? s;
        const y = TOP + j++ * STEP;
        return kind === "type"
          ? kinds.type(y, parts, s, secs)
          : `<g ${an(show(s))}>${kinds[kind](y, parts)}</g>`;
      })
      .join("\n");
  };
  const body = `<rect width="880" height="440" rx="14" fill="${c.banner}"/>
<rect x="14.5" y="14.5" width="851" height="364" rx="8" fill="${c.bg}" stroke="${c.line}"/>
${rail.map((g) => g.svg).join("")}${loop}
<path d="M15 76H865M556.5 76V378" stroke="${c.line}"/>
${terminal.map(([a, b, list]) => `<g ${an(during(a, b), `sc${last(b)}`)}>${rows(list)}</g>`).join("\n")}
${question(1.5, 2.9, "Users", "Who is this app for, at least for v1?", ["Just me (Recommended)", "Me + a few friends", "Public product"], 0, 2.2)}
${question(
  2.9,
  5.5,
  "Script",
  "Which script do you want to write?",
  ["Simplified only (Recommended)", "Traditional only", "Both, chosen per deck"],
  2,
  3.9,
  [
    [3.3, "transform:translateY(0)"],
    [3.4, `transform:translateY(${STEP}px)`],
    [3.65, `transform:translateY(${STEP}px)`],
    [3.75, `transform:translateY(${STEP * 2}px)`],
  ],
)}
${spec}${phone}${side}
${captions.map(([a, b, words]) => `<g ${an(during(a, b), `sc${last(b)}`)}>${t(440, 416, words, "cap", 'text-anchor="middle"')}</g>`).join("\n")}`;

  // Without motion (the reader asked for none, or the picture is printed) the last scene shows, complete.
  const css = `.t{font:400 13px ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;white-space:pre}.r{font-size:14px}.cap{font-size:21px;font-weight:600}.sc,.cv{opacity:0}.end{opacity:1}@media (prefers-reduced-motion:no-preference){.an{animation:${LOOP}s linear infinite both}.cv{opacity:1}${[...frames].map(([rule, name]) => `@keyframes ${name}{${rule}}`).join("")}${at === null ? "" : `.an{animation-play-state:paused;animation-delay:-${at}s}`}}`;
  return svg(
    880,
    440,
    880,
    "A 30 second replay of Callista building Hanzi Writer, with a terminal on the left and the app on the right. Interview asks questions and writes a spec. Bootstrap sets up the app with tests. Build writes a failing test, makes it pass and commits, one milestone at a time, and a second agent finds that Save uses an old lookup, which is fixed. Polish fixes a long name that overflows on a phone and checks the dark theme. Deploy asks before the push, and the app goes live. Retro turns the mistake into a rule in the template for the next app.",
    c,
    body,
    css,
  );
}

const [flag, seconds, file, theme = "light"] = process.argv.slice(2);
if (flag === "--frame") {
  fs.writeFileSync(file, demo(THEMES[theme], Number(seconds)));
  process.exit(0);
}
fs.mkdirSync(OUT, { recursive: true });
for (const [theme, c] of Object.entries(THEMES))
  for (const [name, draw] of Object.entries({ logo, banner, steps, build, guard, learn, demo }))
    fs.writeFileSync(path.join(OUT, `${name}-${theme}.svg`), draw(c));
console.log(`readme-art: wrote ${path.relative(process.cwd(), OUT)}/`);
