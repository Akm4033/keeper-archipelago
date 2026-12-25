import * as THREE from 'three';
import { World } from './world.js';
import { Player } from './player.js';
import { Interactions } from './interactions.js';
import { UI } from './ui.js';
import { storage } from './storage.js';

let scene, camera, renderer, world, player, interactions, ui;
let last = 0;
let started = false;

const container = document.getElementById('game-container');

function initThree() {
  scene = new THREE.Scene();

  camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.3, 1200);
  // attractive opening view over the island
  camera.position.set(-80, 26, -58);
  camera.lookAt(-40, 6, 20);

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(window.innerWidth, window.innerHeight);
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
  const state = storage.load();

  world = new World({ scene });
  player = new Player({ camera, world, domElement: window });

  ui = new UI({ player, interactions: null, onStart: null });
  interactions = new Interactions({ scene, world, player, storage, ui });
  ui.interactions = interactions;

  interactions.init(state);
  ui.setProgress(state.progress.discoveriesCount);

  started = true;
}

function animate(t) {
  requestAnimationFrame(animate);
  const delta = Math.min((t - last) / 1000, 0.1);
  last = t;

  if (started) {
    world.update(delta);
    player.update(delta);
    interactions.update(delta);
  }

  renderer.render(scene, camera);
}

initThree();
startGame();
animate(0);
