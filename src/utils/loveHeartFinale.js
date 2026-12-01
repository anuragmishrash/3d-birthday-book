/**
 * Love Heart Typographic Finale
 * Faithful HTML5 Canvas port of the Python/Tkinter Love Heart animation:
 * - Parametric heart outline (720 segments)
 * - Exact 20 multilingual "I love you" phrases packed into horizontal spans
 * - Edge-first clockwise + inward radial reveal with hover drop, shadow, halo & flash
 * - Ongoing subtle shimmer + soft backdrop of /images/love geart.png
 */

const PHRASES = [
  'Happy Birthday',
  'HBD',
  'Χρόνια Πολλά',
  'お誕生日おめでとう',
  'Feliz Cumpleaños',
  'Chúc Mừng Sinh Nhật',
  'हॅप्पी बर्थडे',
  'जन्मदिन मुबारक हो',
  'जन्मदिन की शुभकामनाएं',
  'สุขสันต์วันเกิด',
  'Joyeux Anniversaire',
  'Doğum Günün Kutlu Olsun',
  '생일 축하해',
  'Grattis på födelsedagen',
  '生日快乐',
  'С Днём Рождения',
  'Buon Compleanno',
  'Sto Lat',
  'Alles Gute zum Geburtstag',
  'Parabéns'
];

const SIZES = [9, 10, 11, 12];
const BG = '#060208';
const BGC = [6 / 255, 2 / 255, 8 / 255];
const FLASH = [1.0, 0.78, 0.78];

function clamp(v, a = 0, b = 1) {
  return Math.max(a, Math.min(b, v));
}

