import * as THREE from 'three';
import { storage } from './storage.js';

const RANGE = 5;

// ============================================================================
// Interactions — discoveries, restoration, landmark & museum
// ============================================================================
export class Interactions {
  constructor({ scene, world, player, storage: st, ui }) {
    this.scene = scene;
    this.world = world;
    this.player = player;
    this.storage = st;
    this.ui = ui;

    this.discoveries = []; // {id, mesh, pos, title, journal, found, range}
    this.state = null;
    this.near = null;      // closest discovery in range
    this.interactKey = false;

    this.landmark = null;  // distant landmark mesh (hidden until restored)
    this.museumLens = null;// lens on display in lighthouse (hidden until restored)

    this.bindKeys();
  }

  init(state) {
    this.state = state;
    this.buildDiscoveries();
    this.buildLandmark();
    this.buildMuseum();
    this.applyRestoration(state.restoration);
    this.rebuildJournal();
  }

  bindKeys() {
    const down = (e) => { if (e.code === 'KeyE') this.interactKey = true; };
    const up = (e) => { if (e.code === 'KeyE') this.interactKey = false; };
    this.player.domElement.addEventListener('keydown', down);
    this.player.domElement.addEventListener('keyup', up);
  }

  // ---- build the three discoveries ----
  buildDiscoveries() {
    const specs = [
      {
        id: 'lens', title: 'Brass Telescope Lens',
        pos: new THREE.Vector3(-30, 0, -18),
        journal: 'A brass telescope lens, scratched and salt-crusted. The glass still gleams beneath the grime. If cleaned, the lookout telescope might see farther.',
        make: () => this.makeLens(),
      },
      {
        id: 'bottle', title: 'Sealed Message Bottle',
        pos: new THREE.Vector3(22, 0, 56),
        journal: 'A glass bottle sealed with red wax, washed up on the shoreline. The paper inside is too fragile to read — but it smells of salt and distant ports.',
        make: () => this.makeBottle(),
      },
      {
        id: 'journal', title: "Abandoned Maritime Journal",
        pos: new THREE.Vector3(45, 0, -30),
        journal: "A water-stained maritime journal kept by the last keeper. Pages tell of storms, supply ships, and a light that guided vessels through the dark.",
        make: () => this.makeJournal(),
      },
    ];

    specs.forEach((s) => {
      const y = this.world.getHeight(s.pos.x, s.pos.z);
      const mesh = s.make();
      mesh.position.set(s.pos.x, y + 0.5, s.pos.z);
      this.scene.add(mesh);
      this.discoveries.push({
        id: s.id, mesh, title: s.title, journal: s.journal,
        pos: new THREE.Vector3(s.pos.x, y + 0.5, s.pos.z),
        found: this.state.discoveries[s.id].found,
      });
      this.objectsTrack(mesh);
    });
  }

