import * as THREE from 'three';

/**
 * Builds the atmospheric stage: plum-to-midnight gradient dome,
 * warm key + rose rim lights, velvet table, glowing halo,
 * drifting GPU fireflies/hearts, and celebration bursts.
 */
export class Stage {
  constructor(scene, deviceTier) {
    this.scene = scene;
    this.deviceTier = deviceTier;
    this.disposables = [];
    this.bursts = [];

    this._buildSkyDome();
    this._buildLights();
    this._buildSurface();
    this._buildHalo();
    this._buildFloatingParticles();
  }

  _track(obj) {
    this.disposables.push(obj);
    return obj;
  }

  _buildSkyDome() {
    const geo = this._track(new THREE.SphereGeometry(28, 32, 24));
    const mat = this._track(
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uTop: { value: new THREE.Color('#09030e') },
          uMid: { value: new THREE.Color('#1b0b24') },
          uBottom: { value: new THREE.Color('#2c1038') }
        },
        vertexShader: `
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform vec3 uTop;
          uniform vec3 uMid;
          uniform vec3 uBottom;
          varying vec3 vWorldPos;
          void main() {
            float h = normalize(vWorldPos).y;
            vec3 col = mix(uBottom, uMid, smoothstep(-0.4, 0.2, h));
            col = mix(col, uTop, smoothstep(0.2, 0.85, h));
            gl_FragColor = vec4(col, 1.0);
          }
        `
      })
    );
    const dome = new THREE.Mesh(geo, mat);
    this.scene.add(dome);
  }

  _buildLights() {
    const ambient = new THREE.AmbientLight('#f7e6ef', 0.65);
    this.scene.add(ambient);

    const hemi = new THREE.HemisphereLight('#ffe8d6', '#2a0d2e', 0.55);
    this.scene.add(hemi);

    // Warm key light
    const keyLight = new THREE.DirectionalLight('#ffdfbe', 1.85);
    keyLight.position.set(2.8, 5.2, 3.6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(this.deviceTier.shadowMapSize, this.deviceTier.shadowMapSize);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -3.2;
    keyLight.shadow.camera.right = 3.2;
    keyLight.shadow.camera.top = 3.2;
    keyLight.shadow.camera.bottom = -3.2;
    keyLight.shadow.bias = -0.0008;
    this.scene.add(keyLight);

    // Soft rose rim light
    const rimLight = new THREE.DirectionalLight('#d94f6b', 1.15);
    rimLight.position.set(-3.5, 2.8, -3.5);
    this.scene.add(rimLight);

    // Subtle gold accent light from front-low to catch cover foil
    const foilLight = new THREE.PointLight('#ffe09e', 1.2, 9);
    foilLight.position.set(0.4, 1.6, 2.5);
    this.scene.add(foilLight);
  }

  _buildSurface() {
    // Velvet-like dark plum surface with soft specular sheen
    const geo = this._track(new THREE.CircleGeometry(14, 64));
    const mat = this._track(
      new THREE.MeshStandardMaterial({
        color: '#16081e',
        roughness: 0.42,
        metalness: 0.12
      })
    );
    const table = new THREE.Mesh(geo, mat);
    table.rotation.x = -Math.PI / 2;
    table.position.y = -0.52;
    table.receiveShadow = true;
    this.scene.add(table);

    // Soft radial glow/reflection pool directly under the book
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 125);
    grad.addColorStop(0, 'rgba(110, 29, 58, 0.35)');
    grad.addColorStop(0.55, 'rgba(217, 79, 107, 0.1)');
    grad.addColorStop(1, 'rgba(27, 11, 36, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    const poolTex = this._track(new THREE.CanvasTexture(canvas));
    poolTex.colorSpace = THREE.SRGBColorSpace;
    const poolGeo = this._track(new THREE.PlaneGeometry(5.5, 4.2));
    const poolMat = this._track(
      new THREE.MeshBasicMaterial({
        map: poolTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = -0.515;
    this.scene.add(pool);
  }

  _buildHalo() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 128);
    grad.addColorStop(0, 'rgba(232, 194, 106, 0.32)');
    grad.addColorStop(0.4, 'rgba(217, 79, 107, 0.16)');
    grad.addColorStop(1, 'rgba(27, 11, 36, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    const tex = this._track(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = this._track(
      new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.halo = new THREE.Sprite(mat);
    this.halo.position.set(0, 0.55, -2.1);
    this.halo.scale.set(6.5, 6.5, 1);
    this.scene.add(this.halo);
  }

  _buildFloatingParticles() {
    const count = this.deviceTier.particleCount;
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const kinds = new Float32Array(count); // 0 = firefly/sparkle, 1 = heart

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 9;
      positions[i * 3 + 1] = -0.4 + Math.random() * 5.2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 7 - 0.8;
      speeds[i] = 0.12 + Math.random() * 0.25;
      sizes[i] = 16 + Math.random() * 26;
      phases[i] = Math.random() * Math.PI * 2;
      kinds[i] = Math.random() < 0.22 ? 1.0 : 0.0;
    }

    const geo = this._track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));

    const mat = this._track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: this.deviceTier.maxPixelRatio }
        },
        vertexShader: `
          attribute float aSpeed;
          attribute float aSize;
          attribute float aPhase;
          attribute float aKind;
          uniform float uTime;
          uniform float uPixelRatio;
          varying float vAlpha;
          varying float vKind;

          void main() {
            vKind = aKind;
            vec3 pos = position;
            float rise = mod(pos.y + uTime * aSpeed + 0.4, 5.2) - 0.4;
            pos.y = rise;
            pos.x += sin(uTime * 0.7 + aPhase) * 0.18;
            pos.z += cos(uTime * 0.5 + aPhase) * 0.14;

            float fadeIn = smoothstep(-0.4, 0.5, rise);
            float fadeOut = 1.0 - smoothstep(3.4, 4.8, rise);
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.2 + aPhase);
            vAlpha = fadeIn * fadeOut * twinkle;

            vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
            gl_PointSize = aSize * uPixelRatio * (1.0 / -mvPosition.z);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: `
          varying float vAlpha;
          varying float vKind;

          void main() {
            vec2 uv = gl_PointCoord * 2.0 - 1.0;
            if (vKind > 0.5) {
              // Soft heart SDF
              uv.y = -uv.y;
              uv *= 1.15;
              float x = abs(uv.x);
              float y = uv.y + 0.35;
              float a = atan(x, y) / 3.14159;
              float r = length(vec2(x, y));
              float h = (13.0*a - 22.0*a*a + 10.0*a*a*a) / (6.0 - 5.0*a);
              float d = smoothstep(0.08, -0.04, r - h * 0.55);
              if (d < 0.02) discard;
              gl_FragColor = vec4(0.95, 0.38, 0.52, d * vAlpha * 0.75);
            } else {
              // Warm golden firefly/sparkle
              float d = length(uv);
              float glow = exp(-d * d * 4.5);
              if (glow < 0.02) discard;
              gl_FragColor = vec4(1.0, 0.84, 0.52, glow * vAlpha * 0.8);
            }
          }
        `
      })
    );

    this.particleMat = mat;
    const points = new THREE.Points(geo, mat);
    this.scene.add(points);
  }

  /**
   * Spawns a 3D burst of sparkles/confetti hearts at a world position.
   */
  spawnBurst(origin, count = 70, isCelebration = false) {
    const actualCount = this.deviceTier.tier === 'low' ? Math.floor(count * 0.45) : count;
    const positions = new Float32Array(actualCount * 3);
    const velocities = [];
    const colors = new Float32Array(actualCount * 3);
    const palette = [
      new THREE.Color('#e8c26a'),
      new THREE.Color('#d94f6b'),
      new THREE.Color('#fff8ec'),
      new THREE.Color('#ff9ebb')
    ];

    for (let i = 0; i < actualCount; i++) {
      positions[i * 3] = origin.x;
      positions[i * 3 + 1] = origin.y;
      positions[i * 3 + 2] = origin.z;

      const angle = Math.random() * Math.PI * 2;
      const speed = (isCelebration ? 1.8 : 1.0) + Math.random() * (isCelebration ? 2.8 : 1.4);
      velocities.push(
        new THREE.Vector3(
          Math.cos(angle) * speed * (0.5 + Math.random() * 0.7),
          (isCelebration ? 2.2 : 1.1) + Math.random() * 2.2,
          Math.sin(angle) * speed * (0.5 + Math.random() * 0.7)
        )
      );

      const c = palette[Math.floor(Math.random() * palette.length)];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: isCelebration ? 0.08 : 0.055,
      vertexColors: true,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const points = new THREE.Points(geo, mat);
    this.scene.add(points);

    this.bursts.push({
      points,
      geo,
      mat,
      velocities,
      age: 0,
      maxAge: isCelebration ? 3.2 : 1.6
    });
  }

  update(elapsed, dt) {
    if (this.particleMat && !this.deviceTier.reducedMotion) {
      this.particleMat.uniforms.uTime.value = elapsed;
    }

    if (this.halo && !this.deviceTier.reducedMotion) {
      const s = 6.5 + Math.sin(elapsed * 0.8) * 0.35;
      this.halo.scale.set(s, s, 1);
    }

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.age += dt;
      if (b.age >= b.maxAge) {
        this.scene.remove(b.points);
        b.geo.dispose();
        b.mat.dispose();
        this.bursts.splice(i, 1);
        continue;
      }

      const posAttr = b.geo.attributes.position;
      for (let j = 0; j < b.velocities.length; j++) {
        const v = b.velocities[j];
        v.y -= 2.4 * dt; // gentle gravity
        v.multiplyScalar(1 - 0.8 * dt);
        posAttr.setXYZ(
          j,
          posAttr.getX(j) + v.x * dt,
          posAttr.getY(j) + v.y * dt,
          posAttr.getZ(j) + v.z * dt
        );
      }
      posAttr.needsUpdate = true;
      b.mat.opacity = 1 - b.age / b.maxAge;
    }
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
    this.bursts.forEach((b) => {
      this.scene.remove(b.points);
      b.geo.dispose();
      b.mat.dispose();
    });
  }
}
