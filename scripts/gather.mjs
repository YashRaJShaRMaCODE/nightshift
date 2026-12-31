// Grows library.json once a day: official YouTube channel feeds, radio stations that answer, and openly licensed records.
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const CHANNELS = {
  hindi: ["UCq-Fj5jknLsUf-MWSy4_brA", "UC56gTxNs4f9xZ7Pa2i5xNzg", "UCFFbwnve3yF62-tVXkTyHqg", "UCJrDMFOdv1I2k8n9oK_V21w", "UCbTLwN10NoCU4WDzLf1JMOA", "UC_A7K2dXFsTMAciGmnNxy-Q", "UCOQZiBbxmbPo3euu6ECwFUA", "UCRm96I5kmb_iGFofE5N691w"],
  old: ["UCP6uH_XlsxrXwZQ4DlqbqPg", "UCvLp-1AuQzan1R1rI1yWWoA", "UCmL1WlDI8UkXDXCXcBQN9CA", "UCZ_OLiS7DkyCg89eV_qQMoQ", "UCtW7qWjpCZ8zps-Cf2NF26w", "UCxtwjNPrymSvS4UD_6HgcxQ"],
  ghazal: ["UCcfQ2IQNVoAb7znCP2dlIqw", "UCZVO0FgGBoF7hWsC9qLCRVQ", "UCPuWgW5k-QLEKrg4_oLbH5Q", "UCVKpBlX4MO-ciuWEk75QV0w"],
  punjabi: ["UCOsyDsO5tIt-VZ1iwjdQmew", "UCxQRUQmsAHA5GMAI4nddx_w", "UClZF7OsrECe3t_ADrjZEh_Q"],
  south: ["UCLbdVvreihwZRL6kwuEUYsA", "UCNApqoVYJbYSrni4YsbXzyQ"],
  bengali: ["UCCPPUrQOQ12l9Xr-B7A351Q"],
  indie: ["UCafUh796DToiY2U3s7X_WTw", "UCTzjnbxgPIHYD0_qDBvNOSQ", "UCXuO_AmrcE16fDoNiq9JZZg", "UCM1VesJtJ9vTXcMLLr_FfdQ", "UCopQ6MjpQC9wOniy9t6PLtw", "UCV9Mdim99sdyd56EqKJ52fg", "UCnwhmXskHJkAbjQN0Xy1Xsw", "UCrr9n20bJqggq4oOV1iOrLg"],
  raga: ["UCWEJt0-LJuRE0seaIMIm2jA"],
  bhakti: ["UCaayLD9i5x4MmIoVZxXSv_g"],
  lofi: ["UCSJ4gkVC6NrvII8umztf0Ow", "UCOxqgCwgOqC2lMqC5PYz_Dg", "UCWzZ5TIGoZ6o-KtbGCyhnhg", "UC0fiLCwTmAukotCXYnqfj0A"],
  jazz: ["UCJhjE7wbdYAae1G25m0tHAA", "UCLd5ucnvGl5A0lohJQWVIsw", "UCTfo_zdInq_QZJIt2Go2H5Q"],
  electronic: ["UC5nc_ZtjKW1htCVZVRxlQAQ", "UC_aEa8K-EOJ3D6gOs7HcyNg", "UCa10nxShhzNrCE1o2ZOPztg", "UCOejpOfbzPudIcFzCsr_8AQ", "UCJ6td3C9QlPO9O_J5dF4ZzA", "UCM9KEEuzacwVlkt9JfJad7g"],
  live: ["UC4eYXhJI4-7wSWc8UNRwD4A", "UC3I2GFN_F8WudD_2jUZbojA", "UC2Qw1dzXDBAZPwS7zm37g8g", "UCPKT_csvP72boVX0XrMtagQ"],
  world: ["UC2pmfLm7iq6Ov1UwYrWYkZA"],
  calm: ["UCjzHeG1KWoonmf9d5KBvSiw", "UCyOfqgtsQaM3S-VZnsYnHjQ", "UC34DbNyD_0t8tnOc5V38Big"],
};
const RADIO = {
  hindi: ["tag=bollywood", "tag=hindi"], old: ["name=retro bollywood", "name=old hindi", "tag=oldies&countrycode=IN", "name=kishore kumar", "name=kishorekumar", "name=mohammed rafi", "name=rafi hit", "name=latamangeshkar", "name=hindi retro", "name=gaane purane", "name=vividh bharati", "name=hindi gold"], ghazal: ["tag=ghazal", "tag=sufi", "name=qawwali", "name=ghazal", "name=sufi soul", "name=air urdu"],
  punjabi: ["tag=punjabi"], south: ["tag=tamil", "tag=telugu", "tag=malayalam", "tag=kannada"], bengali: ["tag=bangla", "tag=bengali", "name=bangla"], raga: ["name=carnatic", "name=hindustani", "tag=indian classical", "tag=carnatic", "name=ragam", "name=raaga", "name=veena"],
  bhakti: ["name=bhajan", "name=bhakti", "tag=bhajan", "tag=devotional&countrycode=IN", "name=gurbani"], lofi: ["tag=lofi", "tag=chillhop"], jazz: ["tag=jazz", "tag=blues"], electronic: ["tag=synthwave", "tag=deep house", "tag=drum and bass"],
  live: ["tag=indie", "tag=alternative"], world: ["tag=world music", "tag=80s", "tag=rock", "tag=soul", "tag=reggae", "tag=k-pop", "tag=j-pop", "tag=latin", "tag=african"], calm: ["tag=ambient", "tag=classical", "tag=piano"],
};
const RECORDS = {
  raga: ["subject:(sitar OR raga OR sarod OR tabla OR hindustani OR carnatic)"], lofi: ["subject:(lofi OR lo-fi OR chillhop)"], jazz: ["subject:jazz"], electronic: ["subject:(idm OR techno OR downtempo)"],
  world: ["subject:(folk OR afrobeat OR dub)"], calm: ["subject:(ambient OR piano)"], live: ["subject:(indie OR postrock)"],
};
const PER = { songs: 2200, stations: 26, records: 130 };

