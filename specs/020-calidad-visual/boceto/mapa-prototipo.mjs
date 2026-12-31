import fs from "node:fs"; import zlib from "node:zlib";
const j = JSON.parse(fs.readFileSync("osm.json", "utf8")); const [s, w, n, e] = [-34.6047, -58.4495, -34.596, -58.4285];
const W = 1600, k = Math.cos((s + n) / 2 * Math.PI / 180), H = Math.round(W * (n - s) / ((e - w) * k));
const pt = ({ lat, lon }) => [Math.round((lon - w) / (e - w) * W), Math.round((n - lat) / (n - s) * H)];
// Douglas-Peucker, 1.5 px.
const simp = (p) => { if (p.length < 3) return p; const [a, b] = [p[0], p.at(-1)]; let m = 0, at = 0; const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  p.forEach((q, i) => { const h = Math.abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1])) / d; if (h > m) { m = h; at = i; } });
  return m > 1.5 ? [...simp(p.slice(0, at + 1)).slice(0, -1), ...simp(p.slice(at))] : [a, b]; };
const path = (g, z) => { const p = simp(g.map(pt)); let d = `M${p[0]}`, q = p[0]; for (const r of p.slice(1)) { d += `l${r[0] - q[0]} ${r[1] - q[1]}`; q = r; } return d.replace(/ -/g, "-") + (z ? "z" : ""); };
const L = { park: [], water: [], rail: [], minor: [], mid: [], major: [] }; const names = new Map();
for (const x of j.elements) { const t = x.tags ?? {}; if (!x.geometry) continue;
  if (t.leisure) L.park.push(path(x.geometry, 1)); else if (t.natural) L.water.push(path(x.geometry, 1)); else if (t.railway) L.rail.push(path(x.geometry));
  else { const c = /^(motorway|trunk|primary)/.test(t.highway) ? "major" : /^(secondary|tertiary)/.test(t.highway) ? "mid" : "minor"; L[c].push(path(x.geometry)); if (c !== "minor" && t.name) names.set(t.name, (names.get(t.name) ?? 0) + 1); } }
// Labels: the longest straight run of each named street of some weight, spaced apart, never over the pin nor the card.
const runs = new Map(); for (const x of j.elements) { const t = x.tags ?? {}; if (!x.geometry || !t.name || !/^(trunk|primary|secondary|tertiary|residential)/.test(t.highway ?? "")) continue; const p = simp(x.geometry.map(pt)); const weight = /^(trunk|primary)/.test(t.highway) ? 3 : /^(secondary|tertiary)/.test(t.highway) ? 2 : 1;
  for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]]; const len = Math.hypot(b[0] - a[0], b[1] - a[1]); const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let g = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; if (g > 90) g -= 180; if (g < -90) g += 180;
    const text = t.name.replace(/^Avenida /, "Av. "); if (len < text.length * 5 || c[0] < 640 || c[0] > 1330 || c[1] < 170 || c[1] > 640 || Math.hypot(c[0] - 800, c[1] - 402) < 110) continue; const old = runs.get(text); if (!old || len > old.len) runs.set(text, { text, len, c, g, weight }); } }
const put = []; for (const r of [...runs.values()].sort((a, b) => b.weight - a.weight || b.len - a.len)) { if (put.length < 7 && put.every((q) => Math.hypot(q.c[0] - r.c[0], q.c[1] - r.c[1]) > 165)) put.push(r); } console.log(put.map((r) => r.text).join(" | "));
const labels = `<g class="names">${put.map((r) => `<text x="${r.c[0]}" y="${r.c[1]}" transform="rotate(${r.g.toFixed(1)} ${r.c[0]} ${r.c[1]})">${r.text.replace(/&/g, "&amp;")}</text>`).join("")}</g>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path class="park" d="${L.park.join("")}"/><path class="water" d="${L.water.join("")}"/><path class="rail" d="${L.rail.join("")}"/><path class="minor" d="${L.minor.join("")}"/><path class="mid" d="${L.mid.join("")}"/><path class="major" d="${L.major.join("")}"/>${labels}</svg>`;
fs.writeFileSync("mapa.svg", svg); console.log(j.elements.length, "ways", W + "x" + H, svg.length, "bytes", zlib.brotliCompressSync(svg).length, "br"); console.log([...names.keys()].slice(0, 12).join(" · "));
