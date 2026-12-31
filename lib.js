// The parts without a screen or a speaker, so they can be tested.
export const place = (n, total) => ((n + 0.5) / total) * 100;

/** The station nearest to the needle, and how clear it is: 1 on the spot, 0 when only static is left. */
export function listen(needle, total) {
  const n = Math.min(total - 1, Math.max(0, Math.round((needle / 100) * total - 0.5)));
  const away = Math.abs(needle - place(n, total)) / (50 / total);
  return { n, clear: Math.max(0, Math.min(1, 1.35 - away * 1.7)) };
}

/** A YouTube video or playlist id from whatever was pasted. */
export function youtube(text) {
  const raw = text.trim();
  if (/^[\w-]{11}$/.test(raw)) return { id: raw };
  let url;
  try {
    url = new URL(/^https?:/.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  if (!["youtube.com", "youtu.be", "youtube-nocookie.com"].includes(host)) return null;
  const list = url.searchParams.get("list");
  const id = host === "youtu.be" ? url.pathname.slice(1) : url.searchParams.get("v") ?? url.pathname.match(/^\/(?:live|shorts|embed)\/([\w-]{11})/)?.[1];
  if (id && /^[\w-]{11}$/.test(id)) return { id };
  // Mixes (RD…) are made for one signed-in person, so they cannot be played here.
  return list && /^(PL|OL|UU|FL)[\w-]{10,60}$/.test(list) ? { list } : null;
}

export const pack = (data) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(data)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const text = (value, most) => (typeof value === "string" ? value.trim().slice(0, most) : "");
/** One thing that can be played. Files and links may come from strangers, so only known shapes get through. */
export function item(raw) {
  if (!raw || typeof raw !== "object") return null;
  const title = text(raw.title, 140), by = text(raw.by, 80), mood = text(raw.mood, 20), kind = raw.kind ?? "song";
  if (!title) return null;
  const rest = { title, ...(by && { by }), ...(mood && { mood }) };
  if (kind === "song") return /^[\w-]{11}$/.test(raw.id ?? "") ? { kind, id: raw.id, ...rest } : /^(PL|OL|UU|FL)[\w-]{10,60}$/.test(raw.list ?? "") ? { kind, list: raw.list, ...rest } : null;
  if (kind === "station") return /^[\w-]{36}$/.test(raw.id ?? "") ? { kind, id: raw.id, ...(/^https:\/\//.test(raw.url ?? "") && { url: raw.url }), ...rest } : null;
  if (kind === "track") return /^[\w.-]{3,120}$/.test(raw.id ?? "") && text(raw.file, 300) ? { kind, id: raw.id, file: text(raw.file, 300), ...rest } : null;
  return null;
}
export const key = (it) => `${it.kind}:${it.list ?? it.id}${it.file ? `/${it.file}` : ""}`;
/** For a link: without a stream address, so nobody can point a friend's browser at a server of their own. */
export const sendable = (it) => (({ url: _url, ...rest }) => rest)(it);

/** Read a shared link. */
export function unpack(hash) {
  const [, kind, code] = hash.match(/^#(mix|night)=([\w-]{4,60000})$/) ?? [];
  if (!kind) return null;
  try {
    const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))));
    if (kind === "mix") {
      const songs = Array.isArray(data) ? data.slice(0, 60).map(item).filter(Boolean).map(sendable) : [];
      return songs.length ? { kind, songs } : null;
    }
    const night = page(data);
    return night && { kind, ...night, ...(night.play && { play: sendable(night.play) }) };
  } catch {
    return null;
  }
}
/** One page of the diary. */
export function page(raw) {
  if (!text(raw?.text, 1200) || !Number.isFinite(raw.at)) return null;
  const play = item(raw.play ?? raw.song);
  return { text: raw.text.slice(0, 1200), at: raw.at, ...(play && { play }) };
}

const plain = (s) => (/[^\0-\x7f]/.test(s) ? s.normalize("NFD") : s).replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").replace(/ee/g, "i").replace(/oo/g, "u").replace(/aa/g, "a").replace(/ph/g, "f").replace(/w/g, "v"); // Jagjeet and Jagjit, jaa and ja
const LETTERS = { क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n", ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n", त: "t", थ: "th", द: "d", ध: "dh", न: "n", प: "p", फ: "f", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", व: "v", श: "sh", ष: "sh", स: "s", ह: "h", ळ: "l" };
const VOWELS = { अ: "a", आ: "aa", इ: "i", ई: "i", उ: "u", ऊ: "u", ऋ: "ri", ए: "e", ऐ: "ai", ओ: "o", औ: "au", "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ं": "n", "ँ": "n", "ः": "h" };
/** Hindi letters to the spelling most labels use: किशोर becomes kishor. */
export function roman(asked) {
  let out = "";
  const all = [...asked.normalize("NFC")];
  all.forEach((c, n) => {
    if (c === "ं" && all[n + 1] === "ह") return void (out += "ng"); // सिंह
    if (!LETTERS[c]) return void (out += VOWELS[c] ?? (/[\u093c\u094d]/.test(c) ? "" : c));
    const next = all[n + 1] === "\u093c" ? all[n + 2] : all[n + 1], after = all[n + 2];
    out += LETTERS[c];
    // The silent "a" is heard inside a word, but not at its end.
    if (next && LETTERS[next] && !(after && VOWELS[after] && /[\u093e-\u094c]/.test(after) && out.replace(/.*\s/, "").length > 3)) out += "a";
  });
  return out;
}
const kept = new WeakMap();
const face = (it) => {
  if (!kept.has(it)) kept.set(it, [` ${plain(it.title)} `, ` ${plain(`${it.by ?? ""} ${it.also ?? ""} ${it.mood ?? ""} ${it.genre ?? ""} ${it.place ?? ""}`)} `]);
  return kept.get(it);
};
/** How many letters apart two words are, giving up past `most`. */
export function apart(a, b, most) {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    if (Math.min(...next) > most) return most + 1;
    row = next;
  }
  return row[b.length];
}
/** The asked words, each unknown one changed to the nearest word the library knows. */
export function correct(items, asked) {
  const count = new Map();
  for (const it of items) for (const w of face(it).join("").split(" ")) if (w.length > 2) count.set(w, (count.get(w) ?? 0) + 1);
  const known = [...count].filter(([, seen]) => seen > 3).map(([k]) => k); // a word seen once or twice is likely a misspelling itself
  return plain(roman(asked)).trim().split(" ").map((w) => {
    if (w.length < 4 || known.some((k) => k.startsWith(w))) return w;
    const room = w.length > 5 ? 2 : 1;
    let best = w, score = -Infinity;
    for (const [k, seen] of count) {
      if (k[0] !== w[0]) continue;
      const far = apart(w, k, room);
      if (far <= room && Math.log(seen) - far * 3 > score) [best, score] = [k, Math.log(seen) - far * 3];
    }
    return best;
  }).join(" ");
}
/** Things whose name, maker, mood or place holds every word asked for. Names come first, then the well loved. */
export function search(items, asked, most = 24) {
  const words = plain(asked).split(" ").filter(Boolean);
  if (!words.length) return [];
  const hits = [], whole = ` ${words.join(" ")}`;
  for (const it of items) {
    const [title, rest] = face(it);
    let score = title.startsWith(whole) ? 8 : title.includes(whole) ? 4 : 0;
    const all = words.every((w) => {
      if (title.includes(` ${w}`)) return (score += 2);
      return rest.includes(` ${w}`);
    });
    if (all) hits.push([score + Math.log10((it.views ?? 0) + 1) / 2 - (it.long ? 4 : 0), it]);
  }
  return hits.sort((a, b) => b[0] - a[0]).slice(0, most).map(([, it]) => it);
}
export const VOICES = ["Kishore Kumar", "Lata Mangeshkar", "Arijit Singh", "Mohammed Rafi", "Asha Bhosle", "Jagjit Singh", "Shreya Ghoshal", "Kumar Sanu", "Alka Yagnik", "Udit Narayan", "Sonu Nigam", "KK", "A R Rahman", "R D Burman", "Nusrat Fateh Ali", "Atif Aslam", "Rahat Fateh Ali", "Mukesh", "Sunidhi Chauhan", "Mohit Chauhan", "Pritam", "Gulzar", "Diljit Dosanjh", "Anuv Jain", "Seedhe Maut", "Ella Fitzgerald", "John Coltrane", "Nina Simone", "Ludovico Einaudi"];
const SAID = { "Mohammed Rafi": ["mohammed rafi", "mohd rafi", "md rafi", "rafi"], "A R Rahman": ["a r rahman", "ar rahman", "rahman"], "R D Burman": ["r d burman", "rd burman", "pancham"], "Nusrat Fateh Ali": ["nusrat"], "Rahat Fateh Ali": ["rahat"] };
/** Songs that name this singer or composer. */
export const byVoice = (items, voice) => {
  const ways = (SAID[voice] ?? [voice.toLowerCase()]).map((w) => ` ${plain(w)} `);
  return items.filter((it) => !it.long && face(it).some((text) => ways.some((w) => text.includes(w))));
};

export const MOODS = {
  hindi: "New Hindi", old: "Old Hindi", ghazal: "Ghazal and sufi", indie: "Indian indie", punjabi: "Punjabi", south: "South", bengali: "Bengali", raga: "Raga", bhakti: "Bhakti",
  lofi: "Lo-fi", jazz: "Jazz", calm: "Calm", electronic: "Electronic", live: "Live sessions", world: "World",
};
const HOURS = { late: ["ghazal", "lofi", "calm"], dawn: ["bhakti", "raga", "calm"], day: ["hindi", "indie", "punjabi", "electronic"], dusk: ["old", "indie", "jazz"], night: ["old", "ghazal", "lofi", "live"] };
/** The same seed always deals the same order, so a page does not reshuffle while it is being read. */
export function dice(seed) {
  let n = [...String(seed)].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 7);
  return () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** What to play next: moods played most and lately, the hour, some luck, and never what was just heard. */
export function suggest(items, { heard = {}, recent = [], sky = "night", seed = 1, most = 12, alike = most / 2 }) {
  const total = Object.values(heard).reduce((a, b) => a + b, 0), done = new Set(recent), roll = dice(seed), used = {}, out = [];
  const scored = items.filter((it) => !it.long && !done.has(key(it))).map((it) => [(total ? (3 * (heard[it.mood] ?? 0)) / total : 0) + (HOURS[sky].includes(it.mood) ? (total ? 0.5 : 1.2) : 0) + roll() * 1.1, it]).sort((a, b) => b[0] - a[0]);
  for (const [, it] of scored) {
    // Never one maker or one mood all the way down.
    if ((used[it.by] = (used[it.by] ?? 0) + 1) > 2 || (used[it.mood] = (used[it.mood] ?? 0) + 1) > alike) continue;
    if (out.push(it) === most) break;
  }
  return out;
}

/** What the wall clock says about the night. */
export function hour(h) {
  if (h < 1) return ["late", "The last bus has gone."];
  if (h < 3) return ["late", "Most of the street is asleep."];
  if (h < 5) return ["late", "Only you and the watchman."];
  if (h < 7) return ["dawn", "The milk is here before you slept."];
  if (h < 17) return ["day", "It is daytime. The radio does not mind."];
  if (h < 20) return ["dusk", "Lights are coming on."];
  return ["night", "The night shift has started."];
}
