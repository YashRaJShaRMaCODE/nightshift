import { hour, listen, pack, place, song, unpack, youtube } from "./lib.js";
import { level, SOUNDS } from "./noise.js";
import { STARTERS, STATIONS } from "./stations.js";

const $ = (id) => document.getElementById(id);
const el = (tag, text, props) => Object.assign(document.createElement(tag), text == null ? {} : { textContent: text }, props);

// What is kept on this device
const station = (s) => (s && typeof s.name === "string" && /^https:\/\//.test(s.url) && /^[\w-]{36}$/.test(s.id) ? { name: s.name.trim().slice(0, 40), mood: String(s.mood ?? "").slice(0, 40), url: s.url, id: s.id, pinned: true } : null);
const list = (value, clean, most) => (Array.isArray(value) ? value.map(clean).filter(Boolean).slice(0, most) : []);
const tidy = (raw) => ({
  shelf: list(raw?.shelf, song, 200),
  nights: list(raw?.nights, (n) => (n ? unpack(`#night=${pack(n)}`) : null), 2000),
  pins: list(raw?.pins, station, 8),
  volume: Number.isFinite(raw?.volume) ? Math.min(100, Math.max(0, raw.volume)) : 70,
  needle: Number.isFinite(raw?.needle) ? Math.min(100, Math.max(0, raw.needle)) : place(0, STATIONS.length),
});
let kept;
try {
  kept = tidy(JSON.parse(localStorage.nightshift ?? "{}"));
} catch {
  kept = tidy({});
}
const keep = () => {
  try {
    localStorage.nightshift = JSON.stringify(kept);
    return true;
  } catch {
    return false;
  }
};
const copy = async (button, link) => {
  const before = button.textContent;
  try {
    await navigator.clipboard.writeText(link);
    button.textContent = "Link copied";
    setTimeout(() => (button.textContent = before), 2000);
  } catch {
    prompt("Copy this link", link);
  }
};
const here = location.href.split("#")[0];

// The radio
const audio = new Audio();
audio.preload = "none";
const dial = () => [...STATIONS, ...kept.pins];
let on = false;
let playing = null;
let state = "off"; // off, waiting, playing, lost
let settle;
let patience;
let retried = false;
let quiet = 1; // the sleep timer turns this down to 0

const tuned = () => dial()[listen(kept.needle, dial().length).n];

function mix() {
  const { clear } = listen(kept.needle, dial().length);
  const heard = tuned() === playing || tuned()?.id === playing?.id ? clear : 0;
  const volume = (kept.volume / 100) * quiet;
  audio.volume = volume * heard;
  audio.muted = !audio.volume; // phones that ignore volume still go silent between stations
  level("static", on ? volume * 0.22 * (state === "playing" ? 1 - heard : 1) : 0);
}

function draw() {
  const total = dial().length;
  const { clear } = listen(kept.needle, total);
  const now = tuned();
  document.documentElement.style.setProperty("--needle", kept.needle);
  document.documentElement.style.setProperty("--volume", kept.volume);
  $("tune").value = kept.needle;
  $("tune").setAttribute("aria-valuetext", clear ? now.name : "Static");
  [...$("names").children].forEach((li, n) => li.classList.toggle("here", clear > 0 && dial()[n] === now));
  const active = on || singing;
  document.body.classList.toggle("lit", active);
  $("power").setAttribute("aria-pressed", active);
  $("power").lastElementChild.textContent = active ? "Pause" : "Play";
  if (singing || (current && !on)) return say(current.title, singing ? "On your shelf" : "Paused");
  if (!clear) return say("Static", "Keep turning.");
  say(now.name, { off: now.mood, waiting: "Finding the signal", playing: now.mood, lost: "Off the air tonight. Try the next one." }[state]);
}
function say(title, note) {
  const [strong, span] = $("now").children;
  if (strong.textContent !== title) strong.textContent = title;
  if (span.textContent !== note) span.textContent = note;
  $("unpin").hidden = Boolean(current) || !tuned()?.pinned;
}

function play() {
  const { clear } = listen(kept.needle, dial().length);
  const next = tuned();
  if (!on || !clear || (next.id === playing?.id && state !== "lost")) return;
  playing = next;
  retried = false;
  start(next.url);
}
function start(url) {
  state = "waiting";
  clearTimeout(patience);
  patience = setTimeout(() => {
    if (state !== "waiting") return;
    state = "lost"; // it may still come through, and "playing" will say so
    draw();
  }, 12000);
  audio.src = url;
  audio.play().catch((error) => error.name === "NotAllowedError" && radioOff());
  mix();
  draw();
}
audio.addEventListener("playing", () => {
  state = "playing";
  if ("mediaSession" in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: playing.name, artist: "Nightshift", artwork: [{ src: "icon.svg", type: "image/svg+xml" }] });
  mix();
  draw();
});
audio.addEventListener("waiting", () => {
  if (state !== "playing") return;
  state = "waiting";
  mix();
  draw();
});
audio.addEventListener("error", async () => {
  if (!on || !playing) return;
  const failed = playing;
  if (!retried) {
    retried = true;
    try {
      const { url } = await (await fetch(`https://de1.api.radio-browser.info/json/url/${failed.id}`)).json();
      if (on && playing === failed && /^https:/.test(url)) return start(url);
    } catch {
      // The station book is closed too, so the message below is the honest answer.
    }
  }
  if (playing !== failed) return;
  state = "lost";
  mix();
  draw();
});

