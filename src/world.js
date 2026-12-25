import * as THREE from 'three';

export const ISLAND_R = 55;
export const LIGHTHOUSE_POS = new THREE.Vector3(0, 0, 30);

const C_SKY_TOP = new THREE.Color(0x5aa9e6);
const C_SKY_HORIZ = new THREE.Color(0xfdcf7e);
const C_FOG = new THREE.Color(0xe8d5c0);
const C_SAND = new THREE.Color(0xd4c49e);
const C_GRASS = new THREE.Color(0x7aa86b);
const C_ROCK = new THREE.Color(0x9aa0a4);
const C_WATER_DEEP = new THREE.Color(0x14406b);
const C_WATER_SURF = new THREE.Color(0x4fb3c9);

// ---------- simple value noise ----------
const perm = new Uint8Array(512);
(function s() {
  for (let i = 0; i < 256; i++) perm[i] = i;
  for (let i = 255; i > 0; i--) { const j = (i * 1103515245 + 12345) % (i + 1); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 256; i++) perm[256 + i] = perm[i];
})();
function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
function lerp(a, b, t) { return a + (b - a) * t; }
function grad(h, x, y) { const hh = h & 3; const u = hh < 2 ? x : y; const v = hh < 2 ? y : x; return ((hh & 1) ? -u : u) + ((hh & 2) ? -v : v); }
function noise2(x, y) {
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
  const u = fade(x - Math.floor(x)), v = fade(y - Math.floor(y));
  const A = perm[X] + Y, AA = perm[A], AB = perm[A + 1];
  const B = perm[X + 1] + Y, BA = perm[B], BB = perm[B + 1];
  return lerp(lerp(grad(perm[AA], x - Math.floor(x), y - Math.floor(y)), grad(perm[BA], x - Math.floor(x) - 1, y - Math.floor(y)), u),
    lerp(grad(perm[AB], x - Math.floor(x), y - Math.floor(y) - 1), grad(perm[BB], x - Math.floor(x) - 1, y - Math.floor(y) - 1), u), v);
}
function fbm(x, y, o = 5) {
  let v = 0, a = 1, f = 1, m = 0;
  for (let i = 0; i < o; i++) { v += noise2(x * f, y * f) * a; m += a; a *= 0.5; f *= 2; }
  return v / m;
}

export class World {
  constructor({ scene }) {
    this.scene = scene;
    this.collisions = [];
    this.objects = [];
    this.clouds = [];
    this.birds = [];
    this.time = 0;
    this.res = 40;
    this.size = 120;
    this.hmap = null;
    this.build();
  }

  build() {
    this.buildLights();
    this.buildSky();
    this.buildTerrain();
    this.buildOcean();
    this.buildLandmarks();
    this.buildVegetation();
    this.buildCloudsAndBirds();
  }

