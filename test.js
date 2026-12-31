import assert from "node:assert/strict";
import test from "node:test";
import { byVoice, correct, dice, hour, item, key, listen, MOODS, pack, page, place, roman, search, sendable, suggest, unpack, youtube } from "./lib.js";
import { readFileSync } from "node:fs";
import { clean, era, feed, isLong, isMusic } from "./scripts/gather.mjs";
import { STATIONS } from "./stations.js";

test("the needle finds every station and static between them", () => {
  STATIONS.forEach((_, n) => assert.deepEqual(listen(place(n, 16), 16), { n, clear: 1 }));
  assert.equal(listen((place(0, 16) + place(1, 16)) / 2, 16).clear, 0);
  assert.equal(listen(0, 16).n, 0);
  assert.equal(listen(100, 16).n, 15);
});
test("YouTube links of every kind, and nothing else", () => {
  const id = "jfKfPfyJRdk";
  for (const link of [id, `https://youtu.be/${id}?si=x`, `youtube.com/watch?v=${id}&t=3`, `https://music.youtube.com/watch?v=${id}&list=RDx`, `https://www.youtube.com/live/${id}`]) assert.deepEqual(youtube(link), { id });
  assert.deepEqual(youtube("https://www.youtube.com/playlist?list=PL1234567890abc"), { list: "PL1234567890abc" });
  for (const bad of ["", "hello", `https://evil.test/watch?v=${id}`, "https://youtube.com/watch?v=<b>", "javascript:alert(1)"]) assert.equal(youtube(bad), null);
});
test("shared links survive the trip and drop anything odd", () => {
  const songs = [{ kind: "song", id: "jfKfPfyJRdk", title: "रात के गाने" }];
  assert.deepEqual(unpack(`#mix=${pack(songs)}`), { kind: "mix", songs });
  assert.deepEqual(unpack(`#mix=${pack([{ id: "jfKfPfyJRdk", title: "from version one" }])}`).songs[0].kind, "song");
  assert.equal(unpack(`#mix=${pack([{ id: "\"><script>", title: "x" }])}`), null);
  assert.equal(unpack("#mix=!!!!"), null);
  const station = { kind: "station", id: STATIONS[0].id, url: "https://tracker.test/x", title: "Hindi Gold" };
  const night = unpack(`#night=${pack({ text: "Rain.", at: 5, play: station, extra: 1 })}`);
  assert.deepEqual(night, { kind: "night", text: "Rain.", at: 5, play: { kind: "station", id: station.id, title: "Hindi Gold" } });
  assert.equal(page({ text: " ", at: 1 }), null);
});
test("only playable things are let in", () => {
  assert.equal(item({ kind: "station", id: "x", title: "a" }), null);
  assert.equal(item({ kind: "track", id: "../../x", file: "a.mp3", title: "a" }), null);
  assert.equal(item({ kind: "station", id: STATIONS[0].id, url: "http://plain.test", title: "a" }).url, undefined);
  assert.equal(sendable({ kind: "station", url: "https://x" }).url, undefined);
  assert.equal(item(null), null);
});
const library = JSON.parse(readFileSync("library.json", "utf8"));
const songs = library.songs.map((s) => ({ kind: "song", ...s }));
test("the library is whole", () => {
  assert.ok(songs.length > 800 && library.stations.length > 100 && library.records.length > 100);
  for (const list of [library.songs, library.stations, library.records]) for (const it of list) assert.ok(MOODS[it.mood], it.mood);
  for (const s of library.stations) assert.match(s.url, /^https:/);
  assert.equal(new Set(songs.map((s) => s.id)).size, songs.length);
});
test("search needs every word and ignores accents", () => {
  const few = [{ title: "Tum Hi Ho", by: "T-Series" }, { title: "Ho Hi Tum" }, { title: "Café del Mar" }];
  assert.equal(search(few, "tum hi")[0].title, "Tum Hi Ho");
  assert.equal(search(few, "cafe").length, 1);
  assert.equal(search(few, "tum series").length, 1);
  assert.equal(search(few, " ").length, 0);
  assert.equal(search([{ title: "Radio Universitaria" }], "sitar").length, 0);
  for (const singer of ["kishore", "lata", "jagjit", "arijit", "sitar"]) assert.ok(search(songs, singer).length >= 5, singer);
});
test("a misspelt or Hindi search still finds the singer", () => {
  assert.equal(roman("किशोर"), "kishor");
  assert.equal(roman("लता"), "lata");
  for (const [asked, name] of [["kishor kumar", "kishor"], ["arjit singh", "arijit"], ["jagjeet", "jagjit"], ["किशोर कुमार", "kishor"], ["अरिजीत सिंह", "arijit"], ["जगजीत", "jagjit"], ["mangeskar", "mangeshkar"]]) {
    const words = correct(songs, asked);
    assert.ok(words.includes(name), `${asked} became ${words}`);
    assert.ok(search(songs, words).length >= 5, words);
  }
  assert.match(search(songs, correct(songs, "lag ja gale"))[0].title, /^lag ja+ gale/i);
  assert.ok(byVoice(songs, "Kishore Kumar").length >= 20);
});
test("suggestions follow taste, skip what was heard, and hold still for a seed", () => {
  const ask = { heard: { ghazal: 9 }, sky: "day", seed: "a" };
  const first = suggest(songs, ask);
  assert.equal(first.length, 12);
  assert.ok(first.every((s) => !s.long));
  assert.ok(first.filter((s) => s.mood === "ghazal").length >= 4);
  assert.deepEqual(first, suggest(songs, ask));
  const next = suggest(songs, { ...ask, recent: first.map(key) });
  assert.ok(next.every((s) => !first.includes(s)));
  assert.notEqual(dice("a")(), dice("b")());
});
test("titles are cleaned and trailers left out", () => {
  assert.equal(clean("Tum Hi Ho (Official Video) | Aashiqui 2 | T-Series"), "Tum Hi Ho");
  assert.equal(clean("Tom &amp; Jerry 🎵"), "Tom & Jerry");
  assert.equal(clean("Arijit Singh | Muskurane (Full Song) | CityLights"), "Muskurane");
  assert.equal(clean("Sun Saathiya 8K Video | ABCD 2"), "Sun Saathiya");
  assert.equal(clean("Kalank Title Track - Lyrical"), "Kalank Title Track");
  assert.ok(isLong("Best of Lata Mangeshkar - Vol 1") && !isLong("Lag Ja Gale"));
  assert.equal(isMusic("Big Film Trailer"), false);
  const xml = '<title>Videos</title><author><name>Label</name></author><entry><yt:videoId>jfKfPfyJRdk</yt:videoId><title>One | Singer | Film</title><media:statistics views="7"/></entry><entry><yt:videoId>jfKfPfyJRdl</yt:videoId><title>Two Teaser</title></entry>';
  assert.deepEqual(feed(xml, "lofi"), [{ id: "jfKfPfyJRdk", title: "One", also: "Singer Film", by: "Label", mood: "lofi", views: 7 }]);
});
test("old songs are told from new ones by the names on them", () => {
  assert.equal(era({ mood: "hindi", title: "Roop Tera Mastana", also: "Kishore Kumar Rajesh Khanna" }), "old");
  assert.equal(era({ mood: "old", title: "Dil Laga Liya", also: "Preity Zinta Alka Yagnik" }), "hindi");
  assert.equal(era({ mood: "old", title: "Ikkis", also: "Dharmendra 2025" }), "hindi");
  assert.equal(era({ mood: "ghazal", title: "x", also: "Lata" }), "ghazal");
  for (const title of ["roop tera mastana", "ek ladki bheegi", "lag ja gale", "babuji dheere", "kya hua tera"]) assert.ok(search(songs, title).length, title);
});
test("every hour has a line, every station a safe stream", () => {
  for (let h = 0; h < 24; h++) assert.equal(hour(h).length, 2);
  for (const s of STATIONS) assert.match(s.url, /^https:/);
  assert.equal(new Set(STATIONS.map((s) => s.id)).size, STATIONS.length);
});
