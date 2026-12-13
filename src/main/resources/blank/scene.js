const rings = Array.from({ length: 42 }, (_, i) =>
  document.querySelector('#rings').appendChild(document.createElement('i')),
);
const title = document.querySelector('h1'),
  label = document.querySelector('span');
function render(f) {
  title.textContent = f.chapter.title;
  label.textContent = prisma.chapters.length > 1 ? String(f.index + 1).padStart(2, '0') : '';
  title.style.fontSize = Math.min(8, 56 / Math.sqrt(f.chapter.title.length)) + 'vw';
  title.style.transform = 'translateY(' + Math.sin(f.progress * Math.PI) * -1 + 'vw)';
  rings.forEach((r, i) => {
    r.style.transform =
      'rotate(' +
      (i * 3 + f.time * 5) +
      'deg) scale(' +
      (0.53 + i / 92 + Math.sin(f.time + i * 0.09) * 0.04) +
      ')';
    r.style.opacity = 0.09 + (0.28 * i) / 42;
  });
}
