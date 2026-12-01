import * as THREE from 'three';

const N_CANDLES = 9;

/**
 * Generates a striped candle texture matching the 3 styles from Make a Wish:
 * 0: Ivory + Gold, 1: Champagne + Ivory, 2: Navy + Gold
 */
function createCandleStripeTexture(kind) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  const bodies = ['#faf3e2', '#ead090', '#182254'];
  const stripes = ['#d6b260', '#fcf4e2', '#d6b260'];

  ctx.fillStyle = bodies[kind % 3];
  ctx.fillRect(0, 0, 64, 128);

  ctx.strokeStyle = stripes[kind % 3];
  ctx.lineWidth = 4;
  for (let y = -32; y < 160; y += 20) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(64, y + 18);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural 3D two-tier birthday cake with navy-gold ribbon, rosettes,
 * pearl swags, 9 striped candles, wind-bent flames, gather energy,
 * glowing embers, and curling smoke.
 */
export class CakeModel {
  constructor() {
    this.group = new THREE.Group();
    this.group.visible = false;
    this.disposables = [];

    this.targetVisible = false;
    this.riseProgress = 0;

    // Wish / Blow state
    this.candles = [];
    this.isHolding = false;
    this.charge = 0; // 0..1
    this.wind = 0;
    this.gust = 0;
    this.releaseTimer = 0;
    this.pendingSnuffs = [];
    this.allOutTriggered = false;

    // Callbacks
    this.onAllCandlesOut = null;
    this.onPartialBlow = null;

    // Particle pools (gather sparks & curling smoke)
    this.gatherParticles = [];
    this.smokeParticles = [];

    this._buildCake();
    this._buildParticlePools();
  }

  _track(d) {
    this.disposables.push(d);
    return d;
  }

