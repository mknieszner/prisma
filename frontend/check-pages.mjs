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
  await page.goto(process.env.PAGES_URL || 'https://gallery.test/prisma/');
  await page.waitForFunction(() => players.length === 2 && players.every(a => a.readyState >= 1));
  assert.deepEqual(await page.evaluate(() => players.map(a => Math.round(a.duration))), [150,300]);
  const course = page.locator('#szkolenie');
  const business = page.locator('#biznes');
  assert.deepEqual(await page.locator('.example').evaluateAll(sections => sections.map(s => s.id)), ['szkolenie', 'biznes']);
  assert.deepEqual(await page.locator('.headline > span:first-child').allTextContents(), ['01', '02']);
  assert.equal(await course.locator('details').count(), 0);
  assert.match(await course.locator('.player + .afterword').innerText(), /szkolenia wewnętrznego/);
  assert.match(await business.locator('.player + .afterword').innerText(), /firmy kurierskiej/);
  const click = (section, button) => section.locator('.' + button).click();
  for (const section of [course, business]) {
    assert.equal(await section.locator('.screen button').count(), 0);
    assert.equal(await section.locator('.bar button.play').count(), 1);
    assert.equal(await section.getByRole('button', { name: 'Odtwórz', exact: true }).count(), 1);
  }
  await click(business, 'play');
  await page.waitForFunction(() => players[1].currentTime > .45);
  await click(business, 'cc');
  assert.match(await business.locator('.subtitle').innerText(), /Kurier/);
  await click(course, 'play');
  await page.waitForFunction(() => players[1].paused && players[0].currentTime > .35);
  await click(course, 'play');
  await click(course, 'cc');
  assert.match(await course.locator('.subtitle').innerText(), /JavaScript/);
  await click(course, 'rate');
  await click(course, 'volume');
  assert.deepEqual(await page.evaluate(() => [players[0].paused, players[0].playbackRate, players[0].muted]), [true,1.25,true]);
  await click(course, 'contents');
  await course.locator('[data-index="4"]').click();
  assert.match(await course.locator('.actual code').textContent(), /'JavaScript', 'Java'/);
  await click(course, 'next');
  assert.match(await course.locator('.patch .ide').textContent(), /if \(id !== latest\) return/);
  await click(course, 'prev');
  await course.locator('.failure .stack').waitFor();
  await click(course, 'fs');
  await course.locator('.player:is(:fullscreen,.expanded)').waitFor();
  await click(course, 'fs');
  await course.locator('.player:is(:fullscreen,.expanded)').waitFor({ state: 'detached' });
  // Covers respond to the same seeks as the captions, independently of the silent preview.
  for (const section of [course, business]) {
    const cover = section.locator('.poster canvas[aria-hidden="true"]');
    for (const motion of ['no-preference', 'reduce']) {
      await page.emulateMedia({ reducedMotion: motion });
      const result = await section.evaluate(el => {
        const input = el.querySelector('input');
        function seek(seconds) {
          input.value = seconds;
          input.dispatchEvent(new Event('input'));
          return el.querySelector('.poster canvas').toDataURL();
        }
        const start = seek(0);
        const middle = seek(7.2);
        const back = seek(0);
        return { changed: start !== middle, restored: back === start };
      });
      assert.equal(await cover.count(), 1);
      assert.deepEqual(result, { changed: motion !== 'reduce', restored: true });
    }
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // Jump directly to the response events in both replays, then rewind the exercise.
  const lesson = await course.evaluate(el => {
    const input = el.querySelector('input');
    const endOfCue = (i,j) => {
      input.value = shows.copilot.chapters[i].cues[j][1] - .1;
      input.dispatchEvent(new Event('input'));
    };
    function replay(i,j) {
      endOfCue(i,j);
      return [el.querySelector('.query b').textContent, el.querySelector('.hit b').textContent];
    }
    const before = [replay(1,2), replay(1,3), replay(1,2)];
    const after = [replay(6,1), replay(6,2)];
    endOfCue(7,3);
    const answer = el.querySelector('.solution b').textContent;
    endOfCue(7,1);
    return { before, after, answer, hidden: !el.querySelector('.solved') };
  });
  const correct = ['JavaScript','JavaScript'];
  assert.deepEqual(lesson, {
    before: [correct,['JavaScript','Java'],correct], after: [correct,correct],
    answer: 'Tylko odpowiedź 3', hidden: true
  });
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
    assert.equal(checked, 22);
  }
  assert.deepEqual(errors, []);
  console.log('Gallery OK: 2 audio tracks, 22 chapters, request ordering, 4 viewport sizes, controls and descriptions.');
} finally {
  await browser.close();
}
