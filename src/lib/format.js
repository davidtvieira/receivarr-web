// Clock time as 9h30 (21h05, 0h00): used everywhere a time is shown.
export const fmt = (d) => { const t = new Date(d); return String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0'); };   // 24-hour 15:35
export const initials = (name) => name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
/** For searching: lower case, accents off ("Sessão" is found by "sessao"). */
export const fold = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** A country's flag from its two letters (PT), or a globe. */
export const flag = (cc) => (/^[a-z]{2}$/i.test(cc || '') ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 0x1F1E6 + c.charCodeAt(0) - 65)) : '\u{1F310}');