function radioOn() {
  if (singing) player.pauseVideo();
  current = null;
  $("screen").hidden = true;
  on = true;
  quiet = 1;
  play();
  mix();
  draw();
}
function radioOff() {
  on = false;
  state = "off";
  playing = null;
  audio.pause();
  audio.removeAttribute("src");
  mix();
  draw();
}
function turn(needle) {
  kept.needle = Math.min(100, Math.max(0, needle));
  mix();
  draw();
  clearTimeout(settle);
  settle = setTimeout(() => {
    keep();
    play();
  }, 350);
}
function step(by) {
  const total = dial().length;
  turn(place((listen(kept.needle, total).n + by + total) % total, total));
}

function names() {
  $("names").replaceChildren(
    ...dial().map((s, n) => {
      const at = place(n, dial().length);
      const li = el("li", s.name, { className: at > 80 ? "left" : "", title: s.name });
      li.style.setProperty("--at", at);
      li.style.setProperty("--four", n % 4);
      li.style.setProperty("--eight", n % 8);
      li.dataset.n = n;
      return li;
    }),
  );
}
const scale = document.querySelector(".scale");
const point = (event) => {
  const box = scale.getBoundingClientRect();
  turn(((event.clientX - box.left) / box.width) * 100);
};
scale.addEventListener("pointerdown", (event) => {
  scale.setPointerCapture(event.pointerId);
  const n = event.target.dataset.n;
  if (n) turn(place(+n, dial().length));
  else point(event);
});
scale.addEventListener("pointermove", (event) => scale.hasPointerCapture(event.pointerId) && Math.abs(event.movementX) && point(event));
$("tune").addEventListener("input", (event) => turn(+event.target.value));
$("tune").addEventListener("keydown", (event) => {
  const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
  if (!by) return;
  event.preventDefault();
  step(by);
});
const knob = $("tune-knob");
knob.addEventListener("pointerdown", (event) => knob.setPointerCapture(event.pointerId));
knob.addEventListener("pointermove", (event) => knob.hasPointerCapture(event.pointerId) && turn(kept.needle + (event.movementX - event.movementY) * 0.12));
$("volume").addEventListener("input", (event) => {
  kept.volume = +event.target.value;
  if (player?.setVolume) player.setVolume(kept.volume);
  mix();
  draw();
  keep();
});
$("power").addEventListener("click", () => {
  if (singing) player.pauseVideo();
  else if (current) sing(current);
  else if (on) radioOff();
  else radioOn();
});

