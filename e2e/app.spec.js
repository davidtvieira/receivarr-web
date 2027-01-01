import { expect, test } from '@playwright/test';

const BACK = 'http://127.0.0.1:4174';   // the fake Dispatcharr itself (e2e/server.mjs)

async function signIn(page, password = 'secret', user = 'ana') {
  await page.goto('/');
  await page.getByLabel('Username').fill(user);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}
const opened = async (page) => {
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  await expect(page.locator('.app__loading')).toHaveCount(0);
};
const go = (page, name) => page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name, exact: true }).click();

test('a wrong password is refused, the right one signs in', async ({ page }) => {
  await signIn(page, 'nope');
  await expect(page.getByRole('alert')).toHaveText('Wrong streamer username or password.');
  await page.getByLabel('Password').fill('secret');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await opened(page);
});

test('no password stays in the browser, and nothing the page needs is blocked', async ({ page }) => {
  const blocked = [];
  page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) blocked.push(m.text()); });
  await signIn(page);
  await opened(page);
  const kept = () => page.evaluate(async () => {
    const db = await new Promise((ok) => { const r = indexedDB.open('receivarr', 1); r.onsuccess = () => ok(r.result); });
    const all = await new Promise((ok) => { const r = db.transaction('meta').objectStore('meta').getAll(); r.onsuccess = () => ok(r.result); });
    return JSON.stringify([{ ...localStorage }, all]);
  });
  expect(await kept()).not.toContain('secret');
  expect(await page.evaluate(() => JSON.parse(localStorage.cred).p)).toMatch(/^s1\./);
  await page.reload();
  await opened(page);
  // The video player's worker asks for the stream.
  const stream = page.waitForRequest((r) => /\/live\/ana\/s1\.[\w-]+\/\d+\.ts/.test(r.url()));
  await go(page, 'Home');
  await page.getByText('Cup Derby').first().click();
  await page.getByRole('button', { name: /^(Watch|Watch now|Play)/ }).first().click({ timeout: 3000 }).catch(() => {});
  await stream;
  // As an older version left it.
  await page.evaluate(() => { localStorage.cred = JSON.stringify({ u: 'ana', p: 'secret' }); });
  await page.reload();
  await opened(page);
  expect(await kept()).not.toContain('secret');
  expect(blocked).toEqual([]);
});

test('Try again with a password that still differs says so', async ({ page }) => {
  await signIn(page, 'secret', 'gil');
  await opened(page);
  await page.getByRole('dialog', { name: 'Some features are off' }).getByRole('button', { name: 'OK' }).click();
  await go(page, 'gil');
  await page.getByRole('note').filter({ hasText: 'Your Dispatcharr password is different' }).getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('The passwords don’t match')).toBeVisible();
});

test('an XC password that is not the Dispatcharr one signs in, with a warning that stays on the account page', async ({ page }) => {
  let asked = 0;
  page.on('request', (r) => { if (new URL(r.url()).pathname === '/session') asked++; });
  await signIn(page, 'secret', 'bia');
  await opened(page);
  const warning = page.getByRole('dialog', { name: 'Some features are off' });
  await expect(warning).toBeVisible();
  await warning.getByRole('button', { name: 'OK' }).click();
  await expect(warning).toHaveCount(0);
  await go(page, 'bia');
  await expect(page.getByRole('note').filter({ hasText: 'Your Dispatcharr password is different' })).toBeVisible();
  await page.waitForTimeout(500);
  expect(asked).toBe(1);   // the refused password is not asked about again by itself
  await page.reload();
  await opened(page);
  await page.waitForTimeout(500);
  await expect(warning).toHaveCount(0);
  expect(asked).toBe(2);

  // Changed in Dispatcharr while the page stays open: Try again is enough, and a busy Dispatcharr is said at once.
  await go(page, 'bia');
  const note = page.getByRole('note').filter({ hasText: 'Your Dispatcharr password is different' });
  const fake = (path) => page.request.get(BACK + path);
  await fake('/test/busy?on=1');
  await note.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('No answer, try in a minute')).toBeVisible({ timeout: 3000 });
  await expect(note).toBeVisible();
  await fake('/test/busy?on=0');
  await fake('/test/password?u=bia&p=secret');
  await page.waitForTimeout(1200);   // as long as the fake said to wait
  await note.getByRole('button', { name: 'Try again' }).click();
  await expect(note).toHaveCount(0);
  await expect(page.getByText('Connection established')).toBeVisible();
  await expect(page.getByText('Record and manage')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Recordings' })).toBeVisible();
  // And back: Refresh notices.
  await fake('/test/password?u=bia&p=another');
  await page.getByRole('button', { name: 'Refresh' }).click();
  await expect(note).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Recordings' })).toHaveCount(0);
});

