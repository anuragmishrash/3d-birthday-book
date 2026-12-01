import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { CONFIG } from '../config.js';
import { detectDeviceTier } from './utils/deviceTier.js';
import { audioManager } from './utils/audioManager.js';
import { TextureFactory } from './utils/textureFactory.js';
import { Stage } from './scene/Stage.js';
import { BookModel, BOOK_DIMS } from './scene/BookModel.js';
import { GiftBoxModel } from './scene/GiftBoxModel.js';
import { TurntableModel } from './scene/TurntableModel.js';
import { checkBirthdayMatch, initScratchCard, launch2DFallback } from './utils/extras.js';
import { startAsciiIntro } from './utils/asciiIntro.js';
import { startLoveHeartFinale } from './utils/loveHeartFinale.js';
import { QualityManager } from './utils/qualityManager.js';

// DOM Elements
const container = document.getElementById('canvas-container');
const loaderScreen = document.getElementById('loader-screen');
const asciiCanvas = document.getElementById('ascii-canvas');
const asciiStatus = document.getElementById('ascii-status');
const asciiShayari = document.getElementById('ascii-shayari');
const btnProceedAscii = document.getElementById('btn-proceed-ascii');
const lockScreen = document.getElementById('lock-screen');
const lockHint = document.getElementById('lock-hint');
const lockForm = document.getElementById('lock-form');
const lockInput = document.getElementById('lock-input');
const lockError = document.getElementById('lock-error');
const tapPrompt = document.getElementById('tap-prompt');
const hud = document.getElementById('hud');
const pageCounter = document.getElementById('page-counter');
const btnMute = document.getElementById('btn-mute');
const iconSoundOn = document.getElementById('icon-sound-on');
const iconSoundOff = document.getElementById('icon-sound-off');
const btnResetCam = document.getElementById('btn-reset-cam');
const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');
const finaleControls = document.getElementById('finale-controls');
const wishStatus = document.getElementById('wish-status');
const wishMeterFill = document.getElementById('wish-meter-fill');
const btnBlowCandle = document.getElementById('btn-blow-candle');
const btnMicListen = document.getElementById('btn-mic-listen');
const btnCloseBook = document.getElementById('btn-close-book');
const micBtnLabel = document.getElementById('mic-btn-label');
const loveHeartScreen = document.getElementById('love-heart-screen');
const loveHeartCanvas = document.getElementById('love-heart-canvas');
const btnReplayBook = document.getElementById('btn-replay-book');
const giftTapPrompt = document.getElementById('gift-tap-prompt');
const turntableHud = document.getElementById('turntable-hud');
const btnBackToBook = document.getElementById('btn-back-to-book');
const btnTtMute = document.getElementById('btn-tt-mute');
const ttIconOn = document.getElementById('tt-icon-on');
const ttIconOff = document.getElementById('tt-icon-off');
const btnTtFinish = document.getElementById('btn-tt-finish');
const ttClosingLine = document.getElementById('tt-closing-line');
const ttMissingMsg = document.getElementById('tt-missing-msg');
const ttTitle = document.getElementById('tt-title');
const ttArtist = document.getElementById('tt-artist');
const ttTimeCur = document.getElementById('tt-time-cur');
const ttTimeTot = document.getElementById('tt-time-tot');
const ttProgressFill = document.getElementById('tt-progress-fill');
const btnTtPlay = document.getElementById('btn-tt-play');
const ttVolume = document.getElementById('tt-volume');
const btnTtReplay = document.getElementById('btn-tt-replay');
const scratchOverlay = document.getElementById('scratch-overlay');
const scratchCanvas = document.getElementById('scratch-canvas');
const scratchSecret = document.getElementById('scratch-secret');
const btnCloseScratch = document.getElementById('btn-close-scratch');
const easterModal = document.getElementById('easter-egg-modal');
const easterText = document.getElementById('easter-text');
const btnCloseEaster = document.getElementById('btn-close-easter');

function setProgress(pct) {
  const v = Math.min(100, Math.max(0, Math.round(pct)));
  if (asciiStatus && btnProceedAscii.classList.contains('hidden')) {
    asciiStatus.textContent = `PREPARING YOUR GIFT · ${v}%`;
  }
}

/**
 * Assemble the full ordered page list from CONFIG.
 */
