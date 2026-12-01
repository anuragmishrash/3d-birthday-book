import * as THREE from 'three';

const COLORS = {
  plum: '#1b0b24',
  wine: '#6e1d3a',
  wineDark: '#4a1026',
  gold: '#e8c26a',
  goldLight: '#fae4a5',
  paper: '#fff8ec',
  ink: '#2b2340',
  rose: '#d94f6b'
};

/**
 * Helper to wrap text onto a 2D canvas context.
 */
function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight) {
  if (!text) return y;
  const paragraphs = text.split('\n');
  let currentY = y;

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/);
    let line = '';
    for (let n = 0; n < words.length; n++) {
      const testLine = line + words[n] + ' ';
      const metrics = ctx.measureText(testLine);
      if (metrics.width > maxWidth && n > 0) {
        ctx.fillText(line.trim(), x, currentY);
        line = words[n] + ' ';
        currentY += lineHeight;
      } else {
        line = testLine;
      }
    }
    if (line.trim()) {
      ctx.fillText(line.trim(), x, currentY);
      currentY += lineHeight;
    } else {
      currentY += lineHeight * 0.5;
    }
  }
  return currentY;
}

/**
 * Draw a tiny decorative heart doodle.
 */
function drawHeart(ctx, cx, cy, size, color = COLORS.rose, alpha = 0.55) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  const topCurveHeight = size * 0.3;
  ctx.moveTo(cx, cy + topCurveHeight);
  ctx.bezierCurveTo(cx, cy, cx - size / 2, cy, cx - size / 2, cy + topCurveHeight);
  ctx.bezierCurveTo(
    cx - size / 2,
    cy + (size + topCurveHeight) / 2,
    cx,
    cy + (size + topCurveHeight) / 1.4,
    cx,
    cy + size
  );
  ctx.bezierCurveTo(
    cx,
    cy + (size + topCurveHeight) / 1.4,
    cx + size / 2,
    cy + (size + topCurveHeight) / 2,
    cx + size / 2,
    cy + topCurveHeight
  );
  ctx.bezierCurveTo(cx + size / 2, cy, cx, cy, cx, cy + topCurveHeight);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draw a rounded rectangle path.
 */
function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Load an image with extension fallback (.jpeg / .png / .jpg / .webp).
 */
function loadImageWithFallback(filename) {
  const basePath = `/images/${filename}`;
  const candidates = [basePath];
  const extMatch = filename.match(/\.(png|jpe?g|webp)$/i);
  if (extMatch) {
    const stem = filename.slice(0, -extMatch[0].length);
    for (const ext of ['.jpeg', '.png', '.jpg', '.webp']) {
      const alt = `/images/${stem}${ext}`;
      if (!candidates.includes(alt)) candidates.push(alt);
    }
  }

  return new Promise((resolve) => {
    let idx = 0;
    const tryNext = () => {
      if (idx >= candidates.length) {
        resolve(null);
        return;
      }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => {
        idx++;
        tryNext();
      };
      img.src = candidates[idx];
    };
    tryNext();
  });
}

/**
 * Check if a loaded image actually has transparent pixels.
 */
function hasAlphaTransparency(img) {
  const probe = document.createElement('canvas');
  probe.width = 32;
  probe.height = 32;
  const pctx = probe.getContext('2d');
  pctx.drawImage(img, 0, 0, 32, 32);
  const data = pctx.getImageData(0, 0, 32, 32).data;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 245) return true;
  }
  return false;
}

export class TextureFactory {
  constructor(maxAnisotropy = 4, maxTextureSize = 1024) {
    this.maxAnisotropy = maxAnisotropy;
    this.maxTextureSize = maxTextureSize;
    this.disposables = [];
    this._grainPatternCanvas = null;
  }

