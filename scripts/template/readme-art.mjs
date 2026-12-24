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
    [1, "One app", ["Save stored words", "that were no longer", "on screen"], c.line, c.bg],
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
// Every terminal line is copied from the Claude Code sessions that built Hanzi Writer (milestone 5, its review and the
// retro after it), cut down to fit; the git-guard rows are the hook's own answers to those three commands. If a skill's
// output changes, copy the new lines in: don't write lines the tools never printed.
// One 30 s timeline loops. Scenes and captions fade in and out; inside a scene each line appears at its time.
// To look at one moment: node scripts/template/readme-art.mjs --frame <seconds> <out.svg> [dark]
const LOOP = 30;
function demo(c, at = null) {
  const pc = (s) => `${+((s / LOOP) * 100).toFixed(2)}%`;
  const frames = new Map(); // keyframes by name, so equal times share one rule
  const key = (name, body) => (frames.set(name, body), name);
  const id = (s) => Math.round(s * 100);
  const appear = (s) => key(`a${id(s)}`, `0%,${pc(s)}{opacity:0}${pc(s + 0.15)},100%{opacity:1}`);
  const during = (a, b) =>
    key(
      `w${id(a)}_${id(b)}`,
      `${a > 0 ? `0%,${pc(a)}{opacity:0}${pc(a + 0.25)}` : "0%"},${pc(b - 0.25)}{opacity:1}${b < LOOP ? `${pc(b)},` : ""}100%{opacity:0}`,
    );
  const anim = (name, cls = "") => `class="an${cls && ` ${cls}`}" style="animation-name:${name}"`;

  const [X, TOP, STEP, CW] = [40, 104, 23, 8.13]; // left edge, first baseline, line height, width of one character
  const span = (p) =>
    typeof p === "string"
      ? esc(p)
      : `<tspan style="${p[1] ? `fill:${p[1]};` : ""}${p[2] ? "font-weight:600" : ""}">${esc(p[0])}</tspan>`;
  const text = (x, y, parts, extra = "") =>
    `<text x="${x}" y="${y}" class="t"${extra}>${parts.map(span).join("")}</text>`;
  const dot = (y, col = c.muted) => `<circle cx="${X + 4}" cy="${y - 4.5}" r="3.5" fill="${col}"/>`;
  const elbow = (y) =>
    `<path d="M${X + 21} ${y - 12}v8h8" fill="none" stroke="${c.muted}" stroke-width="1.3"/>`;
  const kinds = {
    // > a command the user typed, one character at a time
    type: (y, parts, s, secs) => {
      const n = parts.join("").length;
      const [w, end] = [(n * CW).toFixed(1), `transform:translateX(${(n * CW).toFixed(1)}px)`];
      const start = `0%,${pc(s)}{transform:translateX(0);animation-timing-function:steps(${n},end)}`;
      const cover = key(`t${id(s)}`, `${start}${pc(s + secs)},100%{${end}}`);
      const cursor = key(
        `c${id(s)}`,
        `${start}${pc(s + secs)},${pc(s + secs + 0.5)}{${end};opacity:1}${pc(s + secs + 0.6)},100%{${end};opacity:0}`,
      );
      // The cover slides off the text one character at a time; the clip stops it from showing past the line's end.
      return `${text(X, y, [[">", c.muted]])}${text(X + 18, y, [[parts.join(""), c.ink, true]], ` textLength="${w}"`)}<clipPath id="k${id(s)}"><rect x="${X + 18}" y="${y - 15}" width="${(n * CW + 12).toFixed(1)}" height="21"/></clipPath><g clip-path="url(#k${id(s)})"><rect x="${X + 18}" y="${y - 15}" width="${(n * CW + 12).toFixed(1)}" height="21" fill="${c.bg}" ${anim(cover, "cv")}/><rect x="${X + 19}" y="${y - 13}" width="8" height="17" fill="${c.blue}" ${anim(cursor, "cv")}/></g>`;
    },
    say: (y, parts) => `${dot(y, c.ink)}${text(X + 18, y, parts)}`, // what the agent wrote
    tool: (y, parts) => `${dot(y, c.pass)}${text(X + 18, y, parts)}`, // a tool call
    out: (y, parts) => `${elbow(y)}${text(X + 38, y, parts)}`, // what came back
    more: (y, parts) => text(X + 18, y, parts), // a second line of say
    more2: (y, parts) => text(X + 38, y, parts), // a second line of out
    plain: (y, parts) => text(X, y, parts),
  };
  const call = (name, args) => [
    [name, c.ink, true],
    [`(${args})`, c.muted],
  ];
  // [seconds, kind, parts, typing seconds]. A row with no time appears with the row above it.
  const scenes = [
    [
      0,
      9,
      [
        [0.3, "type", ["/build docs/specs/01-handwriting-srs.md milestone 5"], 1.5],
        [2.3, "say", ["Now the failing tests for the build-time parser and the browser-side lookup."]],
        [
          3.0,
          "tool",
          call("Bash", "npx vitest run scripts/lib/cedict.test.ts src/domain/dictionary.test.ts"),
        ],
        [3.6, "out", [["Test Files  2 failed (2)", c.stop, true]]],
        [4.5, "say", ["Both fail because the modules don't exist yet, which is the expected reason."]],
        [null, "more", ["Implementing them now."]],
        [5.7, "tool", call("Bash", "npx vitest run src/domain/paste.test.ts … scripts/lib/cedict.test.ts")],
        [6.3, "out", [["Tests  24 passed (24)", c.pass, true]]],
        [7.1, "tool", call("Bash", "git commit")],
        [
          7.6,
          "out",
          [["5bba2c0", c.blue], " feat: CC-CEDICT dictionary shards and paste rules (milestone 5)"],
        ],
      ],
    ],
    [
      9,
      15,
      [
        [9.2, "say", ["Docs are committed. Handing the diff to the reviewer subagent."]],
        [9.8, "tool", call("reviewer", "Review milestone 5 custom decks")],
        [
          10.6,
          "out",
          [["Verdict: fix first.", c.ink, true], " There are no blockers. Four should-fixes: the first two"],
        ],
        [null, "more2", ["damage data a learner saves …"]],
        [
          11.5,
          "more2",
          [["1. should-fix: Save uses the last lookup's drafts, not the text now in the box", c.ask, true]],
        ],
        [
          12.7,
          "say",
          ["The review found no blockers and four should-fixes, all confirmed against the code."],
        ],
        [null, "more", ["I'll fix all four and the five nits."]],
        [13.6, "say", ["260 unit and all 12 deck e2e tests pass."]],
        [14.0, "tool", call("Bash", "git commit")],
        [14.2, "out", [["9cf5ac9", c.blue], " fix: review findings for custom decks (milestone 5)"]],
      ],
    ],
    [
      15,
      18.5,
      [
        [15.2, "plain", [["$ ", c.muted], "git commit -m 'feat: x'"]],
        [15.5, "out", [["runs", c.blue, true]]],
        [16.0, "plain", [["$ ", c.muted], "git push origin main"]],
        [
          16.3,
          "out",
          [
            ["asks you first", c.ask, true],
            ['   git-guard: "git push origin main" pushes to the remote.', c.muted],
          ],
        ],
        [16.9, "plain", [["$ ", c.muted], "bash -c 'git push --force'"]],
        [
          17.2,
          "out",
          [
            ["blocked", c.stop, true],
            ['   git-guard: "git push --force" force-pushes, which can destroy history', c.muted],
          ],
        ],
        [
          null,
          "more2",
          [["          on the remote. Ask the user to do it themselves if it's really needed.", c.muted]],
        ],
      ],
    ],
    [
      18.5,
      25,
      [
        [18.7, "type", ["/retro"], 0.5],
        [19.6, "say", ["I found one real bug on main plus four environment fixes."]],
        [
          20.4,
          "more",
          [["3. Medium (template): actions on stale results.", c.ask, true], " Save worked even after the"],
        ],
        [null, "more", ["pasted text had changed since the last Look up."]],
        [21.7, "say", ["Which retro fixes should I apply?"]],
        [22.3, "out", [["#1 HSK answer leak, #2 + #3 frontend rules", c.blue, true]]],
        [23.1, "say", ["frontend.md gets two rules: focus moves after a screen change, and an action"]],
        [null, "more", ["refuses when its input changed after a lookup."]],
        [
          24.0,
          "out",
          [["bc967f4", c.blue], " chore(retro): decision #61 (prompt never shows the answer), data and …"],
        ],
      ],
    ],
    [
      25,
      LOOP,
      [
        [
          25.2,
          "plain",
          [
            ["Callista pull request #10", c.ink, true],
            ["  merged", c.pass, true],
          ],
        ],
        [null, "plain", [["Retro: hanzi-writer milestones 3, 5 and 7", c.muted]]],
        [26.0, "plain", [""]],
        [26.0, "plain", [[".claude/rules/frontend.md", c.ink, true]]],
        [
          26.5,
          "plain",
          [
            ["+ ", c.pass],
            ["Results go stale. An action that depends on a derived result (a lookup, validation", c.pass],
          ],
        ],
        [
          null,
          "plain",
          [
            ["+ ", c.pass],
            ["or preview) refuses or derives again when its input changed since; test editing", c.pass],
          ],
        ],
        [
          null,
          "plain",
          [
            ["+ ", c.pass],
            ["after the result appears.", c.pass],
          ],
        ],
      ],
    ],
  ];
  const captions = [
    [0, 2.4, "Five commands, from an idea to a live URL."],
    [2.4, 9, "/build writes the failing test first."],
    [9, 15, "A second agent reviews what it didn't write."],
    [15, 18.5, "git-guard checks each command before it runs."],
    [18.5, 25, "/retro turns the mistake into a rule."],
    [25, LOOP, "Every new app starts with the rule."],
  ];
  const last = (i, list) => (i === list.length - 1 ? " end" : "");

  // The rail: the five commands and /retro, with a bar under the one that is running.
  let x = X;
  const place = (name, state) => {
    const here = x;
    x += 16 + name.length * 8.5 + 26;
    const [gate, ink] = { done: [c.blue, c.ink], idle: [c.idle, c.muted] }[state];
    return {
      name,
      from: here + 16,
      to: here + 16 + name.length * 8.5,
      svg: `<path d="M${here} 54L${here + 8} 36" stroke="${gate}" stroke-width="5"/>${t(here + 16, 51, name, "m r", `style="fill:${ink}"`)}`,
    };
  };
  const rail = [
    place("/interview", "done"),
    place("/bootstrap-project", "done"),
    place("/build", "done"),
    place("/polish", "idle"),
    place("/deploy", "idle"),
  ];
  x += 34;
  rail.push(place("/retro", "idle"));
  const bar = (name, a, b, cls) => {
    const r = rail.find((g) => g.name === name);
    return `<rect x="${r.from}" y="60" width="${(r.to - r.from).toFixed(1)}" height="3" fill="${c.blue}" ${anim(during(a, b), cls)}/>`;
  };

  const body = `<rect width="880" height="424" rx="14" fill="${c.banner}"/>
<rect x="14.5" y="14.5" width="851" height="330" rx="8" fill="${c.bg}" stroke="${c.line}"/>
${rail.map((g) => g.svg).join("")}${t(rail[4].to + 22, 51, "then", "s mu")}
<path d="M15 72H865" stroke="${c.line}"/>
${bar("/build", 0, 18.5, "sc")}${bar("/retro", 18.5, LOOP, "sc end")}
${scenes
  .map(([a, b, rows], i) => {
    let s = a;
    return `<g ${anim(during(a, b), `sc${last(i, scenes)}`)}>${rows
      .map(([when, kind, parts, secs], j) => {
        s = when ?? s;
        const y = TOP + j * STEP;
        return kind === "type"
          ? kinds.type(y, parts, s, secs)
          : `<g ${anim(appear(s))}>${kinds[kind](y, parts)}</g>`;
      })
      .join("\n")}</g>`;
  })
  .join("\n")}
${captions.map(([a, b, words], i) => `<g ${anim(during(a, b), `sc${last(i, captions)}`)}>${t(440, 392, words, "cap", 'text-anchor="middle"')}</g>`).join("\n")}`;

  // Without motion (the reader asked for none, or the picture is printed) the last scene shows, complete.
  const css = `.t{font:400 13.5px ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;white-space:pre}.r{font-size:14px}.cap{font-size:21px;font-weight:600}.sc,.cv{opacity:0}.end{opacity:1}@media (prefers-reduced-motion:no-preference){.an{animation:${LOOP}s linear infinite both}.cv{opacity:1}${[...frames].map(([name, rule]) => `@keyframes ${name}{${rule}}`).join("")}${at === null ? "" : `.an{animation-play-state:paused;animation-delay:-${at}s}`}}`;
  return svg(
    880,
    424,
    880,
    "A 30 second replay of Callista building Hanzi Writer. The build command writes tests that fail, makes them pass and commits. A second agent reviews the work and finds that Save uses an old lookup, and the fix is committed. git-guard lets a commit run, asks before a push and blocks a force-push. Retro turns the mistake into a rule, a pull request adds it to the template, and every new app starts with it.",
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
