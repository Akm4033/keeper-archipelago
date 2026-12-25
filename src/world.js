import * as THREE from 'three';

// ============================================================================
// Simple deterministic 2D value noise (no external deps)
// ============================================================================
const perm = new Uint8Array(512);
(function seed() {
  for (let i = 0; i < 256; i++) perm[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = ((i * 1103515245 + 12345) >>> 0) % (i + 1);
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  for (let i = 0; i < 256; i++) perm[256 + i] = perm[i];
})();

function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
function lerp(a, b, t) { return a + (b - a) * t; }
function grad(h, x, y) {
  const hh = h & 3;
  const u = hh < 2 ? x : y;
  const v = hh < 2 ? y : x;
  return ((hh & 1) ? -u : u) + ((hh & 2) ? -v : v);
}
function noise2(x, y) {
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
  const xf = x - Math.floor(x), yf = y - Math.floor(y);
  const u = fade(xf), v = fade(yf);
  const A = perm[X] + Y, AA = perm[A], AB = perm[A + 1];
  const B = perm[X + 1] + Y, BA = perm[B], BB = perm[B + 1];
  return lerp(
    lerp(grad(perm[AA], xf, yf), grad(perm[BA], xf - 1, yf), u),
    lerp(grad(perm[AB], xf, yf - 1), grad(perm[BB], xf - 1, yf - 1), u),
    v
  );
}
function fbm(x, y, oct = 6) {
  let v = 0, amp = 1, freq = 1, max = 0;
  for (let i = 0; i < oct; i++) {
    v += noise2(x * freq, y * freq) * amp;
    max += amp; amp *= 0.5; freq *= 2;
  }
  return v / max;
}

// ============================================================================
// Colours
// ============================================================================
const C_SAND  = new THREE.Color(0xd4c49e);
const C_GRASS = new THREE.Color(0x6b9a6b);
const C_ROCK  = new THREE.Color(0x8a8a8a);
const C_DEEP  = new THREE.Color(0x0b243e);
const C_SURF  = new THREE.Color(0x3a86b8);
const C_SKY   = new THREE.Color(0x1a2a3c);
const C_FOG   = new THREE.Color(0x121e2d);

function heightColor(h) {
  if (h < 0.30) {
    const t = h / 0.30;
    return new THREE.Color().lerpColors(new THREE.Color(0xcfbe8e), C_SAND, t);
  }
  if (h < 0.55) {
    const t = (h - 0.30) / 0.25;
    return new THREE.Color().lerpColors(C_SAND, C_GRASS, t);
  }
  const t = Math.min(1, (h - 0.55) / 0.30);
  return new THREE.Color().lerpColors(C_GRASS, C_ROCK, t);
}

// ============================================================================
// World
// ============================================================================
export class World {
  constructor({ scene }) {
    this.scene = scene;
    this.collisions = [];   // { center:Vector3, radius, mesh, type, block:bool }
    this.objects = [];      // meshes created by this world (for dispose)
    this.clouds = [];
    this.birds = [];
    this.time = 0;
    this.terrain = null;
    this.res = 48;
    this.size = 220;
    this.hmap = null;       // Float32Array (res+1)^2 for getHeight
    this.build();
  }

  build() {
    this.buildLights();
    this.buildTerrain();
    this.buildOcean();
    this.buildVegetation();
    this.buildLighthouse();
    this.buildBoat();
    this.buildLookout();
    this.buildDistantIslands();
    this.buildCloudsAndBirds();
  }

  // ---- lights / fog ----
  buildLights() {
    const ambient = new THREE.AmbientLight(0xffffff, 0.35);
    this.scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0x8fb4d6, 0x4a3a2a, 0.6);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfbcf8a, 1.1);
    sun.position.set(120, 90, -60);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 0.5; sun.shadow.camera.far = 500;
    sun.shadow.camera.left = -120; sun.shadow.camera.right = 120;
    sun.shadow.camera.top = 120; sun.shadow.camera.bottom = -120;
    this.scene.add(sun);
    this.sun = sun;

    this.scene.fog = new THREE.FogExp2(C_FOG, 0.014);
    this.scene.background = C_SKY;
  }

  // ---- terrain ----
  buildTerrain() {
    const res = this.res, size = this.size;
    const hmap = new Float32Array((res + 1) * (res + 1));
    const positions = new Float32Array((res + 1) * (res + 1) * 3);
    const colors = new Float32Array((res + 1) * (res + 1) * 3);
    const indices = [];

    let idx = 0;
    for (let iz = 0; iz <= res; iz++) {
      const z = (iz / res - 0.5) * size;
      for (let ix = 0; ix <= res; ix++) {
        const x = (ix / res - 0.5) * size;
        const nx = x * 0.018, nz = z * 0.018;
        let h = fbm(nx, nz, 5) * 6.0;
        // add a central highland for cliffs / lookout
        const d = Math.sqrt(x * x + z * z) / size;
        h += Math.pow(Math.max(0, 1 - d * 1.6), 3) * 7.5;
        // a few rocky knolls
        h += Math.pow(Math.max(0, 1 - Math.sqrt((x - 60) * (x - 60) + (z + 40) * (z + 40)) / 30), 4) * 4;
        h = Math.max(0, h);
        hmap[idx] = h;
        positions[idx * 3] = x;
        positions[idx * 3 + 1] = h;
        positions[idx * 3 + 2] = z;
        const c = heightColor(h / 14);
        colors[idx * 3] = c.r; colors[idx * 3 + 1] = c.g; colors[idx * 3 + 2] = c.b;
        idx++;
      }
    }
    for (let iz = 0; iz < res; iz++) {
      for (let ix = 0; ix < res; ix++) {
        const a = iz * (res + 1) + ix, b = a + 1, c = a + (res + 1), d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: false });
    const terrain = new THREE.Mesh(geo, mat);
    terrain.receiveShadow = true;
    terrain.castShadow = true;
    this.scene.add(terrain);
    this.terrain = terrain;
    this.hmap = hmap;

    // terrain collision: player clamps to height (handled in player via getHeight)
  }

  getHeight(wx, wz) {
    const res = this.res, size = this.size;
    const hmap = this.hmap;
    if (!hmap) return 0;
    // normalise to grid coords
    const gx = (wx / size + 0.5) * res;
    const gz = (wz / size + 0.5) * res;
    const x0 = Math.floor(gx), z0 = Math.floor(gz);
    const fx = gx - x0, fz = gz - z0;
    const clamp = (v) => Math.max(0, Math.min(res, v));
    const h00 = hmap[clamp(z0) * (res + 1) + clamp(x0)];
    const h10 = hmap[clamp(z0) * (res + 1) + clamp(x0 + 1)];
    const h01 = hmap[clamp(z0 + 1) * (res + 1) + clamp(x0)];
    const h11 = hmap[clamp(z0 + 1) * (res + 1) + clamp(x0 + 1)];
    return lerp(lerp(h00, h10, fx), lerp(h01, h11, fx), fz);
  }

  // ---- ocean (shader animated waves) ----
  buildOcean() {
    const res = 60, size = 320;
    const geo = new THREE.PlaneGeometry(size, size, res, res);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDeepColor: { value: C_DEEP },
        uSurfColor: { value: C_SURF },
      },
      vertexShader: `
        uniform float uTime;
        varying float vElev;
        void main(){
          vec3 p = position;
          float w = sin(p.x*0.09 + uTime)*0.45
                  + cos(p.z*0.07 + uTime*1.15)*0.35
                  + sin((p.x+p.z)*0.045 + uTime*0.75)*0.22
                  + sin(p.x*0.2 + uTime*2.0)*0.08;
          p.y = w;
          vElev = w;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uDeepColor;
        uniform vec3 uSurfColor;
        varying float vElev;
        void main(){
          float d = smoothstep(-1.2, 0.6, vElev);
          vec3 col = mix(uDeepColor, uSurfColor, d);
          col += 0.15 * smoothstep(0.35, 0.6, vElev); // foam on crests
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.DoubleSide,
      transparent: false,
    });
    const ocean = new THREE.Mesh(geo, mat);
    ocean.receiveShadow = true;
    this.scene.add(ocean);
    this.ocean = ocean;
    this.oceanMat = mat;
    this.objects.push(ocean);
  }


  // ---- vegetation (trees, grass, flowers) ----
  buildVegetation() {
    const treeMat = new THREE.MeshStandardMaterial({ color: 0x528a5c, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4a7c59, roughness: 0.9 });
    const flowerColors = [0xffb347, 0xff6b6b, 0xe0a3ff, 0xffd166];
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x6b9a6b, roughness: 1 });

    const treeGroup = new THREE.Group();
    let placed = 0;
    const res = this.res, size = this.size, hmap = this.hmap;

    // deterministic pseudo scatter
    const rng = (s) => {
      let x = Math.sin(s) * 10000;
      return x - Math.floor(x);
    };

    for (let i = 0; i < 160; i++) {
      const sx = (rng(i * 17 + 0.1) - 0.5) * size * 0.92;
      const sz = (rng(i * 31 + 0.2) - 0.5) * size * 0.92;
      const h = this.getHeight(sx, sz);
      const hh = h / 14;
      if (hh < 0.30 || hh > 0.52) continue; // only grassy flats
      const t = new THREE.Group();
      // trunk
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 2.2, 8), treeMat);
      trunk.position.y = 1.1;
      trunk.castShadow = true; trunk.receiveShadow = true;
      t.add(trunk);
      // foliage layers
      for (let l = 0; l < 3; l++) {
        const leaves = new THREE.Mesh(new THREE.ConeGeometry(1.1 - l * 0.25, 1.9 - l * 0.5, 8), leafMat);
        leaves.position.y = 2.0 + l * 0.9;
        leaves.castShadow = true; leaves.receiveShadow = true;
        t.add(leaves);
      }
      t.position.set(sx, h, sz);
      t.rotation.y = rng(i * 7) * Math.PI * 2;
      treeGroup.add(t);
      this.objects.push(t);
      // collisions for some trees
      if (i % 4 === 0) {
        this.collisions.push({ center: new THREE.Vector3(sx, h + 1.5, sz), radius: 1.1, mesh: t, type: 'tree', block: true });
      }
      placed++;
      if (placed >= 52) break;
    }
    this.scene.add(treeGroup);

    // flowers + grass tufts (instanced cheap look via individual small meshes limited count)
    for (let i = 0; i < 90; i++) {
      const sx = (rng(i * 53 + 0.5) - 0.5) * size * 0.88;
      const sz = (rng(i * 19 + 0.6) - 0.5) * size * 0.88;
      const h = this.getHeight(sx, sz);
      const hh = h / 14;
      if (hh < 0.32 || hh > 0.50) continue;
      const isFlower = rng(i) > 0.72;
      if (isFlower) {
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), new THREE.MeshStandardMaterial({ color: flowerColors[i % flowerColors.length] }));
        f.position.set(sx, h + 0.14, sz);
        f.scale.setScalar(0.8 + rng(i * 3) * 0.4);
        this.scene.add(f); this.objects.push(f);
      } else {
        const g = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 0.45, 6), grassMat);
        g.position.set(sx, h + 0.22, sz);
        g.rotation.x = rng(i * 11) * 0.6;
        this.scene.add(g); this.objects.push(g);
      }
    }
  }

  // ---- lighthouse ----
  buildLighthouse() {
    const h = this.getHeight(42, -34);
    const group = new THREE.Group();
    group.position.set(42, h, -34);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 1.4, 16), new THREE.MeshStandardMaterial({ color: 0xe8dcc4, roughness: 0.7 }));
    base.position.y = 0.7; base.castShadow = true; base.receiveShadow = true;
    group.add(base);

    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 11, 16), new THREE.MeshStandardMaterial({ color: 0xf3e8d2, roughness: 0.75 }));
    tower.position.y = 7.4; tower.castShadow = true; tower.receiveShadow = true;
    group.add(tower);

    // red band
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.52, 0.5, 16), new THREE.MeshStandardMaterial({ color: 0xa52a2a }));
    band.position.y = 12.1; band.castShadow = true;
    group.add(band);

    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 1.6, 16), new THREE.MeshStandardMaterial({ color: 0x2a3a4a, metalness: 0.4, roughness: 0.3 }));
    lantern.position.y = 13.5; lantern.castShadow = true;
    group.add(lantern);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.35, 1.4, 16), new THREE.MeshStandardMaterial({ color: 0xa52a2a }));
    roof.position.y = 14.6; roof.castShadow = true;
    group.add(roof);

    const light = new THREE.PointLight(0xffd88a, 3.2, 40, 1.4);
    light.position.set(0, 14.0, 0);
    light.castShadow = true;
    group.add(light);
    this.lighthouseLight = light;

    this.scene.add(group);
    this.objects.push(group);
    this.collisions.push({ center: new THREE.Vector3(42, h + 4, -34), radius: 2.6, mesh: group, type: 'lighthouse', block: true });
    this.lighthouse = group;
  }

  // ---- boat ----
  buildBoat() {
    const h = this.getHeight(-18, 58);
    const group = new THREE.Group();
    group.position.set(-18, h + 0.3, 58);
    group.rotation.y = 0.6;

    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 1.0), new THREE.MeshStandardMaterial({ color: 0x5d4037, roughness: 0.8 }));
    hull.position.y = 0.5; hull.castShadow = true; hull.receiveShadow = true;
    group.add(hull);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 0.7), new THREE.MeshStandardMaterial({ color: 0x8d6e63, roughness: 0.8 }));
    cabin.position.set(0, 1.15, 0.1); cabin.castShadow = true;
    group.add(cabin);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.2, 8), new THREE.MeshStandardMaterial({ color: 0x4e342e }));
    mast.position.set(0, 2.6, 0); mast.castShadow = true;
    group.add(mast);

    const sail = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.6), new THREE.MeshStandardMaterial({ color: 0xf5ede0, roughness: 1 }));
    sail.position.set(0.55, 2.2, 0); sail.rotation.y = 0.4; sail.castShadow = true;
    group.add(sail);

    this.scene.add(group);
    this.objects.push(group);
    this.collisions.push({ center: new THREE.Vector3(-18, h + 0.9, 58), radius: 1.6, mesh: group, type: 'boat', block: true });
    this.boat = group;
  }

  // ---- lookout point ----
  buildLookout() {
    const h = this.getHeight(-46, -44);
    const group = new THREE.Group();
    group.position.set(-46, h, -44);

    const plat = new THREE.Mesh(new THREE.BoxGeometry(6, 0.5, 6), new THREE.MeshStandardMaterial({ color: 0x6d5c4a, roughness: 0.9 }));
    plat.position.y = 1.0; plat.castShadow = true; plat.receiveShadow = true;
    group.add(plat);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 2.2, 8), new THREE.MeshStandardMaterial({ color: 0x5d4037 }));
    post.position.set(2.3, 2.0, 2.3); post.castShadow = true;
    group.add(post);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.18, 0.12), new THREE.MeshStandardMaterial({ color: 0x5d4037 }));
    rail.position.set(0, 2.1, 2.9); rail.castShadow = true;
    group.add(rail);
    const rail2 = rail.clone(); rail2.position.set(0, 2.1, -2.9); group.add(rail2);
    const rail3 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 5.2), new THREE.MeshStandardMaterial({ color: 0x5d4037 }));
    rail3.position.set(2.9, 2.1, 0); rail3.castShadow = true;
    group.add(rail3);
    const rail4 = rail3.clone(); rail4.position.set(-2.9, 2.1, 0); group.add(rail4);

    // lookout sign / telescope base marker
    const marker = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.6, 12), new THREE.MeshStandardMaterial({ color: 0x8d6e63 }));
    marker.position.set(0, 3.3, 0); marker.castShadow = true;
    group.add(marker);

    this.scene.add(group);
    this.objects.push(group);
    this.collisions.push({ center: new THREE.Vector3(-46, h + 1.2, -44), radius: 3.2, mesh: group, type: 'lookout', block: true });
    this.lookout = group;
  }

  // ---- distant islands ----
  buildDistantIslands() {
    const specs = [
      { x: 420, z: -260, s: 0.42, rot: 0.3 },
      { x: -520, z: -300, s: 0.34, rot: -0.2 },
      { x: 180, z: -560, s: 0.30, rot: 0.5 },
    ];
    specs.forEach((sp) => {
      const h = this.getHeight(0, 0); // base sea level ~ small
      const g = new THREE.IcosahedronGeometry(14, 2);
      // colour by distance (fogged blue-grey rock)
      const m = new THREE.MeshStandardMaterial({ color: 0x6b859a, roughness: 0.9 });
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(sp.x, 6 + sp.s * 10, sp.z);
      mesh.scale.setScalar(sp.s);
      mesh.rotation.y = sp.rot;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.objects.push(mesh);
    });
  }

  // ---- clouds & birds ----
  buildCloudsAndBirds() {
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 });
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Group();
      for (let j = 0; j < 4; j++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(6 + j * 2, 8, 8), cloudMat);
        b.position.set((j - 1.5) * 7, Math.sin(j) * 3, 0);
        c.add(b);
      }
      const sx = (i - 2.5) * 260;
      const sz = -320 + i * 40;
      c.position.set(sx, 70 + i * 6, sz);
      c.scale.setScalar(0.8 + i * 0.06);
      this.scene.add(c);
      this.objects.push(c);
      this.clouds.push({ mesh: c, sx, sz, speed: 0.06 + i * 0.02, phase: i });
    }

    const birdMat = new THREE.MeshStandardMaterial({ color: 0x6e7a88 });
    for (let i = 0; i < 8; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 1.4), birdMat);
      const ax = -200 + i * 60;
      const az = 40 + i * 30;
      b.position.set(ax, 22 + Math.sin(i) * 6, az);
      this.scene.add(b);
      this.objects.push(b);
      this.birds.push({ mesh: b, ax, az, ay: 22, speed: 0.09 + i * 0.02, wing: 0 });
    }
  }

  update(delta) {
    this.time += delta;
    if (this.oceanMat) this.oceanMat.uniforms.uTime.value = this.time;
    // clouds drift
    this.clouds.forEach(cd => {
      cd.mesh.position.x += cd.speed;
      if (cd.mesh.position.x > 560) cd.mesh.position.x = -560;
      cd.mesh.position.y = 70 + Math.sin(this.time * 0.5 + cd.phase) * 3;
    });
    // birds flap & fly
    this.birds.forEach(bd => {
      bd.ax += bd.speed;
      if (bd.ax > 320) bd.ax = -340;
      bd.ay = 22 + Math.sin(this.time * 4 + bd.mesh.position.x) * 3;
      bd.wing += 0.5;
      bd.mesh.position.set(bd.ax, bd.ay, bd.az);
      bd.mesh.rotation.z = Math.sin(bd.wing) * 0.5;
    });
    // gentle lighthouse light pulse
    if (this.lighthouseLight) {
      this.lighthouseLight.intensity = 3.0 + Math.sin(this.time * 2.5) * 0.6;
    }
  }

  dispose() {
    this.objects.forEach(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
        else o.material.dispose();
      }
    });
  }
}