// Any station in the world
$("find").addEventListener("submit", async (event) => {
  event.preventDefault();
  const q = $("q").value.trim();
  if (!q) return;
  const found = $("found");
  found.hidden = false;
  found.replaceChildren(el("li", "Listening for it"));
  const ask = async (field) => {
    const reply = await fetch(`https://de1.api.radio-browser.info/json/stations/search?${new URLSearchParams({ [field]: q, is_https: "true", hidebroken: "true", order: "clickcount", reverse: "true", limit: "8" })}`);
    if (!reply.ok) throw new Error(reply.status);
    return reply.json();
  };
  try {
    const rows = (await Promise.all([ask("name"), ask("tag")])).flat();
    const seen = new Set(dial().map((s) => s.id));
    const fresh = rows
      .map((r) => station({ name: r.name, mood: r.country || "Somewhere", url: r.url_resolved || r.url, id: r.stationuuid }))
      .filter((s) => s?.name && !seen.has(s.id) && seen.add(s.id))
      .slice(0, 9);
    if (!fresh.length) return found.replaceChildren(el("li", "Nothing new under that name. Try a city or a singer."));
    found.replaceChildren(
      ...fresh.map((s) => {
        const li = el("li");
        const button = el("button", s.name, { type: "button" });
        button.append(el("small", s.mood));
        button.addEventListener("click", () => {
          kept.pins = [...kept.pins, s].slice(-8);
          found.hidden = true;
          $("q").value = "";
          names();
          turn(place(dial().length - 1, dial().length));
          radioOn();
        });
        li.append(button);
        return li;
      }),
    );
  } catch {
    found.replaceChildren(el("li", "The station book did not answer. The dial still works."));
  }
});
$("unpin").addEventListener("click", () => {
  const gone = tuned();
  kept.pins = kept.pins.filter((s) => s.id !== gone.id);
  names();
  turn(place(0, dial().length));
});

// Songs, always in YouTube's own visible player
let player = null;
let current = null;
let singing = false;
let api;
const youtubeApi = () =>
  (api ??= new Promise((done, fail) => {
    window.onYouTubeIframeAPIReady = done;
    document.head.append(el("script", null, { src: "https://www.youtube.com/iframe_api", onerror: () => fail((api = null)) }));
  }));
