import { useEffect, useState } from 'react';

// The main colour of a channel logo, as a hue (0-359), for tinting its programme cards. Read from the logo's pixels
// (logos come from this server, so the browser may read them): the most common hue among clearly coloured pixels, ignoring
// transparent, black, white and grey ones. null when the logo has no real colour (all white/black/grey) or can't be read.
// Kept in memory and in localStorage, so each logo is read once.
const KEY = 'logoHues', mem = new Map(Object.entries((() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })()));
const pending = new Map();
let saveT = null;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(mem))); } catch { /* full */ } }, 1000); };

function read(url) {
  return new Promise((done) => {
    const img = new Image();
    img.onload = () => {
      try {
        const n = 40, c = document.createElement('canvas'); c.width = n; c.height = n;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, n, n);
        const px = g.getImageData(0, 0, n, n).data, bins = new Array(24).fill(0);
        let coloured = 0, seen = 0;
        for (let i = 0; i < px.length; i += 4) {
          if (px[i + 3] < 128) continue;
          seen++;
          const r = px[i] / 255, gg = px[i + 1] / 255, b = px[i + 2] / 255;
          const max = Math.max(r, gg, b), min = Math.min(r, gg, b), l = (max + min) / 2, d = max - min;
          if (d < 0.2 || l < 0.12 || l > 0.9) continue;   // grey, black or white
          const s = d / (1 - Math.abs(2 * l - 1));
          if (s < 0.35) continue;
          let h = max === r ? ((gg - b) / d) % 6 : max === gg ? (b - r) / d + 2 : (r - gg) / d + 4;
          h = (h * 60 + 360) % 360;
          bins[Math.floor(h / 15)] += s; coloured++;
        }
        if (!seen || coloured / seen < 0.04) return done(null);   // (almost) no colour in it
        const top = bins.indexOf(Math.max(...bins));
        done(top * 15 + 7);
      } catch { done(null); }   // a logo from another site: not readable
    };
    img.onerror = () => done(null);
    img.src = url;
  });
}

export function logoHue(url) {
  if (!url) return Promise.resolve(null);
  if (mem.has(url)) return Promise.resolve(mem.get(url));
  if (!pending.has(url)) pending.set(url, read(url).then((h) => { mem.set(url, h); save(); pending.delete(url); return h; }));
  return pending.get(url);
}

export function useLogoHue(url) {
  const [h, setH] = useState(() => (mem.has(url) ? mem.get(url) : undefined));
  useEffect(() => {
    if (mem.has(url)) { setH(mem.get(url)); return undefined; }
    let live = true;
    logoHue(url).then((v) => live && setH(v));
    return () => { live = false; };
  }, [url]);
  return h;   // undefined while reading, null = no colour
}

// A stable hue from a channel's name: the colour for channels whose logo has none.
export function nameHue(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return h;
}
