// Runs in the page before the app does. Time only passes when the camera says so:
// timers, frames, the audio clock and CSS animations all read the film's clock.
(() => {
  const real = {
    setTimeout: window.setTimeout.bind(window),
    setInterval: window.setInterval.bind(window),
    clearInterval: window.clearInterval.bind(window),
    now: performance.now.bind(performance),
  };
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  let frames = new Map();
  const EPOCH = Date.UTC(2026, 11, 12, 9);
  // Chance, the same every take: the storm's lightning strikes at the same moments in every part of the film.
  let seed = 0x5375;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };

  const later = (fn, ms, every, args) => {
    const id = nextId++;
    const wait = Math.max(every ? 1 : 0, Number(ms) || 0);
    timers.set(id, { at: now + wait, fn, args, every: every ? wait : 0 });
    return id;
  };
  window.setTimeout = (fn, ms, ...args) => later(fn, ms, false, args);
  window.setInterval = (fn, ms, ...args) => later(fn, ms, true, args);
  window.clearTimeout = window.clearInterval = (id) => void timers.delete(id);
  window.requestAnimationFrame = (fn) => (frames.set(nextId, fn), nextId++);
  window.cancelAnimationFrame = (id) => void frames.delete(id);
  performance.now = () => now;
  const RealDate = Date;
  window.Date = class extends RealDate {
    constructor(...a) {
      if (a.length) super(...a);
      else super(EPOCH + now);
    }
    static now() {
      return EPOCH + now;
    }
  };

  // The app's audio clock. Nothing is heard while filming: the sound is made afterwards from what was played.
  const audioTime = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, "currentTime").get;
  Object.defineProperty(BaseAudioContext.prototype, "currentTime", {
    configurable: true,
    get() {
      return this instanceof OfflineAudioContext ? audioTime.call(this) : now / 1000;
    },
  });
  for (const latency of ["baseLatency", "outputLatency"]) Object.defineProperty(AudioContext.prototype, latency, { get: () => 0 });
  AudioContext.prototype.resume = async () => {};
  window.Worker = class {
    constructor() {
      throw new Error("Tone keeps its clock with timers while filming");
    }
  };
  // Sharp close-ups: the canvas draws for a denser screen than there is.
  Object.defineProperty(window, "devicePixelRatio", { get: () => 2 });

  const born = new WeakMap();
  const syncAnimations = () => {
    for (const a of document.getAnimations()) {
      if (!born.has(a)) {
        born.set(a, { at: now, ran: 0 });
        a.pause();
      }
      const life = born.get(a);
      const el = a.effect?.target;
      // The rain only falls while it rains.
      const halted = a.animationName && el && getComputedStyle(el).animationPlayState === "paused";
      if (!halted) life.ran += now - life.at;
      life.at = now;
      const end = a.effect?.getComputedTiming().endTime ?? Infinity;
      if (life.ran >= end) a.finish();
      else a.currentTime = life.ran;
    }
  };

  const step = (ms) => {
    const until = now + ms;
    for (let guard = 0; guard < 5000; guard++) {
      let due = null;
      for (const [id, t] of timers) if (t.at <= until && (!due || t.at < due.t.at)) due = { id, t };
      if (!due) break;
      now = Math.max(now, due.t.at);
      if (due.t.every) due.t.at = now + due.t.every;
      else timers.delete(due.id);
      if (typeof due.t.fn === "function") due.t.fn(...due.t.args);
    }
    now = until;
    const run = frames;
    frames = new Map();
    for (const fn of run.values()) fn(now);
    syncAnimations();
  };

  const breathe = () => new Promise((done) => real.setTimeout(done, 0));
  let last = real.now();
  let free = real.setInterval(() => {
    const t = real.now();
    step(Math.min(100, t - last));
    last = t;
  }, 8);

  window.film = {
    real,
    now: () => now,
    /** From here on time passes only with step(). */
    hold() {
      real.clearInterval(free);
    },
    async step(ms) {
      step(ms);
      // Let streams, promises and React catch up.
      for (let i = 0; i < 4; i++) await breathe();
    },
  };
})();