function mix(a, b, k) {
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function dim(c, k) {
  return [c[0] * k, c[1] * k, c[2] * k];
}

function rgbStr(c, alpha = 1) {
  const r = Math.round(clamp(c[0]) * 255);
  const g = Math.round(clamp(c[1]) * 255);
  const b = Math.round(clamp(c[2]) * 255);
  return alpha < 1 ? `rgba(${r},${g},${b},${alpha})` : `rgb(${r},${g},${b})`;
}

// Seeded PRNG (matches Python's deterministic feel)
function createRng(seed = 11) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function startLoveHeartFinale(
  canvas,
  imageSrc = '/images/love%20geart.png',
  recipientName = ''
) {
  const ctx = canvas.getContext('2d');
  const rng = createRng(11);

  let destroyed = false;
  let rafId = 0;

  // Responsive scale so heart fits both mobile and desktop nicely
  const minDim = Math.min(window.innerWidth, window.innerHeight);
  const SC = Math.max(10, Math.min(22, (minDim * 0.84) / 36));
  const OY = SC * 1.1;
  const scaleFactor = SC / 21;
  const LIFT = 34 * scaleFactor;
  const GAP = Math.max(4, 7 * scaleFactor);
  const ANIM_FRAMES = 75; // Smooth, unhurried drop per phrase
  const PRELUDE_SEC = 4.2; // Animated "Happy Birthday" prelude before heart starts
  const DURATION_SEC = 22; // Slow, graceful heart formation over 22 seconds

  function heartPoint(a) {
    const x = 16 * Math.pow(Math.sin(a), 3);
    const y =
      13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
    return [x * SC, y * SC + OY];
  }

  const POLY = [];
  for (let i = 0; i < 720; i++) {
    POLY.push(heartPoint((2 * Math.PI * i) / 720));
  }
  const EDGES = POLY.map((p, i) => [p, POLY[(i + 1) % POLY.length]]);
  const YMAX = Math.max(...POLY.map((p) => p[1]));
  const YMIN = Math.min(...POLY.map((p) => p[1]));
  const CY = (YMAX + YMIN) / 2;

  function spans(y) {
    const xs = [];
    for (const [[x1, y1], [x2, y2]] of EDGES) {
      if ((y1 <= y && y < y2) || (y2 <= y && y < y1)) {
        xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
      }
    }
    xs.sort((a, b) => a - b);
    const pairs = [];
    for (let i = 0; i + 1 < xs.length; i += 2) {
      pairs.push([xs[i], xs[i + 1]]);
    }
    return pairs;
  }

  function intersect(A, B) {
    const out = [];
    for (const a of A) {
      for (const b of B) {
        const lo = Math.max(a[0], b[0]);
        const hi = Math.min(a[1], b[1]);
        if (hi - lo > 14 * scaleFactor) {
          out.push([lo, hi]);
        }
      }
    }
    return out;
  }

  function measureText(text, pxSize) {
    ctx.font = `bold ${pxSize}px Arial, sans-serif`;
    return ctx.measureText(text).width;
  }

  // Phrase cycle generator
  let bag = [];
  function nextPhrase() {
    if (bag.length === 0) {
      bag = [...PHRASES];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
    }
    return bag.pop();
  }

  function buildPlaced() {
    const scaledSizes = SIZES.map((s) => Math.max(7, Math.round(s * scaleFactor * 1.15)));
    const rowH = Math.max(...scaledSizes) + 6 * scaleFactor;
    const half = rowH / 2;
    const placed = [];

    let y = YMAX - half;
    while (y > YMIN + half) {
      const row = intersect(spans(y + half), spans(y - half));
      for (let [lo, hi] of row) {
        lo += 4 * scaleFactor;
        hi -= 4 * scaleFactor;
        let cur = lo + rng() * (8 * scaleFactor);
        const line = [];

        while (true) {
          let fit = null;
          for (let attempt = 0; attempt < 10; attempt++) {
            const text = nextPhrase();
            const size = scaledSizes[Math.floor(rng() * scaledSizes.length)];
            const w = measureText(text, size);
            if (cur + w <= hi) {
              fit = { text, size, w };
              break;
            }
          }
          if (!fit) break;
          line.push({ x: cur + fit.w / 2, text: fit.text, size: fit.size, w: fit.w });
          cur += fit.w + GAP;
        }

        if (line.length === 0) continue;

        if (line.length > 1) {
          const left = hi - (line[line.length - 1].x + line[line.length - 1].w / 2);
          for (let i = 0; i < line.length; i++) {
            line[i].x += (left * i) / (line.length - 1);
          }
        } else {
          line[0].x = (lo + hi) / 2;
        }

        for (let i = 0; i < line.length; i++) {
          const edge = i === 0 || i === line.length - 1;
          placed.push({
            x: line[i].x,
            y,
            text: line[i].text,
            size: line[i].size,
            edge
          });
        }
      }
      y -= rowH;
    }

    const wine = [0.58, 0.0, 0.09];
    const crimson = [0.9, 0.05, 0.14];
    const blood = [0.98, 0.1, 0.16];

    for (const p of placed) {
      const rad = Math.min(1.0, Math.hypot(p.x / (16 * SC), (p.y - CY) / (14.5 * SC)));
      let base = mix(wine, crimson, 0.25 + 0.75 * rad);
      base = mix(base, blood, rng() * 0.35 + (p.edge ? 0.3 : 0));
      p.color = base.map((v) => Math.min(1, v));
      p.rad = rad;
    }

    const edges = placed.filter((p) => p.edge);
    const inner = placed.filter((p) => !p.edge);

    edges.sort((a, b) => {
      const aa = (Math.atan2(a.x, a.y - CY) + 2 * Math.PI) % (2 * Math.PI);
      const bb = (Math.atan2(b.x, b.y - CY) + 2 * Math.PI) % (2 * Math.PI);
      return aa - bb;
    });
    inner.sort((a, b) => -b.rad + rng() * 0.08 - (-a.rad + rng() * 0.08));

    return [...edges, ...inner];
  }

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  // Load love geart.png softly behind the typographic heart
  const heartImg = new Image();
  let heartImgReady = false;
  heartImg.onload = () => {
    heartImgReady = true;
  };
  heartImg.src = imageSrc;

  const ORDER = buildPlaced();
  const totalItems = ORDER.length;
  const spawned = [];
  let spawnIdx = 0;
  let shimmerTimer = 0;
  const shimmers = new Map(); // index -> remaining glow seconds

  const startTime = performance.now();
  let lastTime = startTime;

  const animate = (now) => {
    if (destroyed) return;
    rafId = requestAnimationFrame(animate);

    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const elapsed = (now - startTime) / 1000;

    const W = window.innerWidth;
    const H = window.innerHeight;
    const cx = W / 2;
    const cy = H / 2;

    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);

    // Phase 1: Animated "Happy Birthday" prelude before the heart begins
    if (elapsed < PRELUDE_SEC) {
      const fadeIn = clamp(elapsed / 1.2);
      const fadeOut = elapsed > PRELUDE_SEC - 1.1 ? clamp((PRELUDE_SEC - elapsed) / 1.1) : 1;
      const alpha = fadeIn * fadeOut;
      const rise = (1 - Math.pow(1 - fadeIn, 3)) * 14;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const titleSize = Math.max(30, Math.min(56, minDim * 0.068));
      ctx.font = `italic 600 ${titleSize}px "Playfair Display", Georgia, serif`;
      ctx.fillStyle = '#e8c26a';
      ctx.shadowBlur = 18;
      ctx.shadowColor = 'rgba(232, 194, 106, 0.35)';
      ctx.fillText('Happy Birthday', cx, cy - 18 + (14 - rise));

      if (recipientName) {
        const nameSize = Math.max(34, Math.min(64, minDim * 0.078));
        ctx.font = `700 ${nameSize}px "Caveat", cursive`;
        ctx.fillStyle = '#fff8ec';
        ctx.shadowColor = 'rgba(217, 79, 107, 0.35)';
        ctx.fillText(recipientName, cx, cy + titleSize * 0.72 + (14 - rise));
      }
      ctx.restore();
      return;
    }

    const heartElapsed = elapsed - PRELUDE_SEC;

    // Draw love geart.png softly glowing behind the heart typography
    if (heartImgReady) {
      const imgSize = SC * 31;
      const pulse = 1 + Math.sin(heartElapsed * 1.4) * 0.02;
      const imgAlpha = clamp(heartElapsed / 5.0) * 0.24;
      ctx.save();
      ctx.globalAlpha = imgAlpha;
      const drawW = imgSize * pulse;
      const drawH = (imgSize * (heartImg.height / Math.max(1, heartImg.width))) * pulse;
      ctx.drawImage(heartImg, cx - drawW / 2, cy - drawH / 2 - OY * 0.35, drawW, drawH);
      ctx.restore();
    }

    // Spawn items slowly over DURATION_SEC
    const targetSpawnCount = Math.min(
      totalItems,
      Math.floor((heartElapsed / DURATION_SEC) * totalItems)
    );
    while (spawnIdx < targetSpawnCount) {
      const p = ORDER[spawnIdx];
      spawned.push({
        ...p,
        idx: spawnIdx,
        f: 0,
        dx: (rng() * 20 - 10) * scaleFactor
      });
      spawnIdx++;
    }

    // Ongoing shimmer once spawned
    if (spawnIdx >= totalItems) {
      shimmerTimer += dt;
      if (shimmerTimer >= 0.14) {
        shimmerTimer = 0;
        const pick = Math.floor(rng() * spawned.length);
        shimmers.set(pick, 0.26);
      }
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < spawned.length; i++) {
      const p = spawned[i];
      if (p.f < ANIM_FRAMES) {
        p.f += dt * 60;
      }
      const u = clamp(p.f / ANIM_FRAMES);
      const e = 1 - Math.pow(1 - u, 3);
      const hover = (1 - e) * LIFT;
      const px = cx + p.x + p.dx * (1 - e);
      const py = cy - p.y - hover;
      const c = p.color;

      // Shadow
      ctx.font = `bold ${p.size}px Arial, sans-serif`;
      ctx.fillStyle = rgbStr(mix(BGC, dim(c, 0.3), e));
      ctx.fillText(p.text, px + 2, py + 3);

      // Halo
      ctx.font = `bold ${p.size + 1}px Arial, sans-serif`;
      ctx.fillStyle = rgbStr(mix(BGC, dim(c, 0.2), e * e));
      ctx.fillText(p.text, px, py);

      // Main text + flash + shimmer
      const flash = 0.75 * Math.sin(Math.PI * clamp((u - 0.55) / 0.45));
      let col = mix(mix(BGC, c, Math.pow(e, 1.5)), FLASH, flash);

      if (shimmers.has(i)) {
        const rem = shimmers.get(i) - dt;
        if (rem <= 0) {
          shimmers.delete(i);
        } else {
          shimmers.set(i, rem);
          col = mix(col, FLASH, 0.6 * (rem / 0.26));
        }
      }

      ctx.font = `bold ${p.size}px Arial, sans-serif`;
      ctx.fillStyle = rgbStr(col);
      ctx.fillText(p.text, px, py);
    }
  };

  rafId = requestAnimationFrame(animate);

  return {
    destroy() {
      destroyed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    }
  };
}
