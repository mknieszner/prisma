// The same host owns audio, seeking and controls in the studio and in START.html.
'use strict';
const byId = (id) => document.getElementById(id);
const offline = !!byId('data');
const audio = new Audio();
let clips = [],
  chapters = [],
  starts = [],
  total = 0,
  index = -1,
  position = 0,
  speed = 1,
  captions = false,
  playing = false,
  last = 0,
  lastUpdate = 0,
  handle,
  silent = false,
  audioStart = 0,
  nextAudio = Infinity,
  captionText = [],
  scene,
  ready = false,
  program,
  review;
const clock = (n) => Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0');
function frameAt(time, at = index) {
  const localTime = time - starts[at],
    chapterDuration = clips[at].duration;
  return {
    time,
    duration: total,
    index: at,
    localTime,
    chapterDuration,
    progress: Math.min(1, Math.max(0, localTime / chapterDuration)),
    playing,
  };
}
function load(data, start = 0, key = '') {
  pause();
  program = data;
  ready = false;
  review = key;
  clips = data.clips;
  chapters = data.deck.chapters;
  total = 0;
  starts = clips.map((c) => {
    const t = total;
    total += c.duration;
    return t;
  });
  document.title = data.deck.title;
  byId('total').textContent = clock(total);
  byId('seek').max = total;
  byId('fault').hidden = true;
  const next = document.createElement('iframe');
  next.title = 'Animacja';
  next.setAttribute('sandbox', 'allow-scripts');
  next.setAttribute('referrerpolicy', 'no-referrer');
  next.src = 'stage.html';
  scene = next;
  byId('canvas').replaceChildren(scene);
  index = -1;
  seek(starts[Math.min(start, clips.length - 1)] || 0);
}
function report(error) {
  if (!offline) parent.postMessage({ type: 'review', key: review, error }, '*');
  review = '';
}
window.addEventListener('message', (e) => {
  if (!scene || e.source !== scene.contentWindow || !e.data) return;
  const { type, value } = e.data;
  if (type === 'ready' && !ready) {
    ready = true;
    const checks = review
      ? starts.flatMap((t, i) => [0, 0.5, 0.98].map((p) => frameAt(t + p * clips[i].duration, i)))
      : [];
    scene.contentWindow.postMessage(
      { type: 'init', deck: program.deck, media: program.media || {}, frame: frameAt(position), checks },
      '*',
    );
  } else if (type === 'painted') report('');
  else if (type === 'fault') {
    byId('fault').hidden = false;
    report(String(value).slice(0, 350));
    pause();
  } else if (type === 'jump' && Number.isInteger(value) && chapters[value]) command('chapter', value);
  else if (type === 'key' && ['play', 'back', 'next', 'volume', 'cc'].includes(value)) command(value);
});
function draw(chapter) {
  const still = byId('still');
  still.hidden = !chapter.image;
  if (chapter.image) still.src = program.media[chapter.image];
  else still.removeAttribute('src');
  captionText = [];
  for (const word of chapter.narration.split(/\s+/)) {
    if (!captionText.length || captionText.at(-1).length + word.length > 60) captionText.push(word);
    else captionText[captionText.length - 1] += ' ' + word;
  }
}
function update(force = false) {
  const local = position - starts[index];
  if (ready) scene.contentWindow.postMessage({ type: 'frame', frame: frameAt(position) }, '*');
  const sub = byId('sub');
  sub.hidden = !captions || !chapters[index].narration;
  if (!sub.hidden) {
    const text =
      captionText[
        Math.min(captionText.length - 1, Math.floor((local / clips[index].duration) * captionText.length))
      ];
    if (sub.textContent !== text) sub.textContent = text;
  }
  if (!force && performance.now() - lastUpdate < 70) return;
  lastUpdate = performance.now();
  if (offline) {
    byId('seek').value = position;
    byId('clock').textContent = clock(position);
    byId('play').textContent = playing ? 'Ⅱ' : '▶';
    byId('cc').classList.toggle('on', captions);
    byId('volume').classList.toggle('on', audio.muted);
    byId('speed').textContent = speed + '×';
  } else
    parent.postMessage(
      { type: 'state', index, playing, position, total, speed, captions, muted: audio.muted },
      '*',
    );
}
function startAudio() {
  const url = clips[index].url;
  silent = !url;
  if (!url) return;
  audio.playbackRate = speed;
  if (Number.isFinite(audio.duration) && position - audioStart >= audio.duration) {
    silent = true;
    return;
  }
  const src = audio.src;
  audio.play().catch((e) => {
    if (audio.src !== src || e.name === 'AbortError') return;
    silent = true;
    if (!offline) parent.postMessage({ type: 'audioError' }, '*');
  });
}
function seek(time) {
  position = Math.min(total, Math.max(0, time));
  const next = starts.findLastIndex((t) => position >= t);
  audio.pause();
  if (next !== index) {
    index = next;
    draw(chapters[index]);
  }
  const clip = clips[index];
  const parts = clip.continuations || [];
  const part = parts.findLastIndex((p) => starts[index] + p.start <= position);
  audioStart = starts[index] + (parts[part]?.start ?? 0);
  nextAudio = starts[index] + (parts[part + 1]?.start ?? Infinity);
  const url = parts[part]?.url ?? clip.url;
  if (url) {
    if (audio.getAttribute('src') !== url) audio.src = url;
    audio.currentTime = position - audioStart;
  } else audio.removeAttribute('src');
  last = performance.now();
  if (playing) startAudio();
  update(true);
}
function tick(now) {
  if (!playing) return;
  if (!silent && !audio.ended) position = audioStart + audio.currentTime;
  else position += (Math.max(0, now - last) * speed) / 1000;
  last = now;
  if (position >= total) {
    position = total;
    pause();
    return;
  }
  if (position >= starts[index] + clips[index].duration) seek(starts[index + 1]);
  else if (position >= nextAudio || (!silent && audio.ended && Number.isFinite(nextAudio))) seek(nextAudio);
  update();
  handle = requestAnimationFrame(tick);
}
function pause() {
  playing = false;
  audio.pause();
  cancelAnimationFrame(handle);
  if (index >= 0) update(true);
}
function command(key, v) {
  if (!chapters.length) return;
  switch (key) {
    case 'play':
      if (playing) {
        pause();
        return;
      }
      if (position >= total - 0.02) seek(0);
      playing = true;
      last = performance.now();
      startAudio();
      handle = requestAnimationFrame(tick);
      break;
    case 'pause':
      pause();
      break;
    case 'seek':
      seek(v);
      break;
    case 'chapter':
      seek(starts[v] ?? 0);
      break;
    case 'back':
      seek(starts[Math.max(index - 1, 0)]);
      break;
    case 'next':
      seek(starts[Math.min(index + 1, chapters.length - 1)]);
      break;
    case 'volume':
      audio.muted = !audio.muted;
      break;
    case 'cc':
      captions = !captions;
      break;
    case 'speed':
      speed = v || { 1: 1.25, 1.25: 1.5, 1.5: 0.75, 0.75: 1 }[speed] || 1;
      audio.playbackRate = speed;
      break;
    case 'fs':
      document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
      break;
  }
  update(true);
}
if (offline) {
  document.body.classList.add('offline');
  byId('controls').hidden = false;
  load({ ...JSON.parse(byId('data').textContent), media: window.PRISMA_MEDIA || {} });
  document.querySelectorAll('button').forEach((el) => (el.onclick = () => command(el.id)));
  byId('seek').oninput = (e) => command('seek', Number(e.target.value));
} else {
  window.addEventListener('message', (e) => {
    if (e.source !== parent || !e.data) return;
    const { type, data, start, value } = e.data;
    if (type === 'load') load(data, start, e.data.key);
    else command(type, value);
  });
  parent.postMessage({ type: 'ready' }, '*');
}
byId('stage').onclick = () => command('play');
addEventListener('keydown', (e) => {
  if (e.target.matches('button,input')) return;
  const key = { Space: 'play', ArrowRight: 'next', ArrowLeft: 'back', KeyM: 'volume', KeyC: 'cc' }[e.code];
  if (key) {
    e.preventDefault();
    command(key);
  }
});
