import assert from "node:assert/strict";
import test from "node:test";
import { hour, listen, pack, place, unpack, youtube } from "./lib.js";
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
  const songs = [{ id: "jfKfPfyJRdk", title: "रात के गाने" }];
  assert.deepEqual(unpack(`#mix=${pack(songs)}`), { kind: "mix", songs });
  assert.equal(unpack(`#mix=${pack([{ id: "\"><script>", title: "x" }])}`), null);
  assert.equal(unpack("#mix=!!!!"), null);
  const night = unpack(`#night=${pack({ text: "Rain.", at: 5, song: { id: "bad", title: "x" }, station: "Hindi Gold", extra: 1 })}`);
  assert.deepEqual(night, { kind: "night", text: "Rain.", at: 5, song: null, station: "Hindi Gold" });
});
test("every hour has a line, every station a safe stream", () => {
  for (let h = 0; h < 24; h++) assert.equal(hour(h).length, 2);
  for (const s of STATIONS) assert.match(s.url, /^https:/);
  assert.equal(new Set(STATIONS.map((s) => s.id)).size, STATIONS.length);
});
