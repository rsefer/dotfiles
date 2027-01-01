// Captures a real component from a running page: its markup in each state the film needs, the stylesheets, and
// the fonts and images in use. The film is built from this capture; nothing is redrawn.
// usage: node capture.mjs --plan <capture.json> [--out <film dir>]
// references/capture.md documents the plan. Writes snapshot.json and one ref-<state>.png per state.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { fail, launch, parseArgs } from "./lib.mjs";

const args = parseArgs();
if (!args.plan) fail("usage: node capture.mjs --plan <capture.json> [--out <film dir>]");
const planPath = path.resolve(args.plan);
const plan = JSON.parse(fs.readFileSync(planPath, "utf8"));
const outDir = path.resolve(args.out ?? path.dirname(planPath));
if (!plan.url || !plan.subject) fail("the plan needs `url` and `subject`");
const url = /^[a-z]+:\/\//i.test(plan.url) ? plan.url : pathToFileURL(path.resolve(path.dirname(planPath), plan.url)).href;
const viewport = plan.viewport ?? { width: 1080, height: 1080 };
const states = plan.states?.length ? plan.states : [{ name: "rest" }];
const names = states.map((st) => st.name);
if (new Set(names).size !== names.length || names.some((n) => !n)) fail("every state needs its own `name`");

const browser = await launch();
const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, colorScheme: plan.scheme === "dark" ? "dark" : "light", reducedMotion: "no-preference" });
const page = await ctx.newPage();
const requested = new Set();
page.on("request", (req) => requested.add(req.url()));
await page.goto(url, { waitUntil: "domcontentloaded" });
try {
  await page.waitForSelector(plan.ready ?? plan.subject, { timeout: plan.timeout ?? 60000 });
} catch {
  await browser.close();
  fail(`"${plan.ready ?? plan.subject}" did not appear at ${url}`);
}
await page.waitForTimeout(plan.wait ?? 600);
await page.evaluate(() => document.fonts.ready);

const step = async (action) => {
  const [verb] = Object.keys(action);
  const value = action[verb];
  if (verb === "click") await page.click(value);
  else if (verb === "hover") await page.hover(value);
  else if (verb === "focus") await page.focus(value);
  else if (verb === "leave") await page.mouse.move(0, 0);
  else if (verb === "fill") await page.fill(value, action.value ?? "");
  else if (verb === "type") await page.keyboard.type(value, { delay: action.delay ?? 40 });
  else if (verb === "press") await page.keyboard.press(value);
  else if (verb === "wait") await page.waitForTimeout(value);
  else if (verb === "scroll") await page.evaluate(([sel, top]) => (document.querySelector(sel).scrollTop = top), [value, action.top ?? 0]);
  else if (verb === "eval") await page.evaluate(value);
  else fail(`unknown step "${verb}". Steps: click, hover, leave, focus, fill, type, press, wait, scroll, eval.`);
};

// What a pointer, a focus or a script leaves on an element and no attribute records. Each one is written into
// the captured markup as `data-sc-<state>`, and the captured styles are rewritten to read it.
const STATES = ["hover", "focus-visible", "focus-within", "focus", "active", "indeterminate"];

