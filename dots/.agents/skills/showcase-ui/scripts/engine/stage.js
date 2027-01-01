// showcase-ui stage engine. Runs inside the film page built by scripts/build.mjs.
// A film is a pure function of the time `t`: the player, the stills and the 4K render all read the same picture.
// The film file calls `showcase.film({ setup, timeline, frame })`; references/film-api.md documents every name.
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const rad = (deg) => (deg * Math.PI) / 180;

  const E = {
    lin: (p) => p,
    out: (p) => 1 - Math.pow(1 - p, 3),
    outQ: (p) => 1 - Math.pow(1 - p, 4),
    outX: (p) => (p >= 1 ? 1 : 1 - Math.pow(2, -10 * p)),
    inOut: (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
    inOutQ: (p) => (p < 0.5 ? 16 * p * p * p * p * p : 1 - Math.pow(-2 * p + 2, 5) / 2),
    sine: (p) => -(Math.cos(Math.PI * p) - 1) / 2,
  };
  const bezier = (x1, y1, x2, y2) => (p) => {
    if (p <= 0) return 0;
    if (p >= 1) return 1;
    let u = p;
    for (let i = 0; i < 8; i++) {
      const v = 1 - u;
      const x = 3 * v * v * u * x1 + 3 * v * u * u * x2 + u * u * u - p;
      const dx = 3 * v * v * x1 + 6 * v * u * (x2 - x1) + 3 * u * u * (1 - x2);
      if (Math.abs(dx) < 1e-6) break;
      u = clamp(u - x / dx);
    }
    const v = 1 - u;
    return 3 * v * v * u * y1 + 3 * v * u * u * y2 + u * u * u;
  };

  // ---- channels: named values over time ----
  // A channel is a list of tweens in time order. A tween starts from the value the channel has when it begins,
  // so two moves that overlap stay continuous.
  const chans = {};
  const REST = { o: 1, s: 1 };
  const rest = (name) => REST[name.slice(name.lastIndexOf(".") + 1)] ?? 0;
  const problems = [];
  const problem = (level, rule, text) => problems.push({ level, rule, text });
  const val = (name, t, dflt) => {
    const s = chans[name];
    if (!s) return dflt ?? rest(name);
    let k = s[0];
    for (const x of s) {
      if (x.t0 <= t) k = x;
      else break;
    }
    const p = k.dur <= 0 ? (t >= k.t0 ? 1 : 0) : clamp((t - k.t0) / k.dur);
    return k.from + (k.to - k.from) * k.ease(p);
  };
  const init = (name, v) => {
    chans[name] = [{ t0: -1, dur: 0, from: v, to: v, ease: E.lin }];
  };
  const to = (name, t0, dur, target, ease = E.out) => {
    if (!chans[name]) init(name, rest(name));
    const s = chans[name];
    if (t0 < s[s.length - 1].t0) problem("error", "channel-order", `channel "${name}" is written out of time order at ${t0}s`);
    s.push({ t0, dur, from: val(name, t0), to: target, ease });
  };
  // Forgets the moves of a channel that start after `t`: what is written next replaces them.
  const cut = (name, t) => {
    if (chans[name]) chans[name] = chans[name].filter((x) => x.t0 <= t);
  };

  // ---- elements bound to opacity (o), translate (x, y), scale (s) and blur (b) channels ----
  // An element is bound once and may answer to several keys: their channels combine, so two helpers that move
  // the same element never overwrite each other. What the element carried inline is kept and comes back at rest.
  const has = (name) => name in chans;
  // What the engine itself writes inline on an element is its own: a captured state applied to that element
  // (`become`) leaves those properties alone, whatever the state declares.
  const owned = new WeakMap();
  const SIDES = ["top", "right", "bottom", "left"];
  const own = (el, ...props) => {
    let set = owned.get(el);
    if (!set) owned.set(el, (set = new Set()));
    for (const prop of props) set.add(prop);
  };
  const owns = (el, prop) => {
    const set = owned.get(el);
    if (!set) return false;
    for (const p of set) {
      if (p === prop || prop.startsWith(`${p}-`) || p.startsWith(`${prop}-`)) return true;
      if ((p === "inset" && SIDES.includes(prop)) || (prop === "inset" && SIDES.includes(p))) return true;
    }
    return false;
  };
  const bound = [];
  const entryOf = new WeakMap();
  let keySeq = 0;
  const SKIP = new Set(["offset", "easing", "composite", "computedOffset"]);
  const bind = (el, key) => {
    let entry = entryOf.get(el);
    if (!entry) {
      const cs = el.isConnected ? getComputedStyle(el) : null;
      // An animation outranks an inline style, so an element the film drives is taken out of its animation:
      // what the animation left on it is written inline first, and it keeps the look it rested on.
      if (cs && cs.animationName !== "none") {
        const props = new Set();
        for (const anim of el.getAnimations?.() ?? []) for (const kf of anim.effect?.getKeyframes?.() ?? []) for (const k of Object.keys(kf)) if (!SKIP.has(k)) props.add(k);
        const held = [...props].map((p) => [p, cs[p]]);
        for (const [p, v] of held) if (typeof v === "string" && v !== "") el.style[p] = v;
        el.style.setProperty("animation", "none", "important");
        own(el, "animation", ...held.map(([p]) => p.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)));
      }
      // The parts of a translate, read outside its parentheses.
      const parts = (value) => {
        const out = [""];
        let depth = 0;
        for (const c of value) {
          if (c === "(") depth++;
          else if (c === ")") depth--;
          if (c === " " && depth === 0) out.push("");
          else out[out.length - 1] += c;
        }
        return out.filter(Boolean);
      };
      const shift = cs && cs.translate !== "none" ? parts(cs.translate) : null;
      entry = {
        el,
        keys: [],
        auto: null,
        last: "",
        own: { opacity: el.style.opacity, visibility: el.style.visibility, transform: el.style.transform, translate: el.style.translate, filter: el.style.filter },
        // What the element's styles give it, inline or not: the channels compose with it.
        base: {
          // An element that rests invisible is shown by a state, not by a channel: its fades run from full.
          opacity: (cs && Number(cs.opacity)) || 1,
          transform: cs && cs.transform !== "none" ? `${cs.transform} ` : "",
          translate: shift ? [shift[0], shift[1] ?? "0px"] : null,
          filter: cs && cs.filter !== "none" ? `${cs.filter} ` : "",
        },
      };
      entryOf.set(el, entry);
      bound.push(entry);
    }
    if (key === undefined) {
      if (!entry.auto) {
        entry.auto = `el${keySeq++}`;
        entry.keys.push(entry.auto);
      }
      return entry.auto;
    }
    if (!entry.keys.includes(key)) entry.keys.push(key);
    return key;
  };
  const hide = (key, t, d = 0.25, b = 5) => {
    to(`${key}.o`, t, d, 0, E.inOut);
    if (b) to(`${key}.b`, t, d, b, E.inOut);
  };
  const show = (key, t, { d = 0.7, y = 8, x = 0, b = 6, s = 1 } = {}) => {
    for (const [prop, from, home] of [
      ["y", y, 0],
      ["x", x, 0],
      ["b", b, 0],
      ["s", s, 1],
    ]) {
      if (from === home) continue;
      to(`${key}.${prop}`, t - 0.001, 0, from);
      to(`${key}.${prop}`, t, d, home, E.outQ);
    }
    to(`${key}.o`, t, d * 0.7, 1, E.out);
  };

  const FORMATS = { square: [1080, 1080], wide: [1920, 1080], tall: [1080, 1920] };
  const GROUNDS = { white: "#ffffff", black: "#060607" };
  const CUES = ["tap", "type", "select", "toggle", "open", "close", "success", "warning", "error", "notify", "loading"];
  const TIMBRES = ["glass", "wood", "synth"];
  // The lens. Depth on a tilted plane drawn without perspective is a straight ramp across the frame, so the depth of
  // field is a stack of blurs over the picture, each one starting further from the focus than the last. A layer
  // blurs what the layers under it already blurred, so the widths add up as squares: `LENS` lists the total width
  // reached at each step. The steps start small, so no step mixes a sharp picture with a soft one.
  const LENS = [0.5, 1, 1.6, 2.4, 3.4, 4.7, 6.3, 8.3, 10.8, 14, 18, 23];
  const ICON = {
    play: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 1.2v9.6L10.5 6z"/></svg>',
    pause: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 1.5h2.5v9H2.5zM7 1.5h2.5v9H7z"/></svg>',
  };

  const start = async (def) => {
    const snapshot = JSON.parse($("#sc-snapshot").textContent);
    const [W, H] = Array.isArray(def.format) ? def.format : (FORMATS[def.format ?? "square"] ?? FORMATS.square);
    const fps = def.fps ?? 60;
    const groundColor = GROUNDS[def.ground ?? "white"] ?? def.ground;
    const mono = (def.color ?? "mono") === "mono";
    const title = def.title ?? snapshot.title ?? "film";
    const audio = window.ruido;

    const html = document.documentElement;
    const bare = /[?&]bare/.test(location.search);
    const flat = /[?&]flat/.test(location.search);
    html.classList.toggle("bare", bare);
    // The page takes what the source page carried on its root: theme classes, data attributes, language.
    for (const [name, value] of Object.entries(snapshot.root?.attrs ?? {})) {
      if (name === "class") html.classList.add(...value.split(/\s+/).filter(Boolean));
      else html.setAttribute(name, value);
    }

    const stage = $("#sc-stage");
    const world = $("#sc-world");
    const mount = $("#sc-mount");
    const fx = $("#sc-fx");
    const probe = $("#sc-measure");
    stage.style.width = `${W}px`;
    stage.style.height = `${H}px`;
    stage.style.setProperty("--sc-ground", groundColor);
    world.style.width = `${W}px`;
    world.style.height = `${H}px`;
    // The ground is read as the three numbers it paints, whatever notation it was written in.
    const swatch = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    swatch.fillStyle = "#010203";
    swatch.fillStyle = groundColor;
    if (swatch.fillStyle === "#010203" && !/^#010203$/i.test(String(groundColor).trim())) problem("error", "ground", `ground "${groundColor}" is not a colour`);
    swatch.fillRect(0, 0, 1, 1);
    const ground = [...swatch.getImageData(0, 0, 1, 1).data].slice(0, 3).join(" ");
    const dark = ground.split(" ").reduce((a, b) => a + Number(b), 0) < 384;
    stage.classList.toggle("on-dark", dark);
    stage.classList.toggle("frameless", def.frameless === true);

    // ---- mount the captured subject ----
    // The ancestors of the subject come back as boxless wrappers, so the selectors and the inherited values that
    // depended on them still apply and none of their layout does.
    const states = snapshot.states;
    const first = states[def.mount ?? Object.keys(states)[0]];
    if (!first) throw new Error(`showcase: no captured state named "${def.mount}"`);
    let holder = mount;
    for (const a of snapshot.ancestors ?? []) {
      const wrap = document.createElement("div");
      for (const [name, value] of Object.entries(a.attrs)) wrap.setAttribute(name, value);
      wrap.style.setProperty("display", "contents", "important");
      holder.append(wrap);
      holder = wrap;
    }
    const fromHtml = (markup) => {
      const t = document.createElement("template");
      t.innerHTML = markup;
      return t.content.firstElementChild;
    };
    // A captured element that was scrolled says so in its markup; the position is given back once it is laid out.
    // An element the film scrolls itself keeps the film's position.
    const driven = new WeakSet();
    const settle = (root) => {
      for (const el of [root, ...root.querySelectorAll("[data-sc-scroll]")]) {
        const at = el.getAttribute?.("data-sc-scroll");
        if (!at || driven.has(el)) continue;
        const [top, left] = at.split(",").map(Number);
        el.scrollTop = top;
        el.scrollLeft = left;
      }
    };
    const subject = fromHtml(first.html);
    holder.append(subject);
    subject.inert = true;
    const size = { w: first.rect.w, h: first.rect.h };
    // The mount takes the subject's captured width and place and no height of its own: a subject that grows or
    // shrinks between two states keeps its shadow.
    Object.assign(mount.style, {
      width: `${size.w}px`,
      left: `${(W - size.w) / 2}px`,
      top: `${(H - size.h) / 2}px`,
    });
    // A subject that was placed by its page (fixed, centred by a transform, stretched by a flex parent) is pinned
    // to the size it had there.
    const seat = () => {
      const m = mount.getBoundingClientRect();
      const r = subject.getBoundingClientRect();
      const k = m.width / size.w;
      return { place: Math.max(Math.abs(r.left - m.left), Math.abs(r.top - m.top), Math.abs(r.width - m.width)) / k, height: Math.abs(r.height - size.h * k) / k };
    };
    let off = seat();
    if (Math.max(off.place, off.height) > 0.5) {
      const pin = { position: "relative", inset: "auto", margin: "0", translate: "none", transform: "none", "max-width": "none", "box-sizing": "border-box" };
      const cs = getComputedStyle(subject);
      // A subject its page took out of the flow, or laid out as an item of a flex or grid parent, kept the
      // margins of its content inside its box and was a block whatever its own display: both are restated,
      // since the film puts it back in the flow.
      if (cs.position === "absolute" || cs.position === "fixed" || snapshot.item) pin.display = cs.display === "block" ? "flow-root" : cs.display;
      // The limits of a content-box subject are counted without its padding and border: they are restated
      // for the border box the pin sets.
      if (cs.boxSizing === "content-box") {
        const frame = ["paddingTop", "paddingBottom", "borderTopWidth", "borderBottomWidth"].reduce((sum, p) => sum + parseFloat(cs[p]), 0);
        for (const [prop, value] of [["max-height", cs.maxHeight], ["min-height", cs.minHeight]]) if (/px$/.test(value) && parseFloat(value) > 0) subject.style.setProperty(prop, `${parseFloat(value) + frame}px`, "important");
      }
      for (const [k, v] of Object.entries(pin)) subject.style.setProperty(k, v, "important");
      subject.style.setProperty("width", `${size.w}px`, "important");
      own(subject, ...Object.keys(pin), "width", "height", "max-height", "min-height");
      off = seat();
      // A margin of the content that passes through the subject pushes it down in the mount, where it passed
      // through the page as well: the subject is brought back to the top.
      const drop = (subject.getBoundingClientRect().top - mount.getBoundingClientRect().top) / (mount.getBoundingClientRect().width / size.w);
      if (off.place > 0.5 && Math.abs(drop - off.place) < 0.01) {
        subject.style.setProperty("margin-top", `${-drop}px`, "important");
        off = seat();
      }
      // The height is pinned only when the subject does not take it by itself: one that does keeps following
      // its content from state to state.
      if (off.height > 0.5) {
        subject.style.setProperty("max-height", "none", "important");
        subject.style.setProperty("height", `${size.h}px`, "important");
        off = seat();
      }
      if (Math.max(off.place, off.height) > 0.5) problem("warn", "mount", "the subject does not sit at its captured size after mounting: read references/troubleshooting.md");
    }
    settle(subject);
    // The shadow takes the corners of the surface the viewer sees: the subject's own, or those of the only child
    // that fills it when the subject is a bare wrapper.
    let skin = subject;
    const fills = (el, box) => {
      const r = el.getBoundingClientRect();
      return Math.abs(r.width - box.width) < 1 && Math.abs(r.height - box.height) < 1;
    };
    while (parseFloat(getComputedStyle(skin).borderTopLeftRadius) === 0 && skin.children.length === 1 && fills(skin.children[0], skin.getBoundingClientRect())) skin = skin.children[0];
    mount.style.borderRadius = getComputedStyle(skin).borderRadius;

    // Every glyph the film will draw is laid out once before the first frame, so no font arrives mid-render.
    const glyphs = document.createElement("div");
    glyphs.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;left:0;top:0;width:100%";
    glyphs.innerHTML = Object.values(states)
      .flatMap((st) => [st.html, ...Object.values(st.parts ?? {}).flatMap((list) => list.map((p) => p.html)), ...Object.values(st.extras ?? {}).map((x) => x?.html ?? "")])
      .join("");
    // A copy of a checked radio would take the check away from the one it copies.
    for (const el of glyphs.querySelectorAll("[name]")) el.removeAttribute("name");
    for (const el of glyphs.querySelectorAll("[id]")) el.removeAttribute("id");
    if (def.glyphs) glyphs.append(document.createTextNode(def.glyphs));
    holder.append(glyphs);
    void glyphs.offsetHeight;
    try {
      await document.fonts.ready;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      await document.fonts.ready;
    } catch {}
    glyphs.remove();

    // ---- geometry in world units, read with the camera at rest ----
    let fitK = 1;
    const fit = () => {
      if (bare) return;
      const box = $("#sc-fitbox").getBoundingClientRect();
      fitK = Math.max(0.1, Math.min((box.width - 32) / W, (box.height - 32) / H));
      stage.style.width = `${W * fitK}px`;
      stage.style.height = `${H * fitK}px`;
    };
    let resting = false;
    const rect = (el) => {
      if (!resting) throw new Error("showcase: rect() reads the picture at rest; call it in setup or timeline, not in frame");
      const s = stage.getBoundingClientRect();
      const k = s.width / W;
      const r = el.getBoundingClientRect();
      const x = (r.left - s.left) / k;
      const y = (r.top - s.top) / k;
      const w = r.width / k;
      const h = r.height / k;
      return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
    };
    const token = (name, fallback = "") => getComputedStyle(subject).getPropertyValue(name).trim() || fallback;
    const seconds = (name, fallbackMs) => {
      const raw = token(name);
      const v = parseFloat(raw);
      if (!Number.isFinite(v)) return fallbackMs / 1000;
      return /[^m]s\s*$/.test(raw) ? v : v / 1000;
    };
    const curve = (name, fallback) => {
      const m = /cubic-bezier\(([^)]+)\)/.exec(token(name));
      return bezier(...(m ? m[1].split(",").map(Number) : fallback));
    };

    // States are applied before anything that moves: a helper that draws over an element each frame then
    // draws over the state of that frame, in whatever order the film called the two.
    const early = [];
    const hooks = [];
    const s = {
      W,
      H,
      fps,
      $: (sel, r = subject) => (r.matches?.(sel) ? r : $(sel, r)),
      $$: (sel, r = subject) => $$(sel, r),
      subject,
      mount,
      world,
      fx,
      probe,
      states,
      html: fromHtml,
      settle,
      drive: (el) => driven.add(el),
      own,
      owns,
      rect,
      token,
      seconds,
      curve,
      init,
      to,
      val,
      cut,
      has,
      bind,
      show,
      hide,
      E,
      bezier,
      clamp,
      ISO: { pitch: 46, yaw: -21 },
      onFrame: (fn, { first = false } = {}) => (first ? early : hooks).push(fn),
      problem,
      // The zoom at which the whole subject sits in the frame with `margin` of the frame left on each side.
      fitZ: (margin = 0.085) => Math.min((W * (1 - 2 * margin)) / size.w, (H * (1 - 2 * margin)) / size.h),
      ruido: audio,
    };
    if (window.showcase.kit) s.kit = window.showcase.kit(s);

    fit();
    world.style.transform = `scale(${fitK})`;
    resting = true;
    const M = (await def.setup?.(s)) ?? {};
    s.M = M;
    const tl = def.timeline(s);
    resting = false;
    const DUR = tl.duration;
    const shots = tl.shots ?? [];
    const cues = [...(tl.cues ?? [])].sort((a, b) => a.t - b.t);
    const scenes = tl.scenes ?? [];

    // ---- sound: one theme per timbre, each extended with the film's own cues ----
    const themes = {};
    const custom = audio && def.cues ? def.cues(audio) : {};
    if (audio) for (const name of TIMBRES) themes[name] = audio.defineTheme({ name: `film-${name}`, extends: audio[name], cues: custom });
    const cueNames = new Set([...CUES, ...Object.keys(custom)]);

    // ---- the grammar, checked: references/doctrine.md states each rule ----
    const lint = () => {
      if (!(DUR > 0)) problem("error", "duration", "timeline() returns no duration");
      if (![30, 60].includes(fps)) problem("warn", "fps", `fps is ${fps}; the render is tuned for 30 or 60`);
      if (!shots.length) problem("error", "shots", "timeline() returns no shot");
      shots.forEach((q, i) => {
        const n = `shot ${i + 1}`;
        const before = i ? shots[i - 1].t1 : 0;
        if (Math.abs(q.t0 - before) > 1e-6) problem("error", "shots-contiguous", `${n} starts at ${q.t0}s, the one before ends at ${before}s`);
        const len = q.t1 - q.t0;
        if (len < 2 || len > 9) problem("warn", "held-shot", `${n} lasts ${len.toFixed(2)}s; a held shot lasts 2 to 9 s`);
        const zoom = Math.max(q.b.z / q.a.z, q.a.z / q.b.z);
        if (zoom > 1.25) problem("warn", "drift", `${n} zooms by ${zoom.toFixed(2)}x; a drift stays under 1.25x`);
        const travel = Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y) * q.a.z;
        if (travel > W * 0.3) problem("warn", "drift", `${n} travels ${travel.toFixed(0)} px on screen; a drift stays under ${(W * 0.3).toFixed(0)} px`);
        const tilted = (q.pitch ?? 0) !== 0 || (q.yaw ?? 0) !== 0;
        if (tilted && ((q.pitch ?? 0) < 30 || (q.pitch ?? 0) > 60)) problem("warn", "angle", `${n} is pitched ${q.pitch} degrees; the tilted view sits between 30 and 60`);
        if (tilted && (q.k ?? 0.05) > 0 && !q.f && !q.focus) problem("error", "focus", `${n} has a lens and no focus point`);
      });
      if (shots.length && Math.abs(shots[shots.length - 1].t1 - DUR) > 1e-6) problem("error", "shots-contiguous", `the last shot ends at ${shots[shots.length - 1].t1}s, the film at ${DUR}s`);
      const middle = new Set(shots.slice(1, -1).map((q) => `${q.pitch ?? 0}/${q.yaw ?? 0}`));
      if (middle.size > 1) problem("warn", "one-angle", `the shots between the first and the last use ${middle.size} angles (${[...middle].join(", ")}); they share one`);
      const cuts = shots.slice(1).map((q) => q.t0);
      cues.forEach((c, i) => {
        if (!cueNames.has(c.cue)) problem("error", "cue-name", `cue "${c.cue}" at ${c.t}s is not a ruido cue or a cue of this film`);
        if (!(c.t >= 0 && c.t < DUR)) problem("error", "cue-time", `cue "${c.cue}" at ${c.t}s is outside the film`);
        if (i && c.t - cues[i - 1].t < 0.06) problem("warn", "one-moment-one-sound", `cues at ${cues[i - 1].t}s and ${c.t}s are less than 60 ms apart`);
        if (cuts.some((cut) => Math.abs(cut - c.t) < 0.1)) problem("warn", "no-sound-on-a-cut", `cue "${c.cue}" at ${c.t}s sits on a cut`);
      });
    };
    lint();

    // ---- lens ----
    const lensBox = document.createElement("div");
    lensBox.id = "sc-lens";
    const lensLayers = LENS.map(() => {
      const el = document.createElement("i");
      lensBox.append(el);
      return el;
    });
    const hazeEl = document.createElement("i");
    const vignetteEl = document.createElement("i");
    vignetteEl.style.background = `radial-gradient(ellipse 100% 100% at 50% 50%, rgb(${ground} / 0) 42%, rgb(${ground} / 0.9) 80%)`;
    lensBox.append(hazeEl, vignetteEl);
    world.after(lensBox);
    let lensK = 0;

    // ---- one frame ----
    const restZ = s.fitZ();
    const frame = (t) => {
      for (const b of bound) {
        let o = 1;
        let x = 0;
        let y = 0;
        let sc = 1;
        let bl = 0;
        for (const key of b.keys) {
          o *= val(`${key}.o`, t);
          x += val(`${key}.x`, t);
          y += val(`${key}.y`, t);
          sc *= val(`${key}.s`, t);
          bl += val(`${key}.b`, t);
        }
        const sig = `${o.toFixed(3)}|${x.toFixed(2)}|${y.toFixed(2)}|${sc.toFixed(4)}|${bl.toFixed(2)}`;
        if (sig === b.last) continue;
        b.last = sig;
        const st = b.el.style;
        const own = b.own;
        const base = b.base;
        st.opacity = o >= 0.999 ? own.opacity : (o * base.opacity).toFixed(3);
        st.visibility = o <= 0.001 ? "hidden" : own.visibility;
        // The offset is the outermost move and the scale the innermost, so an element its page already placed
        // with a transform sinks around its own centre.
        if (!(x || y)) st.translate = own.translate;
        else st.translate = base.translate ? `calc(${base.translate[0]} + ${x.toFixed(2)}px) calc(${base.translate[1]} + ${y.toFixed(2)}px)` : `${x.toFixed(2)}px ${y.toFixed(2)}px`;
        st.transform = sc !== 1 ? `${base.transform}scale(${sc.toFixed(4)})` : own.transform;
        st.filter = bl > 0.05 ? `${base.filter}blur(${bl.toFixed(2)}px)` : own.filter;
      }
      for (const fn of early) fn(t);
      for (const fn of hooks) fn(t);
      def.frame?.(t, s);

      const sh = flat ? null : (shots.find((q) => t < q.t1) ?? shots[shots.length - 1]);
      const pre = fitK === 1 ? "" : `scale(${fitK}) `;
      let lensOn = false;
      if (!sh) {
        world.style.transform = `${pre}translate(${(W / 2 - (W / 2) * restZ).toFixed(2)}px, ${(H / 2 - (H / 2) * restZ).toFixed(2)}px) scale(${restZ.toFixed(4)})`;
        world.style.opacity = "";
      } else {
        const u = clamp((t - sh.t0) / (sh.t1 - sh.t0));
        const drift = sh.ease ? sh.ease(u) : u;
        const z = sh.a.z * (sh.b.z / sh.a.z) ** drift;
        const cx = sh.a.x + (sh.b.x - sh.a.x) * drift;
        const cy = sh.a.y + (sh.b.y - sh.a.y) * drift;
        // The plane is turned in its own plane, then tipped back, and drawn without perspective: with perspective
        // the browser draws the layer small and enlarges it, and the close shots lose their edge.
        const tip = Math.cos(rad(sh.pitch ?? 0));
        const cg = Math.cos(rad(sh.yaw ?? 0));
        const sg = Math.sin(rad(sh.yaw ?? 0));
        const m = [z * cg, z * sg * tip, -z * sg, z * cg * tip];
        const ex = W / 2 - (m[0] * cx + m[2] * cy);
        const ey = H / 2 - (m[1] * cx + m[3] * cy);
        world.style.transform = `${pre}matrix(${m.map((v) => v.toFixed(5)).join(", ")}, ${ex.toFixed(2)}, ${ey.toFixed(2)})`;

        const k = sh.k ?? ((sh.pitch ?? 0) === 0 && (sh.yaw ?? 0) === 0 ? 0 : 0.05);
        lensOn = k > 0;
        if (lensOn) {
          const ru = sh.rack ? E.inOut(clamp((t - sh.t0 - sh.rack[0]) / sh.rack[1])) : 0;
          const fp = sh.focus?.(t);
          // A shot with no focus point is an error the checks report; it is drawn focused on its centre.
          const f1 = sh.f ?? { x: cx, y: cy };
          const fx0 = fp ? fp.x : f1.x + ((sh.f2?.x ?? f1.x) - f1.x) * ru;
          const fy0 = fp ? fp.y : f1.y + ((sh.f2?.y ?? f1.y) - f1.y) * ru;
          const sx = W / 2 + m[0] * (fx0 - cx) + m[2] * (fy0 - cy);
          const sy = H / 2 + m[1] * (fx0 - cx) + m[3] * (fy0 - cy);
          // The far side is up the frame. `at` is where the focus sits on the gradient line, in pixels.
          const ang = rad(sh.fa ?? 0);
          const ux = Math.sin(ang);
          const uy = -Math.cos(ang);
          const at = (Math.abs(W * ux) + Math.abs(H * uy)) / 2 + (sx - W / 2) * ux + (sy - H / 2) * uy;
          const d0 = sh.d0 ?? 150;
          const kn = k * Math.max(0.05, sh.near ?? 0.85);
          const px = (v) => `${(v * fitK).toFixed(1)}px`;
          if (lensK !== fitK) {
            lensK = fitK;
            lensLayers.forEach((el, i) => {
              const own = Math.sqrt(LENS[i] ** 2 - (i ? LENS[i - 1] ** 2 : 0)) * fitK;
              el.style.backdropFilter = `blur(${own.toFixed(2)}px)`;
              el.style.webkitBackdropFilter = el.style.backdropFilter;
            });
          }
          lensLayers.forEach((el, i) => {
            const from = i ? LENS[i - 1] : 0;
            const mask = `linear-gradient(${sh.fa ?? 0}deg, #000 ${px(at - d0 - LENS[i] / kn)}, transparent ${px(at - d0 - from / kn)}, transparent ${px(at + d0 + from / k)}, #000 ${px(at + d0 + LENS[i] / k)})`;
            if (el.dataset.m !== mask) {
              el.dataset.m = mask;
              el.style.maskImage = mask;
              el.style.webkitMaskImage = mask;
            }
          });
          // What is far from the focus also loses contrast: it sinks into the ground.
          const hz = { far: sh.haze?.far ?? [220, 760, 0.82], near: sh.haze?.near ?? [330, 900, 0.6] };
          hazeEl.style.background = `linear-gradient(${sh.fa ?? 0}deg, rgb(${ground} / ${hz.near[2]}) ${px(at - hz.near[1])}, rgb(${ground} / 0) ${px(at - hz.near[0])}, rgb(${ground} / 0) ${px(at + hz.far[0])}, rgb(${ground} / ${hz.far[2]}) ${px(at + hz.far[1])})`;
        }
        // A cut lands on the ground and the shot comes up out of it.
        const fadeIn = E.out(clamp((t - sh.t0) / (sh.fadeIn ?? 0.45)));
        const fadeOut = sh.fadeOut ? 1 - E.inOut(clamp((t - (sh.t1 - sh.fadeOut)) / sh.fadeOut)) : 1;
        world.style.opacity = (fadeIn * fadeOut).toFixed(3);
      }
      lensBox.style.display = lensOn ? "" : "none";
      // Black and white sits on the stage, which is not zoomed: a filter on the zoomed layer would be drawn small,
      // then enlarged.
      stage.style.filter = mono ? "grayscale(1)" : "";
      stage.dataset.screenLabel = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
    };

    // ---- playback ----
    const store = {
      get(k, d) {
        try {
          const v = localStorage.getItem(`showcase:${title}:${k}`);
          return v === null ? d : JSON.parse(v);
        } catch {
          return d;
        }
      },
      set(k, v) {
        try {
          localStorage.setItem(`showcase:${title}:${k}`, JSON.stringify(v));
        } catch {}
      },
    };
    const fmt = (v) => `${Math.floor(v / 60)}:${(v % 60).toFixed(1).padStart(4, "0")}`;
    let t = 0;
    let playing = false;
    let speed = 1;
    let soundOn = true;
    let timbre = TIMBRES.includes(def.timbre) ? def.timbre : "wood";
    let lastNow = 0;
    const played = [];
    // Sound belongs to playback: a cue plays when the playhead passes it, and everything stops with the playback.
    const sound = (from, until) => {
      if (!audio || !soundOn) return;
      for (const c of cues) {
        if (c.t <= from || c.t > until) continue;
        const options = { theme: themes[timbre], emphasis: c.emphasis ?? "subtle" };
        for (const key of ["pitch", "pan", "volume"]) if (c[key] !== undefined) options[key] = c[key];
        audio.play(c.cue, options);
        played.push({ at: until, t: c.t, cue: c.cue });
      }
    };
    const ui = {};
    const sceneButtons = [];
    const paint = () => {
      frame(t);
      if (bare) return;
      ui.scrub.value = String(t);
      ui.time.textContent = `${fmt(t)} / ${fmt(DUR)}`;
      let current = 0;
      scenes.forEach(([, at], i) => {
        if (t >= at) current = i;
      });
      sceneButtons.forEach((b, i) => b.setAttribute("aria-current", i === current ? "true" : "false"));
    };
    const tick = (now) => {
      if (!playing) return;
      if (lastNow) {
        const from = t;
        t += ((now - lastNow) / 1000) * speed;
        sound(from, t);
      }
      lastNow = now;
      if (t >= DUR) t = 0;
      paint();
      if (Math.floor(now / 500) !== Math.floor((now - 17) / 500)) store.set("t", t);
      requestAnimationFrame(tick);
    };
    const setPlaying = (v) => {
      playing = v;
      ui.play.innerHTML = v ? ICON.pause : ICON.play;
      ui.play.setAttribute("aria-label", v ? "Pause" : "Play");
      lastNow = 0;
      if (!v) audio?.stopAll();
      if (v) requestAnimationFrame(tick);
    };
    const seek = (v) => {
      t = clamp(v, 0, DUR - 0.001);
      paint();
      store.set("t", t);
    };

    if (!bare) {
      const box = $("#sc-controls");
      const make = (tag, props = {}, parent = box) => {
        const el = Object.assign(document.createElement(tag), props);
        parent.append(el);
        return el;
      };
      const toggle = (label, checked, onChange) => {
        const wrap = make("label", { className: "tog" });
        const input = make("input", { type: "checkbox", checked }, wrap);
        wrap.append(` ${label}`);
        input.addEventListener("change", () => onChange(input.checked));
        return input;
      };
      ui.play = make("button", { type: "button", id: "sc-play" });
      ui.scrub = make("input", { type: "range", id: "sc-scrub", min: "0", max: String(DUR), step: "0.01", value: "0" });
      ui.scrub.setAttribute("aria-label", "Position in the film");
      ui.time = make("span", { id: "sc-time" });
      const sceneBox = make("span", { id: "sc-scenes" });
      scenes.forEach(([name, at]) => {
        const b = make("button", { type: "button", textContent: name }, sceneBox);
        b.addEventListener("click", () => seek(at));
        sceneButtons.push(b);
      });
      toggle("0.5x", false, (on) => {
        speed = on ? 0.5 : 1;
      });
      soundOn = store.get("sound", true);
      toggle("Sound", soundOn, (on) => {
        soundOn = on;
        store.set("sound", on);
        if (!on) audio?.stopAll();
      });
      const select = make("select", { id: "sc-timbre" });
      select.setAttribute("aria-label", "Timbre of the sounds");
      for (const name of TIMBRES) make("option", { value: name, textContent: `Timbre: ${name}` }, select);
      select.value = timbre;
      select.addEventListener("change", () => {
        timbre = select.value;
      });
      if (problems.length) {
        const note = make("span", { id: "sc-problems", textContent: `${problems.length} to fix`, title: problems.map((p) => `${p.level} ${p.rule}: ${p.text}`).join("\n") });
        note.dataset.level = problems.some((p) => p.level === "error") ? "error" : "warn";
      }
      ui.scrub.addEventListener("input", () => {
        setPlaying(false);
        seek(parseFloat(ui.scrub.value));
      });
      ui.play.addEventListener("click", () => setPlaying(!playing));
      // A browser plays no sound before the first gesture on the page.
      addEventListener("pointerdown", () => audio?.unlock(), { once: true });
      addEventListener("resize", () => {
        fit();
        paint();
      });
      new ResizeObserver(() => {
        fit();
        paint();
      }).observe($("#sc-fitbox"));
      addEventListener("keydown", (e) => {
        if (e.target instanceof HTMLSelectElement) return;
        if (e.key === " ") {
          e.preventDefault();
          setPlaying(!playing);
        } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          setPlaying(false);
          seek(t + (e.key === "ArrowRight" ? 1 : -1) * (e.shiftKey ? 1 / fps : 0.5));
        } else if (e.key === "0") {
          seek(0);
        }
      });
      t = clamp(store.get("t", 0), 0, DUR - 0.001);
    }
    for (const p of problems) console.warn(`showcase ${p.level} ${p.rule}: ${p.text}`);
    paint();
    if (!bare) setPlaying(true);
    window.__film = {
      ready: true,
      title,
      W,
      H,
      fps,
      duration: DUR,
      seek,
      frame,
      cues,
      cuts: shots.slice(1).map((q) => q.t0),
      shots: shots.map((q) => ({ t0: q.t0, t1: q.t1, pitch: q.pitch ?? 0, yaw: q.yaw ?? 0, a: q.a, b: q.b })),
      scenes,
      themes,
      timbre,
      problems,
      played,
      val,
      chans,
      M,
    };
  };

  window.showcase = {
    kit: null,
    film(def) {
      start(def).catch((err) => {
        console.error(err);
        window.__film = { ready: true, failed: String(err?.stack ?? err), problems: [{ level: "error", rule: "film", text: String(err?.message ?? err) }] };
      });
    },
  };
})();
