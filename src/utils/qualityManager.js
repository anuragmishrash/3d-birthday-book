/**
 * Adaptive Quality Manager & ?debug=1 Overlay
 * - Detects initial tier (high | medium | low), defaulting all phones to medium at most.
 * - Forces 'low' on prefers-reduced-motion or battery saver (when detectable).
 * - Runtime governor tracks rolling 2s frame time with hysteresis and never switches mid-flip.
 */
export class QualityManager {
  constructor(config, deviceInfo) {
    this.config = config.quality || {};
    this.tiers = this.config.tiers || {};
    this.deviceInfo = deviceInfo;
    this.onTierChange = null;

    this.tier = this._detectInitialTier();
    this.frameTimes = [];
    this.windowMs = 0;
    this.stableGoodWindows = 0;
    this.canSwitch = true;

    // Debug overlay (?debug=1)
    this.debugEnabled = new URLSearchParams(window.location.search).get('debug') === '1';
    this.debugEl = null;
    this.debugTimer = 0;
    this.fpsSamples = [];
    if (this.debugEnabled) {
      this._createDebugOverlay();
    }
  }

  _detectInitialTier() {
    if (this.deviceInfo.reducedMotion) return 'low';
    const isCoarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const isMobile = this.deviceInfo.isMobile || isCoarse;

    if (this.deviceInfo.tier === 'low') return 'low';
    if (isMobile) return 'medium'; // Default every phone to medium at most
    return this.deviceInfo.tier === 'high' ? 'high' : 'medium';
  }

  get settings() {
    return this.tiers[this.tier] || this.tiers.medium;
  }

  setCanSwitch(val) {
    this.canSwitch = val;
  }

  /**
   * Call once per rendered frame with raw frame delta in milliseconds.
   */
  recordFrame(dtMs, renderer) {
    if (this.debugEnabled) {
      this.fpsSamples.push(dtMs);
      this.debugTimer += dtMs;
      if (this.debugTimer >= 350 && renderer) {
        this._updateDebugOverlay(renderer);
        this.debugTimer = 0;
        this.fpsSamples.length = 0;
      }
    }

    if (!this.config.autoGovernor || this.deviceInfo.reducedMotion) return;

    this.frameTimes.push(dtMs);
    this.windowMs += dtMs;

    // Evaluate every 2 seconds
    if (this.windowMs >= 2000) {
      const avg = this.windowMs / this.frameTimes.length;
      this.frameTimes.length = 0;
      this.windowMs = 0;

      if (!this.canSwitch) return;

      if (avg > 20.5 && this.tier !== 'low') {
        const next = this.tier === 'high' ? 'medium' : 'low';
        this.stableGoodWindows = 0;
        this._applyTier(next);
      } else if (avg < 14.5) {
        this.stableGoodWindows++;
        // Hysteresis: require 5 consecutive stable 2s windows (10s) before stepping up
        const maxTier = this.deviceInfo.isMobile ? 'medium' : 'high';
        if (this.stableGoodWindows >= 5 && this.tier !== maxTier) {
          const next = this.tier === 'low' ? 'medium' : 'high';
          this.stableGoodWindows = 0;
          this._applyTier(next);
        }
      } else {
        this.stableGoodWindows = 0;
      }
    }
  }

  _applyTier(newTier) {
    if (newTier === this.tier) return;
    this.tier = newTier;
    if (this.onTierChange) {
      this.onTierChange(newTier, this.settings);
    }
  }

  _createDebugOverlay() {
    const el = document.createElement('div');
    el.id = 'debug-overlay';
    el.style.cssText =
      'position:fixed;top:64px;left:12px;z-index:999;padding:8px 10px;border-radius:8px;' +
      'background:rgba(10,6,14,0.82);border:1px solid rgba(232,194,106,0.35);' +
      'color:#efe9de;font:11px/1.45 monospace;pointer-events:none;white-space:pre;';
    document.body.appendChild(el);
    this.debugEl = el;
  }

  _updateDebugOverlay(renderer) {
    if (!this.debugEl || !this.fpsSamples.length) return;
    const avgMs = this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length;
    const fps = Math.round(1000 / Math.max(1, avgMs));
    const info = renderer.info;
    this.debugEl.textContent =
      `TIER: ${this.tier.toUpperCase()} | DPR: ${renderer.getPixelRatio().toFixed(2)}\n` +
      `FPS: ${fps} (${avgMs.toFixed(1)} ms)\n` +
      `CALLS: ${info.render.calls} | TRIS: ${info.render.triangles}\n` +
      `TEXTURES: ${info.memory.textures} | GEOS: ${info.memory.geometries}`;
  }

  dispose() {
    if (this.debugEl) {
      this.debugEl.remove();
      this.debugEl = null;
    }
  }
}