  buildLights() {
    const hemi = new THREE.HemisphereLight(0x9ad4ff, 0xc9a87c, 1.1);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffd9a0, 2.2);
    sun.position.set(80, 100, -40);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 0.5; sun.shadow.camera.far = 400;
    sun.shadow.camera.left = sun.shadow.camera.bottom = -100;
    sun.shadow.camera.right = sun.shadow.camera.top = 100;
    this.scene.add(sun);
    this.sun = sun;
    this.scene.fog = new THREE.FogExp2(C_FOG, 0.0045);
    this.scene.background = new THREE.Color(0x87ceeb);
  }

  buildSky() {
    const g = new THREE.SphereGeometry(500, 32, 16);
    g.scale(-1, 1, 1);
    const m = new THREE.ShaderMaterial({
      uniforms: { uTop: { value: C_SKY_TOP }, uHoriz: { value: C_SKY_HORIZ } },
      vertexShader: 'varying float vY; void main(){ vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 uTop; uniform vec3 uHoriz; varying float vY; void main(){ float t = (vY / 500.0 + 1.0) * 0.5; gl_FragColor = vec4(mix(uHoriz, uTop, t), 1.0); }',
      side: THREE.BackSide,
    });
    const sky = new THREE.Mesh(g, m);
    this.scene.add(sky);
    this.objects.push(sky);
  }

  buildTerrain() {
    const res = this.res, size = this.size;
    const hmap = new Float32Array((res + 1) * (res + 1));
    const pos = new Float32Array((res + 1) * (res + 1) * 3);
    const col = new Float32Array((res + 1) * (res + 1) * 3);
    const idx = [];
    let vi = 0;
    for (let iz = 0; iz <= res; iz++) {
      const z = (iz / res - 0.5) * size;
      for (let ix = 0; ix <= res; ix++) {
        const x = (ix / res - 0.5) * size;
        const d = Math.sqrt(x * x + z * z) / ISLAND_R;
        let h = 0;
        if (d < 1) {
          const n = fbm(x * 0.05, z * 0.05) * 5;
          const fall = Math.pow(Math.max(0, 1 - d * 1.5), 2);
          h = fall * (7 + n) + Math.pow(Math.max(0, 1 - d * 0.9), 4) * 6; // central cliff
        }
        hmap[vi] = h;
        pos[vi * 3] = x; pos[vi * 3 + 1] = h; pos[vi * 3 + 2] = z;
        const c = h < 0.6 ? C_SAND : (h < 2.2 ? C_GRASS : C_ROCK);
        col[vi * 3] = c.r; col[vi * 3 + 1] = c.g; col[vi * 3 + 2] = c.b;
        vi++;
      }
    }
    for (let iz = 0; iz < res; iz++)
      for (let ix = 0; ix < res; ix++) {
        const a = iz * (res + 1) + ix, b = a + 1, c = a + res + 1, d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    const t = new THREE.Mesh(g, m);
    t.receiveShadow = t.castShadow = true;
    this.scene.add(t);
    this.terrain = t;
    this.hmap = hmap;
  }

  getHeight(x, z) {
    const res = this.res, size = this.size, hm = this.hmap;
    if (!hm) return 0;
    const gx = (x / size + 0.5) * res, gz = (z / size + 0.5) * res;
    const x0 = Math.floor(gx), z0 = Math.floor(gz);
    const fx = gx - x0, fz = gz - z0;
    const cl = (v) => Math.max(0, Math.min(res, v));
    const h00 = hm[cl(z0) * (res + 1) + cl(x0)], h10 = hm[cl(z0) * (res + 1) + cl(x0 + 1)];
    const h01 = hm[cl(z0 + 1) * (res + 1) + cl(x0)], h11 = hm[cl(z0 + 1) * (res + 1) + cl(x0 + 1)];
    return lerp(lerp(h00, h10, fx), lerp(h01, h11, fx), fz);
  }

  buildOcean() {
    const res = 50, size = 320;
    const g = new THREE.PlaneGeometry(size, size, res, res);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uDeep: { value: C_WATER_DEEP }, uSurf: { value: C_WATER_SURF } },
      vertexShader: `
        uniform float uTime;
        varying float vElev;
        void main(){
          vec3 p = position;
          float w = sin(p.x * 0.07 + uTime) * 0.18 + cos(p.z * 0.05 + uTime * 1.1) * 0.14
                  + sin((p.x + p.z) * 0.03 + uTime * 0.7) * 0.10;
          p.y = w; vElev = w;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uDeep; uniform vec3 uSurf;
        varying float vElev;
        void main(){
          float d = smoothstep(-0.5, 0.3, vElev);
          vec3 col = mix(uDeep, uSurf, d);
          col += 0.25 * smoothstep(0.15, 0.35, vElev) * (0.5 + 0.5 * sin(uTime * 3.0 + position.x * 0.5));
          gl_FragColor = vec4(col, 1.0);
        }`,
      side: THREE.DoubleSide,
    });
    const o = new THREE.Mesh(g, m);
    o.receiveShadow = true;
    this.scene.add(o);
    this.ocean = o;
    this.oceanMat = m;
    this.objects.push(o);
  }

  buildLandmarks() {
    const h = this.getHeight(0, 30);
    const baseY = h + 0.4;

    // lighthouse at elevated spot
    const lightG = new THREE.Group();
    lightG.position.set(0, h, 30);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 10, 16), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    wall.position.y = 5; wall.castShadow = wall.receiveShadow = true; lightG.add(wall);
    for (let i = 0; i < 5; i++) {
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.52, 0.45, 16), new THREE.MeshStandardMaterial({ color: 0xb22222 }));
      stripe.position.y = 1.0 + i * 2.2; stripe.castShadow = true; lightG.add(stripe);
    }
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 1.6, 16), new THREE.MeshStandardMaterial({ color: 0x2a3a4a }));
    lantern.position.y = 11.2; lantern.castShadow = true; lightG.add(lantern);
    const beam = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
    beam.position.y = 11.2; lightG.add(beam);
    this.lighthouseBeam = beam;
    this.scene.add(lightG);
    this.objects.push(lightG);
    this.collisions.push({ center: new THREE.Vector3(0, h + 5, 30), radius: 2.2, mesh: lightG, block: true });
    this.lighthouse = lightG;

    // dock + boat at shore (south side, z negative)
    const shoreY = this.getHeight(0, -40) + 0.2;
    const dock = new THREE.Group();
    dock.position.set(0, shoreY, -38);
    const planks = new THREE.Mesh(new THREE.BoxGeometry(8, 0.25, 3), new THREE.MeshStandardMaterial({ color: 0x8d6e63, roughness: 0.9 }));
    planks.position.set(0, 0.12, 0); planks.castShadow = planks.receiveShadow = true; dock.add(planks);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.2, 8), new THREE.MeshStandardMaterial({ color: 0x5d4037 }));
    [new THREE.Vector3(-3.6, 0.7, -1.2), new THREE.Vector3(3.6, 0.7, -1.2), new THREE.Vector3(-3.6, 0.7, 1.2), new THREE.Vector3(3.6, 0.7, 1.2)].forEach(p => {
      const pp = post.clone(); pp.position.copy(p); pp.castShadow = true; dock.add(pp);
    });
    this.scene.add(dock);
    this.objects.push(dock);

    const boat = new THREE.Group();
    boat.position.set(0, shoreY + 0.5, -30);
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 0.9), new THREE.MeshStandardMaterial({ color: 0x5d4037 }));
    hull.position.y = 0.35; hull.castShadow = hull.receiveShadow = true; boat.add(hull);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.6, 0.6), new THREE.MeshStandardMaterial({ color: 0x8d6e63 }));
    cabin.position.set(0, 0.85, 0); cabin.castShadow = true; boat.add(cabin);
    this.scene.add(boat);
    this.objects.push(boat);
    this.collisions.push({ center: new THREE.Vector3(0, shoreY + 0.9, -30), radius: 1.5, mesh: boat, block: true });
    this.boat = boat;

    // lookout deck (north-west)
    const lkY = this.getHeight(-38, 38) + 0.3;
    const lookout = new THREE.Group();
    lookout.position.set(-38, lkY, 38);
    const plat = new THREE.Mesh(new THREE.BoxGeometry(5, 0.35, 5), new THREE.MeshStandardMaterial({ color: 0x7a6a54, roughness: 0.9 }));
    plat.position.y = 0.6; plat.castShadow = plat.receiveShadow = true; lookout.add(plat);
    const post2 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.0, 8), new THREE.MeshStandardMaterial({ color: 0x5d4037 }));
    post2.position.set(0, 1.1, 0); post2.castShadow = true; lookout.add(post2);
    this.scene.add(lookout);
    this.objects.push(lookout);
    this.collisions.push({ center: new THREE.Vector3(-38, lkY + 0.8, 38), radius: 2.8, mesh: lookout, block: true });
    this.lookout = lookout;

    // distant misty islands
    [[300, -220, 0.4], [-340, -190, 0.32], [80, -300, 0.28]].forEach(([x, z, s]) => {
      const g = new THREE.IcosahedronGeometry(12, 2);
      const m = new THREE.MeshStandardMaterial({ color: 0x9fb0c0, roughness: 0.9 });
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, 5 + s * 10, z);
      mesh.scale.setScalar(s);
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.objects.push(mesh);
    });
  }

  buildVegetation() {
    const trunkM = new THREE.MeshStandardMaterial({ color: 0x5d4037 });
    const leafM = new THREE.MeshStandardMaterial({ color: 0x5a8a5c });
    const placed = [];
    const rng = (s) => { let x = Math.sin(s) * 10000; return x - Math.floor(x); };
    let n = 0;
    for (let i = 0; i < 40 && n < 26; i++) {
      const sx = (rng(i * 17) - 0.5) * 95;
      const sz = (rng(i * 31 + 1) - 0.5) * 95;
      const d = Math.sqrt(sx * sx + sz * sz) / ISLAND_R;
      if (d > 0.92 || d < 0.28) continue;
      const hy = this.getHeight(sx, sz);
      if (hy < 0.6 || hy > 2.6) continue;
      const g = new THREE.Group();
      g.position.set(sx, hy, sz);
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 2.2, 8), trunkM);
      tr.position.y = 1.1; tr.castShadow = tr.receiveShadow = true; g.add(tr);
      for (let l = 0; l < 3; l++) {
        const lf = new THREE.Mesh(new THREE.ConeGeometry(1.0 - l * 0.25, 1.7 - l * 0.5, 8), leafM);
        lf.position.y = 2.0 + l * 0.8; lf.castShadow = lf.receiveShadow = true; g.add(lf);
      }
      g.rotation.y = rng(i * 7) * Math.PI * 2;
      this.scene.add(g);
      this.objects.push(g);
      placed.push(g); n++;
      if (i % 3 === 0) this.collisions.push({ center: new THREE.Vector3(sx, hy + 1.2, sz), radius: 0.9, mesh: g, block: true });
    }
    // rocks
    for (let i = 0; i < 14; i++) {
      const sx = (rng(i * 41 + 2) - 0.5) * 90;
      const sz = (rng(i * 13 + 3) - 0.5) * 90;
      const d = Math.sqrt(sx * sx + sz * sz) / ISLAND_R;
      if (d > 0.88 || d < 0.3) continue;
      const hy = this.getHeight(sx, sz);
      if (hy < 0.4 || hy > 3) continue;
      const r = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6 + rng(i) * 0.5, 1), new THREE.MeshStandardMaterial({ color: 0x9aa0a4, roughness: 0.9 }));
      r.position.set(sx, hy + 0.4, sz); r.castShadow = r.receiveShadow = true;
      this.scene.add(r); this.objects.push(r);
    }
  }

  buildCloudsAndBirds() {
    const cMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 });
    for (let i = 0; i < 5; i++) {
      const c = new THREE.Group();
      for (let j = 0; j < 3; j++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(5 + j * 2, 8, 8), cMat);
        b.position.set((j - 1) * 8, Math.sin(j) * 3, 0); c.add(b);
      }
      c.position.set((i - 2) * 150, 60 + i * 8, -120 + i * 50);
      c.scale.setScalar(0.8 + i * 0.08);
      this.scene.add(c); this.objects.push(c);
      this.clouds.push({ mesh: c, speed: 0.05 + i * 0.02, phase: i });
    }
    const bMat = new THREE.MeshStandardMaterial({ color: 0x7a8694 });
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.16, 1.2), bMat);
      b.position.set(-160 + i * 50, 18 + Math.sin(i) * 5, 60 + i * 30);
      this.scene.add(b); this.objects.push(b);
      this.birds.push({ mesh: b, ax: -160 + i * 50, az: 60 + i * 30, speed: 0.08 + i * 0.02, w: 0 });
    }
  }

  update(d) {
    this.time += d;
    if (this.oceanMat) this.oceanMat.uniforms.uTime.value = this.time;
    if (this.lighthouseBeam) {
      this.lighthouse.rotation.y += d * 1.2;
      this.lighthouseBeam.material.opacity = 0.6 + 0.4 * Math.sin(this.time * 6);
    }
    this.clouds.forEach(cd => {
      cd.mesh.position.x += cd.speed;
      if (cd.mesh.position.x > 300) cd.mesh.position.x = -340;
      cd.mesh.position.y = 60 + Math.sin(this.time * 0.4 + cd.phase) * 3;
    });
    this.birds.forEach(bd => {
      bd.ax += bd.speed;
      if (bd.ax > 200) bd.ax = -240;
      bd.mesh.position.set(bd.ax, 18 + Math.sin(this.time * 3 + bd.ax) * 4, bd.az);
      bd.wing += 0.5; bd.mesh.rotation.z = Math.sin(bd.wing) * 0.4;
    });
  }

  getSpawnPoint() {
    // dry sandy beach on south side, facing UP (+Z) toward lighthouse
    return { position: new THREE.Vector3(0, this.getHeight(0, -30) + 0.9, -30), yaw: 0 };
  }

  dispose() { this.objects.forEach(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (Array.isArray(o.material)) o.material.forEach(m => m.dispose()); else o.material.dispose(); } }); }
}
