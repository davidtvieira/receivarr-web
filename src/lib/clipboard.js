/** Copies `text`; true when it worked. Browsers offer the clipboard only on https, so on plain http the old way is used. */
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* not offered, or refused */ }
  const box = document.createElement('textarea');
  box.value = text; box.readOnly = true;
  box.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
  const before = document.activeElement;
  (document.querySelector('dialog[open], .modal') || document.body).append(box);
  box.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* not offered either */ }
  box.remove(); before?.focus?.();
  return ok;
}
