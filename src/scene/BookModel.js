import * as THREE from 'three';
import { CakeModel } from './CakeModel.js';

export const BOOK_DIMS = {
  pageW: 1.24,
  pageH: 1.66,
  coverW: 1.32,
  coverH: 1.76,
  coverThick: 0.042,
  blockThick: 0.14
};

/**
 * Creates a rounded rectangle THREE.Shape centered at (x + w/2, y + h/2) or starting at (0, -h/2).
 */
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

export class BookModel {
  constructor(textureFactory, config, qualitySettings = {}) {
    this.tf = textureFactory;
    this.config = config;
    this.qualitySettings = qualitySettings;
    this.group = new THREE.Group();
    this.disposables = [];

    // State
    this.isOpen = false;
    this.openProgress = 0; // 0 = closed, 1 = open
    this.targetOpen = 0;

    this.pages = [];
    this.currentPageIndex = 0;

    // Page flip state
    this.isFlipping = false;
    this.isDraggingFlip = false;
    this.flipProgress = 0; // 0 = right, 1 = left
    this.flipDirection = 1; // 1 = forward (right->left), -1 = backward (left->right)
    this.flipTarget = 0;
    this.flipVelocity = 0;
    this.pendingIndex = 0;

    // Floating item pop animation
    this.itemPopProgress = 0;
    this.itemPopActive = false;

    // Typed intro state
    this.introTypedChars = 0;
    this.introTimer = 0;
    this.introComplete = false;

    // Callbacks
    this.onPageSettled = null;

    this.cake = new CakeModel();

    this._buildBookBase();
    this._buildFlippingSheet();
    this._buildFloatingItem();
  }

  _track(d) {
    this.disposables.push(d);
    return d;
  }

