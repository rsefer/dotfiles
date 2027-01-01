// Template of a showcase-ui film. Copy it to the film folder as film.js and replace every <placeholder>:
// the marks of the story, the selectors of the component, the shots and the cues.
// references/film-api.md documents every name; examples/command-menu/film.js is a complete film.

// The marks of the story, in seconds. Place every shot, move and sound from this table.
const T = {
  action: 5.2, // <the first user action>
  result: 9.3, // <the action whose result ends the story>
  wide: 13.4,
  end: 17.2,
};

showcase.film({
  title: "<Name of the component>",
  format: "square", // "wide" or "tall"
  ground: "white", // "black" for a dark component
  color: "mono", // "source" only when a colour is the state the story is about
  timbre: "wood",

  // Runs once with the camera at rest: read here every place the film needs.
  setup(s) {
    const { $, rect } = s;
    return {
      subject: rect(s.subject),
      start: rect($("<selector of the element the story starts on>")),
      control: rect($("<selector of the control the user acts on>")),
      result: rect($("<selector of the element that shows the result>")),
    };
  },

  // Runs once: declare the interactions in the order of the story, then return the shots and the cues.
  timeline(s) {
    const { $, kit, states, M } = s;

    // <One helper per user action. references/interactions.md lists them.>
    const control = $("<selector of the control the user acts on>");
    kit.tap(control, T.action);
    kit.become(control, [{ t: T.action, html: states["<state after the action>"].parts["<part>"][0].html }]);

    const z = s.fitZ();
    const shots = [
      // 1. Where the story starts. Comes up out of the ground.
      {
        t0: 0,
        t1: 3.8,
        pitch: 36,
        yaw: -8,
        a: { x: M.start.x + 118, y: M.start.cy + 30, z: 4.0 },
        b: { x: M.start.x + 110, y: M.start.cy + 34, z: 4.4 },
        f: { x: M.start.x + 70, y: M.start.cy },
        fadeIn: 1.5,
      },
      // 2. <One shot per beat: the thing the user acts on, close, under the shared angle.>
      {
        t0: 3.8,
        t1: 8.4,
        ...s.ISO,
        a: { x: M.control.cx - 40, y: M.control.cy - 20, z: 4.6 },
        b: { x: M.control.cx - 34, y: M.control.cy - 16, z: 5.0 },
        f: { x: M.control.cx, y: M.control.cy },
        d0: 120,
      },
      // 3. <The answer of the interface, where it shows.>
      {
        t0: 8.4,
        t1: T.wide,
        ...s.ISO,
        a: { x: M.result.cx - 30, y: M.result.cy + 10, z: 4.2 },
        b: { x: M.result.cx - 24, y: M.result.cy + 6, z: 4.6 },
        f: { x: M.result.cx, y: M.result.cy },
        d0: 130,
      },
      // Last. The only wide shot: the whole subject, flat, pulling back to rest, then into the ground.
      {
        t0: T.wide,
        t1: T.end,
        a: { x: s.W / 2, y: s.H / 2, z: z * 1.17 },
        b: { x: s.W / 2, y: s.H / 2, z },
        ease: (u) => s.E.out(s.clamp(u / 0.82)),
        fadeIn: 0.7,
        fadeOut: 0.9,
      },
    ];

    // One cue per visible action or answer, the same cue for the same kind of action. references/sound.md.
    const cues = [
      { t: T.action, cue: "tap", emphasis: "subtle" },
      { t: T.result, cue: "success", volume: 0.6 },
    ];

    return {
      duration: T.end,
      shots,
      cues,
      scenes: [
        ["Start", 0],
        ["Action", 3.8],
        ["Result", 8.4],
        ["Wide", T.wide],
      ],
    };
  },

  // Runs at every frame. Keep it for what the kit has no helper for; delete it when it stays empty.
  frame(t, s) {},
});
