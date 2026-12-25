import * as THREE from 'three';
import { World } from './world.js';
import { Player } from './player.js';
import { Interactions } from './interactions.js';
import { UI } from './ui.js';
import { storage } from './storage.js';

let scene, camera, renderer, world, player, interactions, ui;
let last = 0;
let started = false;
let introAngle = 0;

const container = document.getElementById('game-container');

function initThree() {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.3, 1200);
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.position = 'absolute';
  renderer.domElement.style.top = '0';
  renderer.domElement.style.left = '0';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  container.appendChild(renderer.domElement);
  window.addEventListener('resize', onResize);
}

function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  if (ui) ui.onRotate();
}

function startGame() {
  if (started) return;
  const state = storage.load();

  player = new Player({ camera, world, domElement: window });

  ui = new UI({ player, interactions: null, onStart: null });
  interactions = new Interactions({ scene, world, player, storage, ui });
  ui.interactions = interactions;

  interactions.init(state);
  ui.setProgress(state.progress.discoveriesCount);

  // snap camera behind player at spawn
  const sp = world.getSpawnPoint();
  player.position.copy(sp.position);
  player.yaw = sp.yaw;
  player.character.position.copy(sp.position);
  player.character.rotation.y = sp.yaw;
  player.update(0);

  started = true;

  // hide start screen, show HUD
  document.getElementById('start-screen').classList.remove('active');
  document.getElementById('start-screen').classList.add('hidden');
  document.getElementById('hud').style.display = 'flex';
}

function animate(t) {
  requestAnimationFrame(animate);
  const delta = Math.min((t - last) / 1000, 0.1);
  last = t;

  if (!started) {
    // gentle intro camera orbit over the sunlit island
    introAngle += delta * 0.35;
    const r = 70;
    camera.position.set(Math.sin(introAngle) * r, 28, Math.cos(introAngle) * r - 20);
    camera.lookAt(0, 6, 0);
  } else {
    world.update(delta);
    player.update(delta);
    interactions.update(delta);
  }

  renderer.render(scene, camera);
}

initThree();
// build the world immediately so the intro shows the sunlit island
world = new World({ scene });

// wire start button
document.getElementById('start-btn').addEventListener('click', startGame);

animate(0);