// A label that starts with only a singer has the song after it.
const SINGERS = /^(?:best of )?(?:arijit singh|lata mangeshkar|kishore kumar|asha bhosle|mohd\.? rafi|mohammed rafi|jagjit singh|alka yagnik|kumar sanu|udit narayan|sonu nigam|shreya ghoshal|kk|atif aslam|rahat fateh ali khan|nusrat fateh ali khan|mukesh|a\.? ?r\.? rahman|sunidhi chauhan|neha kakkar|jubin nautiyal|armaan malik)$/i;
export function clean(title) {
  if (!/\s/.test(title.trim())) title = title.replace(/_+/g, " ").replace(/\s+Lyrical Video.*/i, "");
  let name = title.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;|&gt;/g, "");
  name = name.split(/\s*(?:\||\/\/|｜|\s:\s)\s*/).find((part) => part.replace(/[^\p{L}\p{N}]/gu, "").length > 2 && !SINGERS.test(part)) ?? name;
  name = name.replace(/[([][^)\]]*(?:official|video|lyric|audio|full song|4k|hd|remaster|visuali[sz]er)[^)\]]*[)\]]/gi, "").replace(/#\w+|\{[^}]*\}/g, "").replace(/\b(?:full |latest |new )*(?:4k|8k|hd|uhd|1080p)\b(?:\s+(?:video|song|audio)s?)*/gi, "").replace(/\s[-–]\s*(?:lyrical|full|official|video|audio|with lyrics|lyrics?|song|unplugged version)\b[^-–]*$/gi, "").replace(/\b(?:official|full|lyrical|music)\s+(?:video|song|audio)\b:?/gi, "").replace(/^\s*(?:lyrical|song|audio)\s*:/i, "");
  // "Song - Film - Singer - Actor" keeps the song; "Singer - Song" keeps both.
  const parts = name.split(/\s+[-–]\s+/);
  if (parts.length > 2) name = parts.slice(0, SINGERS.test(parts[0]) ? 2 : 1).join(" - ");
  name = name.replace(/\s*\(\d{4}\)/g, "").replace(/(\S{3,})\s+songs?$/i, "$1");
  return name.replace(/\p{Extended_Pictographic}|\uFE0F/gu, "").replace(/\s+/g, " ").replace(/^[\s\-:,.]+|[\s\-:,]+$/g, "").slice(0, 90);
}
/** Many old songs sit among the new ones on a label's channel, so the names on them decide. */
const OLD = /\b(?:rafi|kishore kumar|lata|asha bhos?n?sle|mukesh|geeta dutt|hemant kumar|manna dey|talat|shamshad|suman kalyanpur|r ?d burman|s ?d burman|madan mohan|naushad|shankar jaikishan|kalyanji|rajesh khanna|dev anand|shammi kapoor|raj kapoor|shashi kapoor|dharmendra|madhubala|waheeda|sadhana|asha parekh|mumtaz|hema malini|zeenat aman|19[4-8]\d)\b/i;
const NEW = /\b(?:199\d|20[0-2]\d|90s|remix|mashup|recreated|cover|arijit|sonu nigam|alka yagnik|udit narayan|kumar sanu|shreya|shah ?rukh|salman|aamir|akshay|hrithik|ranbir|ranveer|varun|kajol|madhuri|juhi|emraan|himesh|bobby deol|priyanka|preity|rani mukh?erji|saif|ajay devgn|aishwarya|karisma|raveena|shamita|sapna awasthi|abhijeet|pritam|neha|jonita|jassie|govinda|sunny deol|twinkle|kavita krishnamurthy|kareena|kahan shuru)\b/i;
const age = (words) => (/\b(?:199\d|20[0-2]\d)\b/.test(words) || (NEW.test(words) && !OLD.test(words)) ? "hindi" : OLD.test(words) && !NEW.test(words) ? "old" : null);
export const era = (song) => (["hindi", "old"].includes(song.mood) ? age(`${song.title} ${song.also ?? ""}`) ?? song.mood : song.mood);
/** An hour of songs in one video: good to search for, wrong to be dealt among songs. */
export const isLong = (title) => /jukebox|juke box|collection|non[- ]?stop|\btop \d+|\bhits\b|songs\b|best of|playlist|\bhours?\b|\bvol(?:ume)?\b|full album|mix tape|mixtape|live radio|24\/7|compilation|\blive stream/i.test(title);
export const isMusic = (title) => !/trailer|teaser|full movie|movie scene|\bscene\b|interview|podcast|episode|\bepi?\b ?\d|behind the|making of|announcement|promo\b|reaction|#shorts|dialogue|comedy|karaoke/i.test(title);

