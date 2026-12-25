// ============================================================================
// UI — journal, progress, loading/rotate prompt, mobile touch controls
// ============================================================================
export class UI {
  constructor({ player, interactions, onStart }) {
    this.player = player;
    this.interactions = interactions;
    this.onStart = onStart;

    this.elStart = document.getElementById('start-screen');
    this.elRotate = document.getElementById('rotate-overlay');
    this.elHud = document.getElementById('hud');
    this.elProgNum = document.getElementById('prog-num');
    this.elProgFill = document.getElementById('progress-fill');

    this.elJournal = document.getElementById('journal');
    this.elCloseJournal = document.getElementById('close-journal');
    this.elTabs = document.querySelectorAll('#journal .tab');
    this.elPanels = document.querySelectorAll('#journal .tab-panel');

    this.touch = null; // {base, knob, vx, vy, active}

    this.bind();
    this.createTouchControls();
    this.onRotate();
    window.addEventListener('resize', () => this.onRotate());
    window.addEventListener('orientationchange', () => this.onRotate());
  }

  bind() {
    document.getElementById('start-btn').addEventListener('click', () => {
      this.elStart.classList.remove('active');
      this.elStart.classList.add('hidden');
      this.elHud.style.display = 'flex';
      if (this.onStart) this.onStart();
    });

    document.getElementById('journal-btn').addEventListener('click', () => this.openJournal());
    this.elCloseJournal.addEventListener('click', () => this.closeJournal());

    this.elTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const name = tab.dataset.tab;
        this.elTabs.forEach((t) => t.classList.toggle('active', t === tab));
        this.elPanels.forEach((p) => p.classList.toggle('hidden', p.id !== 'panel-' + name));
        if (name === 'progress') this.refreshProgressBar();
        if (name === 'collection' || name === 'discoveries') this.interactions.rebuildJournal();
      });
    });

    // close journal when clicking backdrop
    this.elJournal.addEventListener('click', (e) => {
      if (e.target === this.elJournal) this.closeJournal();
    });
  }

  openJournal() {
    this.elJournal.classList.remove('hidden');
    this.interactions.rebuildJournal();
    this.refreshProgressBar();
  }

  closeJournal() {
    this.elJournal.classList.add('hidden');
  }

  refreshProgressBar() {
    const n = this.player ? null : 0;
    // progress bar driven by interactions.state via rebuildJournal; just ensure fill text
    const fill = this.elProgFill;
    if (fill && this.interactions && this.interactions.state) {
      const total = 3;
      const done = this.interactions.state.progress.discoveriesCount;
      fill.style.width = Math.round((done / total) * 100) + '%';
    }
  }

  setProgress(n) {
    if (this.elProgNum) this.elProgNum.textContent = n;
    this.refreshProgressBar();
  }

  // ---- rotate-device prompt ----
  onRotate() {
    const landscape = window.innerWidth >= window.innerHeight;
    if (landscape) {
      this.elRotate.style.display = 'none';
    } else {
      this.elRotate.style.display = 'flex';
    }
    // ensure renderer size handled by main
    if (this.onResize) this.onResize();
  }

  // ---- mobile touch controls ----
  createTouchControls() {
    const container = document.createElement('div');
    container.className = 'touch-controls';
    container.style.position = 'absolute';
    container.style.bottom = '22px'; container.style.left = '0';
    container.style.right = '0'; container.style.display = 'flex';
    container.style.justifyContent = 'space-between';
    container.style.padding = '0 24px';
    container.style.pointerEvents = 'none';
    document.getElementById('game-container').appendChild(container);

    // joystick
    const wrap = document.createElement('div');
    wrap.className = 'joystick';
    wrap.style.position = 'relative';
    const base = document.createElement('div');
    base.className = 'joystick-base';
    const knob = document.createElement('div');
    knob.className = 'joystick-knob';
    wrap.appendChild(base); wrap.appendChild(knob);
    container.appendChild(wrap);

    // interact button
    const btn = document.createElement('div');
    btn.className = 'interact-btn';
    btn.innerHTML = '<span style="font-size:26px;">&#x270d;</span><div class="label">Interact</div>';
    container.appendChild(btn);

    const baseR = 56; // move radius inside base
    const knobR = 26;
    let active = false;
    let vx = 0, vy = 0;

    const getXY = (e) => {
      const t = e.touches ? e.touches[0] : e;
      const r = base.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      let dx = t.clientX - cx;
      let dy = t.clientY - cy;
      const d = Math.sqrt(dx * dx + dy * dy);
      const m = Math.min(d, baseR);
      if (d > 0) { dx = (dx / d) * m; dy = (dy / d) * m; }
      knob.style.transform = `translate(${dx - knobR}px, ${dy - knobR}px) translate(-50%,-50%)`;
      return { vx: dx / baseR, vy: -(dy / baseR) }; // screen up => +1
    };

    const start = (e) => { active = true; e.preventDefault(); const v = getXY(e); vx = v.vx; vy = v.vy; this.player.setJoystick(vx, vy); };
    const move = (e) => { if (!active) return; e.preventDefault(); const v = getXY(e); vx = v.vx; vy = v.vy; this.player.setJoystick(vx, vy); };
    const end = () => { active = false; vx = 0; vy = 0; knob.style.transform = `translate(-50%,-50%)`; this.player.setJoystick(0, 0); };

    base.addEventListener('pointerdown', start, { passive: false });
    base.addEventListener('pointermove', move, { passive: false });
    base.addEventListener('pointerup', end);
    base.addEventListener('pointerleave', end);
    window.addEventListener('pointerup', end);

    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); btn.style.transform = 'scale(0.92)'; });
    btn.addEventListener('pointerup', (e) => { e.preventDefault(); btn.style.transform = ''; if (this.interactions) this.interactions.onInteractButton(); });
    btn.addEventListener('pointerleave', () => { btn.style.transform = ''; });

    this.touch = { base, knob, vx: () => vx, vy: () => vy };
  }
}