  _buildCake() {
    const goldMat = this._track(
      new THREE.MeshStandardMaterial({ color: '#d6b260', metalness: 0.72, roughness: 0.28 })
    );
    const goldLightMat = this._track(
      new THREE.MeshStandardMaterial({ color: '#f2d996', metalness: 0.75, roughness: 0.22 })
    );
    const creamMat = this._track(
      new THREE.MeshStandardMaterial({ color: '#f3e8d2', roughness: 0.58 })
    );
    const frostMat = this._track(
      new THREE.MeshStandardMaterial({ color: '#fdf9ee', roughness: 0.45 })
    );
    const navyMat = this._track(
      new THREE.MeshStandardMaterial({ color: '#101a46', roughness: 0.5, metalness: 0.1 })
    );

    // 1. Gold Stand / Plate
    const plateBase = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.35, 0.37, 0.018, 40)),
      goldMat
    );
    plateBase.position.y = 0.009;
    this.group.add(plateBase);

    const plateRim = new THREE.Mesh(
      this._track(new THREE.TorusGeometry(0.35, 0.009, 12, 48)),
      goldLightMat
    );
    plateRim.rotation.x = Math.PI / 2;
    plateRim.position.y = 0.018;
    this.group.add(plateRim);

    // 2. Bottom Tier
    const tier1 = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.26, 0.265, 0.145, 40)),
      creamMat
    );
    tier1.position.y = 0.09;
    tier1.castShadow = true;
    this.group.add(tier1);

    // Navy ribbon band around bottom tier
    const ribbon = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.264, 0.265, 0.045, 40)),
      navyMat
    );
    ribbon.position.y = 0.055;
    this.group.add(ribbon);

    // Gold trim rings on ribbon
    const trimGeo = this._track(new THREE.TorusGeometry(0.265, 0.0035, 8, 48));
    for (const yPos of [0.032, 0.078]) {
      const trim = new THREE.Mesh(trimGeo, goldLightMat);
      trim.rotation.x = Math.PI / 2;
      trim.position.y = yPos;
      this.group.add(trim);
    }

    const dummy = new THREE.Object3D();

    // Gold studs on navy ribbon & pearl border at bottom (InstancedMesh = 2 draw calls instead of 40)
    const studGeo = this._track(new THREE.SphereGeometry(0.0055, 8, 8));
    const studsInst = new THREE.InstancedMesh(studGeo, goldLightMat, 20);
    const pearlsInst = new THREE.InstancedMesh(studGeo, goldMat, 20);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      dummy.scale.set(1, 1, 1);
      dummy.position.set(Math.cos(a) * 0.266, 0.055, Math.sin(a) * 0.266);
      dummy.updateMatrix();
      studsInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(a) * 0.266, 0.022, Math.sin(a) * 0.266);
      dummy.updateMatrix();
      pearlsInst.setMatrixAt(i, dummy.matrix);
    }
    this.group.add(studsInst, pearlsInst);

    // Frosting cap & drips on bottom tier
    const cap1 = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.262, 0.262, 0.012, 40)),
      frostMat
    );
    cap1.position.y = 0.163;
    this.group.add(cap1);

    const dripGeo = this._track(new THREE.CapsuleGeometry(0.008, 0.022, 4, 8));
    const dripsInst = new THREE.InstancedMesh(dripGeo, frostMat, 18);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + 0.1;
      const lenScale = 0.7 + ((i * 7) % 5) * 0.15;
      dummy.scale.set(1, lenScale, 1);
      dummy.position.set(Math.cos(a) * 0.261, 0.15 - 0.008 * lenScale, Math.sin(a) * 0.261);
      dummy.updateMatrix();
      dripsInst.setMatrixAt(i, dummy.matrix);
    }
    this.group.add(dripsInst);

    // Buttercream rosettes around bottom tier shoulder
    const rosetteGeo = this._track(new THREE.SphereGeometry(0.014, 10, 10));
    const rosettesInst = new THREE.InstancedMesh(rosetteGeo, frostMat, 24);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      dummy.scale.set(1, 0.72, 1);
      dummy.position.set(Math.cos(a) * 0.22, 0.172, Math.sin(a) * 0.22);
      dummy.updateMatrix();
      rosettesInst.setMatrixAt(i, dummy.matrix);
    }
    this.group.add(rosettesInst);

    // 3. Top Tier
    const tier2 = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.175, 0.18, 0.12, 40)),
      creamMat
    );
    tier2.position.y = 0.225;
    tier2.castShadow = true;
    this.group.add(tier2);

    const cap2 = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.177, 0.177, 0.01, 40)),
      frostMat
    );
    cap2.position.y = 0.285;
    this.group.add(cap2);

    // Top tier pearl swags & top pearl ring
    const smallPearlGeo = this._track(new THREE.SphereGeometry(0.0045, 8, 8));
    const topPearlsInst = new THREE.InstancedMesh(smallPearlGeo, goldLightMat, 24);
    const swagPearlsInst = new THREE.InstancedMesh(smallPearlGeo, goldMat, 24);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      dummy.scale.set(1, 1, 1);
      dummy.position.set(Math.cos(a) * 0.16, 0.292, Math.sin(a) * 0.16);
      dummy.updateMatrix();
      topPearlsInst.setMatrixAt(i, dummy.matrix);

      const swagDip = Math.abs(Math.sin(a * 4)) * 0.018;
      dummy.position.set(Math.cos(a) * 0.18, 0.24 - swagDip, Math.sin(a) * 0.18);
      dummy.updateMatrix();
      swagPearlsInst.setMatrixAt(i, dummy.matrix);
    }
    this.group.add(topPearlsInst, swagPearlsInst);

    // 4. 9 Striped Candles in a circle
    const candleMats = [0, 1, 2].map((k) => {
      const tex = this._track(createCandleStripeTexture(k));
      return this._track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42 }));
    });
    const candleGeo = this._track(new THREE.CylinderGeometry(0.0085, 0.009, 0.095, 14));
    const wickGeo = this._track(new THREE.CylinderGeometry(0.0018, 0.0018, 0.012, 6));
    const wickMat = this._track(new THREE.MeshBasicMaterial({ color: '#241c1a' }));
    const outerFlameGeo = this._track(new THREE.ConeGeometry(0.012, 0.042, 12));
    outerFlameGeo.translate(0, 0.02, 0);
    const innerFlameGeo = this._track(new THREE.ConeGeometry(0.0065, 0.024, 10));
    innerFlameGeo.translate(0, 0.014, 0);
    const emberGeo = this._track(new THREE.SphereGeometry(0.004, 8, 8));

    // Randomize snuff thresholds (0.15 .. 0.82) just like Make a Wish
    const thresholds = [];
    for (let i = 0; i < N_CANDLES; i++) {
      thresholds.push(0.15 + (i / (N_CANDLES - 1)) * 0.67);
    }
    for (let i = thresholds.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [thresholds[i], thresholds[j]] = [thresholds[j], thresholds[i]];
    }

    for (let k = 0; k < N_CANDLES; k++) {
      const a = Math.PI / 2 + (2 * Math.PI * k) / N_CANDLES;
      const cx = Math.cos(a) * 0.115;
      const cz = Math.sin(a) * 0.115;

      const cGroup = new THREE.Group();
      cGroup.position.set(cx, 0.29, cz);

      const body = new THREE.Mesh(candleGeo, candleMats[k % 3]);
      body.position.y = 0.0475;
      body.castShadow = true;
      cGroup.add(body);

      const wick = new THREE.Mesh(wickGeo, wickMat);
      wick.position.y = 0.1;
      cGroup.add(wick);

      const flamePivot = new THREE.Group();
      flamePivot.position.y = 0.104;
      cGroup.add(flamePivot);

      const outerMat = this._track(
        new THREE.MeshBasicMaterial({ color: '#ff9e32', transparent: true, opacity: 0.85 })
      );
      const outerFlame = new THREE.Mesh(outerFlameGeo, outerMat);
      flamePivot.add(outerFlame);

      const innerMat = this._track(
        new THREE.MeshBasicMaterial({ color: '#fff6d6', transparent: true, opacity: 0.98 })
      );
      const innerFlame = new THREE.Mesh(innerFlameGeo, innerMat);
      flamePivot.add(innerFlame);

      const emberMat = this._track(
        new THREE.MeshBasicMaterial({ color: '#ff6e24', transparent: true, opacity: 0 })
      );
      const ember = new THREE.Mesh(emberGeo, emberMat);
      ember.position.y = 0.106;
      ember.visible = false;
      cGroup.add(ember);

      this.group.add(cGroup);
      this.candles.push({
        index: k,
        group: cGroup,
        flamePivot,
        ember,
        emberMat,
        thr: thresholds[k],
        state: 'burning', // burning | snuffing | out
        f: 1.0,
        outAge: 0,
        smokeAcc: 0,
        phase: Math.random() * Math.PI * 2
      });
    }

    // Shared warm flame point light
    this.flameLight = new THREE.PointLight('#ffaa44', 1.6, 2.8);
    this.flameLight.position.set(0, 0.48, 0);
    this.group.add(this.flameLight);
  }

  _buildParticlePools() {
    // Gather particles (golden wish energy spiraling toward candles)
    const gCount = 48;
    const gGeo = this._track(new THREE.BufferGeometry());
    gGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(gCount * 3), 3));
    const gMat = this._track(
      new THREE.PointsMaterial({
        color: '#ffd670',
        size: 0.022,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.gatherPoints = new THREE.Points(gGeo, gMat);
    this.group.add(this.gatherPoints);
    for (let i = 0; i < gCount; i++) {
      this.gatherParticles.push({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, tx: 0, ty: 0.42, tz: 0 });
    }

    // Curling smoke puffs
    const sCount = 72;
    const sGeo = this._track(new THREE.BufferGeometry());
    sGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sCount * 3), 3));
    const sMat = this._track(
      new THREE.PointsMaterial({
        color: '#d6d6e4',
        size: 0.036,
        transparent: true,
        opacity: 0.24,
        depthWrite: false
      })
    );
    this.smokePoints = new THREE.Points(sGeo, sMat);
    this.group.add(this.smokePoints);
    for (let i = 0; i < sCount; i++) {
      this.smokeParticles.push({ active: false, x: 0, y: -10, z: 0, age: 0, life: 2.8, phase: 0 });
    }
  }

  _spawnGather(count) {
    let spawned = 0;
    for (const p of this.gatherParticles) {
      if (p.active) continue;
      const a = Math.random() * Math.PI * 2;
      const r = 0.25 + Math.random() * 0.3;
      const targetCandle = this.candles[Math.floor(Math.random() * this.candles.length)];
      p.active = true;
      p.x = Math.cos(a) * r;
      p.y = 0.25 + Math.random() * 0.35;
      p.z = Math.sin(a) * r;
      p.vx = -Math.sin(a) * 0.25;
      p.vy = 0.05;
      p.vz = Math.cos(a) * 0.25;
      p.tx = targetCandle.group.position.x;
      p.ty = 0.41;
      p.tz = targetCandle.group.position.z;
      spawned++;
      if (spawned >= count) break;
    }
  }

  _spawnSmoke(x, y, z) {
    for (const p of this.smokeParticles) {
      if (p.active) continue;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.008;
      p.y = y;
      p.z = z + (Math.random() - 0.5) * 0.008;
      p.age = 0;
      p.life = 2.2 + Math.random() * 1.6;
      p.phase = Math.random() * Math.PI * 2;
      break;
    }
  }

  show() {
    this.targetVisible = true;
    this.group.visible = true;
  }

  hide() {
    this.targetVisible = false;
    this.group.visible = false;
    this.riseProgress = 0;
  }

  /** Begin holding to build wish/breath charge */
  startHolding() {
    if (this.allOutTriggered) return;
    this.isHolding = true;
  }

  /** Release hold to blow out candles matching charge */
  releaseHold() {
    if (!this.isHolding || this.allOutTriggered) return;
    this.isHolding = false;

    const lit = this.candles.filter((c) => c.state === 'burning').sort((a, b) => a.thr - b.thr);
    if (lit.length === 0) return;

    // Even a quick tap/click blows at least 3 candles if charge is tiny, or all if >= 0.82
    const chosen =
      this.charge >= 0.82 ? lit : lit.filter((c) => c.thr <= Math.max(0.22, this.charge));

    this.pendingSnuffs = chosen.map((c, idx) => ({
      delay: 0.06 + idx * 0.11 + Math.random() * 0.04,
      candle: c
    }));
    this.gust = 0.65 + 0.45 * this.charge;
    this.releaseTimer = 0;

    if (chosen.length < lit.length && this.onPartialBlow) {
      setTimeout(() => {
        if (!this.allOutTriggered) {
          this.onPartialBlow(chosen.length);
        }
      }, 650);
    }
  }

  /** Instant blow all (used by microphone blow detector) */
  blowOut() {
    if (this.allOutTriggered) return false;
    this.isHolding = false;
    this.charge = 1.0;
    this.gust = 1.0;
    this.releaseTimer = 0;
    const lit = this.candles.filter((c) => c.state === 'burning');
    this.pendingSnuffs = lit.map((c, idx) => ({
      delay: 0.04 + idx * 0.09,
      candle: c
    }));
    return true;
  }

  update(elapsed, dt) {
    if (!this.group.visible) return;

    // Rise onto finale page
    if (this.targetVisible && this.riseProgress < 1) {
      this.riseProgress = Math.min(1, this.riseProgress + dt * 1.1);
      const ease = 1 - Math.pow(1 - this.riseProgress, 3);
      this.group.scale.setScalar(0.01 + 0.99 * ease);
    }

    // Charge & wind update
    if (this.isHolding) {
      this.charge = Math.min(1, this.charge + dt / 1.8);
      this.wind += (this.charge - this.wind) * Math.min(1, dt * 6);
      if (this.charge > 0.06) {
        this._spawnGather(Math.ceil(this.charge * 3));
      }
    } else {
      this.releaseTimer += dt;
      const targetWind = this.gust * Math.exp(-this.releaseTimer * 1.8);
      this.wind += (targetWind - this.wind) * Math.min(1, dt * 10);
      if (this.pendingSnuffs.length === 0 && this.charge > 0) {
        this.charge = Math.max(0, this.charge - dt * 1.6);
      }
    }

    // Process sequential candle snuffs
    for (let i = this.pendingSnuffs.length - 1; i >= 0; i--) {
      if (this.releaseTimer >= this.pendingSnuffs[i].delay) {
        this.pendingSnuffs[i].candle.state = 'snuffing';
        this.pendingSnuffs.splice(i, 1);
      }
    }

    // Update each candle flame, ember & smoke
    let litSum = 0;
    for (const c of this.candles) {
      if (c.state === 'burning') {
        litSum += c.f;
        const flick = 0.88 + 0.12 * Math.sin(elapsed * 14 + c.phase) + 0.06 * Math.cos(elapsed * 23 + c.phase);
        const lean = this.wind * 0.65;
        c.flamePivot.scale.set(
          flick * (1 - 0.15 * this.wind),
          (0.9 + 0.15 * Math.sin(elapsed * 11 + c.phase)) * (1 - 0.3 * this.wind),
          flick
        );
        c.flamePivot.rotation.z = -lean + Math.sin(elapsed * 9 + c.phase) * (0.06 + 0.18 * this.wind);
      } else if (c.state === 'snuffing') {
        c.f -= dt / 0.25;
        if (c.f <= 0) {
          c.f = 0;
          c.state = 'out';
          c.outAge = 0;
          c.flamePivot.visible = false;
          c.ember.visible = true;
          this._spawnSmoke(c.group.position.x, 0.4, c.group.position.z);
        } else {
          c.flamePivot.scale.setScalar(c.f);
        }
      } else if (c.state === 'out') {
        c.outAge += dt;
        const emberGlow = Math.exp(-c.outAge / 1.6);
        c.emberMat.opacity = emberGlow;
        if (emberGlow < 0.04) c.ember.visible = false;

        c.smokeAcc += (2.5 + 10 * Math.exp(-c.outAge / 2.0)) * dt;
        if (c.smokeAcc >= 1) {
          c.smokeAcc -= 1;
          this._spawnSmoke(c.group.position.x, 0.4, c.group.position.z);
        }
      }
    }

    this.flameLight.intensity = (litSum / N_CANDLES) * (1.45 + Math.sin(elapsed * 16) * 0.18);

    // Check if all 9 candles are extinguished
    if (
      !this.allOutTriggered &&
      this.pendingSnuffs.length === 0 &&
      this.candles.every((c) => c.state === 'out')
    ) {
      this.allOutTriggered = true;
      if (this.onAllCandlesOut) {
        this.onAllCandlesOut();
      }
    }

    // Update gather particles
    const gAttr = this.gatherPoints.geometry.attributes.position;
    for (let i = 0; i < this.gatherParticles.length; i++) {
      const p = this.gatherParticles[i];
      if (!p.active) {
        gAttr.setXYZ(i, 0, -10, 0);
        continue;
      }
      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const dz = p.tz - p.z;
      p.vx += dx * 6.5 * dt;
      p.vy += dy * 6.5 * dt;
      p.vz += dz * 6.5 * dt;
      p.vx *= Math.exp(-2.2 * dt);
      p.vy *= Math.exp(-2.2 * dt);
      p.vz *= Math.exp(-2.2 * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (dx * dx + dy * dy + dz * dz < 0.0012 || !this.isHolding) {
        p.active = false;
      }
      gAttr.setXYZ(i, p.x, p.y, p.z);
    }
    gAttr.needsUpdate = true;

    // Update curling smoke particles
    const sAttr = this.smokePoints.geometry.attributes.position;
    for (let i = 0; i < this.smokeParticles.length; i++) {
      const p = this.smokeParticles[i];
      if (!p.active) {
        sAttr.setXYZ(i, 0, -10, 0);
        continue;
      }
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        sAttr.setXYZ(i, 0, -10, 0);
        continue;
      }
      const an = p.age / p.life;
      p.x += (Math.sin(p.age * 3.5 + p.phase) * 0.03 + this.wind * 0.16) * dt;
      p.y += (0.09 - 0.03 * an) * dt;
      p.z += Math.cos(p.age * 2.8 + p.phase) * 0.02 * dt;
      sAttr.setXYZ(i, p.x, p.y, p.z);
    }
    sAttr.needsUpdate = true;
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
  }
}