  objectsTrack(mesh) {
    // ensure discovered objects cast/receive shadows
    mesh.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    });
  }

  makeLens() {
    const g = new THREE.Group();
    const brass = new THREE.MeshStandardMaterial({ color: 0xd4a03c, metalness: 0.7, roughness: 0.3 });
    const glass = new THREE.MeshStandardMaterial({ color: 0xeef6ff, metalness: 0.1, roughness: 0.1, transparent: true, opacity: 0.55 });
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.35, 16), brass);
    rim.position.y = 0.175; g.add(rim);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.18, 24), glass);
    lens.position.y = 0.175; g.add(lens);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 16), new THREE.MeshBasicMaterial({ color: 0xd4a03c }));
    glow.position.y = 0.175; glow.scale.setScalar(0.01); g.add(glow);
    g.lensGlow = glow;
    g.scale.setScalar(0.85);
    return g;
  }

  makeBottle() {
    const g = new THREE.Group();
    const glass = new THREE.MeshStandardMaterial({ color: 0x6ea8c4, metalness: 0.1, roughness: 0.2, transparent: true, opacity: 0.55 });
    const cork = new THREE.MeshStandardMaterial({ color: 0xa67c52, roughness: 0.9 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.9, 12), glass);
    body.position.y = 0.45; g.add(body);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.3, 12), glass);
    neck.position.y = 0.95; g.add(neck);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.22, 12), cork);
    top.position.y = 1.12; g.add(top);
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.5), new THREE.MeshBasicMaterial({ color: 0xefe3c4 }));
    paper.position.set(0, 0.9, 0.16); g.add(paper);
    g.scale.setScalar(0.9);
    return g;
  }

  makeJournal() {
    const g = new THREE.Group();
    const cover = new THREE.MeshStandardMaterial({ color: 0x3e2a1e, roughness: 0.9 });
    const pages = new THREE.MeshStandardMaterial({ color: 0xefe3c4, roughness: 0.9 });
    const book = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.25), cover);
    book.position.y = 0.35; g.add(book);
    const pgs = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.66, 0.22), pages);
    pgs.position.set(0, 0.35, 0.03); g.add(pgs);
    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.7, 0.04), new THREE.MeshStandardMaterial({ color: 0xa52a2a }));
    ribbon.position.set(-0.13, 0.35, 0.14); g.add(ribbon);
    g.scale.setScalar(0.85);
    return g;
  }

  // ---- landmark on a distant island (hidden until restoration) ----
  buildLandmark() {
    const g = new THREE.Group();
    const glow = new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 16), new THREE.MeshBasicMaterial({ color: 0xffd86a }));
    g.add(glow);
    const light = new THREE.PointLight(0xffd86a, 2.5, 60);
    g.add(light);
    g.position.set(180, 22, -560); // on the far distant island
    g.visible = false;
    this.scene.add(g);
    this.landmark = g;
  }

  // ---- museum display inside/near lighthouse ----
  buildMuseum() {
    const h = this.world.getHeight(42, -34);
    const g = new THREE.Group();
    g.position.set(42, h + 0.55, -37);
    const caseBase = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 1.0), new THREE.MeshStandardMaterial({ color: 0x6d5c4a, roughness: 0.9 }));
    caseBase.castShadow = true; caseBase.receiveShadow = true;
    g.add(caseBase);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 0.7), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }));
    glass.position.y = 0.85;
    g.add(glass);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 16), new THREE.MeshStandardMaterial({ color: 0xd4a03c, metalness: 0.8, roughness: 0.2, emissive: 0xd4a03c, emissiveIntensity: 0 }));
    lens.position.y = 1.25;
    g.add(lens);
    g.scale.setScalar(0);
    this.museumLens = g;
    g.lensMesh = lens;
    this.scene.add(g);
  }

  applyRestoration(r) {
    if (r.landmarkVisible && this.landmark) {
      this.landmark.visible = true;
      this.landmark.traverse((o) => { if (o.isMesh) o.visible = true; });
    }
    if (r.museumLens && this.museumLens) {
      this.museumLens.scale.setScalar(1);
      this.museumLens.lensMesh.material.emissiveIntensity = 0.6;
    }
  }

  // proximity check each frame → prompt + E / interact button
  update(delta) {
    if (!this.player) return;
    const p = this.player.position;
    let closest = null; let bestD = 1e9;
    this.discoveries.forEach((d) => {
      if (d.found) return;
      const dx = d.pos.x - p.x, dz = d.pos.z - p.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < RANGE && dist < bestD) { bestD = dist; closest = d; }
    });

    // lens special: found but not restored → offer restore
    const lens = this.discoveries.find(d => d.id === 'lens');
    if (lens && lens.found && !this.state.restoration.lensRestored) {
      const dx = lens.pos.x - p.x, dz = lens.pos.z - p.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < RANGE && dist < bestD) { bestD = dist; closest = { ...lens, _restore: true }; }
    }

    this.near = closest;
    const prompt = document.getElementById('interact-prompt');
    if (!prompt) return;
    if (closest) {
      const label = closest._restore ? 'Restore Lens' : 'Discover';
      prompt.textContent = `E / Interact — ${closest.title}`;
      prompt.classList.remove('hidden');
      if (this.interactKey) {
        this.interactKey = false;
        this.onInteract(closest);
      }
    } else {
      prompt.classList.add('hidden');
    }
  }

  // expose for mobile interact button
  onInteractButton() {
    if (this.near) this.onInteract(this.near);
  }

  onInteract(d) {
    if (d._restore) {
      this.openRestore();
      return;
    }
    if (d.found) {
      this.showPopup(d.title, d.journal, [{ label: 'Close', onClick: () => {} }]);
      return;
    }
    d.found = true;
    this.state = storage.setDiscovery(this.state, d.id, d.journal);
    storage.save(this.state);
    this.ui.setProgress(this.state.progress.discoveriesCount);
    this.rebuildJournal();
    this.showPopup('Discovery — ' + d.title, d.journal, [
      { label: 'Add to Journal', onClick: () => this.closePopup() },
    ]);
  }

  // ---- restoration mini-game (lens cleaning) ----
  openRestore() {
    const overlay = document.getElementById('restore-overlay');
    const canvas = document.getElementById('restore-canvas');
    const wrap = document.getElementById('restore-canvas-wrap');
    const instr = document.getElementById('restore-instr');
    const progWrap = document.getElementById('restore-progress-wrap');
    const pct = document.getElementById('restore-pct');
    const finish = document.getElementById('restore-finish');
    const close = document.getElementById('close-restore');

    overlay.classList.remove('hidden');
    progWrap.classList.add('hidden');
    finish.classList.add('hidden');
    instr.textContent = 'Clean the lens: rub away the grime';
    ctxReset(canvas);

    // bottom layer: clean lens
    const c = canvas.getContext('2d');
    drawCleanLens(c);

    // top dirt layer
    const dirt = document.createElement('canvas');
    dirt.width = canvas.width; dirt.height = canvas.height;
    dirt.style.position = 'absolute'; dirt.style.top = '0'; dirt.style.left = '0';
    dirt.style.width = '100%'; dirt.style.height = '100%'; dirt.style.borderRadius = '6px';
    canvas.parentElement.insertBefore(dirt, canvas.nextSibling);
    const dc = dirt.getContext('2d');
    drawDirt(dc);

    let progress = 0;
    let dirtyPixels = countNonTransparent(dc);
    let last = performance.now();
    let dragging = false;

    const rub = (x, y) => {
      const r = dc.getBoundingClientRect();
      const rx = (x - r.left) / r.width * canvas.width;
      const ry = (y - r.top) / r.height * canvas.height;
      dc.globalCompositeOperation = 'destination-out';
      const grad = dc.createRadialGradient(rx, ry, 4, rx, ry, 22);
      grad.addColorStop(0, 'rgba(0,0,0,1)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
      dc.fillStyle = grad;
      dc.beginPath(); dc.arc(rx, ry, 22, 0, Math.PI * 2); dc.fill();
      // recompute progress occasionally
      if (performance.now() - last > 40) {
        last = performance.now();
        const remaining = countNonTransparent(dc);
        progress = 1 - remaining / Math.max(1, dirtyPixels);
        pct.textContent = Math.round(progress * 100) + '%';
        finish.disabled = progress < 0.75;
        finish.classList.toggle('hidden', progress < 0.75);
        if (progress >= 1) finish.disabled = false;
      }
    };

    const start = (e) => { dragging = true; rub(e.touches ? e.touches[0] : e); };
    const move = (e) => { if (!dragging) return; rub(e.touches ? e.touches[0] : e); };
    const end = () => { dragging = false; };

    canvas.addEventListener('pointerdown', start);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointerleave', end);
    dirt.addEventListener('pointerdown', start);
    dirt.addEventListener('pointermove', move);
    dirt.addEventListener('pointerup', end);
    dirt.addEventListener('pointerleave', end);

    const cleanup = () => {
      canvas.removeEventListener('pointerdown', start);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', end);
      canvas.removeEventListener('pointerleave', end);
      dirt.removeEventListener('pointerdown', start);
      dirt.removeEventListener('pointermove', move);
      dirt.removeEventListener('pointerup', end);
      dirt.removeEventListener('pointerleave', end);
      dirt.remove();
    };

    const onFinish = () => {
      if (progress < 0.75) return;
      cleanup();
      this.finishRestore();
      overlay.classList.add('hidden');
    };

    finish.onclick = () => { onFinish(); finish.onclick = null; };
    close.onclick = () => { cleanup(); overlay.classList.add('hidden'); close.onclick = null; };
  }

  finishRestore() {
    this.state = storage.setRestoration(this.state, {
      lensRestored: true, landmarkVisible: true, museumLens: true,
    });
    storage.save(this.state);
    this.applyRestoration(this.state.restoration);
    this.rebuildJournal();
    // lens discovery now marked found too
    const lens = this.discoveries.find(d => d.id === 'lens');
    if (lens && !lens.found) {
      this.state = storage.setDiscovery(this.state, 'lens', lens.journal);
      storage.save(this.state);
    }
    this.ui.setProgress(this.state.progress.discoveriesCount);
    this.showPopup('Lens Restored', 'The brass lens is clean again. The lookout telescope now reveals a distant landmark across the water — and a copy takes pride of place in the lighthouse museum.', [
      { label: 'Continue', onClick: () => this.closePopup() },
    ]);
  }

  // ---- popup ----
  showPopup(title, body, actions) {
    const el = document.getElementById('popup');
    const t = document.getElementById('popup-title');
    const b = document.getElementById('popup-body');
    const a = document.getElementById('popup-actions');
    t.textContent = title; b.textContent = body; a.innerHTML = '';
    actions.forEach((act) => {
      const btn = document.createElement('button');
      btn.className = 'btn primary';
      btn.textContent = act.label;
      btn.onclick = () => { act.onClick(); this.closePopup(); };
      a.appendChild(btn);
    });
    el.classList.remove('hidden');
  }

  closePopup() {
    document.getElementById('popup').classList.add('hidden');
  }

  // ---- journal lists ----
  rebuildJournal() {
    const discList = document.getElementById('discoveries-list');
    const collList = document.getElementById('collection-list');
    if (!discList || !collList) return;
    discList.innerHTML = ''; collList.innerHTML = '';

    const foundOnly = (d) => d.found;
    const discNames = { lens: 'Brass Telescope Lens', bottle: 'Sealed Message Bottle', journal: "Abandoned Maritime Journal" };

    Object.values(this.state.discoveries).forEach((d) => {
      const row = document.createElement('div');
      row.className = 'journal-entry';
      row.innerHTML = `<div><div class="name">${discNames[d.id]}</div><div class="desc">${d.journal}</div></div><div class="done">${d.found ? 'Found' : '—'}</div>`;
      discList.appendChild(row);
    });

    if (this.state.restoration.museumLens) {
      const row = document.createElement('div');
      row.className = 'journal-entry';
      row.innerHTML = `<div><div class="name">Restored Telescope Lens (Museum)</div><div class="desc">Cleaned and placed on display at the lighthouse keeper's museum.</div></div><div class="done">Restored</div>`;
      collList.appendChild(row);
    }
    Object.values(this.state.discoveries).forEach((d) => {
      if (d.found) {
        const row = document.createElement('div');
        row.className = 'journal-entry';
        row.innerHTML = `<div><div class="name">${discNames[d.id]}</div><div class="desc">${d.journal}</div></div><div class="done">Collected</div>`;
        collList.appendChild(row);
      }
    });
  }
}

