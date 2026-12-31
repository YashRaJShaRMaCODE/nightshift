import { byVoice, correct, hour, item, key, listen, MOODS, pack, page, place, search, sendable, suggest, unpack, VOICES, youtube } from "./lib.js";
import { level, SOUNDS } from "./noise.js";
import { STATIONS } from "./stations.js";

const $ = (id) => document.getElementById(id);
const el = (tag, text, props) => Object.assign(document.createElement(tag), text == null ? {} : { textContent: text }, props);
const button = (text, act, props) => {
  const b = el("button", text, { type: "button", ...props });
  b.addEventListener("click", act);
  return b;
};
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
let hush;
const toast = (text) => {
  $("toast").textContent = text;
  clearTimeout(hush);
  hush = setTimeout(() => ($("toast").textContent = ""), 3500);
};

// What is kept on this device
const list = (value, clean, most) => (Array.isArray(value) ? value.map(clean).filter(Boolean).slice(0, most) : []);
const within = (value, low, high, other) => (Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : other);
const counts = (raw) => Object.fromEntries(Object.entries(raw && typeof raw === "object" ? raw : {}).filter(([k, v]) => /^[\w -]{1,60}$/.test(k) && Number.isFinite(v)));
const tidy = (raw) => ({
  likes: list([...(raw?.likes ?? raw?.shelf ?? []), ...(raw?.pins ?? []).map((p) => ({ ...p, kind: "station", title: p?.name }))], item, 500),
  nights: list(raw?.nights, page, 2000),
  recent: list(raw?.recent, item, 60),
  heard: counts(raw?.heard),
  places: counts(raw?.places),
  stamps: counts(raw?.stamps),
  shut: list(raw?.shut, (id) => (/^[\w-]{11}$/.test(id) ? id : null), 500), // songs YouTube will not play here
  volume: within(raw?.volume, 0, 100, 70),
  needle: within(raw?.needle, 0, 100, place(0, 16)),
  paint: ["green", "indigo", "ochre", "plum"].includes(raw?.paint) ? raw.paint : "green",
  sky: ["late", "dawn", "day", "dusk", "night"].includes(raw?.sky) ? raw.sky : "",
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
const liked = (it) => kept.likes.some((l) => key(l) === key(it));
const here = location.href.split("#")[0];
const copy = async (b, link) => {
  try {
    await navigator.clipboard.writeText(link);
    toast("Link copied");
  } catch {
    prompt("Copy this link", link);
  }
};

const library = { songs: [], stations: STATIONS, records: [] };
let room = null;
// Beats a minute for the lights, where the browser is not allowed to hear the song itself.
const TEMPO = { old: 92, ghazal: 72, lofi: 78, raga: 70, bhakti: 84, calm: 64, jazz: 96, punjabi: 104, electronic: 124, south: 118 };
const skyNow = () => kept.sky || hour(new Date().getHours())[0];

// Playing
const radio = new Audio();
const deck = new Audio();
deck.crossOrigin = "anonymous"; // the Archive allows its sound to be measured, so the speakers can move to it
radio.preload = "none";
let current = null;
let state = "off"; // off, waiting, playing, paused, lost
let queue = [];
let at = 0;
let quiet = 1; // the sleep timer turns this down to 0
let patience;
let counted;
let turnNo = 0;
let bands = null;
let youtubePlayer = null;
let api;

let band = "";
const dial = () => (band === "kept" ? kept.likes.filter((l) => l.kind === "station") : band ? library.stations.filter((s) => s.mood === band) : STATIONS).slice(0, 16);
const tuned = () => dial()[listen(kept.needle, dial().length || 1).n];
const onDial = () => current?.kind === "station" && dial().some((s) => key(s) === key(current));

function mix() {
  const loud = (kept.volume / 100) * quiet;
  const clear = onDial() ? (key(tuned()) === key(current) ? listen(kept.needle, dial().length).clear : 0) : 1;
  radio.volume = loud * clear;
  radio.muted = !radio.volume; // phones that ignore volume still go silent between stations
  deck.volume = loud;
  youtubePlayer?.setVolume?.(kept.volume * quiet);
  const live = current?.kind === "station" && ["waiting", "playing", "lost"].includes(state);
  // While YouTube gets ready, the needle is already in the groove.
  level("crackle", current?.kind === "song" && state === "waiting" ? loud * 0.9 : 0);
  level("static", live ? loud * 0.2 * (state === "playing" ? 1 - clear : 1) : 0);
}
function become(next) {
  state = next;
  clearTimeout(counted);
  if (next === "playing") {
    clearTimeout(patience);
    const it = current;
    counted = setTimeout(() => heard(it), 20000); // a skipped song says nothing about taste
  }
  mix();
  draw();
}
function heard(it) {
  if (it.mood) kept.heard[it.mood] = (kept.heard[it.mood] ?? 0) + 1;
  kept.heard[`all ${it.kind}`] = (kept.heard[`all ${it.kind}`] ?? 0) + 1;
  const from = it.place ?? library.stations.find((s) => s.id === it.id)?.place;
  if (from) kept.places[from.slice(0, 60)] = 1;
  keep();
  stampCheck();
}
const moodCounts = () => Object.fromEntries(Object.entries(kept.heard).filter(([k]) => MOODS[k]));

function silence() {
  turnNo++;
  clearTimeout(patience);
  clearTimeout(counted);
  for (const sound of [radio, deck]) {
    sound.pause();
    sound.removeAttribute("src");
  }
  if (current?.kind === "song") youtubePlayer?.stopVideo?.();
}
/** Play one thing. `among` is the list it was picked from, so Next knows where to go. */
function play(it, among = [it]) {
  silence();
  const turn = turnNo;
  current = it;
  queue = among;
  at = Math.max(0, among.findIndex((q) => key(q) === key(it)));
  quiet = 1;
  kept.recent = [it, ...kept.recent.filter((r) => key(r) !== key(it))].slice(0, 60);
  keep();
  $("screen").hidden = it.kind !== "song";
  become("waiting");
  if (it.kind === "song") {
    sing(turn);
    patience = setTimeout(() => turn === turnNo && draw((slow = turn)), 8000);
  }
  else if (it.kind === "station") {
    const spot = dial().findIndex((s) => key(s) === key(it));
    if (spot >= 0 && key(tuned()) !== key(it)) needle(place(spot, dial().length));
    patience = setTimeout(() => state === "waiting" && turn === turnNo && become("lost"), 12000);
    if (it.url) start(radio, it.url);
    else moved(it, turn);
  } else {
    measure();
    start(deck, `https://archive.org/download/${it.id}/${it.file.split("/").map(encodeURIComponent).join("/")}`);
  }
  if ("mediaSession" in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: it.title, artist: it.by ?? "Nightshift", artwork: [{ src: art(it) ?? "icon.svg" }] });
  room?.sleeve(art(it), it.title);
  document.querySelectorAll("[data-key]").forEach((node) => node.classList.toggle("here", node.dataset.key === key(it)));
}
function start(sound, url) {
  sound.src = url;
  sound.play().catch((error) => error.name === "NotAllowedError" && become("paused"));
}
/** Ask the station book for the address a station uses now. */
async function moved(it, turn) {
  try {
    const { url } = await (await fetch(`https://de1.api.radio-browser.info/json/url/${it.id}`)).json();
    if (turn !== turnNo) return;
    if (/^https:/.test(url) && url !== radio.src) return start(radio, url);
  } catch {
    // Then it is off the air, as said below.
  }
  if (turn === turnNo) become("lost");
}
let asked = -1;
radio.addEventListener("error", () => {
  if (current?.kind !== "station" || !radio.getAttribute("src")) return;
  if (asked === turnNo) return become("lost");
  asked = turnNo;
  moved(current, turnNo);
});
deck.addEventListener("error", () => current?.kind === "track" && deck.getAttribute("src") && (toast("That one would not play."), next()));
for (const [sound, kind] of [[radio, "station"], [deck, "track"]]) {
  sound.addEventListener("playing", () => current?.kind === kind && become("playing"));
  sound.addEventListener("waiting", () => current?.kind === kind && state === "playing" && become("waiting"));
}
deck.addEventListener("ended", () => next());

let probe;
function measure() {
  if (probe) return probe.context.resume();
  const context = new AudioContext();
  probe = new AnalyserNode(context, { fftSize: 256, smoothingTimeConstant: 0.6 });
  context.createMediaElementSource(deck).connect(probe).connect(context.destination);
  const bins = new Uint8Array(128), mean = (from, to) => bins.subarray(from, to).reduce((a, b) => a + b, 0) / (to - from) / 255;
  bands = () => {
    if (current?.kind !== "track" || state !== "playing") return null;
    probe.getByteFrequencyData(bins);
    return [mean(0, 5), mean(14, 60)];
  };
  room?.listen(bands);
}

const youtubeApi = () =>
  (api ??= new Promise((done, fail) => {
    window.onYouTubeIframeAPIReady = done;
    document.head.append(el("script", null, { src: "https://www.youtube.com/iframe_api", onerror: () => fail((api = null)) }));
  }));
async function sing(turn) {
  try {
    await youtubeApi();
  } catch {
    if (turn === turnNo) become("lost");
    return;
  }
  if (turn !== turnNo) return;
  const load = () => {
    if (current?.kind !== "song") return;
    if (current.list) youtubePlayer.loadPlaylist({ listType: "playlist", list: current.list });
    else youtubePlayer.loadVideoById(current.id);
    mix();
  };
  if (youtubePlayer?.loadVideoById) return load();
  youtubePlayer ??= new YT.Player("tube", {
    width: "100%",
    height: "100%",
    playerVars: { playsinline: 1, rel: 0 },
    events: {
      onReady: load,
      onStateChange: ({ data }) => {
        if (current?.kind !== "song") return;
        if (data === 1 && state !== "playing") become("playing");
        else if (data === 2) become("paused");
        else if (data === 0 && !current.list) next();
      },
      onError: () => {
        if (current?.kind !== "song") return;
        toast(`${current.title} cannot be played outside YouTube.`);
        if (current.id) {
          kept.shut.push(current.id);
          library.songs = library.songs.filter((s) => s.id !== current.id);
          keep();
        }
        next();
      },
    },
  });
}

function toggle() {
  if (!current) return tonight();
  if (state === "playing" || state === "waiting") {
    if (current.kind === "song") youtubePlayer?.pauseVideo?.();
    else if (current.kind === "track") deck.pause();
    else {
      radio.pause();
      radio.removeAttribute("src"); // a live stream is not kept waiting
      turnNo++;
    }
    return become("paused");
  }
  if (current.kind === "song" && state === "paused" && youtubePlayer?.playVideo) return youtubePlayer.playVideo();
  if (current.kind === "track" && state === "paused") return deck.play();
  play(current, queue);
}
function step(by) {
  if (!current) return by > 0 && tonight();
  if (current.kind === "station" && onDial()) {
    const all = dial();
    return play(all[(all.findIndex((s) => key(s) === key(current)) + by + all.length) % all.length], all);
  }
  const it = queue[at + by];
  if (it) return play(it, queue);
  if (by < 0) return play(current, queue);
  // The list ran out: carry on with something that fits, and stay free of adverts if this was.
  if (current.kind === "track") return free();
  const more = follow(12);
  if (more.length) play(more[0], more);
  else become("off");
}
/** What goes well after this: the same voice first, then the same kind of music. */
function follow(most) {
  const voice = VOICES.find((v) => byVoice([current], v).length), done = kept.recent.map(key);
  const same = voice ? suggest(byVoice(library.songs, voice).map((s) => ({ ...s, mood: s.id, by: s.id })), { recent: done, sky: skyNow(), seed: Date.now(), most: most / 2 }).map((s) => library.songs.find((o) => o.id === s.id)) : [];
  return [...same, ... suggest(library.songs, { heard: { ...moodCounts(), ...(current.mood && { [current.mood]: 20 }) }, recent: kept.recent.map(key), sky: skyNow(), seed: Date.now(), most: most * 2 }).filter((s) => !same.includes(s))].slice(0, most);
}
const next = () => step(1);
/** Two tracks each from a few free records: no YouTube, so no adverts. */
async function free() {
  measure(); // while the click still counts, so the browser lets sound start
  const turn = turnNo, taste = moodCounts(), done = kept.recent.map((r) => r.id);
  const some = library.records.filter((r) => !done.includes(r.id)).map((r) => [Math.random() * (2 + Math.min(4, taste[r.mood] ?? 0)), r]).sort((a, b) => b[0] - a[0]).slice(0, 8).map(([, r]) => r);
  const tracks = (await Promise.all(some.map((r) => sides(r).then((all) => all.slice(0, 2), () => [])))).flat();
  if (turn !== turnNo) return;
  if (tracks.length) play(tracks[0], tracks);
  else toast("The free records did not answer. The radio has no adverts either.");
}
function tonight() {
  const picks = suggest(library.songs, { heard: moodCounts(), recent: kept.recent.map(key), sky: skyNow(), seed: Date.now(), most: 20 });
  if (picks.length) play(picks[0], picks);
  else play(STATIONS[0], STATIONS);
}

const art = (it) => (it.kind === "song" && it.id ? `https://i.ytimg.com/vi/${it.id}/mqdefault.jpg` : it.kind === "track" || it.kind === "record" ? `https://archive.org/cors/${it.id}/__ia_thumb.jpg` : null);
let slow; // the turn that has kept us waiting long enough to be an advert
addEventListener("pointerdown", () => youtubeApi().catch(() => {}), { once: true }); // ready before the first song is picked
const NOTES = { waiting: "Finding it", paused: "Paused", lost: "Off the air tonight. Try the next one." };
function draw() {
  const going = state === "playing" || state === "waiting";
  const live = current?.kind === "station" && going;
  const [strong, span] = $("now").children;
  let title = current?.title ?? "Nothing on yet", note = current ? (state === "waiting" && current.kind === "song" ? slow === turnNo ? "An advert is playing. Press Skip in the player." : "Starting on YouTube. An advert may come first." : NOTES[state]) ?? current.by ?? "" : "Pick a record, or turn the radio on.";
  if (live && onDial() && !listen(kept.needle, dial().length).clear) [title, note] = ["Static", "Keep turning."];
  if (strong.textContent !== title) strong.textContent = title;
  if (span.textContent !== note) span.textContent = note;
  document.title = going ? `${title}, Nightshift` : "Nightshift: a club for the late hours";
  $("power").textContent = going ? "Pause" : "Play";
  $("tonight").hidden = going;
  $("like").disabled = !current;
  const mine = current && liked(current);
  $("like").setAttribute("aria-pressed", Boolean(mine));
  $("like").textContent = mine ? "Kept" : "Keep";
  const picture = current && art(current);
  $("cover").hidden = !picture;
  if (picture && $("cover").getAttribute("src") !== picture) $("cover").src = picture;
  document.documentElement.style.setProperty("--needle", kept.needle);
  const names = dial(), clear = names.length ? listen(kept.needle, names.length).clear : 0, lit = names[listen(kept.needle, names.length || 1).n];
  $("tune").value = kept.needle;
  $("tune").setAttribute("aria-valuetext", clear && lit ? lit.title : "Static");
  [...$("names").children].forEach((li, n) => li.classList.toggle("here", clear > 0 && names[n] === lit));
  room?.set({ playing: state === "playing", radio: current?.kind === "station", needle: kept.needle, volume: kept.volume, tempo: TEMPO[current?.mood] ?? 112 });
  if (draw.lit !== live) room?.dial(names.map((s) => s.title), (draw.lit = live));
}
$("power").addEventListener("click", toggle);
$("before").addEventListener("click", () => step(-1));
$("after").addEventListener("click", next);
$("tonight").addEventListener("click", tonight);
$("like").addEventListener("click", () => {
  kept.likes = liked(current) ? kept.likes.filter((l) => key(l) !== key(current)) : [item(current), ...kept.likes];
  if (!keep()) toast("This browser is not letting anything be saved.");
  stampCheck();
  draw();
  if (view === "library" && mood === "kept") shelves();
});
$("volume").addEventListener("input", (event) => {
  kept.volume = +event.target.value;
  mix();
  draw();
  keep();
});
setInterval(() => {
  const song = current?.kind === "song", total = song ? youtubePlayer?.getDuration?.() : current?.kind === "track" ? deck.duration : 0;
  $("seek").hidden = !(total > 0 && total < 36000);
  if ($("seek").hidden || $("seek").matches(":active")) return;
  const time = song ? youtubePlayer.getCurrentTime() : deck.currentTime, say = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  $("seek").value = (time / total) * 1000;
  $("seek").setAttribute("aria-valuetext", `${say(time)} of ${say(total)}`);
}, 1000);
$("seek").addEventListener("change", (event) => {
  const part = event.target.value / 1000;
  if (current?.kind === "song") youtubePlayer.seekTo(part * youtubePlayer.getDuration(), true);
  else if (current?.kind === "track") deck.currentTime = part * deck.duration;
});
if ("mediaSession" in navigator) for (const [name, act] of [["play", toggle], ["pause", toggle], ["nexttrack", next], ["previoustrack", () => step(-1)]]) navigator.mediaSession.setActionHandler(name, act);
addEventListener("keydown", (event) => {
  if (event.target.closest("input, textarea, button, a") || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === " ") toggle();
  else if (event.key === "n") next();
  else if (event.key === "/") $("q").focus();
  else return;
  event.preventDefault();
});

// The dial
let settle;
function needle(value) {
  kept.needle = Math.min(100, Math.max(0, value));
  mix();
  draw();
}
function turn(value) {
  needle(value);
  clearTimeout(settle);
  settle = setTimeout(() => {
    keep();
    const to = tuned();
    if (to && listen(kept.needle, dial().length).clear && !(current && key(to) === key(current) && ["playing", "waiting"].includes(state))) play(to, dial());
  }, 450);
}
const scale = document.querySelector(".scale");
const point = (event) => {
  const box = $("names").getBoundingClientRect();
  turn(((event.clientX - box.left) / box.width) * 100);
};
scale.addEventListener("pointerdown", (event) => {
  scale.setPointerCapture(event.pointerId);
  const n = event.target.dataset.n;
  if (n) turn(place(+n, dial().length));
  else point(event);
});
scale.addEventListener("pointermove", (event) => scale.hasPointerCapture(event.pointerId) && event.movementX && point(event));
$("tune").addEventListener("input", (event) => turn(+event.target.value));
$("tune").addEventListener("keydown", (event) => {
  const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key], total = dial().length;
  if (!by || !total) return;
  event.preventDefault();
  turn(place((listen(kept.needle, total).n + by + total) % total, total));
});
function chips(box, options, chosen, act) {
  box.replaceChildren(...options.map(([value, name]) => {
    const b = button(name, () => {
      act(value);
      [...box.children].forEach((other) => other.setAttribute("aria-pressed", other === b));
    });
    b.setAttribute("aria-pressed", value === chosen);
    return b;
  }));
}
function radioPage() {
  const has = new Set(library.stations.map((s) => s.mood));
  chips($("bands"), [["", "Our dial"], ...(kept.likes.some((l) => l.kind === "station") ? [["kept", "Kept"]] : []), ...Object.entries(MOODS).filter(([m]) => has.has(m))], band, (value) => {
    band = value;
    names();
  });
  names();
}
function names() {
  const all = dial();
  $("names").replaceChildren(...all.map((s, n) => {
    const spot = place(n, all.length), li = el("li", s.title, { className: spot > 78 ? "left" : "", title: s.title });
    li.style.setProperty("--at", spot);
    li.style.setProperty("--row", n % 8);
    li.dataset.n = n;
    return li;
  }));
  const wide = band === "kept" ? all : band ? library.stations.filter((s) => s.mood === band) : library.stations;
  $("stations").replaceChildren(...wide.slice(0, 60).map((s) => row(s, wide)));
  if (onDial()) kept.needle = place(all.findIndex((s) => key(s) === key(current)), all.length);
  draw.lit = null;
  draw();
}