export function feed(xml, mood) {
  const by = clean(xml.match(/<author>\s*<name>([^<]*)/)?.[1] ?? "");
  const list = xml.match(/<title>([^<]*)/)?.[1] ?? "";
  return [...xml.matchAll(/<entry>[\s\S]*?<\/entry>/g)].map(([entry]) => {
    const title = entry.match(/<title>([^<]*)/)?.[1] ?? "";
    // Singers and films are in the part of the name that is cut, so it is kept for searching.
    const name = clean(title), also = [title.replace(/&amp;/g, "&").replace(name, ""), list === "Popular videos" || list === "Videos" ? "" : list].join(" ").replace(/https?:\S+|[^\p{L}\p{N}\p{M}]+/gu, " ").trim().slice(0, 130);
    return { id: entry.match(/<yt:videoId>([\w-]{11})</)?.[1], title: name, ...(also && { also }), ...(isLong(title) && { long: 1 }), raw: title, by, mood, views: Number(entry.match(/views="(\d+)"/)?.[1] ?? 0) };
  }).filter((song) => song.id && song.title.length > 1 && isMusic(song.raw)).map(({ raw: _raw, ...song }) => song);
}

const AGENT = { headers: { "User-Agent": "nightshift/2 (+https://github.com/YashRaJShaRMaCODE/nightshift)" } };
const get = (url, options) => fetch(url, { ...AGENT, signal: AbortSignal.timeout(15000), ...options });
/** Run work a few at a time; one that fails gives nothing instead of stopping the rest. */
async function pool(items, width, work) {
  const out = [];
  const queue = items.entries();
  await Promise.all(Array.from({ length: width }, async () => {
    for (const [n, item] of queue) out[n] = await work(item).catch(() => null);
  }));
  return out;
}
const PLAYLISTS = JSON.parse(await readFile(new URL("playlists.json", import.meta.url), "utf8")); // public lists of the same official channels
const pairs = (book) => Object.entries(book).flatMap(([mood, list]) => list.map((item) => [mood, item]));

