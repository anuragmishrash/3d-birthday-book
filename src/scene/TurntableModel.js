import * as THREE from 'three';

const OUTER_YAW = 0.06;
const INNER_YAW = -0.28;
const REST_YAW = 0.44;

function createRoundedRectShape(x, y, w, h, r) {
  const s = new THREE.Shape();
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

export class TurntableModel {
  constructor(config, isLite = false) {
    this.config = config;
    this.isLite = isLite || Boolean(config.turntable?.lite);
    this.group = new THREE.Group();
    this.group.visible = false;
    this.disposables = [];

    // Mechanical state
    this.seqState = 'idle'; // idle | record_drop | spin_up | arm_swing | needle_drop | playing | paused | ended
    this.seqTimer = 0;
    this.targetRpmRad = ((config.turntable?.rpm || 33.33) * Math.PI * 2) / 60; // ~3.49 rad/s
    this.currentSpeed = 0;
    this.platterAngle = 0;

    this.armYaw = REST_YAW;
    this.armLift = 0.14; // 0 = on record, 0.14 = lifted
    this.songRatio = 0; // 0..1
    this.isScrubbing = false;

    // Callbacks
    this.onRecordLand = null;
    this.onNeedleDrop = null;
    this.onReadyToPlay = null;

    this._buildTextures();
    this._buildPlinthAndHardware();
    this._buildPlatterAndVinyl();
    this._buildTonearm();
    if (!this.isLite && config.turntable?.showDust !== false) {
      this._buildDustMotes();
    }
  }

  _track(d) {
    this.disposables.push(d);
    return d;
  }

  _buildTextures() {
    // 1. Wood Plinth Texture (walnut or teak)
    const wCanvas = document.createElement('canvas');
    wCanvas.width = 512;
    wCanvas.height = 512;
    const wctx = wCanvas.getContext('2d');
    const isTeak = this.config.turntable?.woodTexture === 'teak';
    wctx.fillStyle = isTeak ? '#6d4426' : '#3d2218';
    wctx.fillRect(0, 0, 512, 512);

    for (let y = 0; y < 512; y += 2) {
      const wave = Math.sin(y * 0.06) * 0.5 + 0.5;
      wctx.fillStyle = isTeak
        ? `rgba(45, 22, 10, ${0.08 + wave * 0.12})`
        : `rgba(18, 8, 5, ${0.12 + wave * 0.16})`;
      wctx.fillRect(0, y, 512, 1 + Math.random());
    }
    this.woodTex = this._track(new THREE.CanvasTexture(wCanvas));
    this.woodTex.colorSpace = THREE.SRGBColorSpace;

    // 2. Vinyl Concentric Grooves Bump + Specular Sheen Texture
    const vSize = 1024;
    const vCanvas = document.createElement('canvas');
    vCanvas.width = vSize;
    vCanvas.height = vSize;
    const vctx = vCanvas.getContext('2d');
    const c = vSize / 2;

    vctx.fillStyle = '#0e0d10';
    vctx.fillRect(0, 0, vSize, vSize);

    // Track bands with varying gap widths
    const trackBreaks = [0.43, 0.57, 0.72, 0.85];
    for (let r = 178; r < 495; r += 2) {
      const norm = r / 500;
      const nearBreak = trackBreaks.some((b) => Math.abs(norm - b) < 0.012);
      vctx.beginPath();
      vctx.arc(c, c, r, 0, Math.PI * 2);
      vctx.strokeStyle = nearBreak
        ? 'rgba(255, 255, 255, 0.03)'
        : `rgba(255, 255, 255, ${0.06 + (r % 4 === 0 ? 0.05 : 0.01)})`;
      vctx.lineWidth = nearBreak ? 1.5 : 1;
      vctx.stroke();
    }

    // Subtle anisotropic sheen wedge
    const wedge = vctx.createConicGradient(0, c, c);
    wedge.addColorStop(0, 'rgba(255,255,255,0.14)');
    wedge.addColorStop(0.12, 'rgba(255,255,255,0.0)');
    wedge.addColorStop(0.5, 'rgba(255,255,255,0.12)');
    wedge.addColorStop(0.62, 'rgba(255,255,255,0.0)');
    wedge.addColorStop(1, 'rgba(255,255,255,0.14)');
    vctx.fillStyle = wedge;
    vctx.beginPath();
    vctx.arc(c, c, 495, 0, Math.PI * 2);
    vctx.fill();

    this.vinylTex = this._track(new THREE.CanvasTexture(vCanvas));
    this.vinylTex.colorSpace = THREE.SRGBColorSpace;

    // 3. Center Label Texture (Rose / Gold with Song Title, Artist, Names, Side A, Heart)
    const lCanvas = document.createElement('canvas');
    lCanvas.width = 512;
    lCanvas.height = 512;
    const lctx = lCanvas.getContext('2d');
    const accent = this.config.turntable?.labelColor || '#d94f6b';

    const lGrad = lctx.createRadialGradient(256, 256, 20, 256, 256, 256);
    lGrad.addColorStop(0, '#6e1d3a');
    lGrad.addColorStop(0.7, accent);
    lGrad.addColorStop(1, '#4a1026');
    lctx.fillStyle = lGrad;
    lctx.fillRect(0, 0, 512, 512);

    // Gold rings
    lctx.strokeStyle = '#e8c26a';
    lctx.lineWidth = 6;
    lctx.beginPath();
    lctx.arc(256, 256, 232, 0, Math.PI * 2);
    lctx.stroke();

    lctx.lineWidth = 2;
    lctx.beginPath();
    lctx.arc(256, 256, 214, 0, Math.PI * 2);
    lctx.stroke();

    // Text on label
    lctx.fillStyle = '#fff8ec';
    lctx.textAlign = 'center';
    lctx.textBaseline = 'middle';

    lctx.font = 'italic 600 34px "Playfair Display", Georgia, serif';
    lctx.fillText(this.config.audio?.title || 'Our Song', 256, 146, 340);

    lctx.fillStyle = '#e8c26a';
    lctx.font = '600 26px "Caveat", cursive';
    lctx.fillText(this.config.audio?.artist || 'For You', 256, 190, 320);

    const forName = this.config.gift?.forName || this.config.NAME;
    const fromName = this.config.gift?.fromName || this.config.FROM;
    lctx.fillStyle = '#fff8ec';
    lctx.font = '600 24px "Caveat", cursive';
    lctx.fillText(`${forName} - ${fromName}`, 256, 332, 340);

    lctx.fillStyle = '#e8c26a';
    lctx.font = 'italic 500 20px "Playfair Display", Georgia, serif';
    lctx.fillText('Side A  ·  ♡', 256, 376);

    this.labelTex = this._track(new THREE.CanvasTexture(lCanvas));
    this.labelTex.colorSpace = THREE.SRGBColorSpace;
  }

  _buildPlinthAndHardware() {
    const woodMat = this._track(
      new THREE.MeshStandardMaterial({
        map: this.woodTex,
        roughness: 0.42,
        metalness: 0.08
      })
    );
    const metalMat = this._track(
      new THREE.MeshStandardMaterial({
        color: '#b8b2aa',
        metalness: 0.78,
        roughness: 0.28
      })
    );
    const darkMetalMat = this._track(
      new THREE.MeshStandardMaterial({
        color: '#252128',
        metalness: 0.55,
        roughness: 0.35
      })
    );
    const chromeMat = this._track(
      new THREE.MeshStandardMaterial({
        color: '#ece8e0',
        metalness: 0.92,
        roughness: 0.14
      })
    );

    // Rounded Wooden Plinth
    const w = 1.84;
    const d = 1.46;
    const plinthShape = createRoundedRectShape(-w / 2, -d / 2, w, d, 0.08);
    const plinthGeo = this._track(
      new THREE.ExtrudeGeometry(plinthShape, {
        depth: 0.16,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.015,
        bevelSegments: 3
      })
    );
    plinthGeo.rotateX(-Math.PI / 2);
    const plinth = new THREE.Mesh(plinthGeo, woodMat);
    plinth.position.y = 0.04;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.group.add(plinth);

    // Brushed Metal Top Plate
    const topGeo = this._track(new THREE.BoxGeometry(1.66, 0.014, 1.3));
    const topPlate = new THREE.Mesh(topGeo, darkMetalMat);
    topPlate.position.y = 0.215;
    topPlate.receiveShadow = true;
    this.group.add(topPlate);

    // 4 Chrome Feet
    const footGeo = this._track(new THREE.CylinderGeometry(0.055, 0.045, 0.045, 20));
    const footOffsets = [
      [-0.74, -0.56],
      [0.74, -0.56],
      [-0.74, 0.56],
      [0.74, 0.56]
    ];
    for (const [fx, fz] of footOffsets) {
      const foot = new THREE.Mesh(footGeo, chromeMat);
      foot.position.set(fx, 0.022, fz);
      this.group.add(foot);
    }

    // Speed Switch (33 RPM) & Power Knob (front-left)
    const knobGeo = this._track(new THREE.CylinderGeometry(0.04, 0.042, 0.036, 24));
    this.powerKnob = new THREE.Mesh(knobGeo, chromeMat);
    this.powerKnob.position.set(-0.68, 0.238, 0.46);
    this.group.add(this.powerKnob);

    const speedSwitch = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.05, 0.02, 0.025)),
      metalMat
    );
    speedSwitch.position.set(-0.68, 0.23, 0.32);
    this.group.add(speedSwitch);

    // Working Volume Knob (front-right)
    this.volumeKnob = new THREE.Mesh(knobGeo, chromeMat);
    this.volumeKnob.position.set(0.68, 0.238, 0.46);
    const indicator = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.008, 0.01, 0.03)),
      new THREE.MeshBasicMaterial({ color: '#e8c26a' })
    );
    indicator.position.set(0, 0.018, -0.018);
    this.volumeKnob.add(indicator);
    this.setVolumeKnob(this.config.audio?.volume ?? 0.85);
    this.group.add(this.volumeKnob);

    // Open Dust Cover (translucent tinted acrylic lid tilted open at back)
    const coverMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: '#2a1632',
        transparent: true,
        opacity: 0.22,
        roughness: 0.12,
        metalness: 0.1,
        side: THREE.DoubleSide
      })
    );
    const dustCover = new THREE.Mesh(this._track(new THREE.BoxGeometry(1.78, 0.012, 1.38)), coverMat);
    dustCover.position.set(0, 0.72, -0.92);
    dustCover.rotation.x = -1.12;
    this.group.add(dustCover);

    // Warm Vintage Lamp (back-left)
    const lampStem = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.012, 0.016, 0.42, 12)),
      chromeMat
    );
    lampStem.position.set(-0.72, 0.42, -0.48);
    this.group.add(lampStem);

    const lampShade = new THREE.Mesh(
      this._track(new THREE.ConeGeometry(0.08, 0.1, 20, 1, true)),
      this._track(new THREE.MeshStandardMaterial({ color: '#6e1d3a', roughness: 0.4, side: THREE.DoubleSide }))
    );
    lampShade.position.set(-0.66, 0.6, -0.44);
    lampShade.rotation.z = -0.5;
    lampShade.rotation.x = 0.35;
    this.group.add(lampShade);

    this.lampLight = new THREE.PointLight('#ffd28a', 1.8, 4.2);
    this.lampLight.position.set(-0.62, 0.55, -0.4);
    this.group.add(this.lampLight);
  }

  _buildPlatterAndVinyl() {
    const platterMat = this._track(
      new THREE.MeshStandardMaterial({ color: '#c4bfb6', metalness: 0.82, roughness: 0.25 })
    );
    const feltMat = this._track(
      new THREE.MeshStandardMaterial({ color: '#17131a', roughness: 0.92 })
    );
    const chromeMat = this._track(
      new THREE.MeshStandardMaterial({ color: '#f0ece4', metalness: 0.95, roughness: 0.12 })
    );

    // Platter group (rotates at 33 1/3 RPM)
    this.platterGroup = new THREE.Group();
    this.platterGroup.position.set(-0.14, 0.23, -0.02);
    this.group.add(this.platterGroup);

    const platter = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.58, 0.59, 0.032, 64)),
      platterMat
    );
    this.platterGroup.add(platter);

    const feltMatMesh = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.56, 0.56, 0.006, 64)),
      feltMat
    );
    feltMatMesh.position.y = 0.018;
    this.platterGroup.add(feltMatMesh);

    // Central Spindle
    const spindle = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.012, 0.012, 0.08, 16)),
      chromeMat
    );
    spindle.position.y = 0.045;
    this.group.add(spindle);
    spindle.position.x = -0.14;
    spindle.position.z = -0.02;
    spindle.position.y = 0.255;

    // 12-inch Vinyl Record (separate group so it can glide onto platter)
    this.vinylGroup = new THREE.Group();
    this.vinylGroup.position.set(-0.14, 0.65, -0.02);
    this.vinylGroup.visible = false;
    this.group.add(this.vinylGroup);

    const vinylMat = this._track(
      new THREE.MeshStandardMaterial({
        map: this.vinylTex,
        roughness: 0.26,
        metalness: 0.35
      })
    );
    const vinylDisc = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.56, 0.56, 0.008, 64)),
      vinylMat
    );
    this.vinylGroup.add(vinylDisc);

    // Center Label (rotates with vinyl!)
    const labelGeo = this._track(new THREE.CircleGeometry(0.195, 48));
    labelGeo.rotateX(-Math.PI / 2);
    const labelMat = this._track(
      new THREE.MeshStandardMaterial({
        map: this.labelTex,
        roughness: 0.65
      })
    );
    const labelMesh = new THREE.Mesh(labelGeo, labelMat);
    labelMesh.position.y = 0.0046;
    this.vinylGroup.add(labelMesh);
  }

  _buildTonearm() {
    const chromeMat = this._track(
      new THREE.MeshStandardMaterial({ color: '#e8e4dc', metalness: 0.9, roughness: 0.16 })
    );
    const darkMat = this._track(
      new THREE.MeshStandardMaterial({ color: '#221c26', roughness: 0.45, metalness: 0.3 })
    );
    const goldMat = this._track(
      new THREE.MeshStandardMaterial({ color: '#e8c26a', metalness: 0.8, roughness: 0.25 })
    );

    // Arm Rest Post
    const restPost = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.015, 0.018, 0.09, 12)),
      darkMat
    );
    restPost.position.set(0.58, 0.265, 0.16);
    this.group.add(restPost);

    // Tonearm Gimbal Base
    this.armPivot = new THREE.Group();
    this.armPivot.position.set(0.64, 0.28, -0.44);
    this.group.add(this.armPivot);

    const baseRing = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.09, 0.1, 0.04, 24)),
      darkMat
    );
    baseRing.position.y = -0.045;
    this.armPivot.add(baseRing);

    // Rotating Yaw Pivot
    this.armYawGroup = new THREE.Group();
    this.armYawGroup.rotation.y = REST_YAW;
    this.armPivot.add(this.armYawGroup);

    // Lift Pitch Pivot
    this.armLiftGroup = new THREE.Group();
    this.armLiftGroup.rotation.x = this.armLift;
    this.armYawGroup.add(this.armLiftGroup);

    // Counterweight
    const cw = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.036, 0.036, 0.065, 20)),
      chromeMat
    );
    cw.rotation.x = Math.PI / 2;
    cw.position.set(0, 0, -0.14);
    this.armLiftGroup.add(cw);

    // S-shaped Chrome Arm Tube
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, -0.11),
      new THREE.Vector3(0, 0.012, 0.15),
      new THREE.Vector3(-0.04, 0.01, 0.42),
      new THREE.Vector3(-0.14, 0.005, 0.64),
      new THREE.Vector3(-0.21, -0.008, 0.76)
    ]);
    const tubeGeo = this._track(new THREE.TubeGeometry(curve, 28, 0.011, 10, false));
    const tube = new THREE.Mesh(tubeGeo, chromeMat);
    this.armLiftGroup.add(tube);

    // Tiny Lift Lever
    const lever = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.004, 0.004, 0.06, 8)),
      goldMat
    );
    lever.rotation.z = Math.PI / 3;
    lever.position.set(0.04, 0.015, 0.08);
    this.armLiftGroup.add(lever);

    // Headshell & Cartridge + Needle
    const headshell = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.045, 0.018, 0.095)),
      darkMat
    );
    headshell.position.set(-0.22, -0.012, 0.79);
    headshell.rotation.y = -0.32;
    this.armLiftGroup.add(headshell);

    const needle = new THREE.Mesh(
      this._track(new THREE.ConeGeometry(0.005, 0.018, 8)),
      goldMat
    );
    needle.rotation.x = Math.PI;
    needle.position.set(-0.225, -0.026, 0.81);
    this.armLiftGroup.add(needle);

    // Invisible larger hit target around headshell for easy pointer scrubbing
    this.armHitMesh = new THREE.Mesh(
      this._track(new THREE.SphereGeometry(0.14, 12, 12)),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.armHitMesh.position.set(-0.2, 0, 0.76);
    this.armLiftGroup.add(this.armHitMesh);
  }

  _buildDustMotes() {
    const count = 48;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 1.4;
      pos[i * 3 + 1] = 0.25 + Math.random() * 0.75;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 1.2;
    }
    const geo = this._track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dustMat = this._track(
      new THREE.PointsMaterial({
        color: '#ffe2a8',
        size: 0.018,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.dustPoints = new THREE.Points(geo, this.dustMat);
    this.group.add(this.dustPoints);
  }

  setVolumeKnob(vol) {
    if (this.volumeKnob) {
      this.volumeKnob.rotation.y = (0.5 - vol) * 4.2;
    }
  }

  showAndStart() {
    this.group.visible = true;
    this.vinylGroup.visible = true;
    this.vinylGroup.position.set(-0.14, 0.65, -0.02);
    this.seqState = 'record_drop';
    this.seqTimer = 0;
    this.currentSpeed = 0;
    this.armYaw = REST_YAW;
    this.armLift = 0.14;
  }

  pause() {
    if (this.seqState === 'playing' || this.seqState === 'needle_drop') {
      this.seqState = 'paused';
      this.seqTimer = 0;
    }
  }

  resume(songRatio = 0) {
    this.songRatio = songRatio;
    if (this.seqState === 'paused' || this.seqState === 'ended') {
      this.seqState = 'arm_swing';
      this.seqTimer = 0;
    }
  }

  finish() {
    this.seqState = 'ended';
    this.seqTimer = 0;
  }

  /** Map pointer hit on turntable plane to scrub ratio 0..1 */
  setArmFromScrub(ratio) {
    this.isScrubbing = true;
    this.songRatio = Math.max(0, Math.min(1, ratio));
    this.armYaw = OUTER_YAW + (INNER_YAW - OUTER_YAW) * this.songRatio;
    this.armYawGroup.rotation.y = this.armYaw;
  }

  endScrub() {
    this.isScrubbing = false;
  }

  update(elapsed, dt, bassLevel = 0) {
    if (!this.group.visible) return;
    this.seqTimer += dt;

    // 1. Sequence State Machine
    if (this.seqState === 'record_drop') {
      const t = Math.min(1, this.seqTimer / 0.85);
      // Bounce drop onto platter
      const dropY = 0.65 - 0.398 * (1 - Math.pow(1 - t, 3));
      const bounce = t > 0.8 ? Math.sin(((t - 0.8) / 0.2) * Math.PI) * 0.016 : 0;
      this.vinylGroup.position.y = dropY + bounce;
      if (t >= 1) {
        this.vinylGroup.position.y = 0.252;
        if (this.onRecordLand) this.onRecordLand();
        this.seqState = 'spin_up';
        this.seqTimer = 0;
      }
    } else if (this.seqState === 'spin_up') {
      const t = Math.min(1, this.seqTimer / 1.8);
      const ease = t * t * (3 - 2 * t);
      this.currentSpeed = this.targetRpmRad * ease;
      if (t >= 1) {
        this.seqState = 'arm_swing';
        this.seqTimer = 0;
      }
    } else if (this.seqState === 'arm_swing') {
      // Accelerate platter if resuming from pause
      this.currentSpeed += (this.targetRpmRad - this.currentSpeed) * Math.min(1, dt * 2.5);
      const t = Math.min(1, this.seqTimer / 1.4);
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const targetYaw = OUTER_YAW + (INNER_YAW - OUTER_YAW) * this.songRatio;
      this.armYaw = this.armYaw + (targetYaw - this.armYaw) * Math.min(1, dt * 4.5 + ease * 0.2);
      this.armLift = 0.14;
      if (t >= 1) {
        this.armYaw = targetYaw;
        this.seqState = 'needle_drop';
        this.seqTimer = 0;
      }
    } else if (this.seqState === 'needle_drop') {
      this.currentSpeed = this.targetRpmRad;
      const t = Math.min(1, this.seqTimer / 0.45);
      // Lower onto groove with slight settle wobble
      this.armLift = 0.14 * (1 - t) + (t > 0.7 ? Math.sin(t * 24) * 0.005 : 0);
      if (t >= 1) {
        this.armLift = 0;
        if (this.onNeedleDrop) this.onNeedleDrop();
        this.seqState = 'playing';
        this.seqTimer = 0;
        setTimeout(() => {
          if (this.seqState === 'playing' && this.onReadyToPlay) {
            this.onReadyToPlay();
          }
        }, 350);
      }
    } else if (this.seqState === 'playing') {
      this.currentSpeed = this.targetRpmRad;
      if (!this.isScrubbing) {
        const targetYaw = OUTER_YAW + (INNER_YAW - OUTER_YAW) * this.songRatio;
        this.armYaw += (targetYaw - this.armYaw) * Math.min(1, dt * 4);
      }
      // Subtle needle bobbing
      this.armLift = Math.sin(elapsed * 3.5) * 0.0025;
    } else if (this.seqState === 'paused' || this.seqState === 'ended') {
      // Smoothly decelerate platter (~2.5s ease-out) & return arm to rest
      this.currentSpeed = Math.max(0, this.currentSpeed - (this.targetRpmRad / 2.4) * dt);
      this.armLift += (0.14 - this.armLift) * Math.min(1, dt * 6);
      this.armYaw += (REST_YAW - this.armYaw) * Math.min(1, dt * 3);
    }

    // Rotate platter + vinyl + center label together (time-based)
    this.platterAngle = (this.platterAngle - this.currentSpeed * dt) % (Math.PI * 2);
    this.platterGroup.rotation.y = this.platterAngle;
    this.vinylGroup.rotation.y = this.platterAngle;
    // Barely perceptible platter wobble
    if (this.currentSpeed > 0.1) {
      this.vinylGroup.rotation.x = Math.sin(elapsed * 3.5) * 0.003;
    }

    this.armYawGroup.rotation.y = this.armYaw;
    this.armLiftGroup.rotation.x = this.armLift;

    // Subtle music-reactive warm lamp glow & dust motes
    if (this.lampLight) {
      this.lampLight.intensity = 1.65 + bassLevel * 0.85;
    }
    if (this.dustPoints && this.dustMat) {
      this.dustPoints.rotation.y = elapsed * 0.04;
      this.dustMat.opacity = 0.32 + bassLevel * 0.35;
    }
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
  }
}
