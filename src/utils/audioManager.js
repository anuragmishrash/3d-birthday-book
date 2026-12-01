/**
 * Procedural Web Audio API sound engine.
 * Initializes only after a user gesture and respects mute state.
 */
class AudioManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.micStream = null;
    this.micRaf = null;
    this.bgAudio = null;
    this.bgVolume = 0.28;
    this.bookTracks = [];
    this.bookTrackIndex = 0;
    this.bookMaxSec = 35;
    this.bookActive = false;
    this.bookCheckTimer = null;
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.bgAudio) {
      this.bgAudio.volume = muted ? 0 : this.bgVolume;
    }
    if (this.ttAudioEl) {
      if (this.ttMusicGain && this.ctx) {
        this.ttMusicGain.gain.setTargetAtTime(muted ? 0 : this.ttVolume, this.ctx.currentTime, 0.05);
      } else {
        this.ttAudioEl.volume = muted ? 0 : this.ttVolume;
      }
      this.setCrackleActive(!muted && !this.ttAudioEl.paused);
    }
    if (muted && this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    } else if (!muted && this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  playTone(freq, startOffset, duration, gainVal = 0.08, type = 'sine') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /** Warm sparkle chime when opening the book */
  playOpenChime() {
    if (this.muted) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      this.playTone(n, idx * 0.075, 0.7, 0.07, 'triangle');
    });
  }

  /** Soft filtered noise paper rustle on page turn */
  playPageFlip() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const duration = 0.22;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, ctx.currentTime);
    filter.Q.setValueAtTime(1.2, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
  }

  /** Gentle pop when an item appears */
  playItemPop() {
    if (this.muted) return;
    this.playTone(660, 0, 0.14, 0.045, 'sine');
    this.playTone(880, 0.04, 0.18, 0.04, 'sine');
  }

  /** Warm celebration arpeggio when blowing out the candle */
  playCelebration() {
    if (this.muted) return;
    const chord = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5, 1567.98];
    chord.forEach((freq, i) => {
      this.playTone(freq, i * 0.08, 1.1, 0.075, 'triangle');
    });
  }

  /** Soft low thud when the hardcover book closes */
  playBookCloseThud() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  /** Soft tick when the vinyl record settles onto the platter */
  playRecordTick() {
    if (this.muted) return;
    this.playTone(320, 0, 0.06, 0.035, 'triangle');
  }

  /** Needle-drop thump + brief vinyl crackle pop */
  playNeedleDrop() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Soft low cartridge thump
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(85, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.12);
    oscGain.gain.setValueAtTime(0.09, now);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);

    // Brief needle-groove crackle burst
    const dur = 0.28;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = Math.random() < 0.035 ? (Math.random() * 2 - 1) * 0.7 : (Math.random() * 2 - 1) * 0.08;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2600;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.07, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start(now);
  }

  /**
   * Initializes the turntable HTMLAudioElement + GainNode + AnalyserNode + vinyl crackle bed.
   */
  initTurntableAudio(audioConfig, onEnded, onMissing) {
    this.disposeTurntableAudio();

    const el = new Audio();
    el.preload = 'auto';
    el.crossOrigin = 'anonymous';

    let triedFallback = false;
    el.addEventListener('error', () => {
      if (!triedFallback && audioConfig.src !== '/audio/gift.mp3') {
        triedFallback = true;
        el.src = '/audio/gift.mp3';
        el.load();
      } else if (onMissing) {
        onMissing();
      }
    });
    el.addEventListener('ended', () => {
      this.setCrackleActive(false);
      if (onEnded) onEnded();
    });

    el.src = audioConfig.src;
    el.load();

    this.ttAudioEl = el;
    this.ttVolume = audioConfig.volume ?? 0.85;
    this.ttCrackleEnabled = audioConfig.crackleEnabled ?? true;
    this.ttCrackleVol = audioConfig.crackleVolume ?? 0.04;
    this.ttMediaConnected = false;
    this.ttAnalyser = null;
    this.ttMusicGain = null;
    this.ttCrackleGain = null;
    this.ttCrackleSource = null;
    this.ttFreqData = null;
  }

  _ensureTurntableGraph() {
    const ctx = this.ensureContext();
    if (!ctx || !this.ttAudioEl || this.ttMediaConnected) return ctx;
    try {
      const source = ctx.createMediaElementSource(this.ttAudioEl);
      const gain = ctx.createGain();
      gain.gain.value = this.muted ? 0 : this.ttVolume;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      this.ttFreqData = new Uint8Array(analyser.frequencyBinCount);

      source.connect(gain);
      gain.connect(analyser);
      analyser.connect(ctx.destination);

      this.ttMusicGain = gain;
      this.ttAnalyser = analyser;
      this.ttMediaConnected = true;

      // Build looping vinyl crackle buffer
      if (this.ttCrackleEnabled) {
        const len = ctx.sampleRate * 3;
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          const dust = (Math.random() * 2 - 1) * 0.06;
          const pop = Math.random() < 0.0012 ? (Math.random() * 2 - 1) * 0.85 : 0;
          data[i] = dust + pop;
        }
        const noise = ctx.createBufferSource();
        noise.buffer = buf;
        noise.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 3200;
        filter.Q.value = 0.7;

        const cGain = ctx.createGain();
        cGain.gain.value = 0;
        noise.connect(filter);
        filter.connect(cGain);
        cGain.connect(ctx.destination);
        noise.start();

        this.ttCrackleSource = noise;
        this.ttCrackleGain = cGain;
      }
    } catch {
      // Fallback to native HTMLAudioElement volume if Web Audio graph fails
      this.ttAudioEl.volume = this.muted ? 0 : this.ttVolume;
    }
    return ctx;
  }

  setCrackleActive(active) {
    if (!this.ttCrackleGain || !this.ctx) return;
    const target = active && !this.muted && this.ttCrackleEnabled ? this.ttCrackleVol : 0;
    this.ttCrackleGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
  }

  async playTurntableMusic(fadeInSec = 1.6) {
    if (!this.ttAudioEl) return false;
    const ctx = this._ensureTurntableGraph();
    const soothingTarget = (this.muted ? 0 : this.ttVolume) * 0.7;
    if (this.ttMusicGain && ctx) {
      this.ttMusicGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      this.ttMusicGain.gain.linearRampToValueAtTime(soothingTarget, ctx.currentTime + fadeInSec);
    } else {
      this.ttAudioEl.volume = soothingTarget;
    }
    this.setCrackleActive(true);
    try {
      await this.ttAudioEl.play();
      return true;
    } catch {
      return false;
    }
  }

  pauseTurntableMusic() {
    this.setCrackleActive(false);
    if (this.ttAudioEl && !this.ttAudioEl.paused) {
      this.ttAudioEl.pause();
    }
  }

  setTurntableVolume(vol) {
    this.ttVolume = Math.max(0, Math.min(1, vol));
    const soothing = (this.muted ? 0 : this.ttVolume) * 0.7;
    if (this.ttMusicGain && this.ctx) {
      this.ttMusicGain.gain.setTargetAtTime(soothing, this.ctx.currentTime, 0.05);
    } else if (this.ttAudioEl) {
      this.ttAudioEl.volume = soothing;
    }
  }

  getTurntableProgress() {
    if (!this.ttAudioEl || !this.ttAudioEl.duration || Number.isNaN(this.ttAudioEl.duration)) {
      return { current: 0, duration: 0, ratio: 0 };
    }
    return {
      current: this.ttAudioEl.currentTime,
      duration: this.ttAudioEl.duration,
      ratio: Math.max(0, Math.min(1, this.ttAudioEl.currentTime / this.ttAudioEl.duration))
    };
  }

  seekTurntable(ratio) {
    if (!this.ttAudioEl || !this.ttAudioEl.duration || Number.isNaN(this.ttAudioEl.duration)) return;
    this.ttAudioEl.currentTime = Math.max(0, Math.min(1, ratio)) * this.ttAudioEl.duration;
  }

  /** Returns normalized low-frequency pulse (0..1) for subtle lamp/dust reactivity */
  getBassLevel() {
    if (!this.ttAnalyser || !this.ttFreqData || !this.ttAudioEl || this.ttAudioEl.paused) return 0;
    this.ttAnalyser.getByteFrequencyData(this.ttFreqData);
    let sum = 0;
    const bins = Math.min(8, this.ttFreqData.length);
    for (let i = 0; i < bins; i++) sum += this.ttFreqData[i];
    return sum / (bins * 255);
  }

  disposeTurntableAudio() {
    if (this.ttCrackleSource) {
      try {
        this.ttCrackleSource.stop();
        this.ttCrackleSource.disconnect();
      } catch {
        // Ignore
      }
      this.ttCrackleSource = null;
    }
    if (this.ttAudioEl) {
      this.ttAudioEl.pause();
      this.ttAudioEl.src = '';
      this.ttAudioEl = null;
    }
    this.ttMediaConnected = false;
    this.ttAnalyser = null;
    this.ttMusicGain = null;
    this.ttCrackleGain = null;
  }

  /** Optional microphone blow detector for the finale candle */
  async startMicBlowDetector(onBlow) {
    if (!navigator.mediaDevices?.getUserMedia) return false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.micStream = stream;
      const ctx = this.ensureContext() || new (window.AudioContext || window.webkitAudioContext)();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      let sustainedFrames = 0;

      const check = () => {
        if (!this.micStream) return;
        analyser.getByteFrequencyData(data);
        // Low-mid frequencies spike when blowing air into mic
        let sum = 0;
        for (let i = 0; i < 24; i++) sum += data[i];
        const avg = sum / 24;
        if (avg > 115) {
          sustainedFrames++;
          if (sustainedFrames >= 5) {
            this.stopMicBlowDetector();
            onBlow();
            return;
          }
        } else {
          sustainedFrames = Math.max(0, sustainedFrames - 1);
        }
        this.micRaf = requestAnimationFrame(check);
      };
      this.micRaf = requestAnimationFrame(check);
      return true;
    } catch {
      return false;
    }
  }

  stopMicBlowDetector() {
    if (this.micRaf) {
      cancelAnimationFrame(this.micRaf);
      this.micRaf = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
  }

  _fadeAudio(el, from, to, durationMs, onDone) {
    const start = performance.now();
    const step = (now) => {
      if (this.bgAudio !== el) return;
      const t = Math.min(1, (now - start) / durationMs);
      el.volume = this.muted ? 0 : from + (to - from) * t;
      if (t < 1) {
        requestAnimationFrame(step);
      } else if (onDone) {
        onDone();
      }
    };
    requestAnimationFrame(step);
  }

  stopBgAudio() {
    this.bookActive = false;
    if (this.bookCheckTimer) {
      clearInterval(this.bookCheckTimer);
      this.bookCheckTimer = null;
    }
    if (this.bgAudio) {
      this.bgAudio.pause();
      this.bgAudio.src = '';
      this.bgAudio = null;
    }
  }

  prepareAsciiMusic(src = '/images/ASCII%20art.mp3', volume = 0.28) {
    this.stopBgAudio();
    this.bgVolume = volume;
    const el = new Audio(src);
    el.preload = 'auto';
    el.loop = false;
    el.volume = this.muted ? 0 : volume;
    this.bgAudio = el;
    return el;
  }

  async playAsciiMusic(src = '/images/ASCII%20art.mp3', volume = 0.28, maxSec = 15) {
    if (!this.bgAudio) {
      this.prepareAsciiMusic(src, volume);
    }
    const el = this.bgAudio;
    if (!el) return false;
    el.volume = this.muted ? 0 : volume;
    try {
      await el.play();
      if (this.bookCheckTimer) clearInterval(this.bookCheckTimer);
      let stopping = false;
      this.bookCheckTimer = setInterval(() => {
        if (this.bgAudio !== el || stopping) return;
        if (el.currentTime >= maxSec - 0.9) {
          stopping = true;
          this._fadeAudio(el, el.volume, 0, 900, () => {
            if (this.bgAudio === el) this.stopBgAudio();
          });
        }
      }, 200);
      return true;
    } catch {
      return false;
    }
  }

  startBookPlaylist(
    tracks = [
      { src: '/images/first.mp3', maxSeconds: 15 },
      { src: '/images/second.mp3', maxSeconds: 35 },
      { src: '/images/third.mp3', maxSeconds: 35 }
    ],
    maxTrackSec = 35,
    volume = 0.28
  ) {
    this.stopBgAudio();
    this.bookTracks = tracks;
    this.bookTrackIndex = 0;
    this.bookMaxSec = maxTrackSec;
    this.bgVolume = volume;
    this.bookActive = true;

    // Reuse a single unlocked Audio element across all tracks
    const el = new Audio();
    el.preload = 'auto';
    el.volume = this.muted ? 0 : this.bgVolume;
    this.bgAudio = el;

    this._playBookTrack(0);
  }

  _playBookTrack(index) {
    if (!this.bookActive || !this.bookTracks.length || !this.bgAudio) return;
    if (this.bookCheckTimer) {
      clearInterval(this.bookCheckTimer);
      this.bookCheckTimer = null;
    }

    const el = this.bgAudio;
    this.bookTrackIndex = index % this.bookTracks.length;
    const entry = this.bookTracks[this.bookTrackIndex];
    const src = typeof entry === 'string' ? entry : entry.src;
    const trackMaxSec =
      typeof entry === 'object' && entry.maxSeconds ? entry.maxSeconds : this.bookMaxSec;

    let advancing = false;
    const goNext = () => {
      if (advancing || !this.bookActive || this.bgAudio !== el) return;
      advancing = true;
      el.onended = null;
      el.onerror = null;
      if (this.bookCheckTimer) {
        clearInterval(this.bookCheckTimer);
        this.bookCheckTimer = null;
      }
      this._playBookTrack(this.bookTrackIndex + 1);
    };

    el.onended = goNext;
    el.onerror = goNext;
    el.volume = this.muted ? 0 : this.bgVolume;
    el.src = src;
    el.load();

    el.play().catch((err) => {
      console.warn('Book track play failed:', src, err);
    });

    // Enforce max seconds (15s for first, 35s for second/third) if track is longer
    this.bookCheckTimer = setInterval(() => {
      if (!this.bookActive || this.bgAudio !== el || advancing) return;
      if (el.currentTime >= trackMaxSec) {
        goNext();
      }
    }, 200);
  }

  playHeartMusic(src = '/images/heart.mp3', volume = 0.3) {
    this.stopBgAudio();
    this.bgVolume = volume;
    const el = new Audio(src);
    el.preload = 'auto';
    el.loop = true;
    el.volume = this.muted ? 0 : volume;
    this.bgAudio = el;
    el.load();
    el.play().catch((err) => {
      console.warn('Heart audio play failed:', err);
    });
    return true;
  }
}

export const audioManager = new AudioManager();
