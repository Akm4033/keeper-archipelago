import * as THREE from 'three';

// ============================================================================
// Player — visible third-person character + camera + input
// ============================================================================
export class Player {
  constructor({ camera, world, domElement }) {
    this.camera = camera;
    this.world = world;
    this.domElement = domElement;

    // state
    this.position = new THREE.Vector3(0, 0, 0);
    this.yaw = 0; // facing direction (radians), +Z is forward
    this.speed = 5.6;
    this.radius = 0.45;
    this.eyeHeight = 1.62;
    this.move = new THREE.Vector2(0, 0); // normalized input
    this.joystick = new THREE.Vector2(0, 0);
    this.key = new THREE.Vector2(0, 0);
    this.animTime = 0;
    this.moving = false;

    // camera follow settings
    this.camDist = 6.2;
    this.camHeight = 2.6;
    this.camLookAhead = 3.4;

    // spawn on beach, on terrain
    const spawn = new THREE.Vector3(-52, 0, 40);
    spawn.y = world.getHeight(spawn.x, spawn.z) + 0.9;
    this.position.copy(spawn);

    this.buildCharacter();
    this.bindKeyboard();
  }

  buildCharacter() {
    const group = new THREE.Group();
    group.position.copy(this.position);

    const skin = new THREE.MeshStandardMaterial({ color: 0xeac3a8, roughness: 0.9 });
    const shirt = new THREE.MeshStandardMaterial({ color: 0x3b6e8f, roughness: 0.9 });
    const pants = new THREE.MeshStandardMaterial({ color: 0x2b3a4a, roughness: 0.9 });
    const shoe = new THREE.MeshStandardMaterial({ color: 0x3d2b1f, roughness: 0.9 });

    // torso
    this.torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 0.3), shirt);
    this.torso.position.y = 1.05;
    this.torso.castShadow = true; this.torso.receiveShadow = true;
    group.add(this.torso);

    // head
    this.head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), skin);
    this.head.position.y = 1.62;
    this.head.castShadow = true;
    group.add(this.head);

    // hair cap
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 10), new THREE.MeshStandardMaterial({ color: 0x4a3728 }));
    hair.position.set(0, 1.66, 0.12);
    hair.scale.set(1, 0.9, 0.85);
    group.add(hair);

    // arms
    this.lArm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.7, 8), shirt);
    this.lArm.position.set(-0.34, 1.05, 0);
    this.lArm.castShadow = true;
    group.add(this.lArm);
    this.rArm = this.lArm.clone();
    this.rArm.position.set(0.34, 1.05, 0);
    group.add(this.rArm);

    // legs
    this.lLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.85, 8), pants);
    this.lLeg.position.set(-0.16, 0.57, 0);
    this.lLeg.castShadow = true;
    group.add(this.lLeg);
    this.rLeg = this.lLeg.clone();
    this.rLeg.position.set(0.16, 0.57, 0);
    group.add(this.rLeg);

    // feet
    this.lFoot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.4), shoe);
    this.lFoot.position.set(-0.16, 0.14, 0.08);
    this.lFoot.castShadow = true;
    group.add(this.lFoot);
    this.rFoot = this.lFoot.clone();
    this.rFoot.position.set(0.16, 0.14, 0.08);
    group.add(this.rFoot);

    this.character = group;
    this.world.scene.add(group);
  }

  bindKeyboard() {
    const on = (e, val) => {
      const k = e.code.toLowerCase();
      if (k === 'keyw' || k === 'arrowup')    this.key.y = val;
      if (k === 'keys' || k === 'arrowdown')  this.key.y = -val;
      if (k === 'keya' || k === 'arrowleft')  this.key.x = -val;
      if (k === 'keyd' || k === 'arrowright') this.key.x = val;
    };
    this.domElement.addEventListener('keydown', (e) => on(e, 1), { passive: false });
    this.domElement.addEventListener('keyup', (e) => on(e, 0), { passive: false });
    // prevent scroll on game keys
    this.domElement.addEventListener('keydown', (e) => {
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD'].includes(e.code)) e.preventDefault();
    }, { passive: false });
  }

  /** Called by UI touch joystick. vx/vy in [-1,1], screen space (right/up). */
  setJoystick(vx, vy) {
    this.joystick.set(vx, vy);
  }

  // resolve input direction in world space, relative to camera view
  resolveMoveDir() {
    const cam = this.camera;
    const forward = new THREE.Vector3();
    const right = new THREE.Vector3();
    cam.getWorldDirection(forward); forward.y = 0; forward.normalize();
    // camera-right vector perpendicular to forward
    right.crossVectors(forward, cam.up).normalize();

    const kx = this.key.x + this.joystick.x;
    const ky = this.key.y + this.joystick.y; // +1 = screen up = forward
    const move = new THREE.Vector3();
    move.addScaledVector(right, kx);
    move.addScaledVector(forward, ky);
    const len = move.length();
    if (len > 0) move.multiplyScalar(1 / len);
    this.move.set(move.x, move.z);
    return { move, len };
  }

  update(delta) {
    const { move, len } = this.resolveMoveDir();
    this.moving = len > 0.05;

    // facing: rotate toward movement direction
    if (this.moving) {
      const targetYaw = Math.atan2(move.x, move.z);
      // shortest angle diff
      let diff = targetYaw - this.yaw;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      this.yaw += diff * Math.min(1, delta * 5.5);
    }

    // move
    if (this.moving) {
      const dir = new THREE.Vector3(move.x, 0, move.z);
      dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
      const step = dir.multiplyScalar(this.speed * delta);
      const next = this.position.clone().add(step);
      // keep inside terrain bounds
      const bound = this.world.size * 0.42;
      next.x = THREE.MathUtils.clamp(next.x, -bound, bound);
      next.z = THREE.MathUtils.clamp(next.z, -bound, bound);

      // object collision (radius push-back)
      let resolved = next.clone();
      for (const col of this.world.collisions) {
        if (!col.block) continue;
        const dx = resolved.x - col.center.x;
        const dz = resolved.z - col.center.z;
        const d = Math.sqrt(dx * dx + dz * dz);
        const minD = col.radius + this.radius;
        if (d < minD && d > 0) {
          const push = minD - d;
          resolved.x += (dx / d) * push * 0.6;
          resolved.z += (dz / d) * push * 0.6;
        }
      }
      this.position.copy(resolved);
    }

    // clamp to terrain height (feet on ground)
    const ground = this.world.getHeight(this.position.x, this.position.z);
    this.position.y = ground + 0.9;

    // character mesh transform + animation
    this.character.position.copy(this.position);
    this.character.rotation.y = this.yaw;
    this.animate(delta);

    // camera follow
    this.updateCamera(delta);
  }

  animate(delta) {
    if (this.moving) {
      this.animTime += delta * 7;
      const bob = Math.sin(this.animTime) * 0.045;
      this.torso.position.y = 1.05 + bob;
      this.head.position.y = 1.62 + bob;
      // leg swing
      const swing = Math.sin(this.animTime * 2) * 0.35;
      this.lLeg.rotation.x = swing;
      this.rLeg.rotation.x = -swing;
      this.lFoot.rotation.x = swing * 0.6;
      this.rFoot.rotation.x = -swing * 0.6;
      // arm swing opposite
      const aswing = Math.sin(this.animTime * 2 + Math.PI) * 0.5;
      this.lArm.rotation.z = aswing;
      this.rArm.rotation.z = -aswing;
      this.lArm.position.z = Math.sin(this.animTime) * 0.05;
      this.rArm.position.z = Math.sin(this.animTime + Math.PI) * 0.05;
    } else {
      // idle breath
      const t = this.animTime;
      this.animTime += delta * 2;
      const breath = Math.sin(t * 2.5) * 0.018;
      this.torso.position.y = 1.05 + breath;
      this.head.position.y = 1.62 + breath;
      this.head.rotation.x = Math.sin(t) * 0.03;
      this.lArm.rotation.z = Math.sin(t + 2) * 0.08;
      this.rArm.rotation.z = Math.sin(t - 2) * 0.08;
      this.lLeg.rotation.x = 0; this.rLeg.rotation.x = 0;
    }
  }

  updateCamera(delta) {
    const cam = this.camera;
    const forward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const target = this.position.clone()
      .add(new THREE.Vector3(0, this.eyeHeight, 0))
      .addScaledVector(forward, -this.camDist)
      .add(new THREE.Vector3(0, this.camHeight, 0));
    cam.position.lerp(target, Math.min(1, delta * 7));

    const look = this.position.clone()
      .add(new THREE.Vector3(0, 1.0, 0))
      .addScaledVector(forward, this.camLookAhead);
    cam.lookAt(look);
  }
}