test('home, the guide and search show the channels', async ({ page }) => {
  await signIn(page);
  await opened(page);
  await expect(page.getByText('Cup Derby').first()).toBeVisible();

  await go(page, 'TV Guide');
  for (const name of ['News One', 'Sport Arena', 'Cinema Night']) await expect(page.getByTitle(name, { exact: true })).toBeVisible();

  await go(page, 'Search');
  await page.getByRole('searchbox').fill('derby');
  await expect(page.getByRole('heading', { name: 'On now' })).toBeVisible();
  await expect(page.getByText('Cup Derby').first()).toBeVisible();
});

test('Refresh now says when the guide is in, and when it could not come', async ({ page }) => {
  await signIn(page);
  await opened(page);
  await go(page, 'Settings');
  const refresh = page.getByRole('button', { name: 'Refresh now' });
  await refresh.click();
  await expect(page.getByText('Guide updated', { exact: true })).toBeVisible();
  await expect(page.getByText('Guide updated', { exact: true })).toHaveCount(0);
  await page.route('**/xmltv.php**', (r) => r.fulfill({ status: 500 }));
  await refresh.click();
  await expect(page.getByText('Couldn’t update the guide')).toBeVisible();
  await expect(page.getByText('Guide updated', { exact: true })).toHaveCount(0);
});

test('a setting changes only after Save, and is dropped on leaving', async ({ page }) => {
  await signIn(page);
  await opened(page);
  const dark = page.getByRole('radio', { name: 'Dark', exact: true });
  const save = page.getByRole('button', { name: 'Save', exact: true });
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

  await go(page, 'Settings');
  const before = await background();
  await expect(save).toHaveCount(0);
  await dark.click();
  await expect(save).toBeVisible();
  expect(await background()).toBe(before);   // picked, not applied

  const moves = page.getByRole('switch', { name: 'Animations' });
  await moves.click();
  await expect(moves).not.toBeChecked();

  await page.getByRole('button', { name: 'Discard' }).click();
  await expect(moves).toBeChecked();
  await expect(save).toHaveCount(0);

  await dark.click();
  await go(page, 'Home');
  await go(page, 'Settings');
  await expect(dark).toHaveAttribute('aria-checked', 'false');
  await expect(save).toHaveCount(0);

  await dark.click();
  await save.click();
  await expect(save).toHaveCount(0);
  await expect.poll(background).not.toBe(before);
  await page.reload();
  await opened(page);
  await go(page, 'Settings');
  await expect(dark).toHaveAttribute('aria-checked', 'true');
});

test('a second visit opens from the saved copy without waiting for the server', async ({ page }) => {
  await signIn(page);
  await opened(page);
  // Make the saved copy older than any refresh interval, then never answer the requests that would replace it.
  await expect.poll(() => page.evaluate(() => new Promise((done) => {
    indexedDB.open('receivarr').onsuccess = (e) => {
      const store = e.target.result.transaction('meta', 'readwrite').objectStore('meta');
      let aged = 0;
      store.openCursor().onsuccess = (c) => {
        const cursor = c.target.result;
        if (!cursor) return done(aged);
        cursor.update({ ...cursor.value, fetched: 0 }); aged++; cursor.continue();
      };
    };
  }))).toBe(2);   // the channel list and the guide
  await page.route(/xmltv\.php|action=get_live/, () => {});

  await page.reload();
  await opened(page);
  await go(page, 'TV Guide');
  await expect(page.getByTitle('Sport Arena', { exact: true })).toBeVisible();
});

