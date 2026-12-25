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

    // softly dimmed start screen so the live sunlit island shows clearly behind it
    this.elStart.style.background = 'linear-gradient(180deg, rgba(15,30,50,0.30), rgba(8,16,28,0.40))';
    this.elStart.style.backdropFilter = 'blur(8px)';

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
    this.elJournal.addEventListener('click', (e) => { if (e.target === this.elJournal) this.closeJournal(); });
  }

  openJournal() {
    this.elJournal.classList.remove('hidden');
    this.interactions.rebuildJournal();
    this.refreshProgressBar();
    this.styleJournal();
  }
  closeJournal() { this.elJournal.classList.add('hidden'); }
  refreshProgressBar() {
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
  onRotate() {
    this.elRotate.style.display = (window.innerWidth >= window.innerHeight) ? 'none' : 'flex';
    if (this.onResize) this.onResize();
  }

  createTouchControls() {
    const container = document.createElement('div');
    container.className = 'touch-controls';
    container.style.cssText = 'position:absolute;bottom:22px;left:0;right:0;display:flex;justify-content:space-between;padding:0 24px;pointer-events:none;z-index:45;';
    document.getElementById('game-container').appendChild(container);

    // ---- joystick (left) ----
    const wrap = document.createElement('div');
    wrap.className = 'joystick';
    wrap.style.cssText = 'position:relative;width:120px;height:120px;touch-action:none;';
    const base = document.createElement('div');
    base.className = 'joystick-base';
    base.style.cssText = 'position:absolute;inset:0;background:rgba(255,255,255,0.10);border-radius:50%;border:1px solid rgba(255,255,255,0.20);backdrop-filter:blur(4px);';
    const knob = document.createElement('div');
    knob.className = 'joystick-knob';
    knob.style.cssText = 'position:absolute;width:52px;height:52px;left:34px;top:34px;background:rgba(255,255,255,0.55);border-radius:50%;border:2px solid rgba(255,255,255,0.8);backdrop-filter:blur(4px);transform:translate(-50%,-50%);user-select:none;';
    wrap.appendChild(base); wrap.appendChild(knob);
    container.appendChild(wrap);

    // ---- interact button (right) ----
    const btn = document.createElement('div');
    btn.className = 'interact-btn';
    btn.style.cssText = 'width:110px;height:110px;background:linear-gradient(135deg,#d9b36a,#c49a4f);border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#101820;font-weight:900;font-size:14px;letter-spacing:0.5px;border:3px solid rgba(255,255,255,0.3);box-shadow:0 6px 20px rgba(217,179,106,0.5);user-select:none;pointer-events:auto;touch-action:none;';
    btn.innerHTML = '<span style="font-size:26px;">&#x270d;</span><div class="label" style="font-size:11px;font-weight:700;text-transform:uppercase;opacity:0.9;">Interact</div>';
    container.appendChild(btn);

    const baseR = 56, knobR = 26, deadzone = 0.10;
    let active = false, vx = 0, vy = 0, pointerId = null;
    let targetVx = 0, targetVy = 0;

    const getXY = (e) => {
      const t = e.touches ? e.touches[0] : e;
      const r = base.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let dx = t.clientX - cx, dy = t.clientY - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const m = Math.min(dist, baseR);
      if (dist > 0) { dx = (dx / dist) * m; dy = (dy / dist) * m; }
      knob.style.transform = `translate(${dx - knobR}px, ${dy - knobR}px) translate(-50%,-50%)`;
      return { vx: dx / baseR, vy: -(dy / baseR) };
    };

    const start = (e) => {
      if (active) return;
      active = true;
      pointerId = e.pointerId;
      base.setPointerCapture(pointerId);
      e.preventDefault();
      const v = getXY(e);
      vx = v.vx; vy = v.vy; targetVx = v.vx; targetVy = v.vy;
      this.player.setJoystick(vx, vy);
    };
    const move = (e) => {
      if (!active || e.pointerId !== pointerId) return;
      e.preventDefault();
      const v = getXY(e);
      targetVx = v.vx; targetVy = v.vy;
    };
    const end = (e) => {
      if (active && e.pointerId === pointerId) {
        active = false; pointerId = null;
        try { base.releasePointerCapture(pointerId); } catch (_) {}
        vx = 0; vy = 0; targetVx = 0; targetVy = 0;
        knob.style.transform = 'translate(-50%,-50%)';
        this.player.setJoystick(0, 0);
      }
    };
    base.addEventListener('pointerdown', start, { passive: false });
    base.addEventListener('pointermove', move, { passive: false });
    base.addEventListener('pointerup', end);
    base.addEventListener('pointercancel', end);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);

    // smooth deadzone + reset drift
    const tick = () => {
      if (active) { vx = targetVx; vy = targetVy; }
      else {
        vx += (targetVx - vx) * 0.22; vy += (targetVy - vy) * 0.22;
        if (Math.abs(vx) < 0.02 && Math.abs(vy) < 0.02) { vx = 0; vy = 0; }
        const len = Math.sqrt(vx * vx + vy * vy);
        if (len > 0 && len < deadzone) { vx = 0; vy = 0; }
        if (vx !== 0 || vy !== 0) this.player.setJoystick(vx, vy);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);

    // ---- right-half camera look ----
    let lookActive = false, lookId = null, lastX = 0, lastY = 0;
    const lookStart = (e) => {
      if (lookActive || e.clientX < window.innerWidth * 0.5) return;
      lookActive = true; lookId = e.pointerId;
      lastX = e.clientX; lastY = e.clientY;
      try { e.target.setPointerCapture(lookId); } catch (_) {}
      e.preventDefault();
    };
    const lookMove = (e) => {
      if (!lookActive || e.pointerId !== lookId) return;
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      this.player.addCameraLook(dx, dy);
      e.preventDefault();
    };
    const lookEnd = (e) => {
      if (lookActive && e.pointerId === lookId) { lookActive = false; lookId = null; try { e.target.releasePointerCapture(lookId); } catch (_) {} }
    };
    document.getElementById('game-container').addEventListener('pointerdown', lookStart, { passive: false });
    document.getElementById('game-container').addEventListener('pointermove', lookMove, { passive: false });
    document.getElementById('game-container').addEventListener('pointerup', lookEnd);
    document.getElementById('game-container').addEventListener('pointercancel', lookEnd);

    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); btn.style.transform = 'scale(0.92)'; });
    btn.addEventListener('pointerup', (e) => { e.preventDefault(); btn.style.transform = ''; if (this.interactions) this.interactions.onInteractButton(); });
    btn.addEventListener('pointercancel', () => { btn.style.transform = ''; });
    btn.addEventListener('pointerleave', () => { btn.style.transform = ''; });

    this.touch = { base, knob };
  }

  // ---- compact journal styling for landscape ----
  styleJournal() {
    const card = document.querySelector('.journal-card');
    if (card) {
      card.style.cssText = 'max-width:560px;max-height:82vh;overflow:hidden;display:flex;flex-direction:column;';
      const panels = document.querySelectorAll('.journal-card .tab-panel');
      panels.forEach(p => { p.style.overflowY = 'auto'; p.style.maxHeight = '52vh'; });
      const entries = document.querySelectorAll('.journal-entry');
      entries.forEach(e => { e.style.padding = '10px 12px'; e.style.fontSize = '13px'; });
    }
  }
}
