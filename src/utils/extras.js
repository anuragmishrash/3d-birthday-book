/**
 * Helper utilities for Lock Screen, Scratch Card, and 2D Fallback Flipbook.
 */

export function normalizeDateInput(str) {
  return (str || '').trim().replace(/[\s./-]+/g, '-');
}

export function checkBirthdayMatch(input, configDate) {
  const clean = normalizeDateInput(input);
  const target = normalizeDateInput(configDate); // e.g. 2026-11-30
  if (!clean) return false;
  if (clean === target) return true;

  // Also match DD-MM, MM-DD, or DD-MM-YYYY
  const parts = target.split('-'); // [YYYY, MM, DD]
  if (parts.length === 3) {
    const [yyyy, mm, dd] = parts;
    const accepted = [
      `${dd}-${mm}`,
      `${mm}-${dd}`,
      `${dd}-${mm}-${yyyy}`,
      `${yyyy}-${mm}-${dd}`
    ];
    return accepted.includes(clean);
  }
  return false;
}

/**
 * Initializes the interactive gold-foil scratch card canvas.
 */
export function initScratchCard(canvas, secretEl, secretMessage) {
  secretEl.textContent = secretMessage;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  // Fill with gold foil gradient
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#f3d68a');
  grad.addColorStop(0.5, '#e8c26a');
  grad.addColorStop(1, '#c89b3c');
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#4a1026';
  ctx.font = '600 24px "Caveat", cursive';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Scratch here', w / 2, h / 2);

  let scratching = false;

  const getPos = (e) => {
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * w,
      y: ((clientY - rect.top) / rect.height) * h
    };
  };

  const scratchAt = (e) => {
    if (!scratching) return;
    const { x, y } = getPos(e);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fill();
  };

  canvas.onpointerdown = (e) => {
    scratching = true;
    scratchAt(e);
  };
  canvas.onpointermove = scratchAt;
  window.addEventListener('pointerup', () => {
    scratching = false;
  });
}

/**
 * Basic 2D fallback flipbook if WebGL is unavailable.
 */
export function launch2DFallback(config, pages) {
  const container = document.getElementById('fallback-2d');
  const titleEl = document.getElementById('fallback-title');
  const subEl = document.getElementById('fallback-subtitle');
  const pageEl = document.getElementById('fallback-page');
  const counterEl = document.getElementById('fb-counter');
  const prevBtn = document.getElementById('fb-prev');
  const nextBtn = document.getElementById('fb-next');

  titleEl.textContent = `Happy Birthday, ${config.NAME}`;
  subEl.textContent = config.BIRTHDAY_DISPLAY || '';
  container.classList.remove('hidden');

  let idx = 0;

  const render = () => {
    const p = pages[idx];
    counterEl.textContent = `${idx + 1} / ${pages.length}`;
    prevBtn.disabled = idx === 0;
    nextBtn.disabled = idx === pages.length - 1;

    if (p.type === 'intro') {
      pageEl.innerHTML = `<p>Dearest ${p.name},</p><p>${p.message}</p><span>♡</span>`;
    } else if (p.type === 'item') {
      pageEl.innerHTML = `
        <p>${p.topText}</p>
        <img src="/images/${p.image}" alt="${p.image}" onerror="this.style.display='none'" />
        <p>${p.bottomText || ''}</p>
      `;
    } else if (p.type === 'voucher') {
      pageEl.innerHTML = `<p><strong>Golden Treat Voucher</strong></p><p>${p.text}</p><p>Signed, ${p.from}</p>`;
    } else if (p.type === 'scratch') {
      pageEl.innerHTML = `<p>Secret Message:</p><p>${config.SCRATCH_HIDDEN_MESSAGE}</p>`;
    } else if (p.type === 'photo') {
      pageEl.innerHTML = `<img src="/images/${p.image}" alt="Memory" /><p>${p.caption}</p>`;
    } else if (p.type === 'finale') {
      pageEl.innerHTML = `<p><strong>${p.title} ${p.name}</strong></p><p>${p.note} - ${p.from}</p>`;
    }
  };

  prevBtn.onclick = () => {
    if (idx > 0) {
      idx--;
      render();
    }
  };
  nextBtn.onclick = () => {
    if (idx < pages.length - 1) {
      idx++;
      render();
    }
  };

  render();
}