// Records: rows, search and the shelf
const mark = (node, it) => {
  node.dataset.key = key(it);
  if (current && key(it) === key(current)) node.classList.add("here");
  return node;
};
const from = (it) => (it.kind === "station" ? it.place : it.by) ?? "";
function row(it, among) {
  const li = mark(el("li"), it), main = button(null, () => (it.kind === "record" ? open(it) : play(it, among)));
  main.append(el("b", it.title), el("small", from(it)));
  li.append(main);
  return li;
}
function card(it, among) {
  const b = mark(button(null, () => (it.kind === "record" ? open(it) : it.kind === "song" && among.found ? alone(it) : play(it, among)), { className: "card" }), it), picture = art(it);
  const face = el("span", picture ? null : it.title, { className: picture ? "art" : `art wave i${[...it.title].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 5}` });
  if (picture) face.append(el("img", null, { src: picture, alt: "", loading: "lazy", decoding: "async" }));
  if (!picture) face.setAttribute("aria-hidden", "true");
  b.append(face, el("b", it.title), el("small", from(it)));
  return b;
}
/** From a search or a single pick, carry on with what goes well instead of the next search result. */
const alone = (it) => {
  play(it, [it]);
  if (it.kind === "song" && !it.list) queue = [it, ...follow(14)];
};
function group(title, items, { note, more, wall } = {}) {
  if (!items.length) return [];
  const head = el("div", null, { className: "head" });
  head.append(el("h3", title));
  if (more) head.append(more);
  const box = el("div", null, { className: wall ? "wall" : "shelf" });
  box.append(...items.map((it) => card(it, items)));
  return [head, ...(note ? [el("p", note)] : []), box];
}
let mood = "";
let deal = new Date().toDateString();
function shelves() {
  chips($("moods"), [["", "Everything"], ["next", "Up next"], ["kept", "Kept"], ["free", "No adverts"], ...Object.entries(MOODS)], mood, (value) => {
    mood = value;
    rows();
  });
  if ($("q").value.trim()) look($("q").value.trim());
  else rows();
}
const shuffled = (items, most) => suggest(items, { sky: "day", seed: deal + mood, most: Infinity }).slice(0, most);
function rows() {
  const box = $("rows"), taste = moodCounts(), sky = skyNow();
  if (mood === "kept") return box.replaceChildren(...shelf());
  if (mood === "next") {
    const coming = el("ul", null, { className: "list" });
    coming.append(...queue.slice(at + 1, at + 40).map((it) => row(it, queue)));
    return box.replaceChildren(el("h3", current ? `After ${current.title}` : "Nothing is lined up"), queue.length > at + 1 ? coming : el("p", current ? "When this ends, something that goes with it will follow." : "Play something, and what follows shows here."));
  }
  if (mood === "free")
    return box.replaceChildren(
      el("h3", "Nothing here plays adverts from YouTube"),
      el("p", "Records their makers give away, and live radio. A station may still read its own."),
      button("Play a free mix", free, { className: "solid", style: "margin-top: 16px" }),
      ...group("On the radio", shuffled(library.stations, 14)),
      ...Object.keys(MOODS).flatMap((m) => group(MOODS[m], library.records.filter((r) => r.mood === m).slice(0, 40))),
    );
  if (mood) {
    let most = 24;
    const all = library.songs.filter((s) => s.mood === mood), songs = all.filter((s) => !s.long), wall = el("div", null, { className: "wall" });
    const more = button("Show more", () => {
      most += 24;
      fill();
    }, { className: "solid" });
    const fill = () => {
      wall.replaceChildren(...songs.slice(0, most).map((s) => card(s, songs)));
      more.hidden = most >= songs.length;
    };
    fill();
    const played = button("Play them mixed", () => mixed(songs), { className: "plain" });
    const head = el("div", null, { className: "head" });
    head.append(el("h3", "Most loved"), played);
    return box.replaceChildren(head, wall, more, ...group("Long plays, an hour or more", all.filter((s) => s.long).slice(0, 24)), ...group("On the radio", library.stations.filter((s) => s.mood === mood)), ...group("Free records, from start to end", library.records.filter((r) => r.mood === mood)));
  }
  const best = Object.entries(taste).sort((a, b) => b[1] - a[1])[0]?.[0];
  const order = Object.keys(MOODS).map((m, n) => [m, (taste[m] ?? 0) * 2 - n / 20]).sort((a, b) => b[1] - a[1]).map(([m]) => m);
  const shelfOf = (m) => {
    const top = library.songs.filter((s) => s.mood === m && !s.long);
    return group(MOODS[m], suggest(top, { seed: deal + m, sky, most: 12, alike: 12 }), {
      more: button("See all", () => {
        mood = m;
        shelves();
        $("sheet").scrollTo(0, 0);
      }, { className: "plain", ariaLabel: `See all ${MOODS[m]}` }),
    });
  };
  const end = el("span");
  box.replaceChildren(
    ...group("For tonight", suggest(library.songs, { heard: taste, recent: kept.recent.slice(0, 30).map(key), sky, seed: deal, most: 14 }), {
      note: best ? `Because you keep coming back to ${MOODS[best]}.` : "Picked for this hour. It learns as you listen.",
      more: button("Deal again", () => {
        deal = String(Date.now());
        rows();
      }, { className: "plain" }),
    }),
    ...singers(),
    ...group("Played lately", kept.recent.slice(0, 14)),
    ...group("Tune in", suggest(library.stations.map((s) => ({ ...s, by: s.title })), { heard: taste, sky, seed: deal, most: 12 }).map((s) => library.stations.find((o) => o.id === s.id))),
    ...group("A whole record", shuffled(library.records, 12), { note: "Given away free by the people who made them." }),
    end,
  );
  // The shelves further down follow one by one, so a slow phone opens the page at once.
  const rest = () => {
    if (!end.isConnected || !order.length) return;
    end.before(...shelfOf(order.shift()));
    setTimeout(rest, 16);
  };
  setTimeout(rest, 16);
}
const mixed = (songs) => {
  const all = songs.map((s) => [Math.random(), s]).sort((a, b) => a[0] - b[0]).map(([, s]) => s);
  if (all.length) play(all[0], all);
};
function singers() {
  const box = el("div", null, { className: "voices" });
  box.append(...VOICES.map((voice, n) => button(voice, () => singer(voice), { className: `i${n % 5}` })));
  return [el("h3", "By voice"), box];
}
function singer(voice) {
  const songs = byVoice(library.songs, voice), wall = el("div", null, { className: "wall" }), head = el("div", null, { className: "head" });
  head.append(el("h3", voice), button("Back to records", rows, { className: "plain" }));
  let most = 24;
  const more = button("Show more", () => fill((most += 24)), { className: "solid" });
  const fill = () => {
    wall.replaceChildren(...songs.slice(0, most).map((s) => card(s, songs)));
    more.hidden = most >= songs.length;
  };
  fill();
  $("rows").replaceChildren(head, el("p", `${songs.length} songs`), button("Play them mixed", () => mixed(songs), { className: "solid" }), wall, more, ...group(`${voice} on the radio`, search(library.stations, voice)));
  $("sheet").scrollTo(0, 0);
}
function shelf() {
  const form = el("form"), said = el("p", null, { role: "status" }), link = el("input", null, { id: "link", inputMode: "url", autocomplete: "off", placeholder: "https://youtu.be/" }), pair = el("div", null, { className: "pair" });
  pair.append(link, el("button", "Put it here", { className: "solid" }));
  form.append(el("label", "Paste a YouTube link, a song or a playlist", { htmlFor: "link" }), pair, said);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const found = youtube(link.value);
    if (!found) return void (said.textContent = "That is not a YouTube song or playlist link.");
    if (liked({ kind: "song", ...found })) return void (said.textContent = "It is already here.");
    said.textContent = "Reading the label";
    const url = found.id ? `https://www.youtube.com/watch?v=${found.id}` : `https://www.youtube.com/playlist?list=${found.list}`;
    let label = { title: "Untitled" };
    try {
      const reply = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`);
      if ([400, 401, 403, 404].includes(reply.status)) return void (said.textContent = "That one is private, removed or closed to other sites.");
      label = await reply.json();
      if (!label.title) return void (said.textContent = "That one is no longer on YouTube.");
    } catch {
      // The song can still play, it only has no label.
    }
    kept.likes.unshift(item({ kind: "song", ...found, title: label.title, by: label.author_name }));
    if (!keep()) toast("This browser is not letting anything be saved.");
    stampCheck();
    rows();
    $("link").focus();
  });
  const all = el("ul", null, { className: "list" });
  all.append(...kept.likes.map((it) => {
    const li = row(it, kept.likes);
    li.append(button("Remove", () => {
      kept.likes = kept.likes.filter((l) => l !== it);
      keep();
      rows();
      draw();
      $("link").focus();
    }, { className: "plain", ariaLabel: `Remove ${it.title}` }));
    return li;
  }));
  if (!kept.likes.length) return [form, el("p", "Nothing kept yet. Press Keep while something plays, or paste a link.")];
  const send = button("Copy a link to this shelf", () => {
    copy(send, `${here}#mix=${pack(kept.likes.slice(0, 60).map(sendable))}`);
    stamp("posted");
  }, { className: "plain" });
  return [form, all, send];
}
async function open(record) {
  if (view !== "library") {
    history.pushState(null, "", "#library");
    route();
  }
  const box = $("rows"), head = el("div", null, { className: "head" }), tracks = el("ul", null, { className: "list" });
  head.append(el("h3", record.title), button("Back to records", rows, { className: "plain" }));
  tracks.append(el("li", "Taking it out of the sleeve"));
  const by = el("p", record.by);
  if (/^https?:\/\/creativecommons\.org\//.test(record.licence ?? "")) by.append(". ", el("a", "Licence", { href: record.licence }));
  box.replaceChildren(head, by, tracks);
  $("sheet").scrollTo(0, 0);
  const files = await sides(record).catch(() => []);
  if (!tracks.isConnected) return;
  tracks.replaceChildren(...(files.length ? files.map((f) => row(f, files)) : [el("li", "This sleeve is empty tonight. Try another.")]));
  if (files.length) play(files[0], files);
}
async function sides(record) {
  const { files = [] } = await (await fetch(`https://archive.org/metadata/${encodeURIComponent(record.id)}`)).json();
  return files
    .filter((f) => /\.mp3$/i.test(f.name) && !/64kb|sample/i.test(f.name + f.format))
    .sort((a, b) => (parseInt(a.track) || 0) - (parseInt(b.track) || 0) || a.name.localeCompare(b.name))
    .map((f) => item({ kind: "track", id: record.id, file: f.name, title: f.title || f.name.replace(/\.mp3$/i, "").replace(/[_-]+/g, " "), by: record.by, mood: record.mood }))
    .filter(Boolean)
    .slice(0, 60);
}

let looking;
$("find").addEventListener("submit", (event) => {
  event.preventDefault();
  look($("q").value.trim());
});
$("q").addEventListener("input", () => {
  clearTimeout(looking);
  looking = setTimeout(() => look($("q").value.trim()), 250);
});
let lookNo = 0;
async function look(asked) {
  clearTimeout(looking);
  const no = ++lookNo;
  $("library").classList.toggle("asking", Boolean(asked));
  $("library-name").textContent = asked ? `“${asked}”` : "Records";
  if (!asked) return view === "library" && rows();
  if (view !== "library") {
    history.pushState(null, "", "#library");
    route();
  }
  // Unknown words, or ones in Hindi letters, are matched to the nearest the library knows.
  const typed = asked;
  if (search(library.songs, asked, 3).length < 3 && !search(library.stations, asked, 1).length) asked = correct(library.songs, asked);
  const voices = VOICES.filter((v) => search([{ title: v }], asked).length);
  const songs = search([...library.songs, ...kept.likes.filter((l) => l.kind === "song" && !library.songs.some((s) => s.id === l.id))], asked, 60), stations = search(library.stations, asked, 12), records = search(library.records, asked, 12);
  songs.found = true;
  const show = (far, busy) => {
    const out = el("p"), more = el("a", `Look for “${typed}” on YouTube`, { href: `https://www.youtube.com/results?search_query=${encodeURIComponent(typed)}`, target: "_blank", rel: "noopener" });
    out.append(more, ", then paste its link under Kept.");
    const none = !songs.length && !stations.length && !records.length && !far.length;
    $("rows").replaceChildren(
      ...(asked !== typed ? [el("p", `Showing “${asked}”`)] : []),
      ...(voices.length ? [Object.assign(el("div", null, { className: "voices" }))] : []),
      ...(none ? [el("p", busy ? "Looking further out" : "Nothing here by that name.")] : []),
      ...group("Songs", songs, { wall: true }),
      ...group("Stations", [...stations, ...search(far.filter((f) => f.kind === "station"), asked)]),
      ...group("Free records", [...records, ...far.filter((f) => f.kind === "record")]),
      out,
    );
    $("rows").querySelector(".voices")?.append(...voices.map((voice, n) => button(voice, () => singer(voice), { className: `i${n % 5}` })));
  };
  show([], true);
  if (asked.length < 3) return;
  await new Promise((done) => setTimeout(done, 450));
  if (no !== lookNo) return;
  const have = new Set([...library.stations, ...library.records].map((x) => x.id));
  const far = (await Promise.all([
    fetch(`https://de1.api.radio-browser.info/json/stations/search?${new URLSearchParams({ name: asked, is_https: "true", hidebroken: "true", order: "clickcount", reverse: "true", limit: "14" })}`).then((r) => r.json()).then((all) => all.map((r) => item({ kind: "station", id: r.stationuuid, title: r.name.trim().slice(0, 60), url: r.url_resolved || r.url, by: r.country }) && { kind: "station", id: r.stationuuid, title: r.name.trim().slice(0, 60), url: r.url_resolved || r.url, by: r.country, place: r.country })),
    fetch(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(`mediatype:audio AND collection:netlabels AND licenseurl:*creativecommons* AND (${asked.replace(/[^\p{L}\p{N} ]/gu, " ")})`)}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=licenseurl&sort[]=downloads+desc&rows=12&output=json`).then((r) => r.json()).then((r) => r.response.docs.map((d) => ({ kind: "record", id: d.identifier, title: String(d.title).slice(0, 90), by: String([d.creator ?? ""].flat()[0]).slice(0, 60), licence: d.licenseurl }))),
  ].map((ask) => ask.catch(() => [])))).flat().filter((f) => f && f.title && !have.has(f.id) && (f.kind === "record" || /^https:/.test(f.url)));
  if (no === lookNo && view === "library" && $("q").value.trim() === typed) show(far, false);
}

// The lights
const LABELS = { rain: "Rain", fan: "Fan", crickets: "Crickets", train: "Night train" };
const faders = Object.fromEntries(SOUNDS.filter((kind) => LABELS[kind]).map((kind) => {
  const label = el("label", LABELS[kind]), input = el("input", null, { type: "range", min: 0, max: 100, value: 0 });
  input.addEventListener("input", () => {
    level(kind, (input.value / 100) ** 1.6 * quiet);
    room?.set({ [kind]: input.value / 100 });
    if (+input.value) stamp(kind);
  });
  label.append(input);
  $("faders").append(label);
  return [kind, input];
}));
const fade = (kind, value) => {
  faders[kind].value = value;
  faders[kind].dispatchEvent(new Event("input"));
};
for (const [value, name] of [["", "What the clock says"], ["dawn", "Dawn"], ["day", "Day"], ["dusk", "Dusk"], ["night", "Night"], ["late", "Past midnight"]]) {
  const label = el("label"), input = el("input", null, { type: "radio", name: "sky", value, checked: value === kept.sky });
  label.append(input, name);
  $("sky").append(label);
}
$("sky").addEventListener("change", (event) => {
  kept.sky = event.target.value;
  keep();
  clock();
});
for (const [value, name] of [["green", "Green and ice"], ["indigo", "Ice and blue"], ["ochre", "Amber and ember"], ["plum", "Red and amber"]]) {
  const label = el("label"), input = el("input", null, { type: "radio", name: "paint", value, checked: value === kept.paint });
  label.append(input, name);
  $("paint").append(label);
}
$("paint").addEventListener("change", (event) => {
  kept.paint = event.target.value;
  keep();
  room?.paint(kept.paint);
});
$("lamp").addEventListener("change", (event) => {
  room?.set({ lamp: event.target.checked });
  if (!event.target.checked) stamp("dark");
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
      for (const kind in faders) level(kind, (faders[kind].value / 100) ** 1.6 * quiet);
    }
    if (left > 0) return;
    clearInterval(bed);
    if (["playing", "waiting"].includes(state)) toggle();
    for (const kind in faders) if (+faders[kind].value) fade(kind, 0);
    $("lamp").checked = false;
    room?.set({ lamp: false });
    document.querySelector("[name=sleep]").checked = true;
    quiet = 1;
  }, 1000);
});

// The diary
const when = (time) => new Date(time).toLocaleString("en-IN", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
const onNow = () => (current && state !== "off" ? item(current) : null);
$("write").addEventListener("submit", (event) => {
  event.preventDefault();
  const entry = page({ text: $("text").value.trim(), at: Date.now(), play: onNow() });
  if (!entry) return;
  kept.nights.unshift(entry);
  if (!keep()) {
    kept.nights.shift();
    return void ($("with").textContent = "This browser is not letting the diary be saved. Copy your words first.");
  }
  $("text").value = "";
  stampCheck();
  nights();
});
function nights() {
  $("with").textContent = onNow() ? `${onNow().title} will be kept with it.` : "Put something on, and it is kept with the page.";
  $("nights").replaceChildren(...kept.nights.map((night) => {
    const li = el("li"), actions = el("p", null, { className: "keep" });
    if (night.play) actions.append(button(`Play ${night.play.title}`, () => play(night.play), { className: "plain" }));
    const send = button("Copy a link for a friend", () => {
      copy(send, `${here}#night=${pack({ ...night, ...(night.play && { play: sendable(night.play) }) })}`);
      stamp("posted");
    }, { className: "plain" });
    const tear = button("Tear out", () => {
      if (tear.textContent === "Tear out") return void (tear.textContent = "Tear out for good?");
      kept.nights = kept.nights.filter((other) => other !== night);
      keep();
      nights();
      $("text").focus();
    }, { className: "plain" });
    actions.append(send, tear);
    li.append(el("time", when(night.at)), el("p", night.text), actions);
    return li;
  }));
}
$("save").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(kept, null, 1)], { type: "application/json" }));
  el("a", null, { href: url, download: "nightshift.json" }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$("load").addEventListener("change", async (event) => {
  try {
    const other = tidy(JSON.parse(await event.target.files[0].text()));
    const join = (mine, theirs, name) => [...mine, ...theirs.filter((t) => !mine.some((m) => name(m) === name(t)))];
    kept.likes = join(kept.likes, other.likes, key);
    kept.nights = join(kept.nights, other.nights, (n) => n.at + n.text).sort((a, b) => b.at - a.at);
    for (const field of ["heard", "places", "stamps"]) kept[field] = { ...other[field], ...kept[field] };
    keep();
    toast("Everything from the copy is here.");
    route();
    draw();
  } catch {
    toast("That file is not a Nightshift copy.");
  }
  event.target.value = "";
});

// Stamps
const abroad = () => Object.keys(kept.places).length;
const genres = () => Object.keys(moodCounts()).length;
const STAMPS = [
  ["signal", "On air", "First signal", "Listen to a station", () => kept.heard["all station"]],
  ["groove", "33", "First record", "Hear one free record", () => kept.heard["all track"]],
  ["ghazal", "Irshad", "Ghazal night", "Hear three ghazals", () => kept.heard.ghazal >= 3],
  ["old", "1957", "Old gold", "Hear three old Hindi songs", () => kept.heard.old >= 3],
  ["three", "3", "Three countries", "Hear radio from three countries", () => abroad() >= 3],
  ["ten", "10", "Ten countries", "Hear radio from ten countries", () => abroad() >= 10],
  ["moods", "8", "All weathers", "Hear eight kinds of music", () => genres() >= 8],
  ["shelf", "25", "Full shelf", "Keep twenty five things", () => kept.likes.length >= 25],
  ["rain", "Rain", "Monsoon", "Bring the rain"],
  ["train", "12:40", "Night train", "Send a train along the back wall"],
  ["dark", "Off", "Lights out", "Switch the lasers off"],
  ["cat", "Spin", "Mirror ball", "Touch what hangs over the floor"],
  ["page", "No. 1", "First page", "Write down a night", () => kept.nights.length],
  ["week", "7", "Seven nights", "Write on seven different days", () => new Set(kept.nights.map((n) => new Date(n.at).toDateString())).size >= 7],
  ["posted", "Post", "Posted", "Send a friend a page or a shelf"],
  ["small", "2 am", "Small hours", "Be here between one and four", () => [1, 2, 3].includes(new Date().getHours())],
];
function stamp(id) {
  if (kept.stamps[id] || !STAMPS.some(([s]) => s === id)) return;
  kept.stamps[id] = Date.now();
  keep();
  toast(`New stamp: ${STAMPS.find(([s]) => s === id)[2]}`);
  room?.stamps(Object.keys(kept.stamps).length);
  if (view === "stamps") book();
}
const stampCheck = () => STAMPS.forEach(([id, , , , earned]) => earned?.() && stamp(id));
function book() {
  const got = STAMPS.filter(([id]) => kept.stamps[id]).length;
  $("tally").textContent = `${got} of ${STAMPS.length} in the book.`;
  $("book").replaceChildren(...[...STAMPS].sort((a, b) => Boolean(kept.stamps[b[0]]) - Boolean(kept.stamps[a[0]])).map(([id, face, name, how], n) => {
    const li = el("li", null, { className: kept.stamps[id] ? "got" : "" }), box = el("div", null, { className: "stamp" });
    box.append(el("span", kept.stamps[id] ? face : "?", { className: `i${n % 5}` }));
    box.setAttribute("aria-hidden", "true");
    if (!kept.stamps[id]) box.firstChild.className = "";
    li.append(box, el("b", name), el("small", kept.stamps[id] ? new Date(kept.stamps[id]).toLocaleDateString("en-IN", { day: "numeric", month: "long" }) : how));
    return li;
  }));
}

// A link someone sent
function letter(sent) {
  if (sent.kind === "mix") {
    const songs = el("ul", null, { className: "list" });
    songs.append(...sent.songs.map((s) => row(s, sent.songs)));
    return $("letter").replaceChildren(el("h2", "Someone sent you their shelf"), songs, button("Keep all of these", () => {
      kept.likes.push(...sent.songs.filter((s) => !liked(s)));
      keep();
      mood = "kept";
      location.hash = "library";
      stampCheck();
    }));
  }
  $("letter").replaceChildren(el("h2", "Someone sent you a night"), el("time", when(sent.at)), el("p", sent.text), ...(sent.play ? [button(`Play ${sent.play.title}`, () => play(sent.play))] : []), el("a", "Write one back", { href: "#diary", className: "plain" }));
}

let view = "room";
const PAGES = { library: shelves, radio: radioPage, diary: nights, stamps: book, window: () => {} };
function route() {
  const sent = unpack(location.hash), asked = { songs: "library", rain: "window" }[location.hash.slice(1)] ?? location.hash.slice(1);
  view = sent ? "letter" : PAGES[asked] ? asked : document.body.classList.contains("flat") ? "library" : "room";
  $("sheet").hidden = view === "room";
  for (const section of document.querySelectorAll("#sheet > section")) section.hidden = section.id !== view;
  for (const link of document.querySelectorAll("body > nav a")) link.toggleAttribute("aria-current", link.hash === `#${view}`);
  if (sent) letter(sent);
  else PAGES[view]?.();
  $("sheet").scrollTo(0, 0);
  room?.go(view === "letter" ? "diary" : view);
}
addEventListener("hashchange", route);
addEventListener("popstate", route);

function clock() {
  const now = new Date();
  $("clock").textContent = now.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  $("line").textContent = hour(now.getHours())[1];
  if (room && clock.sky !== skyNow()) room.sky((clock.sky = skyNow()));
}

$("volume").value = kept.volume;
clock();
setInterval(clock, 10000);
route();
draw();
stampCheck();

fetch("library.json").then((r) => r.json()).then((book) => {
  const tag = (kind) => (x) => ({ kind, ...x, genre: MOODS[x.mood] });
  library.songs = book.songs.filter((s) => !kept.shut.includes(s.id)).map(tag("song"));
  library.records = book.records.map(tag("record"));
  const ours = new Set(STATIONS.flatMap((s) => [s.id, s.title.toLowerCase()]));
  library.stations = [...STATIONS.map(tag("station")), ...book.stations.filter((s) => !ours.has(s.id) && !ours.has(s.name.toLowerCase())).map(({ name, ...s }) => ({ kind: "station", title: name, by: s.place, ...s, genre: MOODS[s.mood] }))];
  route();
  // Index the songs a few at a time, so the first search is quick on a slow phone.
  const index = (n) => n < library.songs.length && setTimeout(() => (search(library.songs.slice(n, n + 300), "a"), index(n + 300)), 30);
  index(0);
}).catch(() => toast("The library did not open. The radio still works."));

import("./room.js").then(async ({ createRoom }) => {
  await document.fonts.load("600 34px Jost").catch(() => {});
  await document.fonts.load("800 34px Shoulders").catch(() => {});
  room = createRoom($("room-view"), Object.fromEntries([...document.querySelectorAll("[data-spot]")].map((a) => [a.dataset.spot, a])), {
    calm,
    pick(name) {
      if (name === "cat") stamp("cat");
      else if (name === "lamp") $("lamp").click();
      else location.hash = name;
    },
  });
  if (bands) room.listen(bands);
  room.paint(kept.paint);
  if (current) room.sleeve(art(current), current.title);
  room.stamps(Object.keys(kept.stamps).length);
  draw.lit = null;
  clock();
  draw();
  room.go(view === "letter" ? "diary" : view);
}).catch(() => (document.body.classList.add("flat"), view === "room" && route())); // no 3D on this device: the pages still do everything

if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js");
