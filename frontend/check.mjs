import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const local = process.env.STUDIO_URL || 'http://127.0.0.1:17843/';
const offline = process.argv[2] === 'offline';
const run = process.argv[2] === 'run';
await mkdir('../work', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'pl-PL' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (e) => {
  if (e.type() === 'error') errors.push(e.text().slice(0, 200));
});
page.on('response', (r) => {
  if (r.status() >= 400) errors.push([r.status(), r.url()]);
});
page.setDefaultTimeout(7500);
const btn = (name) => page.getByRole('button', { name, exact: true });
const createProject = async (title) => {
  await page.locator('.nav.new').click();
  await page.locator('.dialog input:visible').fill(title);
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/api/projects')),
    btn('Utwórz prezentację').click(),
  ]);
  const { id } = await response.json();
  await stage.getByText(title).waitFor();
  return id;
};
const host = offline ? page : page.frameLocator('.frame iframe');
const stage = host.frameLocator('#canvas iframe');
const shot = async (n) => {
  await page.waitForTimeout(380);
  await page.screenshot({ path: '../work/' + n + '.png' });
};
const wait = (ms) => page.waitForTimeout(ms);
const progress = offline ? page.locator('#seek') : page.getByLabel('Czas odtwarzania');
const seek = async (at) => {
  await progress.evaluate((el, v) => {
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, at);
  await wait(300);
};
const position = async () => Number(await progress.inputValue());
const play = () => (offline ? page.locator('#play').click() : page.locator('.controls .play').click());
const pixel = () => stage.locator('canvas').evaluate((c) => c.toDataURL('image/png').slice(-2600));
const change = async (action) => {
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/changes/'), { timeout: 25000 }),
    action(),
  ]);
  const data = (await response.text())
    .split(/\r?\n/)
    .filter((b) => b.startsWith('data:'))
    .map((b) => JSON.parse(b.slice(5)));
  assert.ok(
    data.some((e) => e.type === 'done'),
    JSON.stringify(data.find((e) => e.type === 'problem')),
  );
  await wait(500);
};
try {
  if (offline) await ctx.setOffline(true);
  await page.goto(offline ? new URL('../work/demo/START.html', import.meta.url).href : local);
  await wait(850);
  if (!offline && !(await stage.locator('canvas').count())) {
    await page.locator('.project').click();
    await page.locator('.entry').filter({hasText:'Gdzie jest moja paczka?'}).last().click();
  }
  const prefix = offline ? 'offline' : 'studio';
  await shot(prefix);
  await stage.locator('canvas').waitFor();
  const duration = Number(await progress.getAttribute('max'));
  console.log('Duration', duration);
  assert.ok(duration >= 30);
  await play();
  await wait(1650);
  await play();
  await wait(220);
  const paused = await position();
  assert.ok(paused > 1 && paused < 3.7);
  const stopped = await pixel();
  await wait(300);
  assert.equal(await pixel(), stopped);
  await seek(11);
  await shot(prefix + '-core');
  const first = await pixel();
  await seek(21);
  await shot(prefix + '-map');
  assert.notEqual(await pixel(), first);
  await seek(11);
  assert.equal(await pixel(), first);
  await seek(duration - 2);
  await shot(prefix + '-end');
  await stage.locator('button').click();
  await wait(300);
  assert.ok((await position()) > 13 && (await position()) < 24);
  await seek(0);
  if (!offline) {
    await page.setViewportSize({ width: 390, height: 844 });
    await shot('phone');
    await page.setViewportSize({ width: 1440, height: 900 });
    await btn('Eksportuj').click();
    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('.dialog a').click()]);
    await file.saveAs('../work/Prisma-W-drodze.zip');
    if (run) {
      await change(() => btn('Zmień kolory').click());
      await btn('Historia').click();
      await page.locator('.entry').last().click();
      await change(() => btn('Przywróć').click());
      await btn('Edytuj scenę').click();
      await page.locator('.dialog textarea').fill('Sprawdzam polską narrację.');
      await change(() => btn('Zapisz zmiany').click());
      const sample = await createProject('Próba');
      await page.reload();
      await stage.getByText('Próba').waitFor();
      await page.locator('.composer input[type=file]').setInputFiles('../src/test/resources/sample.webp');
      await page.locator('.queued img').waitFor();
      await page.locator('.composer textarea').fill('Wstaw obraz');
      await change(() => btn('Wyślij').click());
      await host.locator('#still').waitFor();
      assert.ok(await host.locator('#still').evaluate((n) => n.naturalWidth > 10));
      await btn('Obrazy').click();
      await btn('Edytuj').click();
      await page.getByLabel('Kadr').selectOption({ label: '1:1' });
      await page.getByLabel('Format').selectOption('jpg');
      await page.getByLabel('Szerokość w px').fill('640');
      await btn('Zapisz kopię').click();
      await page.getByText('Twoja kopia · 640 × 640 px').waitFor();
      await change(() => btn('Wstaw do sceny 1').click());
      await page.reload();
      await host.locator('#still').waitFor();
      assert.equal(await host.locator('#still').evaluate((n) => n.naturalWidth), 640);

      // Only remove the two projects created by this run, even if titles are duplicated.
      const active = await createProject('Druga próba');
      await page.locator('.composer textarea').fill('Niewysłana wiadomość');
      await page.locator('.project').click();
      await page.locator('#delete-' + sample).click();
      await btn('Anuluj').click();
      await page.locator('#delete-' + sample).click();
      await btn('Usuń na stałe').click();
      await page.locator('#delete-' + active).waitFor();
      assert.equal(await page.locator('#delete-' + sample).count(), 0);
      await btn('Zamknij').click();
      assert.equal(await page.locator('.composer textarea').inputValue(), 'Niewysłana wiadomość');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('.project').click();
      await page.locator('#delete-' + active).click();
      await page.keyboard.press('Escape');
      await page.locator('#delete-' + active).click();
      await btn('Usuń na stałe').click();
      await stage.locator('canvas').waitFor();
      await page.reload();
      await stage.locator('canvas').waitFor();
    }
  } else {
    await page.locator('#cc').click();
    assert.ok(await page.locator('#sub').isVisible());
  }
  assert.deepEqual(errors, []);
  console.log('OK', prefix);
} catch (e) {
  console.error(errors);
  await shot('error');
  throw e;
} finally {
  await browser.close();
}