// Runs in the page: one state of the subject, with what the markup alone does not say written back into it
// (form values, pointer and focus states, scroll positions, canvas pixels) and images inlined.
const grab = async ({ subject, parts, extras, read, STATES }) => {
  const el = document.querySelector(subject);
  if (!el) return null;
  window.__scImages ??= new Map();
  window.__scMissing ??= new Map();
  const dataUrl = async (src) => {
    if (!window.__scImages.has(src)) {
      let data = null;
      try {
        const res = await fetch(src);
        if (!res.ok) throw new Error(String(res.status));
        const blob = await res.blob();
        data = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.readAsDataURL(blob);
        });
      } catch {}
      if (!data) {
        // Left to the script, which reads what a page cannot: a local file, another origin.
        data = `sc-asset-${window.__scMissing.size}-`;
        window.__scMissing.set(data, src);
      }
      window.__scImages.set(src, data);
    }
    return window.__scImages.get(src);
  };
  const notes = { shadow: 0, frames: 0, video: 0, top: 0, canvas: 0 };
  const inTopLayer = (node) => {
    try {
      return node.matches(":popover-open, :modal");
    } catch {
      return false;
    }
  };
  const markup = async (node) => {
    const clone = node.cloneNode(true);
    const live = [node, ...node.querySelectorAll("*")];
    const copy = [clone, ...clone.querySelectorAll("*")];
    for (let i = 0; i < live.length; i++) {
      const a = live[i];
      const b = copy[i];
      for (const name of STATES) if (a.matches(`:${name}`)) b.setAttribute(`data-sc-${name}`, "");
      // Every element that scrolls says where it is, 0 included, so a later state can bring it back.
      if (a.scrollTop || a.scrollLeft || ((a.scrollHeight > a.clientHeight + 1 || a.scrollWidth > a.clientWidth + 1) && /auto|scroll|hidden/.test(getComputedStyle(a).overflow))) b.setAttribute("data-sc-scroll", `${a.scrollTop},${a.scrollLeft}`);
      if (a.shadowRoot) notes.shadow++;
      if (inTopLayer(a)) notes.top++;
      if (a instanceof HTMLIFrameElement) notes.frames++;
      if (a instanceof HTMLVideoElement) notes.video++;
      const inline = b.getAttribute("style");
      if (inline?.includes("url(")) {
        let text = inline;
        for (const m of inline.matchAll(/url\((["']?)([^"')]+)\1\)/g)) {
          if (/^(data:|#)/.test(m[2])) continue;
          text = text.split(m[0]).join(`url("${await dataUrl(new URL(m[2], document.baseURI).href)}")`);
        }
        b.setAttribute("style", text);
      }
      if (a instanceof HTMLInputElement) {
        if (a.type === "checkbox" || a.type === "radio") b.toggleAttribute("checked", a.checked);
        else b.setAttribute("value", a.value);
      } else if (a instanceof HTMLTextAreaElement) b.textContent = a.value;
      else if (a instanceof HTMLOptionElement) b.toggleAttribute("selected", a.selected);
      else if (a instanceof HTMLImageElement && a.currentSrc && !a.currentSrc.startsWith("data:")) {
        b.setAttribute("src", await dataUrl(a.currentSrc));
        b.removeAttribute("srcset");
        b.removeAttribute("loading");
        // The sources of a picture would win over the image that was just inlined.
        if (b.parentElement?.tagName === "PICTURE") for (const source of b.parentElement.querySelectorAll("source")) source.remove();
      } else if (a instanceof HTMLCanvasElement && b !== clone) {
        // A canvas keeps its pixels in memory: they are carried as an image of the same box.
        try {
          const img = document.createElement("img");
          for (const at of b.attributes) if (at.name !== "width" && at.name !== "height") img.setAttribute(at.name, at.value);
          img.src = a.toDataURL();
          const blank = document.createElement("canvas");
          blank.width = a.width;
          blank.height = a.height;
          if (img.src === blank.toDataURL()) notes.canvas++;
          img.style.width = `${a.offsetWidth}px`;
          img.style.height = `${a.offsetHeight}px`;
          b.replaceWith(img);
        } catch {
          notes.canvas++;
        }
      }
    }
    return clone.outerHTML;
  };
  const box = el.getBoundingClientRect();
  const place = (node) => {
    const r = node.getBoundingClientRect();
    return { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height };
  };
  const out = { html: await markup(el), rect: { x: box.left, y: box.top, w: box.width, h: box.height }, parts: {}, extras: {}, styles: {} };
  for (const [name, spec] of Object.entries(parts ?? {})) {
    const selector = typeof spec === "string" ? spec : spec.selector;
    const keyAttr = typeof spec === "string" ? null : spec.key;
    out.parts[name] = [];
    for (const node of el.querySelectorAll(selector)) {
      const key = (keyAttr && node.getAttribute(keyAttr)) || node.textContent.trim().replace(/\s+/g, " ").slice(0, 80);
      out.parts[name].push({ key, html: await markup(node), ...place(node) });
    }
  }
  for (const [name, selector] of Object.entries(extras ?? {})) {
    const node = document.querySelector(selector);
    out.extras[name] = node ? { html: await markup(node), ...place(node) } : null;
  }
  for (const [name, spec] of Object.entries(read ?? {})) {
    const node = document.querySelector(spec.selector);
    out.styles[name] = node ? Object.fromEntries(spec.props.map((prop) => [prop, getComputedStyle(node).getPropertyValue(prop)])) : null;
  }
  out.notes = notes;
  return out;
};

let captured = {};
const notes = { shadow: 0, frames: 0, video: 0, top: 0, canvas: 0 };
const noRef = [];
fs.mkdirSync(outDir, { recursive: true });
for (const state of states) {
  for (const [i, action] of (state.do ?? []).entries()) {
    try {
      await step(action);
    } catch (err) {
      await browser.close();
      fail(`state "${state.name}", step ${i + 1} ${JSON.stringify(action)}: ${String(err?.message ?? err).split("\n")[0]}`);
    }
  }
  await page.waitForTimeout(state.wait ?? plan.settle ?? 400);
  const got = await page.evaluate(grab, { subject: plan.subject, parts: plan.parts, extras: plan.extras, read: { ...plan.read, ...state.read }, STATES });
  if (!got) {
    await browser.close();
    fail(`state "${state.name}": "${plan.subject}" is not in the page any more`);
  }
  for (const k of Object.keys(notes)) notes[k] = Math.max(notes[k], got.notes[k]);
  delete got.notes;
  captured[state.name] = got;
  const { x, y, w, h } = got.rect;
  const pad = 24;
  const clip = { x: Math.max(0, x - pad), y: Math.max(0, y - pad), width: Math.min(viewport.width, w + pad * 2), height: Math.min(viewport.height, h + pad * 2) };
  const shot = await page.screenshot({ path: path.join(outDir, `ref-${state.name}.png`), clip }).catch(() => null);
  if (!shot) noRef.push(state.name);
}

// The page as a whole, read last so that styles loaded by the interactions are in: every stylesheet in cascade
// order, what the root and the ancestors of the subject carry, and the title.
const meta = await page.evaluate(
  ({ subject, STATES }) => {
    // A stylesheet is taken as its source text where it has one: the browser's own serialisation of a rule
    // drops a shorthand that holds a variable next to one of its longhands. Rules that only exist in memory
    // (inserted by a script, or a constructed sheet) are serialised. The conditions a sheet was loaded under
    // (its media, the layer and the support test of its import) come back as blocks around it.
    const sheets = [];
    const serial = (rules) => {
      let text = "";
      for (const rule of rules) if (!(rule instanceof CSSImportRule)) text += `${rule.cssText}\n`;
      return text;
    };
    // Rules a script added to a sheet that also has text are not in that text: they are found by reading the
    // text as a sheet of its own and comparing.
    const added = (text, rules) => {
      const none = { before: "", after: "" };
      const live = [...rules].filter((rule) => !(rule instanceof CSSImportRule));
      try {
        const parsed = new CSSStyleSheet();
        parsed.replaceSync(text);
        if (parsed.cssRules.length >= live.length) return none;
        const known = new Set([...parsed.cssRules].map((rule) => rule.cssText));
        // A rule inserted above the text loses to the text, as it does on the page.
        const first = live.findIndex((rule) => known.has(rule.cssText));
        const extra = (list) => list.filter((rule) => !known.has(rule.cssText)).map((rule) => `${rule.cssText}\n`).join("");
        return first < 0 ? { before: "", after: extra(live) } : { before: extra(live.slice(0, first)), after: extra(live.slice(first)) };
      } catch {
        return none;
      }
    };
    const walk = (sheet, open, close) => {
      if (sheet.disabled) return;
      const media = sheet.media?.mediaText;
      if (media && media !== "all") {
        open += `@media ${media}{`;
        close = `}${close}`;
      }
      let rules = null;
      try {
        rules = sheet.cssRules;
      } catch {}
      const list = [...(rules ?? [])];
      // The order of the layers is the order they are first named in: a list written above the imports is
      // kept above them.
      const first = list.findIndex((rule) => rule instanceof CSSImportRule);
      if (first > 0) {
        const order = list.slice(0, first).filter((rule) => rule instanceof CSSLayerStatementRule).map((rule) => rule.cssText).join("\n");
        if (order) sheets.push({ open, close, base: document.baseURI, text: order, plain: true });
      }
      for (const rule of list) {
        if (!(rule instanceof CSSImportRule) || !rule.styleSheet) continue;
        let o = open;
        let c = close;
        if (typeof rule.layerName === "string") {
          o += `@layer ${rule.layerName}{`;
          c = `}${c}`;
        }
        if (rule.supportsText) {
          o += `@supports (${rule.supportsText}){`;
          c = `}${c}`;
        }
        walk(rule.styleSheet, o, c);
      }
      const base = sheet.href ?? document.baseURI;
      const own = !sheet.href && sheet.ownerNode?.textContent.trim() ? sheet.ownerNode.textContent : null;
      if (own !== null) sheets.push({ open, close, base, text: own, extra: rules ? added(own, rules) : null });
      else if (sheet.href) sheets.push({ open, close, base, href: sheet.href, fallback: rules ? serial(rules) : null });
      else if (rules) sheets.push({ open, close, base, text: serial(rules), plain: true });
    };
    for (const sheet of [...document.styleSheets, ...(document.adoptedStyleSheets ?? [])]) walk(sheet, "", "");
    const keep = (node) => {
      const attrs = {};
      for (const a of node.attributes) if (!a.name.startsWith("on")) attrs[a.name] = a.value;
      for (const name of STATES) if (node.matches(`:${name}`)) attrs[`data-sc-${name}`] = "";
      return { attrs };
    };
    const ancestors = [];
    for (let node = document.querySelector(subject).parentElement; node && node !== document.documentElement; node = node.parentElement) ancestors.unshift(keep(node));
    // An item of a flex or grid parent is a block that keeps the margins of its content, whatever its display.
    const item = /flex|grid/.test(getComputedStyle(document.querySelector(subject)?.parentElement ?? document.body).display);
    // The scheme the page uses: the one its root names, else the one its meta names, else light.
    const named = getComputedStyle(document.documentElement).colorScheme;
    const naming = named === "normal" ? (document.querySelector('meta[name="color-scheme"]')?.content ?? "") : named;
    return { sheets, root: keep(document.documentElement), ancestors, title: document.title, missing: [...(window.__scMissing ?? [])], naming, item };
  },
  { subject: plan.subject, STATES },
);

// Reads what a page cannot always read itself: a local file, a file of another origin.
const TYPES = { ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".otf": "font/otf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".svg": "image/svg+xml", ".webp": "image/webp", ".avif": "image/avif", ".css": "text/css" };
const load = async (target, accept) => {
  try {
    if (target.startsWith("file:")) {
      const file = new URL(target);
      return { body: fs.readFileSync(file), type: TYPES[path.extname(file.pathname).toLowerCase()] ?? "application/octet-stream" };
    }
    const res = await ctx.request.get(target, accept ? { headers: { accept } } : {});
    if (res.ok()) return { body: await res.body(), type: res.headers()["content-type"] ?? "application/octet-stream" };
  } catch {}
  return null;
};
const asData = (got) => `data:${got.type};base64,${got.body.toString("base64")}`;
const absolute = (text, base) =>
  text.replace(/url\((["']?)([^"')]+)\1\)/g, (match, quote, target) => {
    if (/^(data:|#|%23|blob:)/.test(target)) return match;
    try {
      return `url("${new URL(target, base).href}")`;
    } catch {
      return match;
    }
  });

// Drops the comments and the `@import` statements of a stylesheet, reading strings, `url()` and blocks as what
// they are: an address may hold a `;`, a comment may hold the word `@import`.
const tidy = (text) => {
  const n = text.length;
  const endOfString = (i) => {
    const quote = text[i];
    for (let j = i + 1; j < n; j++) {
      if (text[j] === "\\") j++;
      else if (text[j] === quote || text[j] === "\n") return j + 1;
    }
    return n;
  };
  const endOfComment = (i) => {
    const end = text.indexOf("*/", i + 2);
    return end < 0 ? n : end + 2;
  };
  const endOfUrl = (i) => {
    let j = i + 4;
    while (j < n && /\s/.test(text[j])) j++;
    if (text[j] === '"' || text[j] === "'") return endOfString(j);
    const end = text.indexOf(")", j);
    return end < 0 ? n : end;
  };
  let out = "";
  let from = 0;
  let depth = 0;
  let i = 0;
  const keep = (to) => {
    out += text.slice(from, to);
  };
  while (i < n) {
    const c = text[i];
    if (c === '"' || c === "'") i = endOfString(i);
    else if (c === "/" && text[i + 1] === "*") {
      // An empty comment stays in its place: a comment may be all that separates two values.
      keep(i);
      out += "/**/";
      i = endOfComment(i);
      from = i;
    } else if ((c === "u" || c === "U") && /^url\($/i.test(text.slice(i, i + 4))) i = endOfUrl(i);
    else if (c === "@" && depth === 0 && /^@import(?![\w-])/i.test(text.slice(i, i + 8))) {
      keep(i);
      let j = i + 7;
      let paren = 0;
      while (j < n) {
        const d = text[j];
        if (d === '"' || d === "'") j = endOfString(j);
        else if (d === "/" && text[j + 1] === "*") j = endOfComment(j);
        else {
          if (d === "(") paren++;
          else if (d === ")") paren--;
          j++;
          if (d === ";" && paren <= 0) break;
        }
      }
      i = j;
      from = i;
    } else {
      if (c === "{") depth++;
      else if (c === "}") depth = Math.max(0, depth - 1);
      i++;
    }
  }
  keep(n);
  return out;
};

let css = "";
const unread = [];
for (const sheet of meta.sheets) {
  let text = sheet.text ?? null;
  let source = text !== null && !sheet.plain;
  if (text === null) {
    // A dev server may answer the address of a stylesheet with a script unless css is what is asked for, and
    // an answer that is not css is not taken for one.
    const got = await load(sheet.href, "text/css,*/*;q=0.1");
    if (got && (sheet.href.startsWith("file:") || /css/i.test(got.type))) {
      text = got.body.toString("utf8");
      source = true;
    } else text = sheet.fallback;
  }
  if (text === null) {
    unread.push(sheet.href);
    continue;
  }
  // The imports of a sheet are already in, each before the sheet that imports it.
  if (source) text = tidy(text.replace(/^\uFEFF/, ""));
  css += `${sheet.open}${absolute((sheet.extra?.before ?? "") + text + (sheet.extra?.after ?? ""), sheet.base)}\n${sheet.close}\n`;
}

// A state that only a pointer or a focus gives is read from the attribute the capture wrote. Only selectors are
// rewritten: the same word in a declaration or in a media feature is left alone.
const ahead = /[{;}]/g;
css = css.replace(new RegExp(`(?<!\\\\)(?<!\\((?:any-)?hover)(?<!::[\\w-]+(?:\\([^)]*\\))?):(${STATES.join("|")})(?![\\w-])`, "g"), (match, name, offset, whole) => {
  ahead.lastIndex = offset + match.length;
  if (ahead.exec(whole)?.[0] !== "{") return match;
  const back = Math.max(whole.lastIndexOf("{", offset), whole.lastIndexOf("}", offset), whole.lastIndexOf(";", offset));
  return /^(?:\s|\/\*\*\/)*@/.test(whole.slice(back + 1, offset)) ? match : `[data-sc-${name}]`;
});
// The film is in the colour scheme of its capture, whatever the machine that plays or renders it prefers.
const scheme = plan.scheme === "dark" ? "dark" : "light";
css = css.replace(/\(\s*prefers-color-scheme\s*:\s*(dark|light)\s*\)/g, (match, wanted) => (wanted === scheme ? "(min-width: 0px)" : "(max-width: 0px)"));
css = css.replace(/color-scheme\s*:\s*(?:light\s+dark|dark\s+light)(?=\s*[;}!])/g, `color-scheme: ${scheme}`);

// Fonts and images named by the styles are inlined. By default only the ones the page asked for while it was
// captured: a font family split in dozens of subsets would otherwise ship whole.
const all = plan.assets === "all";
const targets = new Set();
for (const m of css.matchAll(/url\("([^"]+)"\)/g)) if (/^https?:|^file:/.test(m[1]) && (all || requested.has(m[1]))) targets.add(m[1]);
let inlined = 0;
for (const target of targets) {
  const got = await load(target);
  if (!got) continue;
  css = css.split(`url("${target}")`).join(`url("${asData(got)}")`);
  inlined++;
}
// The images the page could not read itself.
const lost = [];
if (meta.missing.length) {
  let json = JSON.stringify(captured);
  for (const [token, src] of meta.missing) {
    const got = await load(src);
    if (!got) lost.push(src);
    json = json.split(token).join(got ? asData(got) : src);
  }
  captured = JSON.parse(json);
}
await browser.close();

// A page that names both schemes follows the viewer, here the plan; one that names none is light.
const says = { light: /\blight\b/.test(meta.naming), dark: /\bdark\b/.test(meta.naming) };
const used = says.dark && says.light ? scheme : says.dark ? "dark" : "light";
const snapshot = { title: plan.title ?? meta.title, url, subject: plan.subject, viewport, scheme, used, item: meta.item, root: meta.root, ancestors: meta.ancestors, css, states: captured };
const out = path.join(outDir, "snapshot.json");
fs.writeFileSync(out, JSON.stringify(snapshot));
console.log(`${out}  ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
console.log(`styles ${(css.length / 1024).toFixed(0)} KB from ${meta.sheets.length - unread.length} stylesheets, assets inlined ${inlined} of ${targets.size}`);
for (const [name, st] of Object.entries(captured)) {
  const parts = Object.entries(st.parts).map(([k, list]) => `${k} ${list.length}`);
  const extras = Object.entries(st.extras).map(([k, v]) => `${k} ${v ? "yes" : "absent"}`);
  console.log(`state ${name}: ${Math.round(st.rect.w)} x ${Math.round(st.rect.h)}${parts.length ? `, ${parts.join(", ")}` : ""}${extras.length ? `, ${extras.join(", ")}` : ""}`);
}
// What the capture could not carry is said, never left for the film to show.
const gaps = [];
for (const href of unread) gaps.push(`stylesheet not read: ${href}`);
for (const src of lost) gaps.push(`image not read, left as an address the film page may not reach: ${src}`);
if (notes.canvas) gaps.push(`${notes.canvas} canvas blank or not readable: a WebGL canvas keeps no pixels unless it is created with preserveDrawingBuffer`);
if (notes.shadow) gaps.push(`${notes.shadow} element${notes.shadow > 1 ? "s" : ""} of the subject render in a shadow root: that content is not captured`);
if (notes.frames) gaps.push(`${notes.frames} iframe${notes.frames > 1 ? "s" : ""} in the subject: their content is not captured`);
if (notes.video) gaps.push(`${notes.video} video${notes.video > 1 ? "s" : ""} in the subject: no frame is captured`);
if (notes.top) gaps.push(`${notes.top} element${notes.top > 1 ? "s" : ""} of the subject sit in the top layer (a popover, a modal dialog): captured as plain elements, without a backdrop, and a popover stays hidden`);
for (const name of noRef) gaps.push(`ref-${name}.png not written: the subject is outside the ${viewport.width} x ${viewport.height} viewport`);
for (const gap of gaps) console.log(`warn  ${gap}`);