  _getGrainCanvas() {
    if (this._grainPatternCanvas) return this._grainPatternCanvas;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const gctx = c.getContext('2d');
    for (let i = 0; i < 900; i++) {
      gctx.fillStyle =
        Math.random() > 0.5 ? 'rgba(43, 35, 64, 0.024)' : 'rgba(255, 255, 255, 0.12)';
      gctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    this._grainPatternCanvas = c;
    return c;
  }

  register(tex) {
    this.disposables.push(tex);
    return tex;
  }

  configureTexture(tex, isColor = true) {
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = this.maxAnisotropy;
    tex.needsUpdate = true;
    return this.register(tex);
  }

  /**
   * Loads an item image, compresses to max 1024px, preserves alpha or
   * applies a rounded sticker cutout mask for opaque JPEGs, or creates a
   * dashed placeholder if missing.
   */
  async createItemTexture(filename) {
    const img = await loadImageWithFallback(filename);
    const maxDim = this.maxTextureSize || 1024;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    if (!img) {
      // Missing image fallback: clean dashed sticker placeholder
      canvas.width = 512;
      canvas.height = 512;
      ctx.clearRect(0, 0, 512, 512);
      roundRectPath(ctx, 24, 24, 464, 464, 40);
      ctx.fillStyle = '#fff8ec';
      ctx.fill();
      ctx.setLineDash([14, 10]);
      ctx.lineWidth = 5;
      ctx.strokeStyle = COLORS.rose;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = COLORS.ink;
      ctx.font = '600 38px "Caveat", cursive';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(filename.replace(/\.[^.]+$/, ''), 256, 256);

      return {
        texture: this.configureTexture(new THREE.CanvasTexture(canvas), true),
        aspect: 1
      };
    }

    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(64, Math.round(img.width * scale));
    const h = Math.max(64, Math.round(img.height * scale));
    const isTransparent = hasAlphaTransparency(img);

    if (isTransparent) {
      canvas.width = w;
      canvas.height = h;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
    } else {
      // Opaque JPEG: create a crisp rounded sticker with a subtle cream border
      const pad = Math.round(Math.min(w, h) * 0.045);
      canvas.width = w + pad * 2;
      canvas.height = h + pad * 2;
      const cw = canvas.width;
      const ch = canvas.height;
      const radius = Math.round(Math.min(cw, ch) * 0.11);

      ctx.clearRect(0, 0, cw, ch);

      // Outer sticker white/cream border
      roundRectPath(ctx, 2, 2, cw - 4, ch - 4, radius + pad * 0.4);
      ctx.fillStyle = '#fffdf8';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(232, 194, 106, 0.45)';
      ctx.stroke();

      // Clipped photo inside
      ctx.save();
      roundRectPath(ctx, pad, pad, w, h, radius);
      ctx.clip();
      ctx.drawImage(img, pad, pad, w, h);
      ctx.restore();
    }

    return {
      texture: this.configureTexture(new THREE.CanvasTexture(canvas), true),
      aspect: canvas.width / canvas.height
    };
  }

  /**
   * Soft radial shadow texture used under floating items and beneath the book.
   */
  createSoftShadowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 126);
    grad.addColorStop(0, 'rgba(18, 6, 24, 0.52)');
    grad.addColorStop(0.5, 'rgba(18, 6, 24, 0.22)');
    grad.addColorStop(1, 'rgba(18, 6, 24, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    return this.configureTexture(new THREE.CanvasTexture(canvas), true);
  }

  /**
   * Procedural burgundy leather bump & roughness maps.
   */
  createLeatherMaps() {
    const size = 512;
    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bctx = bumpCanvas.getContext('2d');

    const imgData = bctx.createImageData(size, size);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const n = 115 + Math.random() * 50;
      data[i] = n;
      data[i + 1] = n;
      data[i + 2] = n;
      data[i + 3] = 255;
    }
    bctx.putImageData(imgData, 0, 0);

