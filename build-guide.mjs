// scripts/build-guide.ts
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

// packages/core/src/guide.ts
var SYN = {
  sp: "sports",
  sport: "sports",
  fball: "football",
  foot: "football",
  pl: "premierleague",
  mainev: "mainevent",
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  scfi: "scifi",
  hor: "horror",
  and: "",
  the: "",
  cine: "cinema",
  disc: "discovery",
  docs: "documentaries"
};
var DROP = /* @__PURE__ */ new Set(["hd", "uhd", "fhd", "sd", "hq", "4k", "tv", "channel", "backup", "hdr", "uk", "fr", "la", "chaine", "plus", "raw", "h265", "hevc", "live"]);
function channelKey(name) {
  return name.replace(/&amp;/g, "&").replace(/\.(uk|fr)$/i, "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Za-z])(\d)/g, "$1 $2").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\(.*?\)|\[.*?\]/g, " ").replace(/sci\W?fi/g, "scifi").replace(/\+\s*1\b/g, " plusone ").split(/[^a-z0-9+]+/).flatMap((t) => t === "+" ? [] : t.endsWith("+") && t.length > 1 ? [t.slice(0, -1), "plus"] : [t]).map((t) => SYN[t] ?? t).filter((t) => t && !DROP.has(t)).join("");
}
var COUNTRY = {
  "united kingdom": "uk",
  uk: "uk",
  "great britain": "uk",
  england: "uk",
  france: "fr",
  italy: "it",
  italia: "it",
  germany: "de",
  deutschland: "de",
  spain: "es",
  espana: "es",
  portugal: "pt",
  netherlands: "nl",
  belgium: "be",
  turkey: "tr",
  turkiye: "tr",
  nederland: "nl",
  "the netherlands": "nl",
  polska: "pl",
  poland: "pl",
  romania: "ro",
  "united states": "us",
  usa: "us",
  canada: "ca",
  ireland: "ie"
};
var GUIDE_INDEX = "https://epgshare01.online/epgshare01/";
var GUIDE_COUNTRIES = [...new Set(Object.values(COUNTRY))];
function guideFilesFor(cc, indexHtml) {
  const CC = cc.toUpperCase();
  const names = [...new Set(indexHtml.match(/epg_ripper_[A-Z0-9_]+\.xml\.gz/g) ?? [])];
  return names.filter((n) => new RegExp(`^epg_ripper_${CC}(\\d+|_SPORTS\\d*)\\.xml\\.gz$`).test(n)).sort().map((n) => GUIDE_INDEX + n);
}
var ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
var unescape = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e) => e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e] ?? all);
function xmltvTime(s) {
  const m = s.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?\s*([+-]\d{2})?(\d{2})?/);
  if (!m) return NaN;
  const utc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0));
  const off = m[7] ? (Number(m[7]) * 60 + Math.sign(Number(m[7] + "1")) * Number(m[8] ?? 0)) * 6e4 : 0;
  return utc - off;
}
var tag = (body, name) => {
  const m = body.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`));
  return m ? unescape(m[1]).trim() : void 0;
};
function parseXmltv(xml, from, to) {
  const keysOf = /* @__PURE__ */ new Map();
  for (const m of xml.matchAll(/<channel id="([^"]*)"\s*>([\s\S]*?)<\/channel>/g)) {
    const names = [...m[2].matchAll(/<display-name[^>]*>([^<]*)</g)].map((d) => unescape(d[1]));
    keysOf.set(unescape(m[1]), [...new Set([...names, unescape(m[1])].map(channelKey).filter(Boolean))]);
  }
  const guide = {};
  const owner = /* @__PURE__ */ new Map();
  for (const m of xml.matchAll(/<programme\b([^>]*)>([\s\S]*?)<\/programme>/g)) {
    const attrs = m[1];
    const start = xmltvTime(attrs.match(/start="([^"]*)"/)?.[1] ?? "");
    const stop = xmltvTime(attrs.match(/stop="([^"]*)"/)?.[1] ?? "");
    if (!(stop > from && start < to)) continue;
    const ch = unescape(attrs.match(/channel="([^"]*)"/)?.[1] ?? "");
    const title = tag(m[2], "title");
    if (!title) continue;
    const desc = tag(m[2], "desc");
    const p = {
      start,
      stop,
      title,
      sub: tag(m[2], "sub-title"),
      desc: desc && desc.length > 320 ? desc.slice(0, 317) + "\u2026" : desc,
      img: m[2].match(/<icon src="([^"]+)"/)?.[1],
      cat: tag(m[2], "category")
    };
    for (const k of keysOf.get(ch) ?? [channelKey(ch)]) {
      if ((owner.get(k) ?? ch) !== ch) continue;
      owner.set(k, ch);
      (guide[k] ??= []).push(p);
    }
  }
  for (const list of Object.values(guide)) list.sort((a, b) => a.start - b.start);
  return guide;
}

// scripts/build-guide.ts
var out = path.resolve(process.argv[2] ?? "site/guide");
fs.mkdirSync(out, { recursive: true });
async function get(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(18e4) });
      if (r.ok) return Buffer.from(await r.arrayBuffer());
      if (r.status === 404) return null;
    } catch {
    }
    await new Promise((r) => setTimeout(r, 5e3));
  }
  return null;
}
var index = (await get(GUIDE_INDEX))?.toString("utf8") ?? "";
if (!index) {
  console.error("Could not read the guide folder");
  process.exit(1);
}
var now = Date.now();
var built = {};
for (const cc of GUIDE_COUNTRIES) {
  const guide = {};
  for (const file of guideFilesFor(cc, index)) {
    const buf = await get(file);
    if (!buf) {
      console.warn(`${cc}: ${file} unavailable`);
      continue;
    }
    const xml = (buf[0] === 31 && buf[1] === 139 ? zlib.gunzipSync(buf) : buf).toString("utf8");
    for (const [k, list] of Object.entries(parseXmltv(xml, now - 36e5, now + 12 * 36e5))) guide[k] ??= list;
  }
  const n = Object.keys(guide).length;
  if (!n) {
    console.warn(`${cc}: no guide`);
    continue;
  }
  fs.writeFileSync(path.join(out, `${cc}.json`), JSON.stringify(guide));
  built[cc] = n;
  console.log(`${cc}: ${n} channels`);
}
fs.writeFileSync(path.join(out, "index.json"), JSON.stringify({ built: new Date(now).toISOString(), countries: built }));
if (!Object.keys(built).length) process.exit(1);
