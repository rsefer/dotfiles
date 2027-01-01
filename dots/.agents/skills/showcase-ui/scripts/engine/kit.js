// showcase-ui interaction kit. Loaded after stage.js; reaches the film as `s.kit`.
// Each helper writes its channels in timeline() and registers its own frame hook, so the film's frame() stays
// short. references/interactions.md documents every helper with the reason for its numbers.
(() => {
  "use strict";
  window.showcase.kit = (s) => {
    const { E, init, to, val, cut, has, bind, rect, clamp } = s;
    let seq = 0;
    const uid = (prefix) => `${prefix}${seq++}`;
    const keyOf = (target) => (typeof target === "string" ? target : bind(target));
    const list = (v) => (Array.isArray(v) ? v : [v]);
    const smoothOut = s.bezier(0.22, 1, 0.36, 1);

    // One key never sounds twice the same: pitch and pan walk a short cycle.
    const KEY_PITCH = [0, 0.7, -0.5, 0.4];
    const KEY_PAN = [-0.1, 0.06, -0.04, 0.1];

    // Types `text` into `field`, one character per time of `at`, with a caret that holds steady while typing and
    // blinks at rest. Returns the type cues and the caret position for a focus that follows it.
    const type = ({ field, text, at, from = 0, until = Infinity, caret = true, placeholder = null }) => {
      if (at.length !== text.length) s.problem("error", "typing", `type(): ${text.length} characters and ${at.length} times`);
      const input = field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement;
      const cs = getComputedStyle(field);
      const r = rect(field);
      const x0 = r.x + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth);
      const probe = s.probe;
      probe.style.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      for (const prop of ["letterSpacing", "fontFeatureSettings", "fontVariationSettings", "textTransform", "fontKerning"]) probe.style[prop] = cs[prop];
      const prefix = [...Array(text.length + 1).keys()].map((n) => {
        probe.textContent = text.slice(0, n);
        return probe.getBoundingClientRect().width;
      });
      if (input) {
        field.readOnly = true;
        field.setAttribute("value", "");
        field.value = "";
      } else {
        field.textContent = "";
      }
      const key = uid("ty");
      const height = parseFloat(cs.fontSize) * 1.3;
      // A field of several lines is typed on its first one; text that wraps is not followed.
      const line = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2;
      const cy = field instanceof HTMLTextAreaElement ? r.y + parseFloat(cs.borderTopWidth) + parseFloat(cs.paddingTop) + line / 2 : r.cy;
      let el = null;
      if (caret) {
        el = document.createElement("i");
        el.className = "sc-caret";
        el.style.background = cs.caretColor && cs.caretColor !== "auto" ? cs.caretColor : cs.color;
        el.style.height = `${height}px`;
        el.style.top = `${(cy - height / 2).toFixed(2)}px`;
        s.fx.append(el);
      }
      init(`${key}.x`, 0);
      at.forEach((t, i) => to(`${key}.x`, t, 0.09, prefix[i + 1], E.out));
      init(`${key}.on`, from <= 0 ? 1 : 0);
      if (from > 0) to(`${key}.on`, from, 0.3, 1);
      if (until < Infinity) to(`${key}.on`, until, 0.3, 0);
      const count = (t) => at.filter((x) => t >= x).length;
      s.onFrame((t) => {
        const shown = text.slice(0, count(t));
        if (input) {
          if (field.value !== shown) field.value = shown;
        } else if (field.textContent !== shown) field.textContent = shown;
        if (placeholder) placeholder.style.visibility = shown ? "hidden" : "";
        if (!el) return;
        const steady = t > at[0] - 0.25 && t < at[at.length - 1] + 0.55;
        const blink = steady || Math.sin(t * Math.PI * 1.7) > -0.2 ? 1 : 0;
        el.style.opacity = (val(`${key}.on`, t) * blink).toFixed(2);
        el.style.left = `${(x0 + val(`${key}.x`, t) + 0.5).toFixed(2)}px`;
      });
      return {
        cues: at.map((t, i) => ({ t, cue: "type", emphasis: "subtle", pitch: KEY_PITCH[i % 4], pan: KEY_PAN[i % 4] })),
        count,
        point: (t) => ({ x: x0 + val(`${key}.x`, t), y: cy }),
      };
    };

    // A key pressed on the keyboard is not a button under a pointer: nothing sinks, the surface takes a tint for
    // the length of the press. `el` is the key hint or the control the key triggers.
    const press = (el, at, { tint = "color-mix(in oklab, currentColor 12%, transparent)", hold = 0.22 } = {}) => {
      const key = uid("pr");
      // The tint is laid over what the surface already paints, so a filled control keeps its fill under it.
      const cs = getComputedStyle(el);
      const plain = cs.backgroundImage === "none";
      const prop = plain ? "backgroundImage" : "boxShadow";
      const own = el.style[prop];
      const under = plain || cs.boxShadow === "none" ? "" : `, ${cs.boxShadow}`;
      for (const t of list(at)) {
        to(`${key}.k`, t - 0.08, 0.08, 1, E.out);
        to(`${key}.k`, t + hold, 0.45, 0, E.inOut);
      }
      s.onFrame((t) => {
        const k = val(`${key}.k`, t);
        if (k <= 0.01) {
          el.style[prop] = own;
          return;
        }
        const c = `color-mix(in oklab, ${tint} ${(k * 100).toFixed(1)}%, transparent)`;
        el.style[prop] = plain ? `linear-gradient(${c}, ${c})` : `inset 0 0 0 9999px ${c}${under}`;
      });
      return list(at).map((t) => ({ t, cue: "select", emphasis: "subtle" }));
    };

    // A control pressed by a pointer sinks and comes back. Pass the element, or the key it is already bound to.
    const tap = (target, at, { depth = 0.96 } = {}) => {
      const key = keyOf(target);
      for (const t of list(at)) {
        to(`${key}.s`, t - 0.1, 0.1, depth, E.out);
        to(`${key}.s`, t, 0.45, 1, E.outQ);
      }
      return key;
    };

    // One highlight surface that slides from row to row, under the rows' content. `rows` are elements, or `boxes`
    // are world rects (from reflow().box) with their `host`. `steps` is [{ t, to }], `to` an index in the rows.
    const glide = ({ rows, boxes, host, steps, start = 0, tint, radius, dur = 0.25, ease = smoothOut, from = 0, until = Infinity, mark }) => {
      const places = boxes ?? rows.map((el) => rect(el));
      const home = host ?? rows[0].parentElement;
      const hr = rect(home);
      // The surface lives in the host's content: a host that rests scrolled takes its offset into account.
      const scrolled = { x: home.scrollLeft, y: home.scrollTop };
      if (getComputedStyle(home).position === "static") home.style.position = "relative";
      home.style.isolation = "isolate";
      s.own(home, "position", "isolation");
      const el = document.createElement("div");
      el.className = "sc-glide";
      el.style.cssText = "position:absolute;left:0;top:0;z-index:-1;margin:0;pointer-events:none";
      el.style.background = tint ?? "color-mix(in oklab, currentColor 8%, transparent)";
      el.style.borderRadius = radius ?? (rows ? getComputedStyle(rows[0]).borderRadius : "0");
      // The surface is not a child the host's own rules can count: it sits in a shadow root beside a slot that
      // shows the rows as they are. A host that cannot have one (a list element) takes it as its last child.
      let layer = home.shadowRoot;
      if (!layer) {
        try {
          layer = home.attachShadow({ mode: "open" });
          layer.append(document.createElement("slot"));
        } catch {
          layer = null;
        }
      }
      if (layer) layer.prepend(el);
      else home.append(el);
      const key = uid("gl");
      init(`${key}.i`, start);
      init(`${key}.f`, start);
      for (const step of steps) {
        if (!Number.isFinite(step.to) || step.to < 0 || step.to > places.length - 1) {
          s.problem("error", "glide", `glide() got a step to "${step.to}": "to" is the index of a row, from 0 to ${places.length - 1}`);
          continue;
        }
        to(`${key}.i`, step.t, dur, step.to, ease);
        // The focus leaves a little before the highlight and settles a little after it.
        to(`${key}.f`, step.t - 0.1, 0.7, step.to, E.inOut);
      }
      const at = (i) => {
        const lo = clamp(Math.floor(i), 0, places.length - 1);
        const hi = Math.min(lo + 1, places.length - 1);
        const p = i - lo;
        const mix = (k) => places[lo][k] + (places[hi][k] - places[lo][k]) * p;
        return { x: mix("x"), y: mix("y"), w: mix("w"), h: mix("h") };
      };
      let marked = -1;
      s.onFrame((t) => {
        const on = t >= from && t < until;
        el.style.display = on ? "" : "none";
        const i = val(`${key}.i`, t);
        const b = at(i);
        el.style.transform = `translate(${(b.x - hr.x - home.clientLeft + scrolled.x).toFixed(2)}px, ${(b.y - hr.y - home.clientTop + scrolled.y).toFixed(2)}px)`;
        el.style.width = `${b.w.toFixed(2)}px`;
        el.style.height = `${b.h.toFixed(2)}px`;
        const now = on ? Math.round(i) : -1;
        if (mark && now !== marked) {
          marked = now;
          mark(now);
        }
      });
      return {
        el,
        index: (t) => val(`${key}.i`, t),
        point: (t) => {
          const b = at(val(`${key}.f`, t));
          return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
        },
        cues: steps.map((step) => ({ t: step.t, cue: "select", emphasis: "subtle" })),
      };
    };

    // Scrolls `el`. `moves` is { t, dur, to, ease } or a list of them; `to` defaults to the end of the content.
    // `fade` dissolves the edge where there is more to scroll to. `detents` asks for that many cue times spread
    // over the first move; scrolling is silent unless the film adds them to its cues.
    const scroll = (el, moves, { fade = 0, detents = 0 } = {}) => {
      const max = el.scrollHeight - el.clientHeight;
      const key = uid("sc");
      s.drive(el);
      const ticks = [];
      list(moves).forEach((move, n) => {
        const target = Math.min(move.to ?? max, max);
        const dur = move.dur ?? 1.25;
        const before = val(`${key}.y`, move.t);
        to(`${key}.y`, move.t, dur, target, move.ease ?? E.inOut);
        if (n || !detents || target === before) return;
        const stride = (target - before) / detents;
        let next = before + stride / 2;
        for (let t = move.t; t <= move.t + dur && ticks.length < detents; t += 0.001) {
          if ((val(`${key}.y`, t) - next) * Math.sign(stride) < 0) continue;
          ticks.push(Math.round(t * 1000) / 1000);
          next += stride;
        }
      });
      if (fade) {
        el.classList.add("sc-fade");
        el.style.setProperty("--sc-fade", `${fade}px`);
        s.own(el, "--sc-fade", "--sc-ft", "--sc-fb");
      }
      s.onFrame((t) => {
        const y = val(`${key}.y`, t);
        el.scrollTop = y;
        if (!fade) return;
        el.style.setProperty("--sc-ft", clamp(y / fade).toFixed(3));
        el.style.setProperty("--sc-fb", clamp((max - y) / fade).toFixed(3));
      });
      return { max, y: (t) => val(`${key}.y`, t), ticks };
    };

    // Replaces the content of `el` at given times: `steps` is [{ t, html }]. For a state that changes in one frame.
    const swap = (el, steps) => {
      const original = el.innerHTML;
      let current = original;
      s.onFrame((t) => {
        let markup = original;
        for (const step of steps) if (t >= step.t) markup = step.html;
        if (markup === current) return;
        current = markup;
        el.innerHTML = markup;
        s.settle(el);
      }, { first: true });
    };

    // Sets or removes an attribute at given times: `steps` is [{ t, value }], `value` null removes it.
    const attr = (el, name, steps) => {
      const original = el.getAttribute(name);
      s.onFrame((t) => {
        let value = original;
        for (const step of steps) if (t >= step.t) value = step.value;
        if (value === null || value === undefined) {
          if (el.hasAttribute(name)) el.removeAttribute(name);
        } else if (el.getAttribute(name) !== String(value)) el.setAttribute(name, String(value));
      }, { first: true });
    };

    // Gives `el` a captured state from a given time on: `steps` is [{ t, html }], `html` the captured markup of
    // the same element in that state. Its attributes and its content become those of the capture while the
    // element stays, so what is bound to it keeps working. `children: false` leaves the content alone, for a
    // container whose children are driven one by one. Of the inline style, the properties a step declares are
    // set and those an earlier step declared are removed; opacity, visibility, transforms and filter stay with
    // the engine, and so does anything the engine pinned.
    const ENGINE = new Set(["opacity", "visibility", "transform", "translate", "scale", "filter"]);
    // The declarations of a style attribute as they are written: a shorthand that holds a variable has no
    // longhand to read back.
    const declarations = (text) => {
      const out = {};
      const push = (part) => {
        const at = part.indexOf(":");
        if (at < 0) return;
        const name = part.slice(0, at).trim();
        const prop = name.startsWith("--") ? name : name.toLowerCase();
        const raw = part.slice(at + 1).trim();
        const value = raw.replace(/\s*!important\s*$/i, "");
        if (prop && !ENGINE.has(prop)) out[prop] = [value, value === raw ? "" : "important"];
      };
      let depth = 0;
      let quote = "";
      let start = 0;
      for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (quote) {
          if (c === "\\") i++;
          else if (c === quote) quote = "";
        } else if (c === '"' || c === "'") quote = c;
        else if (c === "(") depth++;
        else if (c === ")") depth--;
        else if (c === ";" && depth <= 0) {
          push(text.slice(start, i));
          start = i + 1;
        }
      }
      push(text.slice(start));
      return out;
    };
    const become = (el, steps, { children = true } = {}) => {
      const read = (node) => ({
        attrs: Object.fromEntries(node.getAttributeNames().filter((n) => n !== "style").map((n) => [n, node.getAttribute(n)])),
        inner: node.innerHTML,
        style: declarations(node.getAttribute("style") ?? ""),
      });
      const looks = [read(el), ...steps.map((step) => read(s.html(step.html)))];
      const managed = new Set(looks.flatMap((look) => Object.keys(look.style)));
      let shown = 0;
      s.onFrame((t) => {
        let k = 0;
        steps.forEach((step, i) => {
          if (t >= step.t) k = i + 1;
        });
        if (k === shown) return;
        shown = k;
        const look = looks[k];
        for (const name of el.getAttributeNames()) if (name !== "style" && !(name in look.attrs)) el.removeAttribute(name);
        for (const [name, value] of Object.entries(look.attrs)) if (el.getAttribute(name) !== value) el.setAttribute(name, value);
        // Everything a look declares is cleared, then the current look is written in its own order, so a
        // shorthand and one of its longhands land as the state wrote them. What the engine wrote stays.
        const free = [...managed].filter((prop) => !s.owns(el, prop));
        for (const prop of free) el.style.removeProperty(prop);
        for (const [prop, next] of Object.entries(look.style)) if (free.includes(prop)) el.style.setProperty(prop, next[0], next[1]);
        if (children && el.innerHTML !== look.inner) el.innerHTML = look.inner;
        s.settle(el);
      }, { first: true });
    };

    // Fade through: what is on screen leaves in a short beat, what replaces it arrives in a slightly longer one.
    // No slide, no blur. Pass elements, or the keys they are already bound to.
    const fadeThrough = (a, b, t, { out = 0.08, arrive = 0.15, ease = E.out } = {}) => {
      const ka = keyOf(a);
      const kb = keyOf(b);
      if (!has(`${kb}.o`)) init(`${kb}.o`, 0);
      to(`${ka}.o`, t, out, 0, ease);
      to(`${kb}.o`, t + out, arrive, 1, ease);
      return [ka, kb];
    };

    // Rebuilds a list from its captured states and moves it between them: a row that stays keeps its element and
    // slides to its next place, a row that arrives comes up out of a blur, a row that leaves blurs out.
    // `steps` is [{ t, rows }], `rows` a captured part list ({ key, html, x, y, w, h }, relative to the subject).
    const reflow = ({ host, steps, stagger = 0.016, prepare }) => {
      if (/^(TABLE|THEAD|TBODY|TFOOT|TR)$/.test(host.tagName)) s.problem("error", "reflow", "reflow() does not move the rows of a table: a row taken out of its table loses its columns. Use swap() on the table body");
      const hr = rect(host);
      const sr = rect(s.subject);
      const ox = hr.x - sr.x + host.clientLeft;
      const oy = hr.y - sr.y + host.clientTop;
      const surfaces = [...host.children].filter((child) => child.classList.contains("sc-glide"));
      host.textContent = "";
      // A host that shrinks once it is empty is sized by its rows and follows them from step to step, between
      // its empty height and its maximum; a host with a height of its own keeps it.
      const cs = getComputedStyle(host);
      const empty = rect(host).h;
      const follows = empty < hr.h - 1;
      const tail = parseFloat(cs.paddingBottom) + parseFloat(cs.borderBottomWidth);
      const frame = cs.boxSizing === "content-box" ? parseFloat(cs.paddingTop) + parseFloat(cs.borderTopWidth) + tail : 0;
      const ceiling = /px$/.test(cs.maxHeight) ? parseFloat(cs.maxHeight) + frame : Infinity;
      const reach = (k) => (steps[k].rows.length ? Math.max(...steps[k].rows.map((row) => row.y + row.h)) - (hr.y - sr.y) + tail : empty);
      const slack = steps[0].rows.length && hr.h < ceiling - 1 ? hr.h - reach(0) : 0;
      const heightAt = (k) => clamp(reach(k) + slack, empty, ceiling);
      Object.assign(host.style, { position: "relative", boxSizing: "border-box", height: `${hr.h}px` });
      if (follows) host.style.maxHeight = "none";
      s.own(host, "position", "box-sizing", "height", "max-height");
      const entries = new Map();
      steps.forEach((step, k) => {
        const seen = new Set();
        for (const row of step.rows) {
          if (seen.has(row.key)) s.problem("error", "reflow", `two rows share the key "${row.key}" in step ${k + 1}: give the part a "key" attribute in the capture plan`);
          seen.add(row.key);
          const el = s.html(row.html);
          prepare?.(el, row, k);
          let entry = entries.get(row.key);
          if (!entry) {
            Object.assign(el.style, { position: "absolute", left: `${row.x - ox}px`, top: "0", width: `${row.w}px`, margin: "0" });
            s.own(el, "position", "left", "top", "width", "margin");
            host.append(el);
            // The captured width is the row's border box: a content-box row is given its content width.
            const rs = getComputedStyle(el);
            if (rs.boxSizing === "content-box") el.style.width = `${row.w - ["paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"].reduce((sum, p) => sum + parseFloat(rs[p]), 0)}px`;
            // The place of a row lives on a key of its own: the row's public key rests at 0, as any element's.
            entry = { el, chan: bind(el, uid("row")), key: bind(el), variants: [], cur: el.innerHTML };
            entries.set(row.key, entry);
          }
          entry.variants[k] = el.innerHTML;
        }
      });
      // A highlight that a list host carries as a child stays its last child.
      for (const surface of surfaces) host.append(surface);
      const rowAt = (k, key) => steps[k].rows.find((row) => row.key === key);
      const end = (name) => val(name, 1e9);
      const hk = uid("rf");
      init(`${hk}.h`, follows ? heightAt(0) : hr.h);
      for (const [key, entry] of entries) {
        const a = rowAt(0, key);
        init(`${entry.chan}.y`, a ? a.y - oy : 0);
        init(`${entry.chan}.o`, a ? 1 : 0);
      }
      for (let k = 1; k < steps.length; k++) {
        const t = steps[k].t;
        if (follows) {
          cut(`${hk}.h`, t);
          to(`${hk}.h`, t, 0.5, heightAt(k), E.outX);
        }
        for (const [key, entry] of entries) {
          const a = rowAt(k - 1, key);
          const b = rowAt(k, key);
          const delay = b ? steps[k].rows.indexOf(b) * stagger : 0;
          const c = entry.chan;
          // A step that starts before the one before it has played out takes over: what had not started is dropped.
          for (const prop of ["y", "o", "b"]) cut(`${c}.${prop}`, t);
          if (b && !a) {
            to(`${c}.y`, t, 0, b.y - oy + 9);
            to(`${c}.b`, t, 0, 5);
            to(`${c}.y`, t + 0.06 + delay, 0.5, b.y - oy, E.outX);
            to(`${c}.b`, t + 0.06 + delay, 0.4, 0, E.out);
            to(`${c}.o`, t + 0.06 + delay, 0.32, 1, E.out);
          } else if (b) {
            to(`${c}.y`, t + delay, 0.5, b.y - oy, E.outX);
            if (end(`${c}.o`) < 1) to(`${c}.o`, t + delay, 0.32, 1, E.out);
            if (end(`${c}.b`) > 0) to(`${c}.b`, t + delay, 0.4, 0, E.out);
          } else if (a || end(`${c}.o`) > 0) {
            to(`${c}.o`, t, 0.16, 0, E.inOut);
            to(`${c}.b`, t, 0.16, 4, E.inOut);
          }
        }
      }
      if (follows) {
        s.onFrame((t) => {
          host.style.height = `${val(`${hk}.h`, t).toFixed(2)}px`;
        });
      }
      let shown = -1;
      s.onFrame((t) => {
        let k = 0;
        steps.forEach((step, i) => {
          if (t >= step.t) k = i;
        });
        if (k === shown) return;
        shown = k;
        for (const entry of entries.values()) {
          const markup = entry.variants[k];
          if (markup === undefined || markup === entry.cur) continue;
          entry.el.innerHTML = markup;
          entry.cur = markup;
        }
      });
      return {
        el: (key) => entries.get(key)?.el,
        // The key a row is bound to, for s.show(), s.hide() and the channels of the film's own.
        key: (key) => entries.get(key)?.key,
        keys: (k) => steps[k].rows.map((row) => row.key),
        // World rect of a row in a given step, for glide() and for placing the camera.
        box: (k, key) => {
          const row = rowAt(k, key);
          if (!row) return null;
          const x = sr.x + row.x;
          const y = sr.y + row.y;
          return { x, y, w: row.w, h: row.h, cx: x + row.w / 2, cy: y + row.h / 2 };
        },
      };
    };

    return { type, press, tap, glide, scroll, swap, attr, become, fadeThrough, reflow, KEY_PITCH, KEY_PAN };
  };
})();
