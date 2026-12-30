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

export const song = (s) => s && typeof s.title === "string" && (/^[\w-]{11}$/.test(s.id ?? "") || /^(PL|OL|UU|FL)[\w-]{10,60}$/.test(s.list ?? "")) ? { ...(s.id ? { id: s.id } : { list: s.list }), title: s.title.slice(0, 140) } : null;

/** Read a shared link. Everything in it came from someone else, so only known shapes get through. */
export function unpack(hash) {
  const [, kind, code] = hash.match(/^#(mix|night)=([\w-]{4,60000})$/) ?? [];
  if (!kind) return null;
  try {
    const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))));
    if (kind === "mix") {
      const songs = Array.isArray(data) ? data.slice(0, 60).map(song).filter(Boolean) : [];
      return songs.length ? { kind, songs } : null;
    }
    if (typeof data.text !== "string" || !Number.isFinite(data.at)) return null;
    return { kind, text: data.text.slice(0, 1200), at: data.at, song: song(data.song), station: typeof data.station === "string" ? data.station.slice(0, 60) : null };
  } catch {
    return null;
  }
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
