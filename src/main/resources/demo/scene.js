const $ = (q) => document.querySelector(q);
const canvas = $('canvas'),
  g = canvas.getContext('2d');
const accent = prisma.accent,
  pi = Math.PI,
  tau = 2 * pi;
const clamp = (t) => Math.max(0, Math.min(1, t));
function smooth(t) {
  t = clamp(t);
  return t * t * (3 - 2 * t);
}
function path(points, color, width = 1, fill = false) {
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  if (fill) {
    g.closePath();
    g.fillStyle = color;
    g.fill();
  } else {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineJoin = g.lineCap = 'round';
    g.stroke();
  }
}
function dot(x, y, r, color) {
  g.beginPath();
  g.arc(x, y, r, 0, tau);
  g.fillStyle = color;
  g.fill();
}
function glow(x, y, r, color) {
  const c = g.createRadialGradient(x, y, 0, x, y, r);
  c.addColorStop(0, color);
  c.addColorStop(1, color.slice(0, 7) + '00');
  g.fillStyle = c;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function grad(x, y, x2, y2, c1, c2) {
  const a = g.createLinearGradient(x, y, x2, y2);
  a.addColorStop(0, c1);
  a.addColorStop(1, c2);
  return a;
}
let seed = 92;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const stars = Array.from({ length: 400 }, () => [random() * 1800, random() * 900, random(), random() * tau]);
function space(t) {
  g.fillStyle = '#070e20';
  g.fillRect(0, 0, 1600, 900);
  glow(1185, 395, 758, '#24478abe');
  glow(997, 545, 470, accent + '22');
  for (const [x, y, z, a] of stars) {
    g.globalAlpha = (0.15 + 0.6 * z) * (0.72 + 0.28 * Math.sin(t * 0.8 + a)) * clamp((x - 470) / 650);
    dot((x + z * t * 5) % 1800, y + Math.sin(z * t + a) * 6, z * 1.7 + 0.3, '#b4edff');
  }
  g.globalAlpha = 1;
}
function ellipse(x, y, rx, ry, angle, start, end, color, line = 1) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, angle, start, end);
  g.strokeStyle = color;
  g.lineWidth = line;
  g.stroke();
}
function track(t, front) {
  for (let i = 0; i < 3; i++) {
    let x = 1160,
      y = 445,
      r = 369 + i * 37,
      h = 104 + i * 12,
      a = -0.38 + i * 0.32;
    let start = front ? 0 : pi;
    ellipse(x, y, r, h, a, start, start + pi, front ? '#a4d5ff39' : '#77baf846', 1.45);
    const v = (((t * (0.78 + i * 0.15) + i * 2.15 + 0.3) % tau) + tau) % tau;
    if (v < pi !== front) continue;
    const c = i === 1 ? '#ffc273' : accent;
    g.save();
    g.translate(x, y);
    g.rotate(a);
    for (let j = 1; j <= 28; j++) {
      g.globalAlpha = 1 - j / 28;
      ellipse(0, 0, r, h, 0, v - j * 0.024, v - (j - 1) * 0.024, c, 3);
    }
    g.globalAlpha = 1;
    const xx = r * Math.cos(v),
      yy = h * Math.sin(v);
    glow(xx, yy, 25, c + 'ab');
    dot(xx, yy, 5, '#fff');
    g.restore();
  }
}
function parcel(x, y, s, a, t) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  const tilt = 0.44 + Math.sin(0.7 * t) * 0.045,
    ca = Math.cos(a),
    sa = Math.sin(a);
  const project = (x, y, z) => [x * ca - z * sa, y * Math.cos(tilt) + (z * ca + x * sa) * Math.sin(tilt)];
  const panel = (p, q, r, paint) => {
    const [u, v] = project(...p),
      [xx, xy] = project(...q),
      [yx, yy] = project(...r);
    g.save();
    g.transform((xx - u) / 320, (xy - v) / 320, (yx - u) / 260, (yy - v) / 260, u, v);
    paint();
    g.restore();
  };
  const dark = '#342026';
  function face(bg) {
    g.fillStyle = bg;
    g.fillRect(0, 0, 320, 260);
    g.strokeStyle = '#ffeca887';
    g.lineWidth = 2;
    g.strokeRect(1, 1, 318, 258);
    for (let i = 0; i < 260; i += 3) {
      g.fillStyle = '#4a150307';
      g.fillRect(0, i, 320, 0.8);
    }
  }
  panel([-160, -130, 135], [160, -130, 135], [-160, 130, 135], () => {
    face(grad(0, 0, 140, 270, '#ffb441', '#ee5a12'));
    g.fillStyle = '#ffe2ab91';
    g.fillRect(129, 0, 62, 70);
    g.fillStyle = '#b147162e';
    g.fillRect(132, 0, 2, 70);
    g.strokeStyle = dark;
    g.lineWidth = 13;
    g.lineJoin = 'miter';
    g.lineCap = 'butt';
    for (let i = 0; i < 3; i++)
      path(
        [
          [38 + i * 42, 83],
          [71 + i * 42, 122],
          [38 + i * 42, 161],
        ],
        dark,
        14,
      );
    g.fillStyle = dark;
    g.font = '800 16px Arial';
    g.fillText('W DRODZE', 31, 226);
    for (let i = 0; i < 21; i++) g.fillRect(222 + (i % 7) * 10, 197 + Math.floor(i / 7) * 11, 4, 4);
  });
  panel([160, -130, 135], [160, -130, -135], [160, 130, 135], () => {
    face(grad(0, 0, 260, 220, '#ab3815', '#eb741f'));
    g.fillStyle = '#ffefd6';
    g.fillRect(50, 41, 218, 109);
    g.fillStyle = dark;
    g.font = '800 20px Arial';
    g.fillText('PL   /   4821', 69, 70);
    for (let i = 0; i < 47; i++) g.fillRect(69 + 3.86 * i, 86, 1 + ((i * i * 7) % 5) * 0.49, 46);
    for (let i = 0; i < 2; i++) {
      const xx = 224 + i * 36;
      path(
        [
          [xx, 224],
          [xx, 186],
          [xx - 11, 200],
          [xx, 186],
          [xx + 11, 200],
        ],
        dark,
        5,
      );
    }
    path(
      [
        [205, 233],
        [280, 233],
      ],
      dark,
      4,
    );
  });
  panel([-160, -130, -135], [160, -130, -135], [-160, -130, 135], () => {
    face(grad(0, 0, 285, 240, '#ffea9d', '#ffac38'));
    g.fillStyle = '#ffeac199';
    g.fillRect(129, 0, 62, 260);
    g.fillStyle = '#ae481949';
    g.fillRect(159, 0, 2, 260);
    for (let i = 0; i < 5; i++) {
      g.fillStyle = '#fff9d547';
      g.fillRect(131 + i * 9, 0, 3, 259);
    }
  });
  g.restore();
}
function core(t, k) {
  const cx = 1162,
    cy = 430;
  glow(cx, cy, 350, '#1daafe51');
  glow(cx, cy, 220, accent + '3d');
  const pts = [];
  for (let j = 0; j < 39; j++) {
    let curve = [];
    for (let i = 0; i <= 70; i++) {
      const v = (tau * i) / 70 + 0.38 * t + j * 0.019,
        w = (pi * (j + 0.5)) / 39;
      const r = 206 + 20 * Math.sin(5 * v - 1.6 * t + 3 * w) * Math.sin(w) + 18 * Math.cos(6 * w + t);
      const x = r * Math.cos(v) * Math.sin(w),
        y = r * Math.cos(w),
        z = r * Math.sin(v) * Math.sin(w);
      const X = cx + x * 0.88 + y * 0.46,
        Y = cy + y * 0.88 - x * 0.46;
      curve.push([X, Y]);
      pts.push([X, Y, z]);
    }
    path(curve, accent + '23', 1);
  }
  for (const [x, y, z] of pts) {
    g.globalAlpha = 0.22 + 0.73 * clamp((z + 200) / 400);
    dot(x, y, 1.3 + z / 242, z > 70 ? '#c3fff4' : '#4bcfff');
  }
  g.globalAlpha = 1;
  const sy = cy - 220 + 440 * (0.5 - 0.5 * Math.cos(t * 1.7));
  glow(cx, sy, 130, accent + '46');
  path(
    [
      [cx - 251, sy],
      [cx + 251, sy],
    ],
    grad(cx - 251, sy, cx + 251, sy, accent + '00', accent),
    2,
  );
  dot(cx + 251, sy, 5, accent);
}
const streets = Array.from({ length: 16 * 14 }, (_, i) => [
  (i % 16) - 8,
  Math.floor(i / 16) - 7,
  random(),
  random(),
]);
const route = [
  [-4, 2],
  [-2, 2],
  [-2, 0],
  [1, 0],
  [1, -2],
  [3, -2],
];
function road(t, q) {
  g.save();
  g.translate(1145, 460);
  g.rotate(-0.27 + 0.12 * q);
  g.scale(1, 0.83);
  const step = 85,
    pt = ([x, y]) => [x * step, y * step];
  for (const [x, y, z, w] of streets) {
    const X = x * step + 7,
      Y = y * step + 7;
    g.fillStyle = z > 0.65 ? '#172f4d' : '#1c395b';
    g.fillRect(X, Y, step - 14, step - 14);
    g.fillStyle = '#ffffff0a';
    g.fillRect(X + 5, Y + 6, 24, step - 26);
    g.fillRect(X + 34, Y + 6, step - 48, 32);
    g.strokeStyle = '#5684ab47';
    g.lineWidth = 1;
    g.strokeRect(X, Y, step - 14, step - 14);
  }
  path(route.map(pt), '#b2d8fa50', 8);
  const travel = 11 * clamp(0.17 + 0.86 * q);
  let dist = travel,
    visited = [pt(route[0])];
  for (let i = 1; i < route.length; i++) {
    const [x, y] = route[i - 1],
      [u, v] = route[i],
      l = Math.hypot(u - x, v - y);
    const f = clamp(dist / l);
    visited.push(pt([x + (u - x) * f, y + (v - y) * f]));
    dist -= l;
    if (dist <= 0) break;
  }
  g.shadowColor = accent;
  g.shadowBlur = 15;
  path(visited, accent, 7);
  g.shadowBlur = 0;
  for (const p of [route[0], route.at(-1)]) {
    const [x, y] = pt(p);
    dot(x, y, 16, '#e1fff6');
    dot(x, y, 10, '#0e3542');
  }
  let [x, y] = visited.at(-1);
  glow(x, y, 95, accent + '88');
  dot(x, y, 17, accent);
  g.translate(x, y);
  g.scale(1, 1 / 0.83);
  g.rotate(0.27 - 0.12 * q);
  parcel(0, -71, 0.3, 0.6 + 0.18 * Math.sin(t * 1.4), t);
  g.restore();
  const shade = grad(670, 0, 980, 0, '#070e20', '#070e2000');
  g.fillStyle = shade;
  g.fillRect(0, 0, 980, 900);
  g.fillStyle = grad(0, 0, 0, 250, '#070e20', '#070e2000');
  g.fillRect(0, 0, 1600, 250);
  g.fillStyle = grad(0, 625, 0, 894, '#070e2000', '#070e20');
  g.fillRect(0, 625, 1600, 275);
}
const copy = [
  [
    'Obsługa zamówień',
    'Gdzie jest<br><em>moja paczka?</em>',
    'Jak asystent sprawdza status dostawy',
    'Wiadomość',
    'od klienta',
  ],
  [
    'Identyfikacja',
    'Zamówienie<br><em>#4821</em>',
    'Asystent łączy pytanie z konkretną przesyłką.',
    'Numer przesyłki',
    'PL 4821',
  ],
  [
    'Śledzenie przesyłki',
    'Kurier jest<br><em>w drodze.</em>',
    'Paczka opuściła sortownię i jedzie do odbiorcy.',
    'Status',
    'w doręczeniu',
  ],
  [
    'Odpowiedź dla klienta',
    'Dziś między<br><em>14:00 a 16:00</em>',
    'Twoja paczka jest już w drodze.',
    'Dostawa',
    'dzisiaj',
  ],
];
let shown = -1;
$('button').onclick = () => prisma.goTo(2);
function render(f) {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(f.width * ratio) || canvas.height !== Math.round(f.height * ratio)) {
    canvas.width = Math.round(f.width * ratio);
    canvas.height = Math.round(f.height * ratio);
  }
  g.setTransform(canvas.width / 1600, 0, 0, canvas.height / 900, 0, 0);
  const t = f.time,
    i = f.index,
    q = f.progress;
  if (shown !== i) {
    const [k, h, p, b, m] = copy[i] || copy[3];
    $('#kicker').textContent = k;
    $('h1').innerHTML = h;
    if (i >= 4) $('h1').textContent = f.chapter.title;
    $('p').textContent = i >= 4 ? '' : p;
    $('#tag b').textContent = b;
    $('#tag small').textContent = m;
    $('#corner span').textContent = f.chapter.title;
    $('#counter').textContent = String(i + 1).padStart(2, '0');
    $('footer span:last-child').textContent = String(prisma.chapters.length).padStart(2, '0');
    $('button').hidden = i !== 3 || !prisma.chapters[2];
    shown = i;
  }
  $('#line i').style.width = (f.time / f.duration) * 100 + '%';
  const enter = i === 0 ? 1 : smooth(f.localTime / 0.72),
    leave = i === prisma.chapters.length - 1 ? 1 : smooth((f.chapterDuration - f.localTime) / 0.65);
  $('main').style.opacity = 0.75 + 0.25 * enter * leave;
  $('main').style.transform = 'translateY(' + ((1 - enter) * 1.6 - (1 - leave) * 1.3) + 'vw)';
  $('#tag').style.transform = 'translateY(' + 0.35 * Math.cos(t * 1.5) + 'vw)';
  space(t);
  if (i === 2) {
    road(t, q);
    return;
  }
  track(t, false);
  if (i === 1) {
    core(t, q);
    if (enter < 1) parcel(1160, 425, (1 - enter) * 0.93, 0.63, t);
  } else {
    const scale = i === 0 ? 1.06 - 0.18 * q : 1.02 - 0.27 * (1 - enter);
    glow(1165, 628, 212, '#010613aa');
    parcel(1160, 418 + 16 * Math.sin(t * 1.33), scale, 0.66 + 0.26 * Math.sin(t * 0.73), t);
  }
  track(t, true);
  if (i === 3) {
    const x = 1320,
      y = 304 + 12 * Math.sin(t * 1.33),
      r = 57 * (0.77 + 0.23 * enter);
    glow(x, y, 108, accent + '65');
    dot(x, y, r, accent);
    path(
      [
        [x - 22, y],
        [x - 6, y + 16],
        [x + 24, y - 17],
      ],
      '#06252a',
      10,
    );
  }
}
