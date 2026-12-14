'use strict';

const paths = {
  play: '<path fill="currentColor" stroke="none" d="M5 4a1.5 1.5 0 0 1 2.3-1.3l13 8a1.5 1.5 0 0 1 0 2.6l-13 8A1.5 1.5 0 0 1 5 20Z"/>',
  pause: '<path stroke-width="4" d="M8 5v14M16 5v14"/>',
  prev: '<path d="M5 5v14M19 5 8 12l11 7z"/>',
  next: '<path d="M19 5v14M5 5l11 7-11 7z"/>',
  volume: '<path d="M11 4 5 9H2v6h3l6 5zM15 8q4 4 0 8M18 5q7 7 0 14"/>',
  muted: '<path d="M11 4 5 9H2v6h3l6 5zM16 9l6 6m-6 0 6-6"/>',
  contents: '<path d="M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1"/>',
  cc: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M10 10a2.5 2.5 0 1 0 0 4m8-4a2.5 2.5 0 1 0 0 4"/>',
  fs: '<path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/>',
  exit: '<path d="M9 3v6H3m12-6v6h6M3 15h6v6m12-6h-6v6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  close: '<path d="M5 5l14 14m0-14L5 19"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name]}</svg>`;
const clock = seconds => Math.floor(seconds/60) + ':' + String(Math.floor(seconds%60)).padStart(2, '0');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const players = [];

function install(section) {
  const key = section.dataset.show;
  const {chapters, duration} = shows[key];
  const box = section.querySelector('.player');
  const label = section.querySelector('h2').textContent;
  const at = sel => box.querySelector(sel);
  const audio = new Audio();
  audio.preload = 'metadata';
  audio.src = section.dataset.audio;
  players.push(audio);
  section.querySelector('.headline').insertAdjacentHTML('beforeend',
    `<span class="meta">${icon('clock')}${clock(duration)}</span>`);
  const control = (name,title,content=icon(name)) =>
    `<button type="button" class="${name}" title="${title}" aria-label="${title}">${content}</button>`;
  box.setAttribute('role','group');
  box.setAttribute('aria-label', label);
  box.innerHTML = `
    <div class="screen">
      <div class="stage"></div>
      <div class="subtitle" hidden><span></span></div>
    </div>
    <div class="bar">
      <div class="seek">
        <div class="rail">${chapters.slice(1).map(ch=>`<i style="left:${ch.start/duration*100}%"></i>`).join('')}</div>
        <input aria-label="Czas odtwarzania" type="range" min="0" step="0.01" value="0" max="${duration}">
      </div>
      <div class="tools">
        ${control('play','Odtwórz')}
        ${control('prev','Poprzedni rozdział')}
        ${control('next','Następny rozdział')}
        <div class="time"><time>0:00</time><span> / ${clock(duration)}</span></div>
        ${control('contents','Rozdziały',icon('contents')+'<span>Rozdziały</span>')}
        ${control('volume','Wycisz')}
        ${control('cc','Napisy')}
        ${control('rate','Prędkość odtwarzania','1×')}
        ${control('fs','Pełny ekran')}
      </div>
    </div>
    <div class="list" hidden>
      <div class="list-title">Rozdziały ${control('close','Zamknij listę')}</div>
      <div class="chapters">${chapters.map((ch,i)=>`<button data-index="${i}">${ch.title}<time>${clock(ch.start)}</time></button>`).join('')}</div>
    </div>
    <div class="notice" role="alert" hidden></div>`;
  const stage = at('.stage');
  const slider = at('input');
  const menu = at('.list');
  const chaptersButton = at('.contents');
  const caption = at('.subtitle');
  let frame, current=-1, lastSecond=-1, lastPhrase='', captions=false;
  let paint;
  // Negative time is a silent, one-shot lead-in. The audio clock always starts at zero.
  let lead = reduced.matches ? 0 : -4.8, lastTick = 0, visible = false, started = false;
  const setIcon = (selector, name, title) => {
    const button = at(selector);
    button.innerHTML = icon(name);
    button.title = title;
    button.setAttribute('aria-label', title);
  };
  function render() {
    const t = audio.ended ? duration : Math.min(duration, audio.currentTime);
    const i = chapters.findLastIndex(c=>c.start<=t);
    const chapter = chapters[i];
    if (i !== current) {
      current = i;
      paint = mountScene(stage, key, i, chapter, chapters.length);
      at('.prev').disabled = i === 0;
      at('.next').disabled = i === chapters.length-1;
      at('.chapters [aria-current]')?.removeAttribute('aria-current');
      at('[data-index="'+i+'"]').setAttribute('aria-current', 'step');
      at('.contents span').textContent = i ? chapter.title : 'Rozdziały';
    }
    const length = (chapters[i+1]?.start ?? duration) - chapter.start;
    const phrase = chapter.cues.findLastIndex(([start])=>start<=t);
    paint({time:t, lead, index:i, localTime:t-chapter.start, progress:(t-chapter.start)/length,
      chapterDuration:length, cue:Math.max(0,phrase), reduced:reduced.matches});
    const text = captions ? chapter.cues[Math.max(phrase,0)][2] : '';
    if (lastPhrase !== text) {
      caption.firstChild.textContent = text;
      lastPhrase = text;
    }
    slider.value = t;
    at('.seek').style.setProperty('--pct', (100*t/duration)+'%');
    if (lastSecond !== Math.floor(t)) {
      lastSecond = Math.floor(t);
      at('.time time').textContent = clock(t);
      slider.setAttribute('aria-valuetext',clock(t)+' z '+clock(duration));
    }
  }
  function tick(now = performance.now()) {
    const preview = !started && visible && !document.hidden && lead < 0 && !reduced.matches;
    if (preview && lastTick) lead = Math.min(0, lead + Math.max(0, now - lastTick) / 1000);
    lastTick = preview ? now : 0;
    render();
    if ((preview && lead < 0) || (!audio.paused && !audio.ended)) frame = requestAnimationFrame(tick);
  }
  function refreshPreview() {
    if (reduced.matches) lead = 0;
    lastTick = 0;
    if (audio.paused) {
      cancelAnimationFrame(frame);
      tick();
    }
  }
  function sync() {
    cancelAnimationFrame(frame);
    const paused = audio.paused || audio.ended;
    const title = audio.ended ? 'Odtwórz ponownie' : paused ? 'Odtwórz' : 'Pauza';
    setIcon('.play',paused?'play':'pause',title);
    tick();
  }
  function fail() {
    at('.notice').textContent = 'Nie udało się odtworzyć narracji. Sprawdź połączenie i spróbuj ponownie.';
    at('.notice').hidden = false;
  }
  function seek(t) {
    if (!started) lead = 0;
    started = true;
    audio.currentTime = Math.max(0,Math.min(duration,t));
    render();
  }
  function list(visible,focus=true) {
    menu.hidden = !visible;
    chaptersButton.setAttribute('aria-expanded',String(visible));
    if (focus) (visible ? at('.chapters [aria-current]') : chaptersButton).focus({preventScroll:true});
    if (visible) at('.chapters [aria-current]').scrollIntoView({block:'nearest'});
  }
  function play() {
    if (!audio.paused) { audio.pause(); return; }
    for (const other of players) if (other !== audio) other.pause();
    if (audio.ended || audio.currentTime >= duration-.02) seek(0);
    at('.notice').hidden=true;
    started = true;
    audio.play().catch(e=>{ if(e.name!=='AbortError') fail(); });
  }
  audio.addEventListener('play',sync);
  audio.addEventListener('pause',sync);
  audio.addEventListener('ended',sync);
  audio.addEventListener('seeked',render);
  audio.addEventListener('error',fail);
  slider.oninput = () => seek(Number(slider.value));
  at('.play').onclick = play;
  at('.next').onclick = () => seek(chapters[current+1].start);
  at('.prev').onclick = () => seek(chapters[current-1].start);
  chaptersButton.onclick = () => list(menu.hidden);
  at('.close').onclick = () => list(false);
  at('.chapters').onclick = e => {
    const btn = e.target.closest('button');
    if (btn) { seek(chapters[btn.dataset.index].start); list(false); }
  };
  document.addEventListener('click',e=>{
    if(!menu.hidden && !menu.contains(e.target) && !chaptersButton.contains(e.target)) list(false,false);
  });
  at('.cc').setAttribute('aria-pressed','false');
  at('.cc').onclick = () => {
    captions = !captions;
    caption.hidden = !captions;
    at('.cc').setAttribute('aria-pressed',String(captions));
    render();
  };
  at('.volume').onclick = () => {
    audio.muted=!audio.muted;
    setIcon('.volume',audio.muted?'muted':'volume',audio.muted?'Włącz dźwięk':'Wycisz');
  };
  at('.rate').onclick = () => {
    const speeds=[1,1.25,1.5,2,.75];
    audio.playbackRate=speeds[(speeds.indexOf(audio.playbackRate)+1)%speeds.length];
    const value=String(audio.playbackRate).replace('.',',')+'×';
    at('.rate').textContent=value;
    at('.rate').setAttribute('aria-label','Prędkość odtwarzania '+value);
  };
  const full = () => box.classList.contains('expanded') || document.fullscreenElement===box;
  function refreshFull() {
    setIcon('.fs',full()?'exit':'fs',full()?'Zamknij pełny ekran':'Pełny ekran');
  }
  document.addEventListener('fullscreenchange',refreshFull);
  at('.fs').onclick = async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.fullscreenEnabled) {
      try { await box.requestFullscreen(); } catch { box.classList.toggle('expanded'); }
    } else box.classList.toggle('expanded');
    refreshFull();
  };
  box.addEventListener('keydown',e=>{
    if (e.key==='Escape') {
      if (!menu.hidden) list(false);
      if (box.classList.contains('expanded')) { box.classList.remove('expanded'); refreshFull(); }
      return;
    }
    if (e.target===slider || !menu.hidden || e.altKey || e.ctrlKey || e.metaKey) return;
    const action = {ArrowLeft:'prev',ArrowRight:'next',KeyM:'volume',KeyC:'cc',KeyF:'fs',KeyK:'play'}[e.code];
    if (action) { e.preventDefault(); at('.'+action).click(); }
  });
  new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= .45;
    refreshPreview();
  }, {threshold:.45}).observe(stage);
  new ResizeObserver(() => { if (!current && audio.paused) render(); }).observe(stage);
  reduced.addEventListener('change', refreshPreview);
  document.addEventListener('visibilitychange', refreshPreview);
  list(false,false);
  sync();
}
document.querySelectorAll('.example').forEach(install);