test('the app opens once it knows what the viewer may use', async ({ page }) => {
  await signIn(page);
  await opened(page);
  await page.evaluate(() => { delete localStorage['u:ana:dvr']; });   // as if it had never been told
  let answer;
  await page.route('**/session', async (r) => { await new Promise((ok) => { answer = ok; }); await r.continue(); });
  await page.reload();
  await expect.poll(() => !!answer).toBe(true);
  await page.waitForTimeout(1500);
  await expect(page.locator('.app__loading')).toHaveCount(1);
  answer();
  await opened(page);
  expect(await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Recordings' }).count()).toBe(1);
});

test('a saved sign-in the server cannot open goes back to signing in', async ({ page }) => {
  await signIn(page);
  await opened(page);
  await page.evaluate(() => { const c = JSON.parse(localStorage.cred); localStorage.cred = JSON.stringify({ ...c, p: 's1.' + 'A'.repeat(60) }); });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
});

test('the big card’s picture stays put while its content changes', async ({ page }) => {
  await signIn(page);
  await opened(page);
  const moved = await page.evaluate(() => {
    const inner = document.querySelector('.hero__inner');
    inner.getAnimations().forEach((a) => { a.pause(); a.currentTime = 0; });
    return inner.getBoundingClientRect().left - document.querySelector('.hero').getBoundingClientRect().left;
  });
  expect(moved).toBe(0);
});

test('a favourite is kept', async ({ page }) => {
  await signIn(page);
  await opened(page);
  await go(page, 'TV Guide');
  await page.getByRole('button', { name: 'Add Sport Arena to favourites' }).click();
  const star = page.getByRole('button', { name: 'Remove Sport Arena from favourites' });
  await expect(star).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await opened(page);
  await go(page, 'TV Guide');
  await expect(star).toHaveAttribute('aria-pressed', 'true');
});

test('clearing the watch history asks first', async ({ page }) => {
  await signIn(page);
  await opened(page);
  await go(page, 'Settings');
  await page.getByRole('button', { name: 'Clear history' }).click();
  const ask = page.getByRole('dialog', { name: 'Clear history' });
  await ask.getByRole('button', { name: 'Clear history' }).click();
  await expect(ask).toHaveCount(0);
  await expect(page.getByText('History cleared')).toBeVisible();
});

test('a guide search without accents marks the match', async ({ page }) => {
  await signIn(page);
  await opened(page);
  await go(page, 'TV Guide');
  await page.getByRole('searchbox').fill('derbý');
  await expect(page.locator('.block mark').first()).toHaveText('Derby');
});

test('Home shows both rows whole, with nothing to scroll', async ({ page }) => {
  await signIn(page);
  await opened(page);
  for (const [width, height] of [[1960, 1010], [1400, 900], [1366, 657], [1280, 600], [1024, 768]]) {
    await page.setViewportSize({ width, height });
    await page.mouse.move(width / 2, height - 60);
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(400);
    const at = await page.evaluate(() => {
      const box = (q) => document.querySelector(q).getBoundingClientRect();
      const cards = [...document.querySelectorAll('.home .pcard__meta')].map((e) => e.getBoundingClientRect().bottom);
      return { rows: document.querySelectorAll('.home .rail').length, end: Math.max(...cards), title: box('.home .rail__title').top, text: box('.home .hero__text').bottom, top: box('.home .hero__text').top };
    });
    expect(at.rows).toBe(2);
    expect(at.end, `the last row ends inside ${width}x${height}`).toBeLessThanOrEqual(height);
    expect(at.text, 'the text stays above the first row').toBeLessThanOrEqual(at.title);
    expect(at.top, 'and on the screen').toBeGreaterThanOrEqual(0);
  }
});

test('a favourite category the guide no longer has turns grey, and Settings clears only those', async ({ page }) => {
  await signIn(page);
  await opened(page);
  await page.evaluate(() => { localStorage['u:ana:favCats'] = JSON.stringify(['Curling', 'Football']); });
  await page.reload();
  await opened(page);
  await go(page, 'Explore');
  await page.getByRole('button', { name: 'Favourite categories' }).click();
  const picker = page.getByRole('dialog', { name: 'Favourite categories' });
  await expect(picker.locator('.is-missing')).toHaveCount(1);
  await expect(picker.locator('.is-missing')).toContainText('Not in the guide now');
  await picker.getByRole('button', { name: 'Cancel' }).click();
  await go(page, 'Settings');
  await page.getByRole('button', { name: 'Clear unused' }).click();
  const ask = page.getByRole('dialog', { name: 'Clear unused categories' });
  await expect(ask).toContainText('Curling');
  await ask.getByRole('button', { name: 'Clear unused' }).click();
  await expect(page.getByRole('button', { name: 'Clear unused' })).toBeDisabled();
  expect(await page.evaluate(() => localStorage['u:ana:favCats'])).toBe('["Football"]');
});

test('the seek bar is as long as the programme, and stops at live', async ({ page }) => {
  await signIn(page);
  await opened(page);
  await page.getByText('Cup Derby').first().click();
  await page.getByRole('button', { name: /^(Watch|Watch now|Play)/ }).first().click({ timeout: 3000 }).catch(() => {});
  const bar = page.getByRole('slider', { name: 'Go back in time' });
  await expect(bar).toHaveCount(1);
  const [min, max] = [await bar.getAttribute('min'), await bar.getAttribute('max')].map(Number);
  expect(max - min).toBe(3600e3);
  expect(+(await bar.inputValue())).toBeLessThanOrEqual(Date.now());
  await expect(page.locator('.seek__time')).toHaveCount(2);
  // Gone back in, it is behind live and not a replay, on the picture and in the card under it.
  await bar.focus();
  await page.keyboard.press('Home');
  await expect(page.locator('.pinfo__tag')).toHaveText('Not live');
  await expect(page.locator('.about .pm__state')).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to live' }).click();
  await expect(page.locator('.pinfo__tag')).toHaveText('Live');
  // Full screen says what is on, as nothing around the picture does.
  await expect(page.locator('.controls__prog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Fullscreen' }).click();
  await expect(page.locator('.controls__prog')).toContainText('Cup Derby');
  await page.evaluate(() => document.exitFullscreen());
  // The favourite star is with the other buttons, under the picture.
  const controls = page.locator('.player .controls');
  await controls.getByRole('button', { name: 'Add to favourites' }).click();
  await expect(controls.getByRole('button', { name: 'Remove from favourites' })).toHaveAttribute('aria-pressed', 'true');
});

test('with no catch-up and local rewind off, the bar only shows how far the programme has got', async ({ page }) => {
  await signIn(page);
  await opened(page);
  await page.getByRole('button', { name: /Cinema Night hour 4/ }).first().click();
  await page.getByRole('button', { name: /^(Watch|Watch now|Play)/ }).first().click({ timeout: 3000 }).catch(() => {});
  await expect(page.getByRole('progressbar', { name: 'Programme progress' })).toHaveCount(1);
  await expect(page.getByRole('slider', { name: 'Go back in time' })).toHaveCount(0);
});

test('the bar is as tall with something to go back in as without', async ({ page }) => {
  await signIn(page);
  await opened(page);
  const tall = async (title, role) => {
    await page.getByText(title).first().click();
    await page.getByRole('button', { name: /^(Watch|Watch now|Play)$/ }).first().click({ timeout: 3000 }).catch(() => {});
    await expect(page.locator('.seek').getByRole(role)).toHaveCount(1);
    return (await page.locator('.seek').boundingBox()).height;
  };
  const still = await tall('Cinema Night hour 4', 'progressbar');
  await page.reload();
  await opened(page);
  expect(await tall('Cup Derby', 'slider')).toBe(still);
});

test('a programme that is not on now opens its channel, live', async ({ page }) => {
  await signIn(page);
  await opened(page);
  await go(page, 'TV Guide');
  await page.getByText('Cinema Night hour 5').first().click();
  const open = page.getByRole('dialog').getByRole('button', { name: 'Watch channel' });
  await open.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.about')).toContainText('Cinema Night hour 4');
  // Already on: nothing to open.
  await go(page, 'TV Guide');
  await page.getByText('Cinema Night hour 5').first().click();
  await expect(page.getByRole('dialog')).toContainText('Upcoming');
  await expect(open).toHaveCount(0);
});

test('What’s new shows once after an update, and never on a first visit', async ({ page }) => {
  await signIn(page);
  await opened(page);
  const news = page.getByRole('dialog', { name: /What’s new/ });
  await expect(news).toHaveCount(0);
  await page.evaluate(() => { localStorage.seenNews = '"0.0.1"'; });
  await page.reload();
  await opened(page);
  await expect(news).toBeVisible();
  await news.getByRole('button', { name: 'OK' }).click();
  await page.reload();
  await opened(page);
  await expect(news).toHaveCount(0);
});
