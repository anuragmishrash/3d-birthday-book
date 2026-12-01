/**
 * Living ASCII Portrait Intro
 * Renders /images/person.jpg as an animated character portrait with
 * center-out reveal, soft glow wave, and gentle pointer ripple distortion.
 */
export function startAsciiIntro(canvas, imageSrc = '/images/person.jpg') {
  const ctx = canvas.getContext('2d');
  const offscreen = document.createElement('canvas');
  const offCtx = offscreen.getContext('2d', { willReadFrequently: true });

  const CHARS = ' .,:;irsXA253hMHGS#9B&@';
  const CELL_W = 4.5;
  const CELL_H = 5.5;
  const isMobile = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const allowGlow = !isMobile;

  let cols = 0;
  let rows = 0;
  let imageData = null;
  let points = [];
  let ripples = [];
  const mouse = { x: -1000, y: -1000 };

  let startTime = 0;
  let animationStarted = false;
  let destroyed = false;
  let rafId = 0;

  const portrait = { x: 0, y: 0, width: 0, height: 0 };
  const image = new Image();
  image.crossOrigin = 'anonymous';

  const preparePortrait = () => {
    const screenW = window.innerWidth;
    const screenH = window.innerHeight;
    const aspect = 0.833;
    const isWide = screenW >= 900 && screenW > screenH * 1.1;

    if (isWide) {
      portrait.height = Math.min(screenH * 0.86, (screenW * 0.48) / aspect);
      portrait.width = portrait.height * aspect;
      portrait.x = Math.max(24, screenW * 0.31 - portrait.width / 2);
      portrait.y = (screenH - portrait.height) / 2;
    } else {
      portrait.height = Math.min(screenH * 0.56, (screenW * 0.88) / aspect);
      portrait.width = portrait.height * aspect;
      portrait.x = (screenW - portrait.width) / 2;
      portrait.y = Math.max(54, screenH * 0.08);
    }

    cols = Math.max(1, Math.ceil(portrait.width / CELL_W));
    rows = Math.max(1, Math.ceil(portrait.height / CELL_H));

    offscreen.width = cols;
    offscreen.height = rows;

    const targetRatio = cols / rows;
    const sourceRatio = image.width / image.height;

    let sx = 0;
    let sy = 0;
    let sw = image.width;
    let sh = image.height;

    if (sourceRatio > targetRatio) {
      sw = image.height * targetRatio;
      sx = (image.width - sw) / 2;
    } else {
      sh = image.width / targetRatio;
      sy = (image.height - sh) * 0.3;
    }

    offCtx.clearRect(0, 0, cols, rows);
    offCtx.drawImage(image, sx, sy, sw, sh, 0, 0, cols, rows);
    imageData = offCtx.getImageData(0, 0, cols, rows).data;

    points = [];
    const centerX = cols / 2;
    const centerY = rows / 2;
    const maxDistance = Math.sqrt(centerX * centerX + centerY * centerY) || 1;

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = (y * cols + x) * 4;
        let r = imageData[i];
        let g = imageData[i + 1];
        let b = imageData[i + 2];

        const luminance = 0.299 * r + 0.587 * g + 0.114 * b;

        // Brightness and contrast enhancement
        const corrected = Math.pow(luminance / 255, 0.48) * 255;

        // Preserve deep shadows while brightening visible image details
        const boost = luminance < 18 ? 1.12 : 1.4;
        const offset = luminance < 18 ? 2 : 22;

        r = Math.min(255, r * boost + offset);
        g = Math.min(255, g * boost + offset);
        b = Math.min(255, b * boost + offset);

        const charIndex = Math.min(
          CHARS.length - 1,
          Math.floor((corrected / 256) * CHARS.length)
        );

        const distance = Math.sqrt((x - centerX) ** 2 + (y - centerY) ** 2);
        const revealDelay = (distance / maxDistance) * 1.5;

        points.push({
          x,
          y,
          r,
          g,
          b,
          char: CHARS[charIndex],
          revealDelay
        });
      }
    }
  };

  const resize = () => {
    if (destroyed) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (image.complete && image.naturalWidth) {
      preparePortrait();
    }
  };

  const onPointerMove = (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;

    // Create fewer ripples
    if (Math.random() > 0.82) {
      ripples.push({
        x: mouse.x,
        y: mouse.y,
        start: performance.now()
      });
    }
    if (ripples.length > 6) {
      ripples.shift();
    }
  };

  const onPointerLeave = () => {
    mouse.x = -1000;
    mouse.y = -1000;
  };

  const animate = () => {
    if (destroyed) return;
    rafId = requestAnimationFrame(animate);

    if (!animationStarted || !imageData) return;

    const now = performance.now();
    const elapsed = (now - startTime) / 1000;

    const W = window.innerWidth;
    const H = window.innerHeight;

    ctx.fillStyle = '#020204';
    ctx.fillRect(0, 0, W, H);

    ctx.font = '6px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const p of points) {
      let progress = (elapsed - p.revealDelay) / 0.55;
      if (progress <= 0) continue;
      progress = Math.min(1, progress);

      const alpha = progress * progress * (3 - 2 * progress);
      let px = portrait.x + p.x * CELL_W;
      let py = portrait.y + p.y * CELL_H;
      let dx = 0;
      let dy = 0;

      // Subtle continuous movement
      dx += Math.sin(elapsed * 1.3 + p.y * 0.04) * 0.5;
      dy += Math.cos(elapsed * 1.1 + p.x * 0.03) * 0.4;

      // Gentle mouse distortion
      const mx = px - mouse.x;
      const my = py - mouse.y;
      const distance = Math.sqrt(mx * mx + my * my);

      if (distance < 140) {
        const strength = 1 - distance / 140;
        const wave = Math.sin(distance * 0.08 - elapsed * 4);
        dx += (mx / (distance + 1)) * wave * strength * 8;
        dy += (my / (distance + 1)) * wave * strength * 8;
      }

      // Soft ripple effect
      for (const ripple of ripples) {
        const age = (now - ripple.start) / 1000;
        if (age > 1.6) continue;
        const rx = px - ripple.x;
        const ry = py - ripple.y;
        const d = Math.sqrt(rx * rx + ry * ry);
        const radius = age * 180;
        const difference = d - radius;
        const ring = Math.exp(-(difference * difference) / 1200);
        const fade = 1 - age / 1.6;
        const force = ring * fade * 4;
        dx += (rx / (d + 1)) * force;
        dy += (ry / (d + 1)) * force;
      }

      px += dx;
      py += dy;

      // Soft glow during reveal (desktop only to avoid mobile 2D shadowBlur stalls)
      if (allowGlow) {
        const wavePosition = elapsed - p.revealDelay;
        if (wavePosition < 0.55) {
          ctx.shadowBlur = 6;
          ctx.shadowColor = `rgb(${Math.round(p.r)},${Math.round(p.g)},${Math.round(p.b)})`;
        } else {
          ctx.shadowBlur = 0;
        }
      }

      ctx.globalAlpha = alpha;
      ctx.fillStyle = `rgb(${Math.round(p.r)},${Math.round(p.g)},${Math.round(p.b)})`;
      ctx.fillText(p.char, px + CELL_W / 2, py + CELL_H / 2);
    }

    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    ripples = ripples.filter((r) => now - r.start < 1600);
  };

  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerleave', onPointerLeave);
  window.addEventListener('resize', resize);

  image.onload = () => {
    if (destroyed) return;
    resize();
    startTime = performance.now() + 700;
    animationStarted = true;
    animate();
  };

  image.onerror = () => {
    ctx.fillStyle = '#020204';
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
  };

  image.src = imageSrc;

  return {
    destroy() {
      destroyed = true;
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('resize', resize);
      points = [];
      ripples = [];
    }
  };
}