function ctxReset(canvas) {
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, canvas.width, canvas.height);
}

function drawCleanLens(c) {
  c.clearRect(0, 0, c.canvas.width, c.canvas.height);
  // gold rim
  c.fillStyle = '#b8862c';
  c.beginPath(); c.arc(160, 120, 72, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#d4a03c';
  c.beginPath(); c.arc(160, 120, 62, 0, Math.PI * 2); c.fill();
  // glass
  c.fillStyle = 'rgba(238,246,255,0.6)';
  c.beginPath(); c.arc(160, 120, 48, 0, Math.PI * 2); c.fill();
  // highlight
  c.fillStyle = 'rgba(255,255,255,0.45)';
  c.beginPath(); c.arc(135, 95, 18, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(188, 148, 12, 0, Math.PI * 2); c.fill();
}

function drawDirt(c) {
  c.fillStyle = '#3d321f';
  const smudges = [
    [110, 90, 30, 18, 0.3], [200, 100, 26, 20, -0.2],
    [140, 155, 34, 16, 0.4], [190, 150, 28, 22, -0.3],
    [160, 120, 38, 30, 0], [120, 140, 22, 14, 0.5],
  ];
  smudges.forEach(([x, y, w, h, rot]) => {
    c.save(); c.translate(x, y); c.rotate(rot);
    c.beginPath(); c.ellipse(0, 0, w, h, 0, 0, Math.PI * 2); c.fill();
    c.restore();
  });
}

function countNonTransparent(c) {
  const d = c.getImageData(0, 0, c.canvas.width, c.canvas.height);
  let n = 0;
  for (let i = 3; i < d.data.length; i += 4) if (d.data[i] > 40) n++;
  return n;
}