  _buildBookBase() {
    const { pageW, pageH, coverW, coverH, coverThick, blockThick } = BOOK_DIMS;
    const { bumpMap } = this.tf.createLeatherMaps();
    const coverTex = this.tf.createCoverTextures(this.config.NAME, this.config.BIRTHDAY_DISPLAY);

    const leatherMat = this._track(
      new THREE.MeshStandardMaterial({
        color: '#6e1d3a',
        roughness: 0.62,
        metalness: 0.08,
        bumpMap,
        bumpScale: 0.015
      })
    );

    const frontFaceMat = this._track(
      new THREE.MeshStandardMaterial({
        map: coverTex.map,
        metalnessMap: coverTex.metalnessMap,
        metalness: 0.85,
        roughness: 0.34,
        bumpMap,
        bumpScale: 0.01
      })
    );

    // Extruded cover geometry (hinged at x = 0, extending to +coverW)
    const coverShape = createRoundedRectShape(0, -coverH / 2, coverW, coverH, 0.06);
    const extrudeSettings = {
      depth: coverThick,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 3
    };

    // Back cover (fixed on right side when closed/open, rotated flat on table)
    const backGeo = this._track(new THREE.ExtrudeGeometry(coverShape, extrudeSettings));
    backGeo.rotateX(-Math.PI / 2);
    this.backCover = new THREE.Mesh(backGeo, leatherMat);
    this.backCover.position.set(0, -blockThick / 2 - coverThick, 0);
    this.backCover.castShadow = true;
    this.backCover.receiveShadow = true;
    this.group.add(this.backCover);

    // Left-side back board (appears when book opens: -coverW to 0)
    const leftBoardGeo = this._track(new THREE.ExtrudeGeometry(coverShape, extrudeSettings));
    leftBoardGeo.rotateX(-Math.PI / 2);
    this.leftBoard = new THREE.Mesh(leftBoardGeo, leatherMat);
    this.leftBoard.position.set(-coverW, -blockThick / 2 - coverThick, 0);
    this.leftBoard.castShadow = true;
    this.leftBoard.receiveShadow = true;
    this.leftBoard.visible = false;
    this.group.add(this.leftBoard);

    // Spine
    const spineGeo = this._track(
      new THREE.CylinderGeometry(
        (blockThick + coverThick * 2) / 2,
        (blockThick + coverThick * 2) / 2,
        coverH,
        24,
        1,
        false,
        Math.PI * 0.5,
        Math.PI
      )
    );
    this.spine = new THREE.Mesh(spineGeo, leatherMat);
    this.spine.rotation.x = Math.PI / 2;
    this.spine.position.set(0, 0, 0);
    this.spine.castShadow = true;
    this.group.add(this.spine);

    // Page block (stacked sheets on right side)
    const edgeTex = this.tf.createPageBlockEdgeTexture();
    const blockEdgeMat = this._track(
      new THREE.MeshStandardMaterial({
        map: edgeTex,
        color: '#f5ebd8',
        roughness: 0.85
      })
    );
    const blockGeo = this._track(new THREE.BoxGeometry(pageW, blockThick, pageH));
    this.rightBlock = new THREE.Mesh(blockGeo, blockEdgeMat);
    this.rightBlock.position.set(pageW / 2 + 0.01, 0, 0);
    this.rightBlock.castShadow = true;
    this.rightBlock.receiveShadow = true;
    this.group.add(this.rightBlock);

    // Left page block (visible once book is open)
    this.leftBlock = new THREE.Mesh(blockGeo, blockEdgeMat);
    this.leftBlock.position.set(-pageW / 2 - 0.01, 0, 0);
    this.leftBlock.castShadow = true;
    this.leftBlock.receiveShadow = true;
    this.leftBlock.visible = false;
    this.group.add(this.leftBlock);

    // Static Right Page Surface
    const pageSurfaceGeo = this._track(new THREE.PlaneGeometry(pageW, pageH));
    pageSurfaceGeo.rotateX(-Math.PI / 2);
    this.rightPageMat = this._track(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.78,
        metalness: 0.02
      })
    );
    this.rightPageMesh = new THREE.Mesh(pageSurfaceGeo, this.rightPageMat);
    this.rightPageMesh.position.set(pageW / 2 + 0.01, blockThick / 2 + 0.002, 0);
    this.rightPageMesh.receiveShadow = true;
    this.group.add(this.rightPageMesh);

    // Static Left Page Surface
    this.leftPageMat = this._track(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.78,
        metalness: 0.02
      })
    );
    this.leftPageMesh = new THREE.Mesh(pageSurfaceGeo, this.leftPageMat);
    this.leftPageMesh.position.set(-pageW / 2 - 0.01, blockThick / 2 + 0.002, 0);
    this.leftPageMesh.receiveShadow = true;
    this.leftPageMesh.visible = false;
    this.group.add(this.leftPageMesh);

    // Ribbon Bookmark hanging out bottom
    const ribbonGeo = this._track(new THREE.PlaneGeometry(0.08, 0.34));
    ribbonGeo.rotateX(-Math.PI / 2);
    const ribbonMat = this._track(
      new THREE.MeshStandardMaterial({
        color: '#d94f6b',
        roughness: 0.45,
        side: THREE.DoubleSide
      })
    );
    this.ribbon = new THREE.Mesh(ribbonGeo, ribbonMat);
    this.ribbon.position.set(0.18, -blockThick / 2 + 0.005, pageH / 2 + 0.14);
    this.ribbon.rotation.z = 0.04;
    this.group.add(this.ribbon);

    // Front Cover Pivot (hinged at spine x = 0, y = blockThick / 2)
    this.frontCoverPivot = new THREE.Group();
    this.frontCoverPivot.position.set(0, blockThick / 2 + 0.004, 0);
    this.group.add(this.frontCoverPivot);

    const frontGeo = this._track(new THREE.ExtrudeGeometry(coverShape, extrudeSettings));
    frontGeo.rotateX(-Math.PI / 2);
    this.frontCoverBoard = new THREE.Mesh(frontGeo, leatherMat);
    this.frontCoverBoard.castShadow = true;
    this.frontCoverBoard.receiveShadow = true;
    this.frontCoverPivot.add(this.frontCoverBoard);

    // Front cover gold-foil top face
    const foilGeo = this._track(new THREE.PlaneGeometry(coverW - 0.02, coverH - 0.02));
    foilGeo.rotateX(-Math.PI / 2);
    this.frontCoverFoil = new THREE.Mesh(foilGeo, frontFaceMat);
    this.frontCoverFoil.position.set(coverW / 2, coverThick + 0.007, 0);
    this.frontCoverPivot.add(this.frontCoverFoil);

    // Inside front cover (cream endpaper)
    const endpaperTex = this.tf.createPageTexture({ type: 'endpaper' }, 'left', '');
    const endpaperMat = this._track(
      new THREE.MeshStandardMaterial({ map: endpaperTex, roughness: 0.8 })
    );
    const insideCoverGeo = this._track(new THREE.PlaneGeometry(pageW, pageH));
    insideCoverGeo.rotateX(Math.PI / 2);
    const insideCover = new THREE.Mesh(insideCoverGeo, endpaperMat);
    insideCover.position.set(coverW / 2, -0.002, 0);
    this.frontCoverPivot.add(insideCover);

    // Soft contact shadow underneath the whole book
    const bookShadowTex = this.tf.createSoftShadowTexture();
    const bookShadowGeo = this._track(new THREE.PlaneGeometry(3.4, 2.5));
    bookShadowGeo.rotateX(-Math.PI / 2);
    const bookShadowMat = this._track(
      new THREE.MeshBasicMaterial({
        map: bookShadowTex,
        transparent: true,
        opacity: 0.75,
        depthWrite: false
      })
    );
    this.bookShadow = new THREE.Mesh(bookShadowGeo, bookShadowMat);
    this.bookShadow.position.set(0, -blockThick / 2 - coverThick - 0.01, 0);
    this.group.add(this.bookShadow);

    // Attach 3D cake to right page
    this.cake.group.position.set(pageW / 2 + 0.01, blockThick / 2 + 0.01, 0.02);
    this.group.add(this.cake.group);
  }

  _buildFlippingSheet() {
    const { pageW, pageH, blockThick } = BOOK_DIMS;
    const segX = this.qualitySettings.pageSegmentsX || 24;
    const segZ = this.qualitySettings.pageSegmentsZ || 14;
    const geo = this._track(new THREE.PlaneGeometry(pageW, pageH, segX, segZ));
    // Shift so x=0 is at the spine and x=pageW is outer edge, lying flat on XZ
    geo.translate(pageW / 2, 0, 0);
    geo.rotateX(-Math.PI / 2);

    this.flipBasePositions = Float32Array.from(geo.attributes.position.array);
    this.flipGeo = geo;

    this.flipFrontMat = this._track(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.78,
        side: THREE.DoubleSide
      })
    );

    this.flipSheet = new THREE.Mesh(geo, this.flipFrontMat);
    this.flipSheet.position.set(0.01, blockThick / 2 + 0.006, 0);
    this.flipSheet.castShadow = true;
    this.flipSheet.visible = false;
    this.group.add(this.flipSheet);

    // Moving soft shadow cast onto underlying pages during flip
    const shadowTex = this.tf.createSoftShadowTexture();
    const shadowGeo = this._track(new THREE.PlaneGeometry(pageW * 0.9, pageH * 0.92));
    shadowGeo.rotateX(-Math.PI / 2);
    this.flipShadowMat = this._track(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0,
        depthWrite: false
      })
    );
    this.flipShadowQuad = new THREE.Mesh(shadowGeo, this.flipShadowMat);
    this.flipShadowQuad.position.set(pageW * 0.5, blockThick / 2 + 0.004, 0);
    this.flipShadowQuad.visible = false;
    this.group.add(this.flipShadowQuad);
  }

  _buildFloatingItem() {
    const { pageW, blockThick } = BOOK_DIMS;
    this.itemGroup = new THREE.Group();
    this.itemGroup.position.set(pageW / 2 + 0.01, blockThick / 2 + 0.035, -0.02);
    this.itemGroup.visible = false;
    this.group.add(this.itemGroup);

    // Soft drop shadow beneath floating item
    const shadowTex = this.tf.createSoftShadowTexture();
    const sGeo = this._track(new THREE.PlaneGeometry(0.76, 0.76));
    sGeo.rotateX(-Math.PI / 2);
    this.itemShadowMat = this._track(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.42,
        depthWrite: false
      })
    );
    this.itemShadow = new THREE.Mesh(sGeo, this.itemShadowMat);
    this.itemShadow.position.y = -0.029;
    this.itemGroup.add(this.itemShadow);

    // Item photo quad
    const iGeo = this._track(new THREE.PlaneGeometry(0.68, 0.68));
    iGeo.rotateX(-Math.PI / 2);
    this.itemMat = this._track(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        transparent: true,
        alphaTest: 0.02,
        roughness: 0.45,
        metalness: 0.04
      })
    );
    this.itemMesh = new THREE.Mesh(iGeo, this.itemMat);
    this.itemGroup.add(this.itemMesh);
  }

  /**
   * Assign pre-built page descriptors (with textures).
   */
  setPages(pages) {
    this.pages = pages;
    this.currentPageIndex = 0;
    this._applySpreadTextures(0);
  }

  _applySpreadTextures(index) {
    const rightPage = this.pages[index];
    if (rightPage) {
      this.rightPageMat.map = rightPage.texture;
      this.rightPageMat.needsUpdate = true;
    }

    const leftPage = index > 0 ? this.pages[index - 1] : null;
    if (leftPage) {
      this.leftPageMat.map = leftPage.texture;
      this.leftPageMat.needsUpdate = true;
    } else {
      if (!this.endpaperTex) {
        this.endpaperTex = this.tf.createPageTexture({ type: 'endpaper' }, 'left', '');
      }
      this.leftPageMat.map = this.endpaperTex;
      this.leftPageMat.needsUpdate = true;
    }
  }

  openBook() {
    if (this.isOpen) return;
    this.isOpen = true;
    this.targetOpen = 1;
    this.leftBoard.visible = true;
    this.leftBlock.visible = true;
    this.leftPageMesh.visible = true;
    this._onArriveAtPage(0);
  }

  closeBook() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.targetOpen = 0;
    this.itemGroup.visible = false;
    this.cake.hide();
  }

  /**
   * Deforms the flipping sheet vertices to look like curved paper.
   */
  _deformSheet(t) {
    const { pageW } = BOOK_DIMS;
    const pos = this.flipGeo.attributes.position;
    const base = this.flipBasePositions;
    const baseAngle = -t * Math.PI;
    const bendStrength = Math.sin(t * Math.PI);

    for (let i = 0; i < pos.count; i++) {
      const bx = base[i * 3];
      const bz = base[i * 3 + 2];
      const u = Math.min(1, Math.max(0, bx / pageW)); // 0 at spine, 1 at outer edge
      const v = bz / BOOK_DIMS.pageH; // -0.5 to 0.5

      // Parabolic lift + curl
      const curl = bendStrength * 0.35 * (1 - u) + bendStrength * 0.14 * u * (v + 0.5);
      const angle = baseAngle + curl * (this.flipDirection > 0 ? 1 : -1);
      const lift = bendStrength * 0.22 * Math.sin(u * Math.PI);

      const nx = Math.cos(angle) * bx;
      const ny = -Math.sin(angle) * bx + lift;
      pos.setXYZ(i, nx, ny, bz);
    }
    pos.needsUpdate = true;
    this.flipGeo.computeVertexNormals();

    // Update soft shadow on pages below
    this.flipShadowQuad.position.x = (0.5 - t) * pageW * 0.9;
    this.flipShadowMat.opacity = bendStrength * 0.45;
  }

  /**
   * Start an animated flip to next or previous page.
   */
  flipTo(nextIndex) {
    if (!this.isOpen || this.isFlipping) return false;
    if (nextIndex < 0 || nextIndex >= this.pages.length || nextIndex === this.currentPageIndex) {
      return false;
    }

    const dir = nextIndex > this.currentPageIndex ? 1 : -1;
    this.isFlipping = true;
    this.isDraggingFlip = false;
    this.flipDirection = dir;
    this.pendingIndex = nextIndex;
    this.flipProgress = dir > 0 ? 0 : 1;
    this.flipTarget = dir > 0 ? 1 : 0;
    this.flipVelocity = 0;

    // Hide floating item & cake during flip
    this.itemGroup.visible = false;
    this.cake.hide();

    // Prepare sheet texture & underlying spread
    const flippingPage = dir > 0 ? this.pages[this.currentPageIndex] : this.pages[nextIndex];
    this.flipFrontMat.map = flippingPage.texture;
    this.flipFrontMat.needsUpdate = true;

    if (dir > 0) {
      // Reveal next page underneath on the right
      this.rightPageMat.map = this.pages[nextIndex].texture;
      this.rightPageMat.needsUpdate = true;
    } else {
      // Reveal previous left page underneath on the left
      const prevLeft = nextIndex > 0 ? this.pages[nextIndex - 1] : null;
      this.leftPageMat.map = prevLeft ? prevLeft.texture : this.endpaperTex;
      this.leftPageMat.needsUpdate = true;
    }

    this.flipSheet.visible = true;
    this.flipShadowQuad.visible = true;
    this._deformSheet(this.flipProgress);
    return true;
  }

  /**
   * Begin interactive corner drag.
   */
  beginDragFlip(dir) {
    if (!this.isOpen || this.isFlipping) return false;
    const nextIndex = this.currentPageIndex + dir;
    if (nextIndex < 0 || nextIndex >= this.pages.length) return false;

    this.isFlipping = true;
    this.isDraggingFlip = true;
    this.flipDirection = dir;
    this.pendingIndex = nextIndex;
    this.flipProgress = dir > 0 ? 0.02 : 0.98;
    this.flipVelocity = 0;

    this.itemGroup.visible = false;
    this.cake.hide();

    const flippingPage = dir > 0 ? this.pages[this.currentPageIndex] : this.pages[nextIndex];
    this.flipFrontMat.map = flippingPage.texture;
    this.flipFrontMat.needsUpdate = true;

    if (dir > 0) {
      this.rightPageMat.map = this.pages[nextIndex].texture;
      this.rightPageMat.needsUpdate = true;
    } else {
      const prevLeft = nextIndex > 0 ? this.pages[nextIndex - 1] : null;
      this.leftPageMat.map = prevLeft ? prevLeft.texture : this.endpaperTex;
      this.leftPageMat.needsUpdate = true;
    }

    this.flipSheet.visible = true;
    this.flipShadowQuad.visible = true;
    this._deformSheet(this.flipProgress);
    return true;
  }

  updateDragFlip(progress) {
    if (!this.isDraggingFlip) return;
    this.flipProgress = Math.min(0.99, Math.max(0.01, progress));
    this._deformSheet(this.flipProgress);
  }

  endDragFlip() {
    if (!this.isDraggingFlip) return;
    this.isDraggingFlip = false;
    const completed =
      this.flipDirection > 0 ? this.flipProgress > 0.42 : this.flipProgress < 0.58;
    if (completed) {
      this.flipTarget = this.flipDirection > 0 ? 1 : 0;
    } else {
      // Cancel & snap back
      this.pendingIndex = this.currentPageIndex;
      this.flipTarget = this.flipDirection > 0 ? 0 : 1;
    }
  }

  _finishFlip() {
    this.isFlipping = false;
    this.flipSheet.visible = false;
    this.flipShadowQuad.visible = false;
    this.currentPageIndex = this.pendingIndex;
    this._applySpreadTextures(this.currentPageIndex);
    this._onArriveAtPage(this.currentPageIndex);
  }

  _onArriveAtPage(index) {
    const page = this.pages[index];
    if (!page) return;

    // Item or Photo page -> pop floating 3D sticker/photo
    if ((page.type === 'item' || page.type === 'photo') && page.itemTexture) {
      this.itemMat.map = page.itemTexture;
      this.itemMat.needsUpdate = true;
      const aspect = page.itemAspect || 1;
      const maxH = 0.66;
      const maxW = 0.78;
      let w = maxH * aspect;
      let h = maxH;
      if (w > maxW) {
        w = maxW;
        h = maxW / aspect;
      }
      this.itemMesh.scale.set(w / 0.68, 1, h / 0.68);
      this.itemShadow.scale.set((w / 0.68) * 1.08, 1, (h / 0.68) * 1.08);

      this.itemPopProgress = 0;
      this.itemPopActive = true;
      this.itemGroup.scale.setScalar(0.01);
      this.itemGroup.visible = true;
    } else {
      this.itemGroup.visible = false;
      this.itemPopActive = false;
    }

    if (page.type === 'finale') {
      this.cake.show();
    } else {
      this.cake.hide();
    }

    if (this.onPageSettled) {
      this.onPageSettled(index, page);
    }
  }

  update(elapsed, dt, tiltX = 0, tiltY = 0) {
    // 1. Cover open/close animation + slide book to center
    if (Math.abs(this.openProgress - this.targetOpen) > 0.001) {
      const dir = this.targetOpen > this.openProgress ? 1 : -1;
      this.openProgress = Math.min(1, Math.max(0, this.openProgress + dir * dt * 1.15));
      const ease = 1 - Math.pow(1 - this.openProgress, 3);
      this.frontCoverPivot.rotation.z = ease * Math.PI;
      this.group.position.x = -BOOK_DIMS.coverW * 0.5 * (1 - ease);
      if (this.targetOpen === 0 && this.openProgress <= 0.02) {
        this.leftBoard.visible = false;
        this.leftBlock.visible = false;
        this.leftPageMesh.visible = false;
      }
    } else if (!this.isOpen) {
      this.group.position.x = -BOOK_DIMS.coverW * 0.5;
    }

    // 2. Slow idle float
    this.group.position.y = Math.sin(elapsed * 1.1) * 0.025;

    // 3. Intro typing animation on first page
    const activePage = this.pages[this.currentPageIndex];
    if (this.isOpen && activePage?.type === 'intro' && !this.introComplete) {
      this.introTimer += dt;
      const targetChars = Math.floor(this.introTimer * 36);
      if (targetChars > this.introTypedChars) {
        this.introTypedChars = Math.min(activePage.message.length, targetChars);
        const newTex = this.tf.createPageTexture(
          activePage,
          'right',
          activePage.pageNumText,
          this.introTypedChars
        );
        if (activePage.texture && activePage.texture !== newTex) {
          activePage.texture.dispose();
        }
        activePage.texture = newTex;
        this.rightPageMat.map = newTex;
        this.rightPageMat.needsUpdate = true;

        if (this.introTypedChars >= activePage.message.length) {
          this.introComplete = true;
        }
      }
    }

    // 4. Page flip spring animation with slight overshoot
    if (this.isFlipping && !this.isDraggingFlip) {
      const stiffness = 68;
      const damping = 12.5;
      const force = (this.flipTarget - this.flipProgress) * stiffness;
      this.flipVelocity += force * dt;
      this.flipVelocity *= Math.exp(-damping * dt);
      this.flipProgress += this.flipVelocity * dt;

      const clamped = Math.min(1.02, Math.max(-0.02, this.flipProgress));
      this._deformSheet(Math.min(1, Math.max(0, clamped)));

      if (
        Math.abs(this.flipTarget - this.flipProgress) < 0.006 &&
        Math.abs(this.flipVelocity) < 0.04
      ) {
        this._finishFlip();
      }
    }

    // 5. Floating item pop + gentle hover & tilt reaction
    if (this.itemGroup.visible) {
      if (this.itemPopActive) {
        this.itemPopProgress = Math.min(1, this.itemPopProgress + dt * 2.4);
        const t = this.itemPopProgress;
        // Bounce out curve
        const c1 = 1.70158;
        const c3 = c1 + 1;
        const popScale = 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
        this.itemGroup.scale.setScalar(Math.max(0.01, popScale));
        this.itemGroup.rotation.y = (1 - t) * 0.25;
        if (t >= 1) this.itemPopActive = false;
      }
      this.itemGroup.position.y =
        BOOK_DIMS.blockThick / 2 + 0.042 + Math.sin(elapsed * 2.2) * 0.008;
      this.itemGroup.rotation.x = tiltY * 0.14;
      this.itemGroup.rotation.z = -tiltX * 0.14;
    }

    // 6. Cake update
    this.cake.update(elapsed, dt);
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
    this.cake.dispose();
  }
}
