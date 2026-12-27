// A programme's hover text (programme cards, the guide's blocks): its description only, the title being on screen already;
// without a leading season/date line ("S1 — sex 11-dez, 15:00") and capped at 500 characters. undefined when it has none.
const MAX = 500;
export function progHover(prog) {
  const d = (prog?.description || '').trim().replace(/^S\d+\s*(E\d+)?(\s*[—–-][^\n]*)?[ \t]*(\n|$)/i, '').trim();
  return d ? (d.length > MAX ? d.slice(0, MAX - 1).trimEnd() + '…' : d) : undefined;
}