function buildPageDefinitions() {
  const list = [];

  // 1. Intro typed-out message
  list.push({
    type: 'intro',
    name: CONFIG.NAME,
    message: CONFIG.MESSAGE
  });

  // 2. Main chocolate & snack pages (exact text)
  for (const p of CONFIG.PAGES) {
    list.push({
      type: 'item',
      image: p.image,
      topText: p.topText,
      bottomText: p.bottomText
    });
  }

  // 3. Optional polaroid photo pages
  if (CONFIG.ENABLE_PHOTO_PAGES && Array.isArray(CONFIG.PHOTO_PAGES)) {
    for (const ph of CONFIG.PHOTO_PAGES) {
      list.push({
        type: 'photo',
        image: ph.image,
        caption: ph.caption
      });
    }
  }

  // 4. Optional voucher page
  if (CONFIG.ENABLE_VOUCHER_PAGE) {
    list.push({
      type: 'voucher',
      text: CONFIG.VOUCHER_TEXT,
      from: CONFIG.FROM
    });
  }

  // 5. Optional scratch-card page
  if (CONFIG.ENABLE_SCRATCH_CARD) {
    list.push({
      type: 'scratch',
      secret: CONFIG.SCRATCH_HIDDEN_MESSAGE
    });
  }

  // 6. Finale page
  list.push({
    type: 'finale',
    title: CONFIG.FINALE_TITLE,
    name: CONFIG.NAME,
    note: CONFIG.FINALE_NOTE,
    from: CONFIG.FROM,
    wishMade: false
  });

  return list;
}

