'use strict';

// One isolated browser per request. Only the packaged player is served, entirely in memory.
const { chromium } = require('playwright-core');
const root = 'https://prisma.invalid/show/';
const viewport = { width: 1280, height: 720 };
class ReviewError extends Error {}

async function launch() {
  for (const channel of ['chrome', 'msedge']) {
    try {
      return await chromium.launch({
        channel,
        headless: true,
        chromiumSandbox: true,
        timeout: 8500,
        args: ['--mute-audio', '--disable-background-networking', '--disable-extensions'],
      });
    } catch {
      /* Try the other installed browser. */
    }
  }
  throw new ReviewError('Nie udało się uruchomić Edge ani Chrome do podglądu.');
}

async function player(browser, files, data) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    locale: 'pl-PL',
    offline: true,
    permissions: [],
    serviceWorkers: 'block',
    acceptDownloads: false,
  });
  const types = {
    html: 'text/html; charset=utf-8',
    js: 'text/javascript; charset=utf-8',
    css: 'text/css',
    woff2: 'font/woff2',
  };
  await context.route('**/*', (route) => {
    const url = route.request().url();
    const key = url.slice(root.length);
    if (!url.startsWith(root) || !Object.hasOwn(files, key)) return route.abort();
    return route.fulfill({ contentType: types[key.split('.').at(-1)], body: Buffer.from(files[key], 'base64') });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(7500);
  await page.setContent(
    '<style>iframe{position:fixed;inset:0;width:100%;height:100%;border:0}</style><iframe src="' +
      root +
      'index.html"></iframe>',
  );
  const host = await (await page.locator('iframe').elementHandle()).contentFrame();
  // Listen before loading, even for an empty or faulty first scene.
  const problem = await page.evaluate(
    (data) =>
      new Promise((resolve) => {
        const player = document.querySelector('iframe').contentWindow;
        const timer = setTimeout(() => resolve('Przekroczono czas inicjalizacji.'), 15000);
        const receive = (event) => {
          if (event.source !== player || event.data?.type !== 'review') return;
          clearTimeout(timer);
          window.removeEventListener('message', receive);
          resolve(event.data.error);
        };
        window.addEventListener('message', receive);
        player.postMessage({ type: 'load', data }, '*');
      }),
    data,
  );
  if (problem) throw new ReviewError('Błąd renderowania sceny. Diagnostyka: ' + problem);
  const scene = await (await host.locator('#canvas iframe').elementHandle()).contentFrame();
  if (!scene) throw new ReviewError('Nie udało się odczytać sceny.');
  return { page, host, scene };
}

async function seek(host, scene, seconds) {
  // Register after the player's own message handler. A seek includes a postMessage
  // to the sandbox, so the parent returning from seek() alone is not a paint fence.
  await scene.evaluate((time) => {
    window.__prismaPainted = false;
    function receive(event) {
      if (event.source !== parent || event.data?.type !== 'frame' || event.data.frame.time !== time) return;
      window.removeEventListener('message', receive);
      window.__prismaPainted = true;
    }
    window.addEventListener('message', receive);
  }, seconds);
  await host.evaluate((time) => window.seek(time), seconds);
  await scene.waitForFunction(() => window.__prismaPainted);
  await Promise.all(
    [scene, host].map((frame) =>
      frame.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(Array.from(document.images, (img) => img.decode().catch(() => {})));
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      }),
    ),
  );
  if (await host.locator('#fault').isVisible())
    throw new ReviewError('Scena zgłosiła błąd w czasie ' + seconds + ' s.');
}

// Coordinates are relative to the real scene viewport. Text ranges avoid reporting
// collisions between a container's padding and its children, or decorative layers.
function inspectLayout() {
  const entries = [];
  let truncated = false;
  const root = document.getElementById('root');
  const box = (r) => [r.x, r.y, r.width, r.height].map(Math.round);
  const name = (el) =>
    (el.localName + (el.id ? '#' + el.id : '') + Array.from(el.classList, (c) => '.' + c).join('')).slice(0, 90);
  const clipped = (r, parent, x = true, y = true) =>
    (x && (r.left < parent.left - 1 || r.right > parent.right + 1)) ||
    (y && (r.top < parent.top - 1 || r.bottom > parent.bottom + 1));
  const bounds = new DOMRect(0, 0, innerWidth, innerHeight);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.nodeType === Node.TEXT_NODE;
    if (text ? !node.textContent.trim() : !node.matches('img,svg,video,canvas,button,input')) continue;
    const el = text ? node.parentElement : node;
    if (
      !el ||
      el.closest('script,style,template,defs,title,desc') ||
      !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    )
      continue;
    let rects;
    if (text) {
      const range = document.createRange();
      range.selectNodeContents(node);
      rects = Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
    } else rects = [el.getBoundingClientRect()];
    if (!rects.length || !rects[0].width || !rects[0].height) continue;
    if (entries.length >= 100) {
      truncated = true;
      break;
    }
    const style = getComputedStyle(el);
    const item = { element: name(el), box: box(el.getBoundingClientRect()) };
    if (text) {
      item.text = node.textContent.trim().slice(0, 100);
      item.font = style.fontSize;
      item.color = style.color;
      item.lines = rects.slice(0, 8).map(box);
    }
    if (el.localName === 'img' && !el.naturalWidth) item.missingImage = true;
    if (rects.some((r) => clipped(r, bounds))) item.outside = true;
    for (let p = text ? el : el.parentElement; p && p !== root; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const b = p.getBoundingClientRect();
      if (rects.some((r) => clipped(r, b, s.overflowX !== 'visible', s.overflowY !== 'visible'))) {
        item.clippedBy = name(p);
        break;
      }
    }
    entries.push({ item, rects, el });
  }
  const overlaps = [];
  for (let i = 0; i < entries.length && overlaps.length < 50; i++) {
    const a = entries[i];
    if (!a.item.text) continue;
    for (let j = 0; j < i && overlaps.length < 50; j++) {
      const b = entries[j];
      if (!b.item.text || a.el === b.el) continue;
      const touches = a.rects
        .slice(0, 20)
        .some((p) =>
          b.rects
            .slice(0, 20)
            .some(
              (q) =>
                Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2 &&
                Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 2,
            ),
        );
      if (touches) overlaps.push([j, i]);
    }
  }
  return {
    boxes: 'x, y, width, height (px)',
    elements: entries.map((e) => e.item),
    possibleTextOverlaps: overlaps,
    truncated,
  };
}

