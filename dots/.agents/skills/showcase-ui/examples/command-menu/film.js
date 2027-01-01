// Film of the example command menu. One story: type a search, walk the highlight to a command, run it, see it
// finish. Five held shots joined by cuts, one tilted angle, the focus on what the viewer has to look at.
// The README of the skill gives the commands that capture, build and render it. references/film-api.md documents
// every name used here; film.css stops the one animation this film draws itself.

// The marks of the story, in seconds. Every shot, move and sound below is placed from them.
const T = {
  type: [1.9, 2.3, 2.7],
  results: 4.4,
  walk: [5.3, 6.2],
  keys: 8.0,
  enter: 9.3,
  status: 10.6,
  done: 12.5,
  wide: 14.8,
  end: 18.6,
};
const QUERY = "exp";
const TARGET = "export-csv";

showcase.film({
  title: "Command menu",
  format: "square",
  ground: "white",
  color: "mono",
  timbre: "wood",

  setup(s) {
    const { $, rect } = s;
    return {
      menu: rect(s.subject),
      field: rect($("input")),
      foot: rect($(".foot")),
      enter: rect($('[data-key="enter"]')),
    };
  },

  timeline(s) {
    const { $, kit, states, M, init, to, E } = s;
    // Motion values come from the component's own tokens, so the film moves the way the product does.
    const fast = s.seconds("--duration-fast", 150);
    const slow = s.seconds("--duration-slow", 450);
    const easeOut = s.curve("--ease-out", [0.22, 1, 0.36, 1]);

    const typing = kit.type({ field: $("input"), text: QUERY, at: T.type });

    // The list in each of its captured states: it filters as the search is typed, then one row runs and finishes.
    const rows = (name) => states[name].parts.rows;
    const list = kit.reflow({
      host: $(".list"),
      steps: [
        { t: 0, rows: rows("rest") },
        { t: T.type[0], rows: rows("e") },
        { t: T.type[1], rows: rows("ex") },
        { t: T.type[2], rows: rows("exp") },
        { t: T.enter, rows: rows("running") },
        { t: T.done, rows: rows("done") },
      ],
      // The highlight is the film's own surface, so the rows carry none.
      prepare: (el) => el.removeAttribute("aria-selected"),
    });
    M.list = list;
    const found = 3;
    const walk = ["export-pdf", "export-png", TARGET].map((key) => list.box(found, key));
    const selected = states.down.styles.selected;
    const highlight = kit.glide({
      host: $(".list"),
      boxes: walk,
      steps: T.walk.map((t, i) => ({ t, to: i + 1 })),
      tint: selected["background-color"],
      radius: selected["border-radius"],
      from: T.results,
    });

    // Enter is a key, not a button: its hint takes the tint of a highlighted row and nothing sinks.
    const pressed = kit.press($('[data-key="enter"]'), T.enter, { tint: selected["background-color"] });

    // The command runs: its ring fills, then the state it rests on arrives on the component's own clock.
    init("ring", 0);
    to("ring", T.enter, T.done - T.enter - 0.3, 0.84, E.sine);
    to("ring", T.done - 0.3, 0.3, 1, easeOut);
    init("disc", 0);
    to("disc", T.done, fast, 1, easeOut);
    init("check", 0);
    to("check", T.done, slow, 1, easeOut);

    const { menu, field, foot, enter } = M;
    const row = list.box(found, TARGET);
    const status = { x: row.x + row.w - 22, y: row.cy };
    const z = s.fitZ();
    const shots = [
      // 1. Out of the ground, close on the field: the caret, then the search typed letter by letter.
      {
        t0: 0,
        t1: T.results,
        pitch: 36,
        yaw: -8,
        a: { x: menu.x + 96, y: field.cy + 22, z: 4.3 },
        b: { x: menu.x + 108, y: field.cy + 26, z: 4.8 },
        f: { x: menu.x + 70, y: field.cy + 8 },
        fadeIn: 1.5,
      },
      // 2. What the search returned. The highlight walks down; the camera drifts and the focus goes with it.
      {
        t0: T.results,
        t1: T.keys,
        ...s.ISO,
        a: { x: menu.x + 104, y: walk[0].cy + 14, z: 3.7 },
        b: { x: menu.x + 114, y: walk[2].cy + 4, z: 4.0 },
        focus: (t) => ({ x: menu.x + 100, y: highlight.point(t).y }),
        d0: 110,
      },
      // 3. The key that runs the command.
      {
        t0: T.keys,
        t1: T.status,
        ...s.ISO,
        a: { x: enter.cx + 22, y: foot.cy - 44, z: 4.5 },
        b: { x: enter.cx + 14, y: foot.cy - 40, z: 4.9 },
        f: { x: enter.cx, y: enter.cy },
        d0: 120,
      },
      // 4. The command while it runs, then done.
      {
        t0: T.status,
        t1: T.wide,
        ...s.ISO,
        a: { x: status.x - 52, y: status.y + 20, z: 4.2 },
        b: { x: status.x - 42, y: status.y + 16, z: 4.6 },
        f: { x: status.x - 8, y: status.y },
        d0: 120,
      },
      // 5. The only wide shot: the whole menu, flat, pulling back to rest, then into the ground.
      {
        t0: T.wide,
        t1: T.end,
        a: { x: s.W / 2, y: s.H / 2, z: z * 1.17 },
        b: { x: s.W / 2, y: s.H / 2, z },
        ease: (u) => E.out(s.clamp(u / 0.82)),
        fadeIn: 0.7,
        fadeOut: 0.9,
      },
    ];

    // One cue for each thing the viewer sees the user do, the same cue for the same kind of action, and nothing
    // on a cut, a camera move or a fade. The command that finishes is the one sound the interface makes by itself.
    const cues = [...typing.cues, ...highlight.cues, ...pressed, { t: T.done, cue: "success", emphasis: "subtle", volume: 0.6 }];

    return {
      duration: T.end,
      shots,
      cues,
      scenes: [
        ["Search", 0],
        ["Results", T.results],
        ["Run", T.keys],
        ["Done", T.status],
        ["Wide", T.wide],
      ],
    };
  },

  frame(t, s) {
    const status = s.M.list.el(TARGET).querySelector(".status");
    if (!status) return;
    const disc = s.val("disc", t);
    const ring = status.querySelector(".arc");
    ring.style.strokeDashoffset = (1 - s.val("ring", t)).toFixed(4);
    ring.style.opacity = (1 - disc).toFixed(3);
    status.querySelector(".track").style.opacity = (1 - disc).toFixed(3);
    status.querySelector(".disc").style.opacity = disc.toFixed(3);
    status.querySelector(".check").style.strokeDashoffset = (1 - s.val("check", t)).toFixed(4);
  },
});