    // Subtle leather pebble cells
    bctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let i = 0; i < 1800; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 1.5 + Math.random() * 3.5;
      bctx.beginPath();
      bctx.arc(x, y, r, 0, Math.PI * 2);
      bctx.fill();
    }

    const bumpMap = this.configureTexture(new THREE.CanvasTexture(bumpCanvas), false);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(2, 2);
    return { bumpMap };
  }

  /**
   * Front cover texture + foil mask (gold catches light).
   */
  createCoverTextures(name, birthdayDisplay) {
    const w = 1024;
    const h = 1365;

    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = w;
    colorCanvas.height = h;
    const ctx = colorCanvas.getContext('2d');

    const metalCanvas = document.createElement('canvas');
    metalCanvas.width = w;
    metalCanvas.height = h;
    const mctx = metalCanvas.getContext('2d');

    // Background burgundy leather gradient
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#782040');
    bg.addColorStop(0.5, COLORS.wine);
    bg.addColorStop(1, COLORS.wineDark);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle leather grain speckles
    for (let i = 0; i < 5000; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.025)';
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }

    // Metalness base: dark (matte leather)
    mctx.fillStyle = '#0e0e0e';
    mctx.fillRect(0, 0, w, h);

    // Helper to draw on both color (gold) and metalness (bright white)
    const drawGold = (fn) => {
      fn(ctx, true);
      fn(mctx, false);
    };

    drawGold((c, isColor) => {
      const goldGrad = c.createLinearGradient(0, 0, w, h);
      if (isColor) {
        goldGrad.addColorStop(0, '#f5db8c');
        goldGrad.addColorStop(0.5, COLORS.gold);
        goldGrad.addColorStop(1, '#c99b3b');
      } else {
        goldGrad.addColorStop(0, '#ffffff');
        goldGrad.addColorStop(1, '#e6e6e6');
      }

      c.strokeStyle = goldGrad;
      c.fillStyle = goldGrad;

      // Double embossed border
      c.lineWidth = 8;
      roundRectPath(c, 58, 58, w - 116, h - 116, 26);
      c.stroke();

      c.lineWidth = 3;
      roundRectPath(c, 78, 78, w - 156, h - 156, 18);
      c.stroke();

      // Corner ornaments
      const corners = [
        [108, 108],
        [w - 108, 108],
        [108, h - 108],
        [w - 108, h - 108]
      ];
      corners.forEach(([cx, cy]) => {
        c.beginPath();
        c.arc(cx, cy, 8, 0, Math.PI * 2);
        c.fill();
      });

      // Title: "Happy Birthday" in Playfair Display italic
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = 'italic 600 92px "Playfair Display", Georgia, serif';
      c.fillText('Happy Birthday', w / 2, h * 0.34);

      // Name in large handwriting
      c.font = '700 148px "Caveat", cursive';
      c.fillText(name, w / 2, h * 0.49);

      // Small gold heart emblem
      drawHeart(c, w / 2, h * 0.61, 64, isColor ? COLORS.goldLight : '#ffffff', 1);

      // Subtle date at bottom
      if (birthdayDisplay) {
        c.font = 'italic 400 38px "Playfair Display", Georgia, serif';
        c.fillText(birthdayDisplay, w / 2, h * 0.82);
      }
    });

    return {
      map: this.configureTexture(new THREE.CanvasTexture(colorCanvas), true),
      metalnessMap: this.configureTexture(new THREE.CanvasTexture(metalCanvas), false)
    };
  }

  /**
   * Stacked page-block edge texture (horizontal paper sheet lines).
   */
  createPageBlockEdgeTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#efe5d2';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? 'rgba(130, 105, 85, 0.16)' : 'rgba(255, 255, 255, 0.25)';
      ctx.fillRect(0, y, 256, 1.5);
    }
    const tex = this.configureTexture(new THREE.CanvasTexture(canvas), true);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  /**
   * Base paper background (#fff8ec) with grain, gutter shadow, border, and page number.
   */
  drawPaperBase(ctx, w, h, side = 'right', pageNumText = '') {
    ctx.fillStyle = COLORS.paper;
    ctx.fillRect(0, 0, w, h);

    // Subtle paper grain via cached pattern (fast on mobile)
    const pat = ctx.createPattern(this._getGrainCanvas(), 'repeat');
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, w, h);
    }

    // Gutter shadow near the spine
    const gutterWidth = w * 0.14;
    const grad =
      side === 'right'
        ? ctx.createLinearGradient(0, 0, gutterWidth, 0)
        : ctx.createLinearGradient(w, 0, w - gutterWidth, 0);
    grad.addColorStop(0, 'rgba(43, 35, 64, 0.18)');
    grad.addColorStop(0.45, 'rgba(43, 35, 64, 0.05)');
    grad.addColorStop(1, 'rgba(43, 35, 64, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(side === 'right' ? 0 : w - gutterWidth, 0, gutterWidth, h);

    // Delicate inner border
    ctx.strokeStyle = 'rgba(232, 194, 106, 0.55)';
    ctx.lineWidth = 3;
    roundRectPath(ctx, 44, 44, w - 88, h - 88, 16);
    ctx.stroke();

    // Tiny corner heart doodles
    drawHeart(ctx, 84, 72, 22, COLORS.rose, 0.35);
    drawHeart(ctx, w - 84, h - 98, 22, COLORS.rose, 0.35);

    // Page number
    if (pageNumText) {
      ctx.fillStyle = 'rgba(43, 35, 64, 0.45)';
      ctx.font = '600 28px "Caveat", cursive';
      ctx.textAlign = 'center';
      ctx.fillText(pageNumText, w / 2, h - 68);
    }
  }

  /**
   * Generates a crisp 2x retina canvas texture for a page.
   */
  createPageTexture(pageData, side = 'right', pageNumText = '', typedChars = null) {
    const w = 1024;
    const h = 1365;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    this.drawPaperBase(ctx, w, h, side, pageNumText);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (pageData.type === 'intro') {
      ctx.fillStyle = COLORS.wine;
      ctx.font = 'italic 700 62px "Playfair Display", Georgia, serif';
      ctx.fillText(`Dearest ${pageData.name},`, w / 2, h * 0.17);

      const fullMsg = pageData.message || '';
      const visibleMsg = typedChars !== null ? fullMsg.slice(0, typedChars) : fullMsg;

      ctx.fillStyle = '#201833';
      ctx.font = '700 56px "Caveat", cursive';
      drawWrappedText(ctx, visibleMsg, w / 2, h * 0.29, w - 130, 72);

      drawHeart(ctx, w / 2, h * 0.85, 44, COLORS.rose, 0.75);
    } else if (pageData.type === 'item') {
      // Top handwritten text
      ctx.fillStyle = '#201833';
      ctx.font = '700 78px "Caveat", cursive';
      drawWrappedText(ctx, pageData.topText, w / 2, h * 0.15, w - 120, 86);

      // Middle has subtle frame glow where 3D floating item sits
      ctx.save();
      ctx.strokeStyle = 'rgba(217, 79, 107, 0.16)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      roundRectPath(ctx, w * 0.18, h * 0.28, w * 0.64, h * 0.42, 28);
      ctx.stroke();
      ctx.restore();

      // Bottom handwritten text (if any)
      if (pageData.bottomText) {
        ctx.fillStyle = '#201833';
        ctx.font = '700 78px "Caveat", cursive';
        drawWrappedText(ctx, pageData.bottomText, w / 2, h * 0.81, w - 120, 86);
      }
    } else if (pageData.type === 'voucher') {
      ctx.fillStyle = COLORS.wine;
      ctx.font = 'italic 700 56px "Playfair Display", Georgia, serif';
      ctx.fillText('Golden Treat Voucher', w / 2, h * 0.24);

      // Ticket box
      ctx.save();
      ctx.fillStyle = 'rgba(232, 194, 106, 0.15)';
      ctx.strokeStyle = COLORS.gold;
      ctx.lineWidth = 5;
      ctx.setLineDash([12, 8]);
      roundRectPath(ctx, 130, h * 0.34, w - 260, h * 0.32, 24);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = COLORS.ink;
      ctx.font = '700 58px "Caveat", cursive';
      drawWrappedText(ctx, pageData.text, w / 2, h * 0.46, w - 320, 70);

      ctx.fillStyle = COLORS.wine;
      ctx.font = '600 46px "Caveat", cursive';
      ctx.fillText(`Signed, ${pageData.from}`, w / 2, h * 0.6);

      drawHeart(ctx, w / 2, h * 0.76, 40, COLORS.rose, 0.75);
    } else if (pageData.type === 'scratch') {
      ctx.fillStyle = COLORS.wine;
      ctx.font = 'italic 700 54px "Playfair Display", Georgia, serif';
      ctx.fillText('A Hidden Surprise', w / 2, h * 0.25);

      ctx.fillStyle = COLORS.ink;
      ctx.font = '600 52px "Caveat", cursive';
      drawWrappedText(
        ctx,
        'Use the golden scratch card on your screen to reveal this secret message ✨',
        w / 2,
        h * 0.46,
        w - 220,
        68
      );
      drawHeart(ctx, w / 2, h * 0.7, 46, COLORS.gold, 0.85);
    } else if (pageData.type === 'photo') {
      ctx.fillStyle = COLORS.wine;
      ctx.font = 'italic 600 46px "Playfair Display", Georgia, serif';
      ctx.fillText('Our Memory', w / 2, h * 0.14);

      ctx.fillStyle = COLORS.ink;
      ctx.font = '700 54px "Caveat", cursive';
      drawWrappedText(ctx, pageData.caption || '', w / 2, h * 0.82, w - 180, 66);
    } else if (pageData.type === 'finale') {
      ctx.fillStyle = COLORS.wine;
      ctx.font = 'italic 700 72px "Playfair Display", Georgia, serif';
      ctx.fillText(pageData.title, w / 2, h * 0.16);

      ctx.fillStyle = COLORS.rose;
      ctx.font = '700 84px "Caveat", cursive';
      ctx.fillText(pageData.name, w / 2, h * 0.25);

      if (pageData.wishMade) {
        ctx.fillStyle = COLORS.ink;
        ctx.font = '700 54px "Caveat", cursive';
        drawWrappedText(ctx, `${pageData.note} - ${pageData.from}`, w / 2, h * 0.77, w - 180, 68);
      } else {
        ctx.fillStyle = 'rgba(43, 35, 64, 0.6)';
        ctx.font = '600 44px "Caveat", cursive';
        ctx.fillText('Make a wish & blow out the candle ♡', w / 2, h * 0.82);
      }
    } else if (pageData.type === 'endpaper') {
      drawHeart(ctx, w / 2, h / 2 - 20, 48, COLORS.rose, 0.28);
    }

    return this.configureTexture(new THREE.CanvasTexture(canvas), true);
  }

  dispose() {
    this.disposables.forEach((t) => t.dispose());
    this.disposables = [];
  }
}