async function init() {
  const asciiIntro = startAsciiIntro(asciiCanvas, '/images/person.jpg');
  const stageAudioCfg = CONFIG.stageAudio || {};
  const asciiSrc = stageAudioCfg.asciiSrc || '/images/ASCII%20art.mp3';
  const bgVol = stageAudioCfg.volume ?? 0.28;

  let asciiAudioStarted = false;
  let bookRevealed = false;
  const maxAsciiSec = stageAudioCfg.maxAsciiSeconds ?? 15;

  audioManager.prepareAsciiMusic(asciiSrc, bgVol);

  const onAsciiAudioSuccess = () => {
    asciiAudioStarted = true;
    document.removeEventListener('pointerdown', unlockAsciiAudio);
    document.removeEventListener('pointerup', unlockAsciiAudio);
    document.removeEventListener('touchend', unlockAsciiAudio);
    document.removeEventListener('click', unlockAsciiAudio);
    document.removeEventListener('pointermove', unlockAsciiAudio);
    document.removeEventListener('keydown', unlockAsciiAudio);
  };

  let asciiAudioPending = false;
  const unlockAsciiAudio = (e) => {
    if (bookRevealed || asciiAudioStarted || asciiAudioPending) return;
    if (e?.target === btnProceedAscii) return;
    asciiAudioPending = true;
    audioManager.playAsciiMusic(asciiSrc, bgVol, maxAsciiSec).then((ok) => {
      asciiAudioPending = false;
      if (ok) onAsciiAudioSuccess();
    });
  };

  // Try immediate autoplay; if browser blocks on reload, start on any touch/tap/click/hover anywhere
  audioManager.playAsciiMusic(asciiSrc, bgVol, maxAsciiSec).then((ok) => {
    if (ok) {
      onAsciiAudioSuccess();
    } else if (!bookRevealed) {
      document.addEventListener('pointerdown', unlockAsciiAudio, { passive: true });
      document.addEventListener('pointerup', unlockAsciiAudio, { passive: true });
      document.addEventListener('touchend', unlockAsciiAudio, { passive: true });
      document.addEventListener('click', unlockAsciiAudio, { passive: true });
      document.addEventListener('pointermove', unlockAsciiAudio, { passive: true });
      document.addEventListener('keydown', unlockAsciiAudio, { passive: true });
    }
  });
  const deviceTier = detectDeviceTier();
  const quality = new QualityManager(CONFIG, deviceTier);
  let qSettings = quality.settings;
  const pageDefs = buildPageDefinitions();

  setProgress(10);

  // Wait for Google Fonts (Playfair Display & Caveat) before drawing canvas textures
  try {
    await Promise.race([
      document.fonts.ready,
      new Promise((res) => setTimeout(res, 2500))
    ]);
  } catch {
    // Continue gracefully
  }

  // WebGL fallback check
  if (!deviceTier.webglSupported) {
    loaderScreen.classList.add('hidden');
    launch2DFallback(CONFIG, pageDefs);
    return;
  }

  setProgress(25);

  // Renderer
  const renderer = new THREE.WebGLRenderer({
    antialias: qSettings.antialias,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(qSettings.maxPixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = qSettings.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  // Prevent long-press context menu on canvas
  renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

  // Handle WebGL context loss & restore gracefully
  let contextLost = false;
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    contextLost = true;
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    contextLost = false;
  });

  // Scene & Fog
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#15071c', 0.055);

  // Camera
  const camera = new THREE.PerspectiveCamera(
    42,
    window.innerWidth / window.innerHeight,
    0.1,
    60
  );
  // Start slightly farther for cinematic dolly-in
  camera.position.set(0, 2.3, 4.4);

  // OrbitControls
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 1.65;
  controls.maxDistance = 7.0;
  controls.minPolarAngle = 0.12;
  controls.maxPolarAngle = Math.PI * 0.44;
  controls.minAzimuthAngle = -Math.PI * 0.28;
  controls.maxAzimuthAngle = Math.PI * 0.28;
  controls.target.set(0, 0, 0);

  // Postprocessing (subtle bloom on high tier only)
  let composer = null;
  let useBloom = qSettings.bloom;
  if (useBloom) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.28,
      0.55,
      0.82
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
  }

  // Texture Factory & Stage
  const maxAnisotropy = Math.min(qSettings.maxAnisotropy, renderer.capabilities.getMaxAnisotropy());
  const textureFactory = new TextureFactory(maxAnisotropy, qSettings.maxTextureSize);
  const stage = new Stage(scene, {
    ...deviceTier,
    particleCount: qSettings.particleCount,
    shadowMapSize: qSettings.shadowMapSize,
    maxPixelRatio: qSettings.maxPixelRatio
  });
  const book = new BookModel(textureFactory, CONFIG, qSettings);
  scene.add(book.group);

  const giftBox = new GiftBoxModel(CONFIG);
  scene.add(giftBox.group);

  const turntable = new TurntableModel(
    CONFIG,
    quality.tier === 'low' || deviceTier.reducedMotion
  );
  scene.add(turntable.group);

  quality.onTierChange = (_newTier, newSettings) => {
    qSettings = newSettings;
    renderer.setPixelRatio(newSettings.maxPixelRatio);
    renderer.shadowMap.enabled = newSettings.shadows;
    useBloom = newSettings.bloom && Boolean(composer);
    textureFactory.maxTextureSize = newSettings.maxTextureSize;
  };

  // Scene Mode: 'book' | 'gift' | 'turntable' | 'heart'
  let sceneMode = 'book';
  let ttAudioMissing = false;
  let ttPausedByUser = false;
  let wasPlayingBeforeHide = false;

  // Helper to load a single page's item + canvas texture
  const loadPageAsset = async (i) => {
    const def = pageDefs[i];
    if (!def || def._loaded) return;
    def._loaded = true;
    const totalAssets = pageDefs.length;
    const pageNumText = i === 0 ? '' : `${i} / ${totalAssets - 1}`;

    if (def.type === 'item' || def.type === 'photo') {
      const { texture, aspect } = await textureFactory.createItemTexture(def.image);
      def.itemTexture = texture;
      def.itemAspect = aspect;
    }

    def.pageNumText = pageNumText;
    def.texture = textureFactory.createPageTexture(
      def,
      'right',
      pageNumText,
      def.type === 'intro' ? 0 : null
    );
  };

  // Load only first 3 pages immediately for fast Time-to-First-Interaction (< 1.5s)
  const totalAssets = pageDefs.length;
  const initialCount = Math.min(3, totalAssets);
  for (let i = 0; i < initialCount; i++) {
    await loadPageAsset(i);
    setProgress(25 + ((i + 1) / initialCount) * 75);
  }

  book.setPages(pageDefs);
  setProgress(100);

  // Stream remaining page textures in small batches across idle frames
  let nextBgIndex = initialCount;
  const streamRemainingPages = () => {
    if (nextBgIndex >= totalAssets) return;
    loadPageAsset(nextBgIndex++).then(() => {
      if (nextBgIndex < totalAssets) {
        setTimeout(streamRemainingPages, 24);
      }
    });
  };
  setTimeout(streamRemainingPages, 120);

  // Camera framing state
  let desiredCamPos = new THREE.Vector3(0, 1.55, 2.35);
  let desiredTarget = new THREE.Vector3(0, 0, 0);
  let userInteracting = false;
  let idleTime = 0;
  let dollyDone = false;

  const updateIdealCamera = () => {
    const w = window.visualViewport?.width || window.innerWidth;
    const h = window.visualViewport?.height || window.innerHeight;
    const aspect = Math.max(0.35, w / Math.max(1, h));
    const isPortrait = aspect < 0.85;
    const tanHalfV = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));

    const fitDist = (neededWidth, neededHeight, minDist = 2.2) => {
      const dW = (neededWidth * 0.5) / (tanHalfV * aspect);
      const dH = (neededHeight * 0.5) / tanHalfV;
      return Math.max(minDist, dW, dH);
    };

    if (sceneMode === 'gift') {
      desiredTarget.set(0, 0.08, 0);
      const d = fitDist(isPortrait ? 1.75 : 2.2, 1.8, 2.5);
      desiredCamPos.set(0, d * 0.65, d * 0.76);
      return;
    }

    if (sceneMode === 'turntable') {
      desiredTarget.set(0, 0.25, 0);
      const d = fitDist(isPortrait ? 2.25 : 2.6, 2.0, 2.5);
      desiredCamPos.set(isPortrait ? 0.12 : 0.28, d * 0.72, d * 0.69);
      return;
    }

    if (!book.isOpen) {
      desiredTarget.set(0, 0.05, 0);
      if (isPortrait) {
        const d = fitDist(1.85, 2.3, 2.8);
        desiredCamPos.set(0, d * 0.62, d * 0.78);
      } else {
        desiredCamPos.set(0, 1.5, 2.25);
      }
    } else {
      // Open book: on portrait phone, fit the right page tightly with minimal margin so text is large & readable
      if (isPortrait) {
        const d = fitDist(1.38, 2.05, 2.4);
        desiredTarget.set(BOOK_DIMS.pageW * 0.5, 0.02, 0.03);
        desiredCamPos.set(BOOK_DIMS.pageW * 0.5, d * 0.9, d * 0.44);
      } else {
        desiredTarget.set(0, 0, 0.04);
        const distScale = aspect < 1.3 ? 1.2 : 1.0;
        desiredCamPos.set(0, 2.15 * distScale, 1.55 * distScale);
      }
    }
  };

  updateIdealCamera();

  controls.addEventListener('start', () => {
    userInteracting = true;
    idleTime = 0;
  });
  controls.addEventListener('end', () => {
    userInteracting = false;
  });

  // Device tilt & mouse parallax
  let tiltX = 0;
  let tiltY = 0;
  window.addEventListener('pointermove', (e) => {
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = (e.clientY / window.innerHeight) * 2 - 1;
    tiltX = nx;
    tiltY = ny;
  });

  if (window.DeviceOrientationEvent) {
    window.addEventListener('deviceorientation', (e) => {
      if (e.gamma !== null && e.beta !== null) {
        tiltX = Math.max(-1, Math.min(1, e.gamma / 30));
        tiltY = Math.max(-1, Math.min(1, (e.beta - 45) / 30));
      }
    });
  }

  // Scratch card setup
  if (CONFIG.ENABLE_SCRATCH_CARD) {
    initScratchCard(scratchCanvas, scratchSecret, CONFIG.SCRATCH_HIDDEN_MESSAGE);
    btnCloseScratch.onclick = () => scratchOverlay.classList.add('hidden');
  }

  // Page arrival UI updates
  book.onPageSettled = (index, page) => {
    const total = pageDefs.length;
    pageCounter.textContent = `${index + 1} / ${total}`;
    btnPrev.disabled = index === 0;
    btnNext.disabled = index === total - 1;

    if (page.type === 'item' || page.type === 'photo') {
      audioManager.playItemPop();
    }

    if (page.type === 'scratch') {
      scratchOverlay.classList.remove('hidden');
    } else {
      scratchOverlay.classList.add('hidden');
    }

    if (page.type === 'finale') {
      finaleControls.classList.remove('hidden');
      if (navigator.mediaDevices?.getUserMedia && !page.wishMade) {
        btnMicListen.classList.remove('hidden');
      }
    } else {
      finaleControls.classList.add('hidden');
      audioManager.stopMicBlowDetector();
    }
  };

  // Actions
  const handleOpenBook = () => {
    if (book.isOpen) return;
    audioManager.ensureContext();
    audioManager.playOpenChime();
    audioManager.startBookPlaylist(
      CONFIG.stageAudio?.bookTracks,
      CONFIG.stageAudio?.maxBookTrackSeconds ?? 35,
      CONFIG.stageAudio?.volume ?? 0.28
    );
    tapPrompt.classList.add('hidden');
    hud.classList.remove('hidden');
    book.openBook();
    updateIdealCamera();
    dollyDone = false;
    stage.spawnBurst(new THREE.Vector3(0, 0.25, 0), 85, false);
  };

  const goNext = async () => {
    if (!book.isOpen) {
      handleOpenBook();
      return;
    }
    const nextIdx = book.currentPageIndex + 1;
    if (nextIdx < pageDefs.length && !pageDefs[nextIdx]._loaded) {
      await loadPageAsset(nextIdx);
    }
    if (nextIdx + 1 < pageDefs.length && !pageDefs[nextIdx + 1]._loaded) {
      loadPageAsset(nextIdx + 1);
    }
    if (book.flipTo(nextIdx)) {
      audioManager.playPageFlip();
    }
  };

  const goPrev = () => {
    if (sceneMode === 'turntable' && turntable.group.visible) {
      const armHits = raycaster.intersectObject(turntable.armHitMesh, false);
      if (armHits.length > 0 && turntable.seqState === 'playing') {
        turntable.isScrubbing = true;
        controls.enabled = false;
        audioManager.playNeedleDrop();
        return;
      }
    }

    if (sceneMode !== 'book' || !book.isOpen) return;
    if (book.flipTo(book.currentPageIndex - 1)) {
      audioManager.playPageFlip();
    }
  };

  let loveHeartInstance = null;

  const triggerCelebration = () => {
    const finalePage = pageDefs[pageDefs.length - 1];
    if (finalePage.wishMade) return;
    finalePage.wishMade = true;
    wishStatus.classList.add('hidden');
    document.querySelector('.wish-meter')?.classList.add('hidden');
    btnBlowCandle.classList.add('hidden');
    btnMicListen.classList.add('hidden');

    // Brief dramatic pause in warm dim light with curling smoke, then golden burst & fireworks!
    setTimeout(() => {
      audioManager.playCelebration();
      stage.spawnBurst(new THREE.Vector3(BOOK_DIMS.pageW * 0.5, 0.48, 0), 200, true);
      setTimeout(() => {
        stage.spawnBurst(new THREE.Vector3(-0.4, 0.68, -0.25), 130, true);
        stage.spawnBurst(new THREE.Vector3(0.85, 0.72, 0.25), 130, true);
      }, 380);
      setTimeout(() => {
        stage.spawnBurst(new THREE.Vector3(0.2, 0.82, -0.15), 110, true);
      }, 800);

      const newTex = textureFactory.createPageTexture(finalePage, 'right', finalePage.pageNumText);
      if (finalePage.texture) finalePage.texture.dispose();
      finalePage.texture = newTex;
      book.rightPageMat.map = newTex;
      book.rightPageMat.needsUpdate = true;

      // Show "Close Book" button after the fireworks
      setTimeout(() => {
        btnCloseBook.classList.remove('hidden');
      }, 1800);
    }, 900);
  };

  function formatTime(sec) {
    if (!sec || Number.isNaN(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  const enterLoveHeartFinale = () => {
    sceneMode = 'heart';
    audioManager.disposeTurntableAudio();
    audioManager.playHeartMusic(
      CONFIG.stageAudio?.heartSrc || '/images/heart.mp3',
      CONFIG.stageAudio?.volume ?? 0.3
    );
    turntableHud.classList.add('hidden');
    turntable.group.visible = false;
    giftBox.hide();
    loveHeartScreen.classList.remove('hidden');
    loveHeartInstance = startLoveHeartFinale(
      loveHeartCanvas,
      '/images/love%20geart.png',
      CONFIG.gift?.forName || CONFIG.NAME
    );
  };

  const enterGiftSection = () => {
    sceneMode = 'gift';
    book.group.visible = false;
    renderer.toneMappingExposure = 0.96;
    ttAudioMissing = false;
    ttPausedByUser = false;

    ttTitle.textContent = CONFIG.audio?.title || 'Our Song';
    ttArtist.textContent = CONFIG.audio?.artist || 'For You';
    ttVolume.value = String(CONFIG.audio?.volume ?? 0.85);
    ttClosingLine.textContent = CONFIG.gift?.closingLine || '';
    ttClosingLine.classList.add('hidden');
    ttMissingMsg.classList.add('hidden');
    btnTtReplay.classList.add('hidden');
    btnTtPlay.textContent = 'Pause';
    btnTtPlay.disabled = false;

    audioManager.initTurntableAudio(
      CONFIG.audio || { src: '/images/gift.mp3', volume: 0.85, crackleEnabled: true, crackleVolume: 0.04 },
      () => {
        turntable.finish();
        btnTtPlay.textContent = 'Play';
        btnTtReplay.classList.remove('hidden');
        if (CONFIG.gift?.closingLine) {
          ttClosingLine.classList.remove('hidden');
        }
      },
      () => {
        ttAudioMissing = true;
        ttMissingMsg.classList.remove('hidden');
        btnTtPlay.disabled = true;
      }
    );

    giftBox.show();
    giftTapPrompt.classList.remove('hidden');
    updateIdealCamera();
    stage.spawnBurst(new THREE.Vector3(0, 0.25, 0), 80, false);
  };

  const handleOpenGiftBox = () => {
    if (giftBox.state !== 'idle' && giftBox.state !== 'rising') return;
    giftTapPrompt.classList.add('hidden');
    audioManager.ensureContext();
    audioManager.playOpenChime();
    giftBox.open();
    stage.spawnBurst(new THREE.Vector3(0, 0.4, 0), 90, false);
  };

  giftBox.onOpened = () => {
    setTimeout(() => {
      giftBox.hide();
      sceneMode = 'turntable';
      updateIdealCamera();
      turntableHud.classList.remove('hidden');
      turntable.showAndStart();
    }, 850);
  };

  turntable.onRecordLand = () => audioManager.playRecordTick();
  turntable.onNeedleDrop = () => audioManager.playNeedleDrop();
  turntable.onReadyToPlay = () => {
    if (!ttAudioMissing && !ttPausedByUser) {
      audioManager.playTurntableMusic(0.8);
    }
  };

  btnCloseBook.onclick = () => {
    hud.classList.add('hidden');
    audioManager.stopBgAudio();
    book.closeBook();
    audioManager.playBookCloseThud();
    updateIdealCamera();

    setTimeout(() => {
      if (CONFIG.gift?.enabled !== false) {
        enterGiftSection();
      } else {
        book.group.visible = false;
        enterLoveHeartFinale();
      }
    }, 1150);
  };

  btnTtPlay.onclick = () => {
    if (ttAudioMissing) return;
    audioManager.ensureContext();
    if (turntable.seqState === 'playing') {
      ttPausedByUser = true;
      turntable.pause();
      audioManager.pauseTurntableMusic();
      btnTtPlay.textContent = 'Play';
    } else if (turntable.seqState === 'paused' || turntable.seqState === 'ended') {
      ttPausedByUser = false;
      const prog = audioManager.getTurntableProgress();
      if (turntable.seqState === 'ended') {
        audioManager.seekTurntable(0);
        ttClosingLine.classList.add('hidden');
        btnTtReplay.classList.add('hidden');
      }
      turntable.resume(turntable.seqState === 'ended' ? 0 : prog.ratio);
      btnTtPlay.textContent = 'Pause';
    }
  };

  btnTtReplay.onclick = () => {
    audioManager.ensureContext();
    ttPausedByUser = false;
    ttClosingLine.classList.add('hidden');
    btnTtReplay.classList.add('hidden');
    audioManager.seekTurntable(0);
    turntable.resume(0);
    btnTtPlay.textContent = 'Pause';
  };

  ttVolume.oninput = (e) => {
    const val = parseFloat(e.target.value);
    audioManager.setTurntableVolume(val);
    turntable.setVolumeKnob(val);
  };

  btnTtMute.onclick = () => {
    const muted = audioManager.toggleMute();
    iconSoundOn.classList.toggle('hidden', muted);
    iconSoundOff.classList.toggle('hidden', !muted);
    ttIconOn.classList.toggle('hidden', muted);
    ttIconOff.classList.toggle('hidden', !muted);
  };

  btnTtFinish.onclick = enterLoveHeartFinale;

  btnBackToBook.onclick = () => {
    audioManager.disposeTurntableAudio();
    turntableHud.classList.add('hidden');
    giftTapPrompt.classList.add('hidden');
    turntable.group.visible = false;
    giftBox.hide();
    sceneMode = 'book';
    renderer.toneMappingExposure = 1.08;
    book.group.visible = true;
    tapPrompt.classList.remove('hidden');
    updateIdealCamera();
  };

  btnReplayBook.onclick = () => {
    if (loveHeartInstance) {
      loveHeartInstance.destroy();
      loveHeartInstance = null;
    }
    audioManager.stopBgAudio();
    loveHeartScreen.classList.add('hidden');
    sceneMode = 'book';
    renderer.toneMappingExposure = 1.08;
    book.group.visible = true;
    tapPrompt.classList.remove('hidden');
    updateIdealCamera();
  };

  document.addEventListener('visibilitychange', () => {
    if (sceneMode !== 'turntable') return;
    if (document.hidden) {
      wasPlayingBeforeHide = turntable.seqState === 'playing';
      if (wasPlayingBeforeHide) {
        turntable.pause();
        audioManager.pauseTurntableMusic();
        btnTtPlay.textContent = 'Play';
      }
    } else if (wasPlayingBeforeHide && !ttPausedByUser) {
      wasPlayingBeforeHide = false;
      const prog = audioManager.getTurntableProgress();
      turntable.resume(prog.ratio);
      btnTtPlay.textContent = 'Pause';
    }
  });

  book.cake.onAllCandlesOut = triggerCelebration;
  book.cake.onPartialBlow = () => {
    wishStatus.textContent = 'So close — hold a little longer to blow the rest';
  };

  const handleBlowCandle = () => {
    book.cake.blowOut();
  };

  // UI Listeners
  btnMute.onclick = () => {
    const muted = audioManager.toggleMute();
    iconSoundOn.classList.toggle('hidden', muted);
    iconSoundOff.classList.toggle('hidden', !muted);
  };
  btnResetCam.onclick = () => {
    updateIdealCamera();
    idleTime = 10;
  };
  btnPrev.onclick = goPrev;
  btnNext.onclick = goNext;

  // Hold-to-wish on button (pointerdown/up) + SPACE key
  btnBlowCandle.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    audioManager.ensureContext();
    book.cake.startHolding();
    wishStatus.textContent = 'Keep holding…';
  });
  window.addEventListener('pointerup', () => {
    if (book.cake.isHolding) {
      book.cake.releaseHold();
      wishStatus.textContent = 'Hold button or SPACE to make a wish, release to blow';
    }
  });

  btnMicListen.onclick = async () => {
    const ok = await audioManager.startMicBlowDetector(handleBlowCandle);
    if (ok) {
      micBtnLabel.textContent = 'Listening… blow now';
      btnMicListen.disabled = true;
    } else {
      btnMicListen.classList.add('hidden');
    }
  };

  btnCloseEaster.onclick = () => {
    easterModal.classList.add('hidden');
  };

  // Keyboard navigation + SPACE to make a wish
  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') goNext();
    if (e.key === 'ArrowLeft') goPrev();
    if (e.code === 'Space' && !e.repeat) {
      const currentPage = pageDefs[book.currentPageIndex];
      if (book.isOpen && currentPage?.type === 'finale' && !currentPage.wishMade) {
        e.preventDefault();
        audioManager.ensureContext();
        book.cake.startHolding();
        wishStatus.textContent = 'Keep holding…';
      }
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space' && book.cake.isHolding) {
      e.preventDefault();
      book.cake.releaseHold();
      wishStatus.textContent = 'Hold button or SPACE to make a wish, release to blow';
    }
  });

  // Pointer / Raycast / Corner Drag / Swipe
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDownPos = null;
  let swipeStartTime = 0;

  const updatePointerNDC = (clientX, clientY) => {
    pointer.x = (clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(clientY / window.innerHeight) * 2 + 1;
  };

  renderer.domElement.addEventListener('pointerdown', (e) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
    swipeStartTime = performance.now();
    updatePointerNDC(e.clientX, e.clientY);

    if (sceneMode === 'turntable' && turntable.group.visible) {
      const armHits = raycaster.intersectObject(turntable.armHitMesh, false);
      if (armHits.length > 0 && turntable.seqState === 'playing') {
        turntable.isScrubbing = true;
        controls.enabled = false;
        audioManager.playNeedleDrop();
        return;
      }
    }

    if (sceneMode !== 'book' || !book.isOpen) return;

    // Check if user grabbed the right or left outer edge to drag-flip
    const nx = e.clientX / window.innerWidth;
    if (nx > 0.82 && book.currentPageIndex < pageDefs.length - 1) {
      if (book.beginDragFlip(1)) {
        controls.enabled = false;
        audioManager.playPageFlip();
      }
    } else if (nx < 0.18 && book.currentPageIndex > 0) {
      if (book.beginDragFlip(-1)) {
        controls.enabled = false;
        audioManager.playPageFlip();
      }
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (turntable.isScrubbing) {
      const nx = Math.max(0, Math.min(1, (e.clientX / window.innerWidth - 0.3) / 0.4));
      turntable.setArmFromScrub(nx);
      audioManager.seekTurntable(nx);
      return;
    }
    if (book.isDraggingFlip) {
      const progress = 1 - e.clientX / window.innerWidth;
      book.updateDragFlip(progress);
    }
  });

  window.addEventListener('pointerup', (e) => {
    if (turntable.isScrubbing) {
      turntable.endScrub();
      controls.enabled = true;
      pointerDownPos = null;
      return;
    }
    if (book.isDraggingFlip) {
      book.endDragFlip();
      controls.enabled = true;
      pointerDownPos = null;
      return;
    }

    if (!pointerDownPos) return;
    const dx = e.clientX - pointerDownPos.x;
    const dy = e.clientY - pointerDownPos.y;
    const dist = Math.hypot(dx, dy);
    const dtMs = performance.now() - swipeStartTime;
    pointerDownPos = null;

    // Swipe gesture
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3 && dtMs < 500) {
      if (dx < 0) goNext();
      else goPrev();
      return;
    }

    // Tap / Click
    if (dist < 10) {
      updatePointerNDC(e.clientX, e.clientY);
      raycaster.setFromCamera(pointer, camera);

      if (sceneMode === 'gift') {
        handleOpenGiftBox();
        return;
      }

      if (sceneMode !== 'book') return;

      if (!book.isOpen) {
        handleOpenBook();
        return;
      }

      // Check Cake tap on finale
      const currentPage = pageDefs[book.currentPageIndex];
      if (currentPage?.type === 'finale' && book.cake.group.visible) {
        const cakeHits = raycaster.intersectObject(book.cake.group, true);
        if (cakeHits.length > 0) {
          handleBlowCandle();
          return;
        }
      }

      // Check Easter Egg item tap
      if (
        CONFIG.EASTER_EGG?.enabled &&
        currentPage?.type === 'item' &&
        currentPage.image === CONFIG.EASTER_EGG.targetImage &&
        book.itemGroup.visible
      ) {
        const itemHits = raycaster.intersectObject(book.itemMesh, false);
        if (itemHits.length > 0) {
          easterText.textContent = CONFIG.EASTER_EGG.secretNote;
          easterModal.classList.remove('hidden');
          audioManager.playOpenChime();
          return;
        }
      }

      // Tap left/right half to turn page
      const nx = e.clientX / window.innerWidth;
      if (nx > 0.72) goNext();
      else if (nx < 0.28) goPrev();
    }
  });

  // Debounced Resize & visualViewport handler
  let resizeTimer = 0;
  const handleResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const w = window.visualViewport?.width || window.innerWidth;
      const h = window.visualViewport?.height || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) composer.setSize(w, h);
      updateIdealCamera();
    }, 80);
  };
  window.addEventListener('resize', handleResize);
  window.visualViewport?.addEventListener('resize', handleResize);

  const isGiftTest = new URLSearchParams(window.location.search).get('gift') === '1';

  let shayariShown = false;
  const revealShayari = () => {
    if (shayariShown || bookRevealed) return;
    shayariShown = true;
    asciiShayari.classList.remove('hidden');
    document.removeEventListener('pointermove', revealShayari);
    document.removeEventListener('pointerdown', revealShayari);
    document.removeEventListener('touchstart', revealShayari);
    document.removeEventListener('click', revealShayari);
  };

  if (isGiftTest) {
    bookRevealed = true;
    audioManager.stopBgAudio();
    loaderScreen.classList.add('hidden');
    asciiIntro.destroy();
    enterGiftSection();
  } else {
    document.addEventListener('pointermove', revealShayari, { passive: true });
    document.addEventListener('pointerdown', revealShayari, { passive: true });
    document.addEventListener('touchstart', revealShayari, { passive: true });
    document.addEventListener('click', revealShayari, { passive: true });

    setTimeout(() => {
      asciiStatus.textContent = asciiAudioStarted
        ? 'MOVE YOUR CURSOR TO CREATE RIPPLE EFFECTS'
        : 'TAP OR HOVER FOR MUSIC & MESSAGE';
      btnProceedAscii.classList.remove('hidden');
    }, 2100);
  }

  btnProceedAscii.onclick = () => {
    if (bookRevealed) return;
    bookRevealed = true;
    audioManager.ensureContext();
    audioManager.stopBgAudio();
    dollyDone = false;
    camera.position.set(0, 2.3, 4.4);
    loaderScreen.classList.add('hidden');
    setTimeout(() => asciiIntro.destroy(), 450);

    if (CONFIG.ENABLE_LOCK_SCREEN) {
      lockHint.textContent = CONFIG.LOCK_HINT;
      lockScreen.classList.remove('hidden');
      lockForm.onsubmit = (ev) => {
        ev.preventDefault();
        if (checkBirthdayMatch(lockInput.value, CONFIG.DATE)) {
          lockScreen.classList.add('hidden');
          tapPrompt.classList.remove('hidden');
        } else {
          lockError.textContent = 'Hmm, try again! Hint: ' + CONFIG.BIRTHDAY_DISPLAY;
        }
      };
    } else {
      tapPrompt.classList.remove('hidden');
    }
  };

  // Animation Loop with FPS cap, 30 Hz audio-reactive sampling & zero per-frame allocations
  const clock = new THREE.Clock();
  let rafId = 0;
  let lastRenderTime = 0;
  let bassSampleTimer = 0;
  let cachedBass = 0;

  const animate = (nowMs = 0) => {
    rafId = requestAnimationFrame(animate);
    if (document.hidden || contextLost || sceneMode === 'heart') return;

    const minFrameMs = 1000 / (qSettings.targetFps || 60);
    const rawDtMs = nowMs - lastRenderTime;
    if (lastRenderTime > 0 && rawDtMs < minFrameMs * 0.92) {
      return;
    }
    lastRenderTime = nowMs;

    const dt = Math.min(0.05, clock.getDelta());
    const elapsed = clock.getElapsedTime();

    quality.setCanSwitch(!book.isFlipping && !book.isDraggingFlip);

    // Smooth camera dolly-in & idle reset
    if (!userInteracting) {
      idleTime += dt;
      const shouldLerp = !dollyDone || idleTime > 3.0;
      if (shouldLerp) {
        const speed = dollyDone ? 1.8 * dt : 2.6 * dt;
        camera.position.lerp(desiredCamPos, speed);
        controls.target.lerp(desiredTarget, speed);
        if (!dollyDone && camera.position.distanceTo(desiredCamPos) < 0.04) {
          dollyDone = true;
        }
      }
    }

    controls.update();

    // Subtle parallax on book
    const targetRotZ = !deviceTier.reducedMotion ? -tiltX * 0.025 : 0;
    const targetRotX = !deviceTier.reducedMotion ? tiltY * 0.025 : 0;
    book.group.rotation.z += (targetRotZ - book.group.rotation.z) * 4 * dt;
    book.group.rotation.x += (targetRotX - book.group.rotation.x) * 4 * dt;

    book.update(elapsed, dt, tiltX, tiltY);
    giftBox.update(elapsed, dt);

    if (turntable.group.visible) {
      const prog = audioManager.getTurntableProgress();
      if (turntable.seqState === 'playing' && !turntable.isScrubbing && prog.duration > 0) {
        turntable.songRatio = prog.ratio;
      }
      ttTimeCur.textContent = formatTime(prog.current);
      ttTimeTot.textContent = formatTime(prog.duration);
      ttProgressFill.style.width = `${Math.round(prog.ratio * 100)}%`;

      // Sample audio analyser at max 30 Hz (disabled on low tier)
      if (qSettings.audioReactive) {
        bassSampleTimer += dt;
        if (bassSampleTimer >= 0.033) {
          bassSampleTimer = 0;
          cachedBass = audioManager.getBassLevel();
        }
      } else {
        cachedBass = 0;
      }
      turntable.update(elapsed, dt, cachedBass);
    }

    stage.update(elapsed, dt);

    if (book.cake.group.visible && !book.cake.allOutTriggered) {
      wishMeterFill.style.width = `${Math.round(book.cake.charge * 100)}%`;
      if (book.cake.isHolding && book.cake.charge >= 0.94) {
        wishStatus.textContent = 'Now — release!';
      }
    }

    if (useBloom && composer) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }

    quality.recordFrame(Math.min(100, rawDtMs || 16.6), renderer);
  };

  animate();

  // Dispose on unload
  window.addEventListener('beforeunload', () => {
    cancelAnimationFrame(rafId);
    audioManager.stopMicBlowDetector();
    audioManager.stopBgAudio();
    audioManager.disposeTurntableAudio();
    quality.dispose();
    book.dispose();
    giftBox.dispose();
    turntable.dispose();
    stage.dispose();
    textureFactory.dispose();
    renderer.dispose();
  });
}

init();
