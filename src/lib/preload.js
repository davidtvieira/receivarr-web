// Fetches every channel logo ahead of the screens that show them, a few at a time; a logo that fails is just skipped.
export async function preloadImages(urls, onProgress, parallel = 8) {
  const queue = [...new Set(urls.filter(Boolean))];
  const total = queue.length;
  let finished = 0;
  const one = (src) => new Promise((done) => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';   // as ChannelLogo asks for them
    img.onload = img.onerror = done;
    img.src = src;
  });
  await Promise.all(Array.from({ length: parallel }, async () => { while (queue.length) { await one(queue.shift()); onProgress?.(++finished / total); } }));
}