// Use the same sequential sums and boundary rule as player.js.
function plan(mode, args, clips, selected) {
  let total = 0;
  const starts = clips.map((c) => {
    const t = total;
    total += c.duration;
    return t;
  });
  const n = (key, fallback, min, max, integer = false) => {
    const value = args[key] ?? fallback;
    if (!Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
      throw new ReviewError('Sprawdź parametr ' + key + '. Zakres od ' + min + ' do ' + max + '.');
    }
    return value;
  };
  const last = clips.length - 1;
  const index = n('index', Math.min(selected, last), 0, last, true);
  const progress = n('progress', 0.5, 0, 1);
  const at = (i, p) => {
    const duration = clips[i].duration;
    const end = starts[i] + duration;
    // At a cut, show the last instant of the requested scene.
    return Math.min(starts[i] + duration * p, i === last ? end : end - Math.min(0.001, duration / 2));
  };
  let times;
  if (mode === 'preview_storyboard') {
    const first = n('startIndex', 0, 0, last, true);
    const end = n('endIndex', last, first, last, true);
    times = starts.slice(first, end + 1).map((_, i) => at(first + i, progress));
  } else if (mode === 'preview_animation') {
    const frames = n('frames', 6, 2, 12, true);
    const first = n('fromSeconds', at(index, 0), 0, total);
    const end = n('toSeconds', at(index, 1), first, total);
    if (end <= first) throw new ReviewError('Wybierz przedział o dodatniej długości.');
    times = Array.from({ length: frames }, (_, i) =>
      i === frames - 1 ? end : first + ((end - first) * i) / (frames - 1),
    );
  } else {
    times = [n('seconds', mode === 'preview_at' ? undefined : at(index, progress), 0, total)];
  }
  return {
    total,
    frames: times.map((time) => {
      const index = starts.findLastIndex((t) => time >= t);
      return { time, index, label: 'Scena ' + (index + 1) + '   /   ' + Number(time.toFixed(3)) + ' s' };
    }),
  };
}

// Compose only screenshots of the player in the trusted parent document.
async function sheet(page, frames) {
  return page.evaluate(async (images) => {
    const canvas = document.createElement('canvas');
    const w = 640,
      h = 360,
      header = 38;
    canvas.width = w * 2;
    canvas.height = (h + header) * Math.ceil(images.length / 2);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#131625';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = '600 18px "Segoe UI", Arial';
    ctx.fillStyle = '#f6f7ff';
    ctx.imageSmoothingQuality = 'high';
    for (let i = 0; i < images.length; i++) {
      const img = new Image();
      img.src = 'data:image/jpeg;base64,' + images[i].data;
      await img.decode();
      const x = (i % 2) * w,
        y = Math.floor(i / 2) * (h + header);
      ctx.fillText(images[i].label, x + 14, y + 26);
      ctx.drawImage(img, x, y + header, w, h);
    }
    return canvas.toDataURL('image/jpeg', 0.91).split(',')[1];
  }, frames);
}

async function render({ mode, args, files, data, selected }) {
  const { total, frames } = plan(mode, args, data.clips, selected);
  const browser = await launch();
  try {
    const { page, host, scene } = await player(browser, files, data);
    const result = { total, viewport, frames, images: [] };
    const batch = [];
    for (const frame of frames) {
      await seek(host, scene, frame.time);
      if (mode === 'inspect_layout') {
        result.layout = (await host.locator('#still').isVisible())
          ? { fullScreenImage: true, objectFit: 'contain', hiddenScene: true }
          : await scene.evaluate(inspectLayout);
        continue;
      }
      const data = (await page.screenshot({ type: 'jpeg', quality: 92 })).toString('base64');
      if (frames.length === 1) result.images.push(data);
      else {
        batch.push({ label: frame.label, data });
        if (batch.length === 6 || frame === frames.at(-1)) {
          result.images.push(await sheet(page, batch));
          batch.length = 0;
        }
      }
    }
    return result;
  } finally {
    await browser.close();
  }
}

async function main() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const result = await render(JSON.parse(Buffer.concat(chunks).toString('utf8')));
  process.stdout.write(JSON.stringify(result));
}
if (require.main === module)
  main().catch((error) => {
    const message =
      error instanceof ReviewError ? error.message : 'Nie udało się odczytać kadru. Sprawdź renderowanie sceny.';
    process.stdout.write(JSON.stringify({ error: message }));
  });
module.exports = { plan, render };
