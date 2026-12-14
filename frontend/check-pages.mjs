import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, locale: 'pl-PL' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() >= 400) errors.push([r.status(), r.url()]); });
  if (!process.env.PAGES_URL) {
    await page.route('https://gallery.test/prisma/**', async route => {
      const file = new URL(route.request().url()).pathname.slice('/prisma/'.length) || 'index.html';
      assert.match(file, /^(?:(?:media|fonts)\/)?[\w-]+\.\w+$/);
      const path = fileURLToPath(new URL('../docs/' + file, import.meta.url));
      const range = route.request().headers().range?.match(/^bytes=(\d+)-(\d*)$/);
      if (!range) return route.fulfill({ path });
      // Match the byte ranges returned for MP3 seeks on GitHub Pages.
      const track = await readFile(path);
      const start = Number(range[1]);
      const end = range[2] ? Number(range[2]) : track.length - 1;
      return route.fulfill({
        status: 206, contentType: 'audio/mpeg', body: track.subarray(start, end + 1),
        headers: { 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${track.length}` }
      });
    });
  }
  await page.addInitScript(() => {
    // Capture only the text written by the gallery. Leave the system clipboard untouched.
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.copied = text; } } });
  });
  await page.goto(process.env.PAGES_URL || 'https://gallery.test/prisma/');
  await page.waitForFunction(() => players.length === 2 && players.every(a => a.readyState >= 1));
  assert.deepEqual(await page.evaluate(() => players.map(a => Math.round(a.duration))), [300,135]);
  const business = page.locator('#biznes');
  const course = page.locator('#szkolenie');
  const click = (section, button) => section.locator('.' + button).click();
  for (const section of [business, course]) {
    assert.equal(await section.locator('.screen button').count(), 0);
    assert.equal(await section.locator('.bar button.play').count(), 1);
    assert.equal(await section.getByRole('button', { name: 'Odtwórz', exact: true }).count(), 1);
  }
  await click(business, 'play');
  await page.waitForFunction(() => players[0].currentTime > .45);
  await click(business, 'cc');
  assert.match(await business.locator('.subtitle').innerText(), /Kurier/);
  await click(course, 'play');
  await page.waitForFunction(() => players[0].paused && players[1].currentTime > .35);
  await click(course, 'play');
  await click(course, 'cc');
  assert.match(await course.locator('.subtitle').innerText(), /GitHub Copilot/);
  await click(course, 'rate');
  await click(course, 'volume');
  assert.deepEqual(await page.evaluate(() => [players[1].paused, players[1].playbackRate, players[1].muted]), [true,1.25,true]);
  await click(course, 'contents');
  await course.locator('[data-index="4"]').click();
  assert.equal(await course.locator('.results .bad').count(), 1);
  await click(course, 'next');
  await course.locator('.diff .pass').waitFor();
  await click(course, 'prev');
  await course.locator('.results').waitFor();
  await click(course, 'fs');
  await course.locator('.player:is(:fullscreen,.expanded)').waitFor();
  await click(course, 'fs');
  await course.locator('.player:is(:fullscreen,.expanded)').waitFor({ state: 'detached' });
  // Run every chapter in both directions. Rewinding must restore the correct scene and captions.
  for (const width of [1280, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 820 });
    const checked = await page.evaluate(() => {
      let total = 0;
      for (const el of document.querySelectorAll('.example')) {
        const { duration, chapters } = shows[el.dataset.show];
        const slider = el.querySelector('input');
        for (const index of chapters.keys()) {
          const i = innerWidth > 750 ? index : chapters.length - index - 1;
          slider.value = (chapters[i+1]?.start ?? duration) - .2;
          slider.dispatchEvent(new Event('input'));
          const caption = el.querySelector('.subtitle');
          const selected = el.querySelector('[aria-current]');
          if (selected.dataset.index !== String(i) || caption.textContent !== chapters[i].cues.at(-1)[2]) {
            throw Error('Incorrect scene or captions: ' + chapters[i].title);
          }
          for (const part of el.querySelectorAll('.tools, .stage, .headline, .subtitle')) {
            if (part.scrollWidth > part.clientWidth + 1 || part.scrollHeight > part.clientHeight + 1) {
              throw Error('Overflow: ' + [innerWidth, chapters[i].title, part.className]);
            }
          }
          total++;
        }
      }
      return total;
    });
    assert.equal(checked, 21);
  }
  await page.locator('.practice summary').click();
  assert.match(await page.locator('.sample pre').textContent(), /kwotaGr > 15_000/);
  await course.locator('.copy').first().click();
  await page.waitForFunction(() => window.copied === document.querySelector('.sample pre').textContent);
  await course.locator('.copy').last().click();
  await page.waitForFunction(() => window.copied === document.querySelector('.sample blockquote').textContent);
  assert.deepEqual(errors, []);
  console.log('Gallery OK: 2 audio tracks, 21 chapters, 4 viewport sizes, controls and exercise.');
} finally {
  await browser.close();
}
