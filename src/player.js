import * as THREE from 'three';

export class Player {
  constructor({ camera, world, domElement }) {
    this.camera = camera;
    this.world = world;
    this.domElement = domElement;

    this.speed = 5.6;
    this.radius = 0.45;
    this.eyeHeight = 1.55;
    this.camDist = 7;
    this.camHeight = 3.2;
    this.camYaw = 0;
    this.camPitch = -0.25;
    this.move = new THREE.Vector2(0, 0);
    this.joystick = new THREE.Vector2(0, 0);
    this.key = new THREE.Vector2(0, 0);
    this.animTime = 0;

    const sp = world.getSpawnPoint();
    this.position = sp.position.clone();
    this.yaw = sp.yaw;

    this.buildCharacter();
    this.bindKeyboard();
  }

  buildCharacter() {
    const g = new THREE.Group();
    g.position.copy(this.position);
    const skin = new THREE.MeshStandardMaterial({ color: 0xeac3a8, roughness: 0.9 });
    const shirt = new THREE.MeshStandardMaterial({ color: 0x3b6e8f, roughness: 0.9 });
    const pants = new THREE.MeshStandardMaterial({ color: 0x2b3a4a, roughness: 0.9 });
    const shoe = new THREE.MeshStandardMaterial({ color: 0x3d2b1f, roughness: 0.9 });
    const hat = new THREE.MeshStandardMaterial({ color: 0x5d4037, roughness: 0.9 });
    const pack = new THREE.MeshStandardMaterial({ color: 0x4a3728, roughness: 0.9 });

    this.torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 0.32), shirt);
    this.torso.position.y = 1.05; this.torso.castShadow = this.torso.receiveShadow = true; g.add(this.torso);

    const packM = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.62, 0.22), pack);
    packM.position.set(0.17, 1.05, -0.22); packM.castShadow = true; g.add(packM);

    this.head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), skin);
    this.head.position.y = 1.62; this.head.castShadow = true; g.add(this.head);
    const hatM = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.18, 12), hat);
    hatM.position.y = 1.82; hatM.rotation.x = 0.05; g.add(hatM);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 12), hat);
    brim.position.y = 1.76; g.add(brim);

    this.lArm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.7, 8), shirt);
    this.lArm.position.set(-0.34, 1.05, 0); this.lArm.castShadow = true; g.add(this.lArm);
    this.rArm = this.lArm.clone(); this.rArm.position.set(0.34, 1.05, 0); g.add(this.rArm);

    this.lLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.85, 8), pants);
    this.lLeg.position.set(-0.16, 0.57, 0); this.lLeg.castShadow = true; g.add(this.lLeg);
    this.rLeg = this.lLeg.clone(); this.rLeg.position.set(0.16, 0.57, 0); g.add(this.rLeg);
    this.lFoot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.42), shoe);
    this.lFoot.position.set(-0.16, 0.14, 0.08); this.lFoot.castShadow = true; g.add(this.lFoot);
    this.rFoot = this.lFoot.clone(); this.rFoot.position.set(0.16, 0.14, 0.08); g.add(this.rFoot);

    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25 }));
    this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.y = 0.02; g.add(this.shadow);

    this.character = g;
    this.world.scene.add(g);
  }

  bindKeyboard() {
    const on = (e, val) => {
      const k = e.code;
      if (k === 'KeyW' || k === 'ArrowUp') this.key.y = val;
      if (k === 'KeyS' || k === 'ArrowDown') this.key.y = -val;
      if (k === 'KeyA' || k === 'ArrowLeft') this.key.x = -val;
      if (k === 'KeyD' || k === 'ArrowRight') this.key.x = val;
    };
    this.domElement.addEventListener('keydown', e => on(e, 1), { passive: false });
    this.domElement.addEventListener('keyup', e => on(e, 0), { passive: false });
    this.domElement.addEventListener('keydown', e => { if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD'].includes(e.code)) e.preventDefault(); }, { passive: false });
  }

  setJoystick(x, y) { this.joystick.set(x, y); }

  addCameraLook(dx, dy) {
    this.camYaw += dx * 0.0014;
    this.camPitch = Math.max(-1.1, Math.min(0.5, this.camPitch + dy * 0.0014));
  }

  update(d) {
    const cam = this.camera;
    const fwd = new THREE.Vector3(); const rgt = new THREE.Vector3();
    cam.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    rgt.crossVectors(fwd, cam.up).normalize();

    const kx = this.key.x + this.joystick.x;
    const ky = this.key.y + this.joystick.y;
    const move = new THREE.Vector3().addScaledVector(rgt, kx).addScaledVector(fwd, ky);
    const len = move.length();
    this.moving = len > 0.05;
    if (len > 0) move.multiplyScalar(1 / len);
    this.move.set(move.x, move.z);

    if (this.moving) {
      const targetYaw = Math.atan2(move.x, move.z);
      let diff = targetYaw - this.yaw;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      this.yaw += diff * Math.min(1, d * 6);
      const step = move.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw).multiplyScalar(this.speed * d);
      let next = this.position.clone().add(step);
      const bound = this.world.size * 0.42;
      next.x = THREE.MathUtils.clamp(next.x, -bound, bound);
      next.z = THREE.MathUtils.clamp(next.z, -bound, bound);
      for (const c of this.world.collisions) {
        if (!c.block) continue;
        const dx = next.x - c.center.x, dz = next.z - c.center.z;
        const dd = Math.sqrt(dx * dx + dz * dz);
        const minD = c.radius + this.radius;
        if (dd < minD && dd > 0) { const p = minD - dd; next.x += (dx / dd) * p * 0.6; next.z += (dz / dd) * p * 0.6; }
      }
      this.position.copy(next);
    }

    this.position.y = this.world.getHeight(this.position.x, this.position.z) + 0.9;

    this.character.position.copy(this.position);
    this.character.rotation.y = this.yaw;
    this.animate(d);

    // camera orbit
    const pitchVec = new THREE.Vector3(Math.sin(this.camYaw) * Math.cos(this.camPitch), Math.sin(this.camPitch), Math.cos(this.camYaw) * Math.cos(this.camPitch));
    const target = this.position.clone().add(new THREE.Vector3(0, this.eyeHeight, 0)).addScaledVector(pitchVec, -this.camDist).add(new THREE.Vector3(0, this.camHeight, 0));
    cam.position.lerp(target, Math.min(1, d * 7));
    cam.lookAt(this.position.clone().add(new THREE.Vector3(0, 1.0, 0)));
  }

  animate(d) {
    if (this.moving) {
      this.animTime += d * 8;
      const bob = Math.sin(this.animTime) * 0.05;
      this.torso.position.y = 1.05 + bob;
      this.head.position.y = 1.62 + bob;
      const swing = Math.sin(this.animTime * 2) * 0.5;
      this.lLeg.rotation.x = swing; this.rLeg.rotation.x = -swing;
      this.lFoot.rotation.x = swing * 0.7; this.rFoot.rotation.x = -swing * 0.7;
      this.lArm.rotation.z = -swing; this.rArm.rotation.z = swing;
      this.torso.rotation.z = Math.sin(this.animTime) * 0.06;
    } else {
      this.animTime += d * 2.5;
      const br = Math.sin(this.animTime) * 0.018;
      this.torso.position.y = 1.05 + br;
      this.head.position.y = 1.62 + br;
      this.head.rotation.x = Math.sin(this.animTime) * 0.03;
      this.lArm.rotation.z = Math.sin(this.animTime + 2) * 0.08;
      this.rArm.rotation.z = Math.sin(this.animTime - 2) * 0.08;
      this.lLeg.rotation.x = 0; this.rLeg.rotation.x = 0;
    }
  }
}
