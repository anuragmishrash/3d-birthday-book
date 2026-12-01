import * as THREE from 'three';

/**
 * 3D Gold-wrapped Gift Box with satin ribbon, gift tag, opening lid,
 * spilling warm light, and rising record sleeve.
 */
export class GiftBoxModel {
  constructor(config) {
    this.config = config;
    this.group = new THREE.Group();
    this.group.visible = false;
    this.disposables = [];

    this.state = 'hidden'; // hidden | rising | idle | opening | opened
    this.riseProgress = 0;
    this.openProgress = 0;
    this.onOpened = null;

    this._buildBox();
    this._buildSleeve();
  }

  _track(d) {
    this.disposables.push(d);
    return d;
  }

  _createTagTexture(text) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#fff8ec';
    ctx.fillRect(0, 0, 1024, 512);

    ctx.strokeStyle = '#e8c26a';
    ctx.lineWidth = 10;
    ctx.strokeRect(24, 24, 976, 464);

    ctx.fillStyle = '#1b0b24';
    ctx.font = '700 88px "Caveat", cursive';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Wrap onto 2 lines if needed so text stays large & readable
    const words = text.split(' ');
    const lines = [];
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > 860 && line) {
        lines.push(line);
        line = w;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);

    const startY = 256 - ((lines.length - 1) * 96) / 2;
    lines.forEach((l, idx) => ctx.fillText(l, 512, startY + idx * 96));

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return this._track(tex);
  }

  _createSleeveTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');

    // Wine & plum gradient sleeve
    const grad = ctx.createLinearGradient(0, 0, 1024, 1024);
    grad.addColorStop(0, '#5a1630');
    grad.addColorStop(1, '#260b2c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 1024);

    // Gold border
    ctx.strokeStyle = '#e8c26a';
    ctx.lineWidth = 7;
    ctx.strokeRect(44, 44, 936, 936);
    ctx.lineWidth = 3;
    ctx.strokeRect(64, 64, 896, 896);

    // Handwritten sleeve message
    ctx.fillStyle = '#fff8ec';
    ctx.font = '700 84px "Caveat", cursive';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const msg = this.config.gift?.sleeveMessage || "For you, because words weren't enough";
    const words = msg.split(' ');
    const lines = [];
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > 780) {
        lines.push(line);
        line = w;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);

    const startY = 440 - ((lines.length - 1) * 98) / 2;
    lines.forEach((l, idx) => {
      ctx.fillText(l, 512, startY + idx * 98);
    });

    // Clear gold type: For & From
    const forName = this.config.gift?.forName || this.config.NAME;
    const fromName = this.config.gift?.fromName || this.config.FROM;
    ctx.fillStyle = '#e8c26a';
    ctx.font = 'italic 600 42px "Playfair Display", Georgia, serif';
    ctx.fillText(`${forName}  ·  ${fromName}`, 512, 810);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return this._track(tex);
  }

  _buildBox() {
    const goldWrapMat = this._track(
      new THREE.MeshStandardMaterial({
        color: '#e8c26a',
        metalness: 0.65,
        roughness: 0.3
      })
    );
    const ribbonMat = this._track(
      new THREE.MeshStandardMaterial({
        color: '#6e1d3a',
        roughness: 0.42,
        metalness: 0.12
      })
    );
    const innerMat = this._track(
      new THREE.MeshStandardMaterial({
        color: '#1b0b24',
        roughness: 0.85,
        side: THREE.BackSide
      })
    );

    // Box Base (hollow-looking with dark interior)
    const baseGeo = this._track(new THREE.BoxGeometry(1.15, 0.36, 1.15));
    const base = new THREE.Mesh(baseGeo, [
      goldWrapMat,
      goldWrapMat,
      innerMat,
      goldWrapMat,
      goldWrapMat,
      goldWrapMat
    ]);
    base.position.y = 0.18;
    base.castShadow = true;
    base.receiveShadow = true;
    this.group.add(base);

    // Lid Group
    this.lidGroup = new THREE.Group();
    this.lidGroup.position.set(0, 0.36, -0.58);
    this.group.add(this.lidGroup);

    const lidGeo = this._track(new THREE.BoxGeometry(1.22, 0.11, 1.22));
    const lid = new THREE.Mesh(lidGeo, goldWrapMat);
    lid.position.set(0, 0.03, 0.58);
    lid.castShadow = true;
    this.lidGroup.add(lid);

    // Ribbon cross bands on lid
    this.ribbonGroup = new THREE.Group();
    this.ribbonGroup.position.set(0, 0.03, 0.58);
    this.lidGroup.add(this.ribbonGroup);

    const band1 = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(1.23, 0.12, 0.14)),
      ribbonMat
    );
    const band2 = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.14, 0.12, 1.23)),
      ribbonMat
    );
    this.ribbonGroup.add(band1, band2);

    // Bow loops
    const loopGeo = this._track(new THREE.TorusGeometry(0.11, 0.028, 10, 24));
    for (let i = 0; i < 4; i++) {
      const loop = new THREE.Mesh(loopGeo, ribbonMat);
      loop.position.y = 0.11;
      loop.rotation.y = (i * Math.PI) / 2 + Math.PI / 4;
      loop.rotation.x = 0.65;
      this.ribbonGroup.add(loop);
    }

    // Gift Tag
    const tagTex = this._createTagTexture(
      this.config.gift?.giftTag || `A gift from ${this.config.FROM}`
    );
    const tagMat = this._track(
      new THREE.MeshStandardMaterial({ map: tagTex, roughness: 0.7, side: THREE.DoubleSide })
    );
    const tag = new THREE.Mesh(this._track(new THREE.PlaneGeometry(0.58, 0.29)), tagMat);
    tag.position.set(0.32, 0.094, 0.32);
    tag.rotation.x = -Math.PI / 2;
    tag.rotation.z = -0.22;
    this.ribbonGroup.add(tag);

    // Warm light spilling from inside when opened
    this.spillLight = new THREE.PointLight('#ffd68a', 0, 4.5);
    this.spillLight.position.set(0, 0.35, 0);
    this.group.add(this.spillLight);
  }

  _buildSleeve() {
    const sleeveTex = this._createSleeveTexture();
    const sleeveGeo = this._track(new THREE.BoxGeometry(0.92, 0.025, 0.92));
    const sleeveMat = this._track(
      new THREE.MeshStandardMaterial({
        map: sleeveTex,
        roughness: 0.55,
        metalness: 0.08
      })
    );
    this.sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
    this.sleeve.position.set(0, 0.2, 0);
    this.sleeve.visible = false;
    this.group.add(this.sleeve);
  }

  show() {
    this.group.visible = true;
    this.state = 'rising';
    this.riseProgress = 0;
    this.group.position.y = -0.9;
    this.group.scale.setScalar(0.6);
  }

  open() {
    if (this.state === 'opening' || this.state === 'opened') return;
    this.state = 'opening';
    this.openProgress = 0;
    this.sleeve.visible = true;
  }

  hide() {
    this.group.visible = false;
    this.state = 'hidden';
  }

  update(elapsed, dt) {
    if (!this.group.visible) return;

    if (this.state === 'rising') {
      this.riseProgress = Math.min(1, this.riseProgress + dt * 1.15);
      const ease = 1 - Math.pow(1 - this.riseProgress, 3);
      this.group.position.y = -0.9 + 0.65 * ease;
      this.group.scale.setScalar(0.6 + 0.4 * ease);
      if (this.riseProgress >= 1) {
        this.state = 'idle';
      }
    } else if (this.state === 'idle') {
      this.group.position.y = -0.25 + Math.sin(elapsed * 1.6) * 0.025;
      this.group.rotation.y = Math.sin(elapsed * 0.6) * 0.08;
    } else if (this.state === 'opening') {
      this.openProgress = Math.min(1, this.openProgress + dt * 0.85);
      const t = this.openProgress;

      // Untie ribbon quickly in first 30%
      const ribbonFade = Math.max(0, 1 - t / 0.35);
      this.ribbonGroup.scale.setScalar(0.01 + 0.99 * ribbonFade);
      this.ribbonGroup.visible = ribbonFade > 0.03;

      // Lift lid back
      const lidT = Math.min(1, Math.max(0, (t - 0.15) / 0.5));
      const lidEase = 1 - Math.pow(1 - lidT, 3);
      this.lidGroup.rotation.x = -lidEase * Math.PI * 0.62;
      this.spillLight.intensity = lidEase * 2.4;

      // Rise & tilt record sleeve out of box toward viewer
      const sleeveT = Math.min(1, Math.max(0, (t - 0.4) / 0.6));
      const sleeveEase = 1 - Math.pow(1 - sleeveT, 3);
      this.sleeve.position.y = 0.2 + sleeveEase * 0.68;
      this.sleeve.rotation.x = sleeveEase * 0.56;

      if (this.openProgress >= 1) {
        this.state = 'opened';
        if (this.onOpened) this.onOpened();
      }
    }
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
  }
}
