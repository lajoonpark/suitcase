// Runs in the page: the camera, the captions on tape, the pointer, and the log of everything played.
(() => {
  const W = 1920;
  const H = 1080;
  const film = window.film;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const ease = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
  const out = (x) => 1 - (1 - x) ** 3;
  const back = (x) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;
  const mix = (a, b, t) => a + (b - a) * t;

  const app = () => document.querySelector("main").parentElement;
  const room = () => document.querySelector("main").firstElementChild;
  const box = {};
  const overlay = document.createElement("div");

  /** Where things are on the page, before the camera moves anything. */
  function survey() {
    const at = (name, el) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      box[name] = { x: r.x, y: r.y, w: r.width, h: r.height };
    };
    for (const c of ["bass", "guitar", "piano", "drums"]) at(c, document.querySelector(`[data-chair=${c}]`));
    at("room", room());
    at("glass", document.querySelector("main"));
    at("prompt", document.querySelector("form"));
    at("input", document.querySelector("#feeling"));
  }

  function pose(a, b, k) {
    return { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), z: Math.exp(mix(Math.log(a.z), Math.log(b.z), k)), blur: mix(a.blur ?? 0, b.blur ?? 0, k), r: mix(a.r ?? 0, b.r ?? 0, k), in: mix(a.in ?? 0, b.in ?? 0, k) };
  }

  /** Where the knobs are now: they come and go, so they are measured when they are needed. */
  function measured(name) {
    if (name[0] !== "." && name[0] !== "[") return box[name];
    const el = document.querySelector(name);
    const v = film.view;
    if (!el || !v) return (box[name] ??= { x: 650, y: 870, w: 540, h: 180 });
    // Drawings have no offsets: take where they are on screen and undo the camera.
    if (el instanceof SVGElement) {
      const r = el.getBoundingClientRect();
      const a = (-v.r * Math.PI) / 180;
      const dx = (r.x + r.width / 2 - W / 2) / v.z;
      const dy = (r.y + r.height / 2 - H / 2) / v.z;
      const cx = v.x + dx * Math.cos(a) - dy * Math.sin(a);
      const cy = v.y + dx * Math.sin(a) + dy * Math.cos(a);
      const w = r.width / v.z;
      const h = r.height / v.z;
      const was = box[name] ?? { x: cx - w / 2, y: cy - h / 2, w, h };
      return (box[name] = { x: mix(was.x, cx - w / 2, 0.08), y: mix(was.y, cy - h / 2, 0.08), w: mix(was.w, w, 0.08), h: mix(was.h, h, 0.08) });
    }
    // Undo the camera. Offsets ignore transforms, so add those up instead.
    let x = 0, y = 0;
    for (let e = el; e; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
    const was = box[name] ?? { x, y, w: el.offsetWidth, h: el.offsetHeight };
    // New knobs shift the row: glide over, don't jump.
    const k = 0.08;
    return (box[name] = { x: mix(was.x, x, k), y: mix(was.y, y, k), w: mix(was.w, el.offsetWidth, k), h: mix(was.h, el.offsetHeight, k) });
  }

  /** A spot on something, as fractions of its box. */
  const on = (name, fx, fy, z, more = {}) => at(measured(name), fx, fy, z, more);
  const at = (b, fx, fy, z, more) => ({ x: b.x + b.w * fx, y: b.y + b.h * fy, z, ...more });
  const LOOKAHEAD = 3.5;

  /** A camera that sits on one falling note until it lands. `pick` chooses it, once, from what is still high up. */
  let ridden = null;
  function ride(z) {
    const { engine, timeline } = window.suitcase();
    const beat = engine.nowBeat();
    const visible = (LOOKAHEAD * engine.bpm()) / 60;
    if (!ridden) {
      const coming = timeline.all().filter((e) => e.instrument === "piano" && e.startBeat > beat + visible * 0.5 && e.startBeat < beat + visible * 0.78);
      ridden = coming.sort((a, b) => b.startBeat - a.startBeat)[0] ?? null;
      if (ridden) film.ridden = ridden;
    }
    if (!ridden) return on("room", 0.5, 0.5, z);
    const whites = 36; // C2..C7
    const kb = box.glass.w - Math.round(Math.max(72, box.glass.w * 0.15)) - 10;
    const isBlack = [1, 3, 6, 8, 10].includes(ridden.midi % 12);
    let white = 0;
    for (let m = 36; m < ridden.midi; m++) if (![1, 3, 6, 8, 10].includes(m % 12)) white++;
    const x = box.glass.x + ((white + (isBlack ? 0 : 0.5)) * kb) / whites;
    const fall = box.room.h;
    const y = box.glass.y + fall * Math.min(1, 1 - (ridden.startBeat - beat) / visible);
    return { x, y: y - 20, z, r: 0 };
  }
  film.forgetRide = () => (ridden = null);

  let shots = [];
  /** shots: [{ t, move, from, to, drift, ride }]. `from`/`to`: the slow push while the shot is held. */
  function camera(t) {
    const of = (s) => {
      if (s.ride) return ride(s.ride);
      const a = on(...s.from);
      if (!s.to) return a;
      return pose(a, on(...s.to), s.soft === false ? clamp((t - s.t) / s.drift) : ease(clamp((t - s.t) / s.drift)));
    };
    let now = null;
    for (const s of shots) {
      if (t < s.t) break;
      const here = of(s);
      now = now ? pose(now, here, ease(clamp((t - s.t) / s.move))) : here;
    }
    return now;
  }

  function look(p, t) {
    const z = Math.max(1, p.z);
    // Held by a hand, more so up close.
    const hand = clamp((z - 1.05) / 1.2);
    const r = (p.r ?? 0) + hand * (0.28 * Math.sin(t * 0.83) + 0.16 * Math.sin(t * 1.71 + 1));
    let x = p.x + (hand * (5 * Math.sin(t * 0.71 + 2) + 3 * Math.sin(t * 1.37))) / z;
    let y = p.y + (hand * (5 * Math.sin(t * 0.93) + 3 * Math.sin(t * 1.59 + 4))) / z;
    // Never past the edge of the studio. Turned a little, the frame needs a little more room.
    const turn = Math.abs(Math.sin((r * Math.PI) / 180));
    const halfW = (W / 2 + (H / 2) * turn) / z;
    const halfH = (H / 2 + (W / 2) * turn) / z;
    x = halfW * 2 >= W ? W / 2 : clamp(x, halfW, W - halfW);
    // In the opening there is only the room: no beam above it, no desk below.
    const top = mix(0, box.room.y + 4, p.in ?? 0);
    const bottom = mix(H, box.room.y + box.room.h - 2, p.in ?? 0);
    y = halfH * 2 >= bottom - top ? (top + bottom) / 2 : clamp(y, top + halfH, bottom - halfH);
    const el = app();
    el.style.transformOrigin = "0 0";
    el.style.transform = z <= 1.0005 ? "none" : `translate(${W / 2}px, ${H / 2}px) rotate(${r}deg) scale(${z}) translate(${-x}px, ${-y}px)`;

    // The wall is further away than the band: it moves less, and is out of focus up close.
    const depth = clamp((z - 1.2) / 1.6) * (p.blur ? 1 : 0.35);
    const blur = p.blur ?? 0;
    for (const layer of room().children) {
      if (layer.tagName !== "svg") continue;
      const dx = (x - W / 2) * 0.05 * depth;
      layer.style.transform = depth > 0.001 ? `translateX(${dx}px) scale(${1 + 0.06 * depth})` : "none";
      if (!layer.dataset.light) layer.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : "none";
    }
    film.view = { x, y, z, r };
  }

  // ── captions ──
  const words = [];
  function caption({ t, until, text, x, y, size = 64, tilt = -1.5, kind = "tape" }) {
    const el = document.createElement("div");
    el.textContent = text;
    const base = "position:absolute;left:0;top:0;white-space:nowrap;will-change:auto;transform-origin:50% 50%;line-height:1;opacity:0;";
    const look = {
      tape: `padding:${size * 0.2}px ${size * 0.5}px ${size * 0.26}px;background:#f0dfc0;color:#1f1410;font-family:var(--font-hand),cursive;clip-path:polygon(0 4%,1.2% 0,98.6% 2%,100% 6%,99.2% 26%,100% 50%,99% 74%,100% 97%,70% 99%,1.4% 100%,0 80%,.8% 52%,0 26%);`,
      mustard: `padding:${size * 0.2}px ${size * 0.5}px ${size * 0.26}px;background:#e0a23a;color:#1f1410;font-family:var(--font-hand),cursive;clip-path:polygon(0 4%,1.2% 0,98.6% 2%,100% 6%,99.2% 26%,100% 50%,99% 74%,100% 97%,70% 99%,1.4% 100%,0 80%,.8% 52%,0 26%);`,
      title: "color:#ffc65c;font-family:var(--font-display),Georgia,serif;text-shadow:0 0 1px #1f1410,6px 7px 0 #1f1410;-webkit-text-stroke:0;",
      plain: "color:#f0dfc0;font-family:var(--font-hand),cursive;text-shadow:3px 3px 0 #1f1410;",
    }[kind];
    el.style.cssText = base + look + `font-size:${size}px;`;
    const wrap = document.createElement("div");
    wrap.style.cssText = `position:absolute;left:${x}px;top:${y}px;${kind === "tape" || kind === "mustard" ? "filter:drop-shadow(3px 6px 0 rgba(31,20,16,.45));" : ""}`;
    wrap.append(el);
    overlay.append(wrap);
    words.push({ t, until, el, tilt });
  }
  function drawWords(t) {
    for (const { t: from, until, el, tilt } of words) {
      const come = clamp((t - from) / 0.34);
      const go = clamp((t - until) / 0.26);
      const shown = come > 0 && go < 1;
      el.style.opacity = shown ? Math.min(1, come * 4) * (1 - go) : 0;
      if (!shown) continue;
      const s = mix(1.35, 1, back(come));
      // Pulled off by one corner.
      el.style.transform = `translate(-50%,-50%) translateY(${-60 * go ** 2}px) rotate(${tilt + (1 - out(come)) * 5 - go ** 2 * 9}deg) scale(${s})`;
    }
  }

  // ── the pointer ──
  const pointer = document.createElement("div");
  pointer.innerHTML = `<svg width="66" height="78" viewBox="0 0 44 52"><path d="M6 4L7 37L15.5 30L21.5 45L29 42L23 27.5L34 27Z" fill="#1f1410" transform="translate(2.5 3)" opacity=".4"/><path d="M6 4L7 37L15.5 30L21.5 45L29 42L23 27.5L34 27Z" fill="#f0dfc0" stroke="#1f1410" stroke-width="3.2" stroke-linejoin="round"/></svg>`;
  pointer.style.cssText = "position:absolute;left:0;top:0;opacity:0;transform-origin:8px 6px;";
  let path = [];
  const spot = (p) => {
    if (!p.on) return { x: p.x, y: p.y };
    const el = typeof p.on === "string" ? document.querySelector(p.on) : [...document.querySelectorAll(p.on[0])].filter((e) => e.textContent.includes(p.on[1]) || e.getAttribute("aria-label") === p.on[1]).pop();
    if (!el) return { x: W / 2, y: H + 80 };
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width * (p.fx ?? 0.5), y: r.y + r.height * (p.fy ?? 0.5) + (p.dy ?? 0) };
  };
  film.pointer = { x: 0, y: 0 };
  film.nudge = 0;
  function drawPointer(t) {
    let i = path.findLastIndex((p) => t >= p.t);
    if (i < 0) return void (pointer.style.opacity = 0);
    const p = path[i];
    const here = spot(p);
    const prev = path[i - 1];
    const k = prev && !p.jump ? ease(clamp((t - p.t) / (p.move ?? 0.7))) : 1;
    const was = prev ? spot(prev) : here;
    const x = mix(was.x, here.x, k);
    const y = mix(was.y, here.y, k) - 40 * Math.sin(Math.PI * k) * (prev ? 1 : 0) + (p.pulls ? film.nudge : 0);
    film.pointer = { x, y };
    const press = path.some((q) => q.press && q.press.some((c) => t >= c && t < c + 0.16)) || film.holding;
    pointer.style.opacity = p.hide ? 1 - clamp((t - p.t) / 0.2) : clamp((t - path[0].t) / 0.2);
    pointer.style.transform = `translate(${x - 9}px,${y - 6}px) scale(${press ? 0.86 : 1}) rotate(${press ? -7 : 0}deg)`;
  }

  // ── light ──
  const dim = document.createElement("div");
  dim.style.cssText = "position:absolute;inset:0;background:#170d0b;opacity:0;";
  const card = document.createElement("div");
  card.style.cssText = "position:absolute;inset:0;background:radial-gradient(ellipse 46% 50% at 50% 55%,rgba(23,13,11,0) 30%,rgba(23,13,11,.8) 100%),linear-gradient(rgba(23,13,11,.55),transparent 38%,transparent 72%,rgba(23,13,11,.5));opacity:0;";
  let fades = [];
  const level = (name, t, rest) => {
    let v = rest;
    for (const f of fades) if (f.name === name && t >= f.t) v = mix(v, f.to, ease(clamp((t - f.t) / f.over)));
    return v;
  };

  film.notes = [];
  film.mixes = [];
  film.casts = [];
  film.effects = [];
  film.storms = [];
  film.plan = (list) => (shots = list);
  film.setup = (plan) => {
    survey();
    shots = plan.shots;
    path = plan.pointer;
    fades = plan.fades;
    overlay.style.cssText = "position:fixed;inset:0;width:auto;height:auto;margin:0;padding:0;border:0;background:none;overflow:hidden;pointer-events:none;z-index:99999;";
    overlay.popover = "manual";
    overlay.append(dim, card);
    plan.captions.forEach(caption);
    overlay.append(pointer);
    document.body.append(overlay);
    overlay.showPopover();
    const style = document.createElement("style");
    style.textContent = `#feeling{caret-animation:manual} .knob:focus-visible,.toggle:focus-visible{outline:none} html,body{overflow:hidden} *{cursor:none!important} dialog{zoom:1.7}`;
    document.head.append(style);

    const { engine } = window.suitcase();
    const play = engine.sound.bind(engine);
    engine.sound = (e, when, dur) => {
      film.notes.push({ t: when, dur, sound: engine.cast[e.instrument], e: { ...e } });
      play(e, when, dur);
    };
    const seat = engine.setCast.bind(engine);
    engine.setCast = (cast) => {
      film.casts.push({ t: film.now() / 1000, cast: { ...cast } });
      seat(cast);
    };
    // The studio's own sounds go straight to the speakers, past the note log: log them too.
    const effect = engine.effect.bind(engine);
    engine.effect = (name, delaySec = 0) => {
      film.effects.push({ t: film.now() / 1000 + delaySec, effect: name });
      effect(name, delaySec);
    };
    const storm = engine.setStorm.bind(engine);
    engine.setStorm = (on) => {
      film.storms.push({ t: film.now() / 1000, on });
      storm(on);
    };
    const set = engine.setMix.bind(engine);
    engine.setMix = (m) => {
      film.mixes.push({ t: film.now() / 1000, mix: JSON.parse(JSON.stringify(m)) });
      set(m);
    };
  };
  /** Dialogs open above everything; the captions and the pointer go above them again. */
  film.raise = () => {
    overlay.hidePopover();
    overlay.showPopover();
  };

  film.draw = (t) => {
    look(camera(t), t);
    const main = document.querySelector("main");
    const notes = level("notes", t, 0);
    main.querySelector("canvas").style.opacity = notes;
    const strip = main.querySelector("canvas").parentElement.nextElementSibling;
    if (strip) strip.style.opacity = level("names", t, 0);
    dim.style.opacity = level("dark", t, 0.62);
    card.style.opacity = level("card", t, 0);
    drawWords(t);
    drawPointer(t);
  };
})();