async function sing(next) {
  if (on) radioOff();
  $("screen").hidden = false;
  quiet = 1;
  if (current === next && player?.playVideo) return player.playVideo();
  current = next;
  draw();
  shelf();
  try {
    await youtubeApi();
  } catch {
    current = null;
    $("screen").hidden = true;
    $("said").textContent = "YouTube could not be reached.";
    return draw();
  }
  if (current !== next) return;
  const load = () => {
    player.setVolume(kept.volume);
    if (current.list) player.loadPlaylist({ listType: "playlist", list: current.list });
    else player.loadVideoById(current.id);
  };
  if (player?.loadVideoById) return load();
  if (player) return;
  player = new YT.Player("tube", {
    width: "100%",
    height: "100%",
    playerVars: { playsinline: 1, rel: 0 },
    events: {
      onReady: () => current && load(),
      onStateChange: ({ data }) => {
        singing = data === 1 || data === 3;
        if (singing && on) radioOff();
        if (data === 0 && !current?.list) following();
        draw();
      },
      onError: () => {
        $("said").textContent = `${current?.title ?? "That one"} cannot be played outside YouTube.`;
        following();
      },
    },
  });
}
function following() {
  const next = kept.shelf[kept.shelf.indexOf(current) + 1];
  if (next && current) sing(next);
}
$("away").addEventListener("click", () => {
  player?.stopVideo?.();
  singing = false;
  current = null;
  $("screen").hidden = true;
  shelf();
  draw();
});
$("add").addEventListener("submit", async (event) => {
  event.preventDefault();
  const found = youtube($("link").value);
  if (!found) return void ($("said").textContent = "That is not a YouTube song or playlist link.");
  if (kept.shelf.some((s) => (s.id ?? s.list) === (found.id ?? found.list))) return void ($("said").textContent = "It is already on the shelf.");
  $("said").textContent = "Reading the label";
  const page = found.id ? `https://www.youtube.com/watch?v=${found.id}` : `https://www.youtube.com/playlist?list=${found.list}`;
  let title = "Untitled";
  try {
    const reply = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(page)}`);
    if ([400, 401, 403, 404].includes(reply.status)) return void ($("said").textContent = "That one is private, removed or closed to other sites.");
    title = (await reply.json()).title;
    if (!title) return void ($("said").textContent = "That one is no longer on YouTube.");
  } catch {
    // The song can still play, it only has no label.
  }
  kept.shelf.push(song({ ...found, title }));
  $("link").value = "";
  $("said").textContent = keep() ? "" : "This browser is not letting the shelf be saved.";
  shelf();
});
function shelf() {
  $("shelf").replaceChildren(
    ...kept.shelf.map((s) => {
      const li = el("li", null, { className: s === current ? "here" : "" });
      const start = el("button", s.title, { type: "button" });
      start.addEventListener("click", () => sing(s));
      const drop = el("button", "Remove", { type: "button", className: "plain", ariaLabel: `Remove ${s.title}` });
      drop.addEventListener("click", () => {
        kept.shelf = kept.shelf.filter((other) => other !== s);
        keep();
        shelf();
        $("link").focus();
      });
      li.append(start, drop);
      return li;
    }),
  );
  $("share-mix").hidden = !kept.shelf.length;
  if (kept.shelf.length) return;
  const start = el("button", "Empty so far. Borrow four late night radios", { type: "button" });
  start.addEventListener("click", () => {
    kept.shelf = STARTERS.map((s) => ({ ...s }));
    keep();
    shelf();
  });
  $("shelf").append(el("li"));
  $("shelf").firstChild.append(start);
}
$("share-mix").addEventListener("click", (event) => copy(event.target, `${here}#mix=${pack(kept.shelf.slice(0, 60))}`));

// Rain, fan and the rest
const LABELS = { rain: "Rain on the balcony", fan: "Ceiling fan", crickets: "Crickets", train: "Night train" };
const faders = SOUNDS.filter((kind) => LABELS[kind]).map((kind) => {
  const label = el("label", LABELS[kind]);
  const input = el("input", null, { type: "range", min: 0, max: 100, value: 0 });
  input.addEventListener("input", () => {
    quiet = 1;
    level(kind, (input.value / 100) ** 1.6);
  });
  label.append(input);
  $("faders").append(label);
  return { kind, input };
});
let bed;
$("sleep").addEventListener("change", (event) => {
  clearInterval(bed);
  quiet = 1;
  mix();
  const end = Date.now() + event.target.value * 60000;
  if (!+event.target.value) return;
  bed = setInterval(() => {
    const left = end - Date.now();
    quiet = Math.max(0, Math.min(1, left / 60000)); // the last minute fades
    if (quiet < 1) {
      mix();
      player?.setVolume?.(kept.volume * quiet);
      faders.forEach(({ kind, input }) => level(kind, (input.value / 100) ** 1.6 * quiet));
    }
    if (left > 0) return;
    clearInterval(bed);
    if (on) radioOff();
    if (singing) player.pauseVideo();
    faders.forEach(({ input }) => (input.value = 0));
    document.querySelector("[name=sleep]").checked = true;
    quiet = 1;
  }, 1000);
});

// The diary
const when = (at) => new Date(at).toLocaleString("en-IN", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
const playingNow = () => (current ? { song: current } : on && listen(kept.needle, dial().length).clear ? { station: tuned().name } : {});
const heard = (night) => night.song?.title ?? night.station;
$("write").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = $("text").value.trim();
  if (!text) return;
  kept.nights.unshift({ text, at: Date.now(), ...playingNow() });
  if (!keep()) {
    kept.nights.shift();
    return void ($("with").textContent = "This browser is not letting the diary be saved. Copy your words first.");
  }
  $("text").value = "";
  nights();
});
function nights() {
  const now = heard(playingNow());
  $("with").textContent = now ? `${now} will be kept with it.` : "";
  $("nights").replaceChildren(
    ...kept.nights.map((night) => {
      const li = el("li");
      const row = el("p", null, { className: "keep" });
      const send = el("button", "Copy a link for a friend", { type: "button", className: "plain" });
      send.addEventListener("click", () => copy(send, `${here}#night=${pack(night)}`));
      const tear = el("button", "Tear out", { type: "button", className: "plain" });
      tear.addEventListener("click", () => {
        if (tear.textContent === "Tear out") return void (tear.textContent = "Tear out for good?");
        kept.nights = kept.nights.filter((other) => other !== night);
        keep();
        nights();
        $("text").focus();
      });
      row.append(send, tear);
      li.append(el("time", when(night.at)), el("p", night.text));
      if (heard(night)) li.append(el("p", `With ${heard(night)}`, { className: "with" }));
      li.append(row);
      return li;
    }),
  );
}
$("save").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(kept, null, 1)], { type: "application/json" }));
  el("a", null, { href: url, download: "nightshift.json" }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$("load").addEventListener("change", async (event) => {
  try {
    const copyOf = tidy(JSON.parse(await event.target.files[0].text()));
    const join = (mine, theirs, key) => [...mine, ...theirs.filter((t) => !mine.some((m) => key(m) === key(t)))];
    kept.shelf = join(kept.shelf, copyOf.shelf, (s) => s.id ?? s.list);
    kept.nights = join(kept.nights, copyOf.nights, (n) => n.at + n.text).sort((a, b) => b.at - a.at);
    kept.pins = join(kept.pins, copyOf.pins, (s) => s.id).slice(0, 8);
    keep();
    names();
    shelf();
    nights();
    draw();
  } catch {
    $("with").textContent = "That file is not a Nightshift copy.";
  }
  event.target.value = "";
});

// A link someone sent
function letter(sent) {
  const box = $("letter");
  const go = el("button", null, { type: "button" });
  if (sent.kind === "mix") {
    const songs = el("ol");
    songs.append(...sent.songs.map((s) => el("li", s.title)));
    go.textContent = "Put these on my shelf";
    go.addEventListener("click", () => {
      kept.shelf.push(...sent.songs.filter((s) => !kept.shelf.some((mine) => (mine.id ?? mine.list) === (s.id ?? s.list))));
      keep();
      shelf();
      location.hash = "songs";
    });
    return box.replaceChildren(el("h2", "Someone sent you their shelf"), songs, go);
  }
  box.replaceChildren(el("h2", "Someone sent you a night"), el("time", when(sent.at)), el("p", sent.text));
  const n = dial().findIndex((s) => s.name === sent.station);
  if (sent.song || n >= 0) {
    go.textContent = `Play ${heard(sent)}`;
    go.addEventListener("click", () => {
      if (sent.song) return sing(sent.song);
      turn(place(n, dial().length));
      radioOn();
    });
    box.append(go);
  }
  box.append(el("a", "Write one back", { href: "#diary", className: "plain" }));
}
function route() {
  const sent = unpack(location.hash);
  const asked = location.hash.slice(1);
  const view = sent ? "letter" : ["radio", "songs", "rain", "diary"].includes(asked) ? asked : "radio";
  if (sent) letter(sent);
  if (view === "diary") nights();
  for (const section of document.querySelectorAll(".glass > section")) section.hidden = section.id !== view;
  for (const key of document.querySelectorAll(".keys a")) key.toggleAttribute("aria-current", key.hash === `#${view}`);
  scrollTo(0, 0);
}
addEventListener("hashchange", route);

function clock() {
  const now = new Date();
  $("clock").textContent = now.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  const [sky, line] = hour(now.getHours());
  document.documentElement.dataset.sky = sky;
  $("line").textContent = line;
}
if ("mediaSession" in navigator) for (const [key, act] of [["play", radioOn], ["pause", radioOff], ["nexttrack", () => step(1)], ["previoustrack", () => step(-1)]]) navigator.mediaSession.setActionHandler(key, act);

$("volume").value = kept.volume;
names();
shelf();
clock();
setInterval(clock, 10000);
route();
draw();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js");