async function songs(old) {
  const feeds = pairs(CHANNELS).flatMap(([mood, id]) => ["UULP", "UULF"].map((kind) => [mood, `https://www.youtube.com/feeds/videos.xml?playlist_id=${kind}${id.slice(2)}`, id])).concat(pairs(PLAYLISTS).filter((_, n) => old.length < 5000 || process.env.FULL || n % 6 === Math.floor(Date.now() / 864e5) % 6).map(([mood, id]) => [mood, `https://www.youtube.com/feeds/videos.xml?playlist_id=${id}`, id]));
  const fresh = (await pool(feeds, 16, async ([mood, url, id]) => {
    // The popular list calls itself by another name, so the channel's own feed says who it is.
    const reply = await get(url);
    return reply.ok ? feed(await reply.text(), mood).map((song) => ({ ...song, channel: id })) : [];
  })).flat().filter(Boolean);
  const known = new Map(old.map((song) => [song.id, song]));
  const candidates = [...new Map(fresh.filter((song) => !known.has(song.id)).map((song) => [song.id, song])).values()];
  const again = old.filter((_, n) => n % 7 === new Date().getUTCDay()); // every song is checked again once a week
  const gone = new Set();
  await pool([...candidates, ...again], 16, async (song) => {
    const reply = await get(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${song.id}`);
    if ([400, 401, 403, 404].includes(reply.status)) return gone.add(song.id);
    const label = reply.ok ? await reply.json() : {};
    if (reply.ok && !label.title) gone.add(song.id);
    if (label.author_name) song.by = clean(label.author_name).replace(/ - Topic$/, "");
  });
  const labels = new Map(candidates.map((song) => [song.id, song.by]));
  for (const { channel: _channel, ...song } of fresh) {
    const was = known.get(song.id), also = (was?.also ?? "").length > (song.also ?? "").length ? was.also : song.also;
    // "New Hindi" is only where a song goes when nothing says more about it.
    const kind = song.mood !== "hindi" ? song.mood : was && was.mood !== "hindi" ? was.mood : "hindi";
    known.set(song.id, { ...song, mood: kind, by: was?.by ?? labels.get(song.id) ?? song.by, ...(also && { also }) });
  }
  for (const song of known.values()) song.mood = era(song);
  const count = {}, names = new Set();
  const twice = ({ title, by }) => names.has(`${title}${by}`.toLowerCase()) || !names.add(`${title}${by}`.toLowerCase());
  return [...known.values()].filter((song) => !gone.has(song.id)).sort((a, b) => b.views - a.views).filter((song) => !twice(song) && (count[song.mood] = (count[song.mood] ?? 0) + 1) <= PER.songs);
}

async function stations() {
  const seen = new Set();
  const found = (await pool(pairs(RADIO), 5, async ([mood, query]) => {
    const rows = await (await get(`https://de1.api.radio-browser.info/json/stations/search?${query.replaceAll(" ", "%20")}&is_https=true&hidebroken=true&order=votes&reverse=true&limit=30`)).json();
    return rows.map((row) => ({ id: row.stationuuid, name: row.name.replace(/\s+/g, " ").replace(/^[\s\-_.*!]+/, "").trim().slice(0, 40), url: (row.url_resolved || row.url).replace(/^https:\/\/stream-?\d*\.zeno\.fm\/(\w+).*/, "https://stream.zeno.fm/$1"), place: row.country.replace(/^The | Of Great.*/g, "").replace("United States Of America", "United States"), mood }));
  })).flat().sort((a, b) => (a?.mood === "hindi") - (b?.mood === "hindi")) // the broad "hindi" tag gets what the closer moods leave
    .filter((s) => s && s.name && !/quran|reading of|recitation/i.test(s.name) && /^https:/.test(s.url) && !/\.m3u8|\.pls|token=/.test(s.url) && !seen.has(s.name.toLowerCase()) && seen.add(s.name.toLowerCase()));
  const alive = await pool(found, 24, async (station) => {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 10000);
    try {
      const reply = await fetch(station.url, { ...AGENT, signal: stop.signal });
      if (!reply.ok || !/audio|ogg/.test(reply.headers.get("content-type") ?? "")) return null;
      const { value } = await reply.body.getReader().read();
      return value?.length ? station : null;
    } finally {
      clearTimeout(timer);
      stop.abort();
    }
  });
  const count = {};
  return alive.filter((s) => s && (count[s.mood] = (count[s.mood] ?? 0) + 1) <= PER.stations);
}

async function records() {
  const seen = new Set();
  return (await pool(pairs(RECORDS), 3, async ([mood, subject]) => {
    const query = `mediatype:audio AND collection:(netlabels OR opensource_audio) AND licenseurl:*creativecommons* AND ${subject} AND NOT subject:(podcast OR speech OR sermon OR audiobook)`;
    const { response } = await (await get(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(query)}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=licenseurl&sort[]=downloads+desc&rows=${PER.records * 2}&output=json`)).json();
    return response.docs.filter((d) => d.creator && !/podcast|radio show|audiobook|episode|sermon/i.test(d.title)).slice(0, PER.records).map((d) => ({ id: d.identifier, title: clean(String(d.title)), by: String([d.creator].flat()[0]).slice(0, 60), licence: d.licenseurl, mood }));
  })).flat().filter((r) => r && r.title && !seen.has(r.id) && seen.add(r.id));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const old = JSON.parse(await readFile("library.json", "utf8").catch(() => '{"songs":[],"stations":[],"records":[]}'));
  const [s, r, a] = await Promise.all([songs(old.songs), stations().catch(() => []), records().catch(() => [])]);
  // A bad day at one source must never empty the shelf.
  const next = { songs: s.length >= old.songs.length * 0.8 ? s : old.songs, stations: r.length >= Math.max(60, old.stations.length * 0.6) ? r : old.stations, records: a.length >= Math.max(60, old.records.length * 0.6) ? a : old.records };
  await writeFile("library.json", `{"songs":[\n${next.songs.map((x) => JSON.stringify(x)).join(",\n")}\n],"stations":[\n${next.stations.map((x) => JSON.stringify(x)).join(",\n")}\n],"records":[\n${next.records.map((x) => JSON.stringify(x)).join(",\n")}\n]}\n`);
  for (const [name, list] of Object.entries(next)) console.log(name, list.length, JSON.stringify(list.reduce((sum, x) => ({ ...sum, [x.mood]: (sum[x.mood] ?? 0) + 1 }), {})));
}
