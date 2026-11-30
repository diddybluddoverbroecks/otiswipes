import * as THREE from 'three';
import { createPlayerRig, createMinionRig } from './entities.js';
import { buildSchoolMap } from './map.js';
import { GloppyNutellaPhysics } from './physics.js';

// ==========================================
// 1. SCENE, RENDERER & LIGHTING
// ==========================================
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0f1318);
scene.fog = new THREE.FogExp2(0x0f1318, 0.018);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 150);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
document.body.appendChild(renderer.domElement);

const { colliders, toiletLight } = buildSchoolMap(scene);
const physics = new GloppyNutellaPhysics(scene, colliders);

// ==========================================
// 2. PLAYER STATE & CONTROLLER
// ==========================================
let playerRig = createPlayerRig('blondini');
scene.add(playerRig.root);

const player = {
  group: playerRig.root,
  rig: playerRig,
  hp: 100,
  maxHp: 100,
  character: 'blondini',
  vel: new THREE.Vector3(),
  verticalVelocity: 0,
  yaw: 0,
  pitch: 0.18,
  isSprinting: false,
  isSliding: false,
  slideTimer: 0,
  slideDir: new THREE.Vector3(),
  slideJumpSpeed: 0,
  isFlying: false,
  stompTimer: 0,
  rocketTimer: 0,
  specialCharge: 100,
  tacos: 3,
  abilityCooldown: 0,
  isADS: false,
  hasNutella: true,
  isReloading: false,
  reloadTimer: 0,
  slapTimer: 0,
  walkCycle: 0
};

// Spawn in the School Toilets
player.group.position.set(0, 0, 8.5);

// Dynamic rim light follows the selected player character.
let playerRimLight = new THREE.PointLight(0xfff7ed, 3.2, 9);
playerRimLight.position.set(0.6, 2.2, 0.6);
player.group.add(playerRimLight);

let selectedCharacter = 'blondini';
let gameStarted = false;
const characterSelect = document.getElementById('character-select');
const spawnButton = document.getElementById('spawn-btn');
const playerNameInput = document.getElementById('player-name-input');
const characterCards = [...document.querySelectorAll('.character-card')];

function setCharacter(character) {
  selectedCharacter = character;
  player.character = character;
  const oldPosition = player.group.position.clone();
  scene.remove(player.group);
  playerRig = createPlayerRig(character);
  player.group = playerRig.root;
  player.rig = playerRig;
  player.group.position.copy(oldPosition);
  scene.add(player.group);
  playerRimLight = new THREE.PointLight(character === 'teo' ? 0x8deaff : 0xfff7ed, 3.2, 9);
  playerRimLight.position.set(0.6, 2.2, 0.6);
  player.group.add(playerRimLight);
  const names = { blondini: 'BLONDINI ROCKET', stinklo: 'STINKLO TACOS', teo: 'TEO ASCENSION' };
  document.getElementById('special-name').textContent = names[character];
  document.getElementById('taco-count').classList.toggle('hidden', character !== 'stinklo');
  document.getElementById('control-rows').innerHTML = character === 'blondini'
    ? '<div class="control-row"><kbd>W A S D</kbd><span>Move</span></div><div class="control-row"><kbd>SHIFT</kbd><span>Sprint</span></div><div class="control-row"><kbd>C → SPACE</kbd><span>Slide-jump</span></div><div class="control-row"><kbd>LMB / RMB+LMB</kbd><span>Wipe / jar</span></div><div class="control-row"><kbd>D</kbd><span>Rocket (charged)</span></div>'
    : character === 'stinklo'
      ? '<div class="control-row"><kbd>W A S D</kbd><span>Move</span></div><div class="control-row"><kbd>SHIFT · C → SPACE</kbd><span>Sprint · slide-jump</span></div><div class="control-row"><kbd>LMB</kbd><span>Breath (taco)</span></div><div class="control-row"><kbd>RMB</kbd><span>Weee heal (taco)</span></div><div class="control-row"><kbd>E</kbd><span>Area blast (taco)</span></div>'
      : '<div class="control-row"><kbd>W A S D</kbd><span>Move</span></div><div class="control-row"><kbd>SPACE × 2</kbd><span>Toggle flight</span></div><div class="control-row"><kbd>LMB</kbd><span>Light rays</span></div><div class="control-row"><kbd>RMB</kbd><span>Sky slam</span></div><div class="control-row"><kbd>C → SPACE</kbd><span>Slide-jump</span></div>';
}

for (const card of characterCards) {
  card.addEventListener('click', () => {
    characterCards.forEach((item) => item.classList.toggle('selected', item === card));
    setCharacter(card.dataset.character);
    spawnButton.textContent = `SPAWN AS ${card.querySelector('strong').textContent.toUpperCase()}`;
  });
}

setCharacter('blondini');
document.querySelector('#control-rows .control-row:last-child').innerHTML = '<kbd>D x2</kbd><span>Rocket (charged)</span>';

// Parabolic Throw Trajectory Line (Visible in ADS)
const arcPoints = [];
for (let i = 0; i < 24; i++) arcPoints.push(new THREE.Vector3());
const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPoints);
const arcMat = new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.75 });
const trajectoryLine = new THREE.Line(arcGeo, arcMat);
trajectoryLine.visible = false;
scene.add(trajectoryLine);

// ==========================================
// 3. ENEMIES (COILY MINIONS) & PRINCIPAL BOSS
// ==========================================
const enemies = [];
const tacoPickups = [];
let boss = null;
let bossActive = false;
let nextEnemyId = 0;

function spawnMinion(x, z) {
  const rig = createMinionRig(false);
  rig.group.position.set(x, 0, z);
  scene.add(rig.group);
  enemies.push({
    ...rig,
    networkEnemyId: nextEnemyId++,
    hp: 3, // Takes 3 slaps to kill
    maxHp: 3,
    dead: false,
    walkCycle: Math.random() * 6,
    attackCooldown: 0,
    knockback: new THREE.Vector3()
  });
}

function spawnPrincipalBoss() {
  const rig = createMinionRig(true);
  rig.group.position.set(0, 0, -70);
  scene.add(rig.group);
  boss = {
    ...rig,
    hp: 45,
    maxHp: 45,
    dead: false,
    walkCycle: 0,
    spitCooldown: 2.2,
    summonedWave: false,
    knockback: new THREE.Vector3()
  };
}

function populateLevel() {
  // Corridor Wave
  spawnMinion(-3.5, -10);
  spawnMinion(3.5, -13);
  spawnMinion(-2.5, -20);
  spawnMinion(2.8, -24);
  spawnMinion(0, -28);

  // Cafeteria Swarm
  spawnMinion(-9, -36);
  spawnMinion(9, -36);
  spawnMinion(-4, -43);
  spawnMinion(4, -43);
  spawnMinion(-10, -49);
  spawnMinion(10, -49);
  spawnMinion(0, -51);

  spawnPrincipalBoss();
}

function createTacoPickup(x, z) {
  const group = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.09, 6, 14, Math.PI), new THREE.MeshStandardMaterial({ color: 0xe6ac4e, roughness: 0.66, side: THREE.DoubleSide }));
  shell.rotation.z = Math.PI;
  shell.rotation.x = Math.PI / 2;
  group.add(shell);
  const filling = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshStandardMaterial({ color: 0x5d9d59, roughness: 0.8 }));
  filling.position.set(0, 0.03, -0.02);
  group.add(filling);
  group.position.set(x, 0.55, z);
  scene.add(group);
  tacoPickups.push({ group, x, z, active: true, respawnTimer: 0, phase: Math.random() * Math.PI * 2 });
}

populateLevel();
createTacoPickup(-7, -39);
createTacoPickup(7, -47);
createTacoPickup(0, -63);
createTacoPickup(0, -29);

// ==========================================
// 4. INPUT HANDLING & POINTER LOCK
// ==========================================
const keys = {};
let isLocked = false;
let lastJumpTap = 0;
let lastSpecialTap = 0;
let networkSocket = null;
let networkId = null;
let networkTimer = 0;
const remotePlayers = new Map();

const endScreen = document.getElementById('end-screen');
const restartBtn = document.getElementById('restart-btn');
const crosshair = document.getElementById('crosshair');

// The level starts as soon as it loads. Clicking the view only captures the
// mouse so look controls work without an extra start screen.
renderer.domElement.tabIndex = 0;
renderer.domElement.setAttribute('aria-label', 'Game view. Click to capture the mouse.');
renderer.domElement.addEventListener('click', () => {
  if (gameStarted && !isLocked && player.hp > 0 && !boss?.dead) {
    const lockRequest = document.body.requestPointerLock?.();
    if (lockRequest?.catch) lockRequest.catch(() => {});
  }
});

spawnButton.addEventListener('click', () => {
  gameStarted = true;
  characterSelect.classList.add('hidden');
  connectMultiplayer();
  const lockRequest = document.body.requestPointerLock?.();
  if (lockRequest?.catch) lockRequest.catch(() => {});
});

function addRemotePlayer(data) {
  if (!data?.id || data.id === networkId || remotePlayers.has(data.id)) return;
  const rig = createPlayerRig(data.character || 'blondini');
  scene.add(rig.root);
  const labelCanvas = document.createElement('canvas');
  labelCanvas.width = 256;
  labelCanvas.height = 64;
  const ctx = labelCanvas.getContext('2d');
  ctx.fillStyle = 'rgba(10, 15, 18, 0.78)';
  ctx.roundRect(8, 10, 240, 44, 18);
  ctx.fill();
  ctx.fillStyle = '#f3eee1';
  ctx.font = 'bold 24px Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(data.name || 'Player').slice(0, 16), 128, 40);
  const labelTexture = new THREE.CanvasTexture(labelCanvas);
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture, transparent: true, depthTest: false }));
  label.scale.set(1.8, 0.45, 1);
  label.position.set(0, 2.65, 0);
  rig.root.add(label);
  const record = { rig, labelTexture, targetPosition: new THREE.Vector3(), targetYaw: 0, character: data.character || 'blondini' };
  record.walkCycle = Math.random() * 4;
  remotePlayers.set(data.id, record);
  updateRemotePlayer(data);
  updatePlayerCount();
}

function updateRemotePlayer(data) {
  if (!data?.id || data.id === networkId) return;
  if (!remotePlayers.has(data.id)) addRemotePlayer(data);
  const remote = remotePlayers.get(data.id);
  if (!remote) return;
  if (data.character && data.character !== remote.character) {
    scene.remove(remote.rig.root);
    remote.rig = createPlayerRig(data.character);
    remote.rig.root.add(new THREE.Sprite(new THREE.SpriteMaterial({ map: remote.labelTexture, transparent: true, depthTest: false })));
    const label = remote.rig.root.children[remote.rig.root.children.length - 1];
    label.scale.set(1.8, 0.45, 1);
    label.position.set(0, 2.65, 0);
    scene.add(remote.rig.root);
    remote.character = data.character;
  }
  remote.targetPosition.set(Number(data.x) || 0, Number(data.y) || 0, Number(data.z) || 0);
  remote.targetYaw = Number(data.yaw) || 0;
}

function updatePlayerCount() {
  document.getElementById('player-count').textContent = String(remotePlayers.size + 1);
}

function connectMultiplayer() {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const socket = new WebSocket(`${protocol}//${location.host}/multiplayer`);
  networkSocket = socket;
  socket.addEventListener('open', () => {
    document.getElementById('network-status').textContent = 'ONLINE';
    socket.send(JSON.stringify({ type: 'join', name: playerNameInput.value.trim() || 'Player', character: player.character }));
  });
  socket.addEventListener('message', (event) => {
    let message;
    try { message = JSON.parse(event.data); } catch { return; }
    if (message.type === 'welcome') {
      networkId = message.id;
      (message.players || []).forEach(addRemotePlayer);
    } else if (message.type === 'joined') {
      networkId = message.id;
      if (message.player) player.group.position.set(message.player.x, message.player.y, message.player.z);
    } else if (message.type === 'player-joined' || message.type === 'player-state') {
      updateRemotePlayer(message.player);
    } else if (message.type === 'player-action') {
      handleRemoteAction(message.action, message.player);
    } else if (message.type === 'player-left') {
      const remote = remotePlayers.get(message.id);
      if (remote) {
        scene.remove(remote.rig.root);
        remote.labelTexture.dispose();
        remotePlayers.delete(message.id);
        updatePlayerCount();
      }
    }
  });
  socket.addEventListener('close', () => { document.getElementById('network-status').textContent = 'OFFLINE'; });
  socket.addEventListener('error', () => { document.getElementById('network-status').textContent = 'OFFLINE'; });
}

restartBtn.addEventListener('click', () => {
  location.reload();
});

document.addEventListener('pointerlockchange', () => {
  isLocked = document.pointerLockElement === document.body;
});

window.addEventListener('keydown', (e) => {
  if (!gameStarted || e.repeat) return;
  keys[e.code] = true;

  // A slide is only available from a sprint; jumping during it converts its momentum into a launch.
  if ((e.code === 'KeyC' || e.code === 'ControlLeft') && !player.isSliding && keys['ShiftLeft'] && player.hp > 0 && !boss?.dead) {
    const moveDir = getDesiredMoveDir();
    if (moveDir.lengthSq() > 0.01) {
      player.isSliding = true;
      player.slideTimer = 0.72;
      player.slideDir.copy(moveDir).normalize();
    }
  }

  if (e.code === 'Space') {
    const now = performance.now();
    if (player.character === 'teo' && now - lastJumpTap < 360) {
      player.isFlying = !player.isFlying;
      player.verticalVelocity = 0;
    } else if (player.isSliding) {
      player.isSliding = false;
      player.slideJumpSpeed = 15;
      player.verticalVelocity = 12;
    } else if (player.group.position.y <= 0.02 && !player.isFlying) {
      player.verticalVelocity = 7;
    }
    lastJumpTap = now;
  }

  // D is also the right strafe key, so a deliberate double tap activates Blondini's charged rush.
  if (e.code === 'KeyD' && player.character === 'blondini' && player.specialCharge >= 100 && performance.now() - lastSpecialTap < 360) {
    activateBlondiniRocket();
    lastSpecialTap = 0;
  } else if (e.code === 'KeyD') {
    lastSpecialTap = performance.now();
  }

  if (e.code === 'KeyE' && player.character === 'stinklo') useStinkloBlast();

  // Reload trigger (R)
  if (e.code === 'KeyR' && player.character === 'blondini' && !player.hasNutella && !player.isReloading && player.hp > 0 && !boss?.dead) {
    startTrouserWipeReload();
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

window.addEventListener('mousemove', (e) => {
  if (!gameStarted || player.hp <= 0 || boss?.dead) return;
  if (!isLocked && e.target !== renderer.domElement) return;
  const sensitivity = player.isADS ? 0.0014 : 0.0022;
  player.yaw -= e.movementX * sensitivity;
  player.pitch = Math.max(-0.45, Math.min(0.75, player.pitch + e.movementY * sensitivity));
});

window.addEventListener('mousedown', (e) => {
  if (!gameStarted || player.hp <= 0 || boss?.dead || (!isLocked && e.target !== renderer.domElement)) return;

  if (e.button === 2) {
    if (player.character === 'stinklo') useStinkloHeal();
    else if (player.character === 'teo') useTeoSlam();
    else {
      player.isADS = true;
      crosshair.classList.add('ads');
    }
  } else if (e.button === 0) {
    if (player.character === 'stinklo') useStinkloBreath();
    else if (player.character === 'teo') useTeoLightRay();
    else if (player.isADS) {
      throwNutellaTissue();
    } else {
      performMeleeSlap();
    }
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 2 && player.character === 'blondini') {
    player.isADS = false;
    crosshair.classList.remove('ads');
    trajectoryLine.visible = false;
  }
});

window.addEventListener('contextmenu', (e) => e.preventDefault());

// ==========================================
// 5. COMBAT & RELOAD ACTIONS
// ==========================================
function startTrouserWipeReload() {
  player.isReloading = true;
  player.reloadTimer = 1.15;
  // Pull clean white tissue from pocket
  player.rig.tissueMesh.visible = true;
  player.rig.tissueMat.map = player.rig.cleanTex;
  player.rig.tissueMat.needsUpdate = true;
  player.rig.hangingDrop.visible = false;
  updateTissueHUD();
}

function getThrowVelocity() {
  const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw);
  const upBoost = Math.max(0.12, 0.35 - player.pitch * 0.65);
  return forward.multiplyScalar(22).add(new THREE.Vector3(0, upBoost * 18, 0));
}

function throwNutellaTissue() {
  if (!player.hasNutella || player.isReloading) {
    if (!player.hasNutella && !player.isReloading) startTrouserWipeReload();
    return;
  }

  player.hasNutella = false;
  player.rig.tissueMesh.visible = false;
  player.slapTimer = 0.28;
  updateTissueHUD();

  const spawnPos = player.group.position.clone().add(new THREE.Vector3(0, 1.45, 0));
  const rightOffset = new THREE.Vector3(0.35, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw);
  spawnPos.add(rightOffset);

  physics.spawnTissueProjectile(spawnPos, getThrowVelocity(), false);
}

function consumeTaco() {
  if (player.tacos <= 0 || player.abilityCooldown > 0) return false;
  player.tacos -= 1;
  player.abilityCooldown = 0.35;
  document.getElementById('taco-count').textContent = `🌮 × ${player.tacos}`;
  return true;
}

function broadcastAction(action) {
  if (networkSocket?.readyState === WebSocket.OPEN) networkSocket.send(JSON.stringify({ type: 'action', action }));
}

function blastEnemies(center, radius, bossDamage = 0) {
  const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw);
  for (const enemy of enemies) {
    if (enemy.dead || enemy.group.position.distanceTo(center) > radius) continue;
    damageEnemy(enemy, enemy.isBoss ? bossDamage : enemy.hp, forward, true);
  }
  if (boss && !boss.dead && boss.group.position.distanceTo(center) <= radius && bossDamage > 0 && !enemies.includes(boss)) {
    damageEnemy(boss, bossDamage, forward, true);
  }
  physics.spawnGloppySplash(center.clone().add(new THREE.Vector3(0, 0.15, 0)), new THREE.Vector3(0, 1, 0), 32, 1.6);
}

function useStinkloBreath() {
  if (player.character !== 'stinklo' || !consumeTaco()) return;
  const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw);
  for (const enemy of enemies) {
    if (enemy.dead) continue;
    const delta = enemy.group.position.clone().sub(player.group.position);
    const distance = delta.length();
    if (distance < 7 && forward.dot(delta.normalize()) > 0.65) damageEnemy(enemy, enemy.isBoss ? 4 : 1.2, forward, true);
  }
  const breath = new THREE.Mesh(new THREE.ConeGeometry(1.15, 5.8, 18, 1, true), new THREE.MeshBasicMaterial({ color: 0x8fcb71, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
  breath.position.copy(player.group.position).add(new THREE.Vector3(0, 1.25, 0)).addScaledVector(forward, 3.2);
  breath.rotation.x = -Math.PI / 2;
  scene.add(breath);
  setTimeout(() => { scene.remove(breath); breath.geometry.dispose(); breath.material.dispose(); }, 260);
  broadcastAction('breath');
}

function useStinkloHeal() {
  if (player.character !== 'stinklo' || !consumeTaco()) return;
  player.hp = Math.min(player.maxHp, player.hp + 25);
  document.getElementById('hp-fill').style.width = `${player.hp}%`;
  broadcastAction('heal');
}

function useStinkloBlast() {
  if (player.character !== 'stinklo' || !consumeTaco()) return;
  blastEnemies(player.group.position.clone(), 13, 18);
  broadcastAction('stinklo-blast');
}

function useTeoLightRay() {
  if (player.character !== 'teo' || player.abilityCooldown > 0) return;
  player.abilityCooldown = 0.24;
  const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw);
  const centerOrigin = player.group.position.clone().add(new THREE.Vector3(0, 1.35, 0));
  for (const enemy of enemies) {
    if (enemy.dead) continue;
    const delta = enemy.group.position.clone().add(new THREE.Vector3(0, 1, 0)).sub(centerOrigin);
    if (delta.length() < 28 && forward.dot(delta.normalize()) > 0.94) damageEnemy(enemy, enemy.isBoss ? 12 : enemy.hp, forward, true);
  }
  for (const origin of [
    player.group.position.clone().add(new THREE.Vector3(0.4, 1.45, 0)),
    player.group.position.clone().add(new THREE.Vector3(-0.4, 1.45, 0))
  ]) {
    const target = origin.clone().addScaledVector(forward, 28);
    const ray = new THREE.Line(new THREE.BufferGeometry().setFromPoints([origin, target]), new THREE.LineBasicMaterial({ color: 0x9ff4ff, transparent: true, opacity: 0.95 }));
    scene.add(ray);
    setTimeout(() => { scene.remove(ray); ray.geometry.dispose(); ray.material.dispose(); }, 130);
  }
}

function useTeoSlam() {
  if (player.character !== 'teo' || player.stompTimer > 0 || player.abilityCooldown > 0) return;
  player.abilityCooldown = 1.1;
  player.stompTimer = 0.85;
  player.verticalVelocity = 15;
  broadcastAction('teo-slam');
}

function activateBlondiniRocket() {
  if (player.character !== 'blondini' || player.specialCharge < 100) return;
  player.specialCharge = 0;
  player.rocketTimer = 1.15;
  player.verticalVelocity = 8;
  const direction = getDesiredMoveDir();
  if (direction.lengthSq() < 0.01) direction.set(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw);
  player.slideDir.copy(direction.normalize());
  player.slideJumpSpeed = 22;
}

function handleRemoteAction(action, remote) {
  if (!remote || remote.id === networkId) return;
  const center = new THREE.Vector3(remote.x, remote.y || 0, remote.z);
  if (action === 'heal' && player.group.position.distanceTo(center) < 8) {
    player.hp = Math.min(player.maxHp, player.hp + 25);
    document.getElementById('hp-fill').style.width = `${player.hp}%`;
  } else if (action === 'stinklo-blast') {
    blastEnemies(center, 13, 18);
  } else if (action === 'teo-slam') {
    blastEnemies(center, 12, 14);
  } else if (action === 'breath') {
    const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), remote.yaw || 0);
    for (const enemy of enemies) {
      if (enemy.dead) continue;
      const delta = enemy.group.position.clone().sub(center);
      if (delta.length() < 7 && forward.dot(delta.normalize()) > 0.65) damageEnemy(enemy, enemy.isBoss ? 4 : 1.2, forward, true);
    }
  }
}

function performMeleeSlap() {
  if (player.slapTimer > 0 || player.isReloading) return;
  player.slapTimer = 0.34;

  const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw);
  const slapOrigin = player.group.position.clone().add(new THREE.Vector3(0, 1.1, 0));
  const dmg = player.hasNutella ? 1 : 0.5;

  // Check Minions in frontal cone
  for (const enemy of enemies) {
    if (enemy.dead) continue;
    const toEnemy = enemy.group.position.clone().sub(player.group.position);
    const dist = toEnemy.length();
    if (dist < 2.6) {
      toEnemy.normalize();
      if (forward.dot(toEnemy) > 0.35) {
        damageEnemy(enemy, dmg, forward);
        if (player.hasNutella) {
          physics.spawnGloppySplash(
            enemy.group.position.clone().add(new THREE.Vector3(0, 1.2, 0)),
            forward.clone().negate(),
            10,
            0.8
          );
        }
      }
    }
  }

  // Check Boss
  if (boss && !boss.dead) {
    const toBoss = boss.group.position.clone().sub(player.group.position);
    if (toBoss.length() < 3.6 && forward.dot(toBoss.normalize()) > 0.3) {
      damageEnemy(boss, dmg, forward);
      if (player.hasNutella) {
        physics.spawnGloppySplash(
          boss.group.position.clone().add(new THREE.Vector3(0, 2.0, 0)),
          forward.clone().negate(),
          14,
          1.1
        );
      }
    }
  }
}

function damageEnemy(target, amount, knockDir, ranged = false) {
  if (target.dead) return;
  target.hp -= amount;
  target.knockback.copy(knockDir).multiplyScalar(target.isBoss ? 2.5 : 7.5);
  if (ranged && !target.isBoss && target.rigRoot) {
    target.knockedDown = true;
    target.gettingUp = false;
    target.knockdownTimer = 1.25;
  }

  if (target.hp <= 0) {
    target.dead = true;
    target.hp = 0;
    physics.spawnGloppySplash(
      target.group.position.clone().add(new THREE.Vector3(0, 1.0, 0)),
      new THREE.Vector3(0, 1, 0),
      target.isBoss ? 45 : 20,
      target.isBoss ? 1.8 : 1.0
    );
    physics.spawnSplatterDecal(target.group.position.clone(), new THREE.Vector3(0, 1, 0), target.isBoss ? 2.8 : 1.1);
    scene.remove(target.group);

    if (target.isBoss) {
      triggerEndScreen(true);
    }
  }
}

function damagePlayer(amount) {
  if (player.hp <= 0) return;
  player.hp = Math.max(0, player.hp - amount);
  document.getElementById('hp-fill').style.width = `${(player.hp / player.maxHp) * 100}%`;
  if (player.hp <= 0) {
    triggerEndScreen(false);
  }
}

function triggerEndScreen(won) {
  document.exitPointerLock?.();
  networkSocket?.close();
  endScreen.classList.remove('hidden');
  document.getElementById('end-title').textContent = won ? 'SCHOOL CLEARED!' : 'COVERED IN NUTELLA';
  document.getElementById('end-desc').textContent = won
    ? 'You defeated the Principal and conquered the hallways!'
    : 'The minions overwhelmed you. Try sprinting, sliding, and throwing!';
}

function updateTissueHUD() {
  const icon = document.getElementById('tissue-icon');
  const label = document.getElementById('tissue-label');
  const prompt = document.getElementById('prompt-banner');

  icon.className = '';
  if (player.isReloading) {
    icon.classList.add('reloading');
    label.textContent = 'RELOADING (WIPING)...';
    prompt.classList.add('hidden');
  } else if (player.hasNutella) {
    icon.classList.add('loaded');
    label.textContent = 'TISSUE: COATED';
    prompt.classList.add('hidden');
  } else {
    label.textContent = 'TISSUE: EMPTY';
    prompt.classList.remove('hidden');
  }
}

// ==========================================
// 6. COLLISION & MOVEMENT HELPERS
// ==========================================
function getDesiredMoveDir() {
  const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw);
  const right = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw);
  const dir = new THREE.Vector3();

  if (keys['KeyW']) dir.add(forward);
  if (keys['KeyS']) dir.sub(forward);
  if (keys['KeyD']) dir.add(right);
  if (keys['KeyA']) dir.sub(right);
  return dir;
}

function resolveCircleAABBCollision(pos, radius) {
  for (const box of colliders) {
    const closestX = Math.max(box.min.x, Math.min(pos.x, box.max.x));
    const closestZ = Math.max(box.min.z, Math.min(pos.z, box.max.z));
    const dx = pos.x - closestX;
    const dz = pos.z - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      const dist = Math.sqrt(distSq) || 0.001;
      const overlap = radius - dist;
      pos.x += (dx / dist) * overlap;
      pos.z += (dz / dist) * overlap;
    }
  }
}

function updateTacoPickups(dt, elapsed) {
  for (const pickup of tacoPickups) {
    if (!pickup.active) {
      pickup.respawnTimer -= dt;
      if (pickup.respawnTimer <= 0) {
        pickup.active = true;
        pickup.group.visible = true;
      }
      continue;
    }
    pickup.group.position.y = 0.55 + Math.sin(elapsed * 2.6 + pickup.phase) * 0.12;
    pickup.group.rotation.y += dt * 0.9;
    if (gameStarted && player.character === 'stinklo' && player.tacos < 3 && player.group.position.distanceTo(new THREE.Vector3(pickup.x, 0, pickup.z)) < 1.45) {
      player.tacos = Math.min(3, player.tacos + 1);
      document.getElementById('taco-count').textContent = `🌮 × ${player.tacos}`;
      pickup.active = false;
      pickup.respawnTimer = 14;
      pickup.group.visible = false;
    }
  }
}

// ==========================================
// 7. MAIN GAME LOOP
// ==========================================
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.getElapsedTime();

  // Subtle flickering bathroom light
  toiletLight.intensity = 15 + Math.sin(elapsed * 28) * 1.5 + (Math.random() > 0.94 ? -5 : 0);
  updateTacoPickups(dt, elapsed);

  if (gameStarted && player.hp > 0 && !boss?.dead) {
    updatePlayer(dt);
    updateEnemies(dt);
    updateBoss(dt);
    physics.update(dt, enemies, boss, player, damageEnemy, damagePlayer);
    updateZoneAndHUD();
    player.specialCharge = Math.min(100, player.specialCharge + dt * 5.5);
    player.abilityCooldown = Math.max(0, player.abilityCooldown - dt);
    const specialFill = player.character === 'stinklo' ? (player.tacos / 3) * 100 : player.specialCharge;
    document.getElementById('special-fill').style.width = `${specialFill}%`;
    document.getElementById('special-value').textContent = player.character === 'stinklo'
      ? `${player.tacos} TACOS`
      : player.character === 'teo' ? 'ASCENDED' : player.specialCharge >= 100 ? 'READY' : `${Math.floor(player.specialCharge)}%`;
    networkTimer += dt;
    if (networkSocket?.readyState === WebSocket.OPEN && networkTimer >= 0.05) {
      networkTimer = 0;
      networkSocket.send(JSON.stringify({
        type: 'state', character: player.character, x: player.group.position.x, y: player.group.position.y,
        z: player.group.position.z, yaw: player.yaw, pitch: player.pitch, hp: player.hp
      }));
    }
  }

  for (const remote of remotePlayers.values()) {
    remote.rig.root.position.lerp(remote.targetPosition, Math.min(1, dt * 12));
    remote.rig.root.rotation.y = THREE.MathUtils.lerp(remote.rig.root.rotation.y, remote.targetYaw, Math.min(1, dt * 12));
    const moving = remote.rig.root.position.distanceTo(remote.targetPosition) > 0.06;
    remote.walkCycle += dt * (moving ? 10 : 0);
    const swing = moving ? Math.sin(remote.walkCycle) * 0.48 : 0;
    remote.rig.leftLeg.rotation.x = THREE.MathUtils.lerp(remote.rig.leftLeg.rotation.x, swing, Math.min(1, dt * 9));
    remote.rig.rightLeg.rotation.x = THREE.MathUtils.lerp(remote.rig.rightLeg.rotation.x, -swing, Math.min(1, dt * 9));
    remote.rig.leftArm.rotation.x = THREE.MathUtils.lerp(remote.rig.leftArm.rotation.x, -swing * 0.55, Math.min(1, dt * 9));
    remote.rig.rightArm.rotation.x = THREE.MathUtils.lerp(remote.rig.rightArm.rotation.x, swing * 0.55, Math.min(1, dt * 9));
  }

  renderer.render(scene, camera);
}

function updatePlayer(dt) {
  const moveDir = getDesiredMoveDir();
  const isMoving = moveDir.lengthSq() > 0.01;
  if (isMoving) moveDir.normalize();

  player.isSprinting = Boolean(keys['ShiftLeft'] && isMoving && !player.isADS && !player.isSliding);
  crosshair.classList.toggle('sprint', player.isSprinting);

  // Speed & Sliding Physics
  if (player.rocketTimer > 0) {
    player.rocketTimer = Math.max(0, player.rocketTimer - dt);
    player.group.position.addScaledVector(player.slideDir, Math.max(7, 22 * (player.rocketTimer / 1.15)) * dt);
    player.rocketTrailTimer = (player.rocketTrailTimer || 0) - dt;
    if (player.rocketTrailTimer <= 0) {
      player.rocketTrailTimer = 0.09;
      physics.spawnGloppySplash(player.group.position.clone().add(new THREE.Vector3(0, 0.75, 0)), player.slideDir.clone().negate(), 5, 0.55);
    }
  } else if (player.isSliding) {
    player.slideTimer -= dt;
    const slideSpeed = 12.5 * (player.slideTimer / 0.65) + 4.5;
    player.group.position.addScaledVector(player.slideDir, slideSpeed * dt);
    if (player.slideTimer <= 0) {
      player.isSliding = false;
    }
  } else {
    const speed = player.isADS ? 4.2 : player.isSprinting ? 9.8 : 6.2;
    player.group.position.addScaledVector(moveDir, speed * dt);
  }

  if (player.slideJumpSpeed > 0) {
    player.group.position.addScaledVector(player.slideDir, player.slideJumpSpeed * dt);
    player.slideJumpSpeed = Math.max(0, player.slideJumpSpeed - 22 * dt);
  }

  if (player.isFlying) {
    const lift = keys['Space'] ? 7 : keys['ControlLeft'] ? -7 : 0;
    player.group.position.y = THREE.MathUtils.clamp(player.group.position.y + lift * dt, 0, 20);
  } else if (player.group.position.y > 0 || player.verticalVelocity > 0) {
    player.group.position.y += player.verticalVelocity * dt;
    player.verticalVelocity -= 27 * dt;
    if (player.group.position.y <= 0) {
      player.group.position.y = 0;
      player.verticalVelocity = 0;
    }
  }

  if (player.stompTimer > 0) {
    player.stompTimer -= dt;
    if (player.stompTimer <= 0) {
      player.group.position.y = 0;
      player.verticalVelocity = 0;
      blastEnemies(player.group.position.clone(), 12, 14);
    }
  }

  resolveCircleAABBCollision(player.group.position, 0.45);
  player.group.rotation.y = player.yaw;

  // Reload Animation Timer (Wiping tissue on back of trousers)
  if (player.isReloading) {
    player.reloadTimer -= dt;
    if (player.reloadTimer <= 0) {
      player.isReloading = false;
      player.hasNutella = true;
      player.rig.tissueMat.map = player.rig.coatedTex;
      player.rig.tissueMat.needsUpdate = true;
      player.rig.hangingDrop.visible = true;
      updateTissueHUD();
    }
  }

  if (player.slapTimer > 0) player.slapTimer -= dt;

  // Procedural Character Animations (Sprint, Slide, Slap, ADS, Trouser-Wipe Reload)
  const rig = player.rig;
  if (player.isSliding) {
    rig.bodyPivot.position.y = THREE.MathUtils.lerp(rig.bodyPivot.position.y, -0.45, 14 * dt);
    rig.bodyPivot.rotation.x = THREE.MathUtils.lerp(rig.bodyPivot.rotation.x, 0.65, 14 * dt);
    rig.leftLeg.rotation.x = -1.1;
    rig.rightLeg.rotation.x = 0.4;
  } else {
    rig.bodyPivot.position.y = THREE.MathUtils.lerp(rig.bodyPivot.position.y, 0, 12 * dt);
    const lean = player.isSprinting ? -0.22 : 0;
    rig.bodyPivot.rotation.x = THREE.MathUtils.lerp(rig.bodyPivot.rotation.x, lean, 10 * dt);

    if (isMoving) {
      const freq = player.isSprinting ? 15 : 10;
      const amp = player.isSprinting ? 0.95 : 0.6;
      player.walkCycle += dt * freq;
      rig.leftLeg.rotation.x = Math.sin(player.walkCycle) * amp;
      rig.rightLeg.rotation.x = -Math.sin(player.walkCycle) * amp;
      rig.leftArm.rotation.x = -Math.sin(player.walkCycle) * amp * 0.8;
    } else {
      rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, 0, 10 * dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, 0, 10 * dt);
      rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, 0, 10 * dt);
    }
  }

  // Right Arm Pose Override (Reload > Slap > ADS > Idle/Walk)
  if (player.isReloading) {
    // Reach behind back & scrub across trousers
    const scrub = Math.sin(player.reloadTimer * 24) * 0.25;
    rig.bodyPivot.rotation.y = -0.55;
    rig.rightArm.rotation.x = -0.85 + scrub;
    rig.rightArm.rotation.z = -0.35;
  } else {
    rig.bodyPivot.rotation.y = THREE.MathUtils.lerp(rig.bodyPivot.rotation.y, 0, 12 * dt);
    if (player.slapTimer > 0) {
      const swing = Math.sin((player.slapTimer / 0.34) * Math.PI);
      rig.rightArm.rotation.x = 1.6 * swing;
      rig.rightArm.rotation.z = -0.4 * swing;
    } else if (player.isADS) {
      rig.rightArm.rotation.x = 1.45;
      rig.rightArm.rotation.z = 0;
    } else {
      rig.rightArm.rotation.z = 0;
      rig.rightArm.rotation.x = isMoving ? Math.sin(player.walkCycle) * 0.6 : 0.15;
    }
  }

  // Third-Person Over-The-Shoulder Camera + Dynamic FOV
  const targetFov = player.isADS ? 54 : player.isSprinting ? 82 : 72;
  camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 10 * dt);
  camera.updateProjectionMatrix();

  const camDist = player.isADS ? 2.1 : 3.6;
  const shoulderX = player.isADS ? 0.85 : 0.65;
  const camHeight = player.isSliding ? 1.25 : 1.85;

  const camOffset = new THREE.Vector3(shoulderX, 0, camDist);
  camOffset.applyAxisAngle(new THREE.Vector3(1, 0, 0), -player.pitch);
  camOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw);

  const desiredCamPos = player.group.position.clone().add(new THREE.Vector3(0, camHeight, 0)).add(camOffset);
  // Keep camera inside room bounds
  desiredCamPos.y = Math.max(0.4, Math.min(4.8, desiredCamPos.y));
  camera.position.lerp(desiredCamPos, 18 * dt);

  const lookAhead = new THREE.Vector3(0, 0, -12)
    .applyAxisAngle(new THREE.Vector3(1, 0, 0), -player.pitch)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw);
  camera.lookAt(player.group.position.clone().add(new THREE.Vector3(shoulderX * 0.5, camHeight - 0.1, 0)).add(lookAhead));

  // Update Trajectory Arc Preview in ADS
  if (player.isADS && player.hasNutella && !player.isReloading) {
    trajectoryLine.visible = true;
    const start = player.group.position.clone().add(new THREE.Vector3(0, 1.45, 0));
    const rightOffset = new THREE.Vector3(0.35, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw);
    start.add(rightOffset);

    const vel = getThrowVelocity();
    const posAttr = trajectoryLine.geometry.attributes.position;
    for (let i = 0; i < 24; i++) {
      const t = i * 0.045;
      const px = start.x + vel.x * t;
      const py = start.y + vel.y * t - 0.5 * 22.0 * t * t;
      const pz = start.z + vel.z * t;
      posAttr.setXYZ(i, px, py, pz);
    }
    posAttr.needsUpdate = true;
  } else {
    trajectoryLine.visible = false;
  }
}

function updateEnemies(dt) {
  for (const enemy of enemies) {
    if (enemy.dead) continue;

    if (enemy.knockedDown) {
      enemy.knockdownTimer -= dt;
      enemy.rigRoot.rotation.x = THREE.MathUtils.lerp(enemy.rigRoot.rotation.x, Math.PI / 2, Math.min(1, dt * 18));
      if (enemy.knockdownTimer <= 0) {
        enemy.knockedDown = false;
        enemy.gettingUp = true;
      }
      continue;
    }
    if (enemy.gettingUp) {
      enemy.rigRoot.rotation.x = THREE.MathUtils.lerp(enemy.rigRoot.rotation.x, 0, Math.min(1, dt * 4.5));
      if (Math.abs(enemy.rigRoot.rotation.x) < 0.04) {
        enemy.rigRoot.rotation.x = 0;
        enemy.gettingUp = false;
      }
      continue;
    }

    // Apply knockback decay
    if (enemy.knockback.lengthSq() > 0.05) {
      enemy.group.position.addScaledVector(enemy.knockback, dt);
      enemy.knockback.multiplyScalar(1 - 8 * dt);
    }

    const toPlayer = player.group.position.clone().sub(enemy.group.position);
    toPlayer.y = 0;
    const dist = toPlayer.length();

    // Aggro range: 18 meters
    if (dist < 18.0) {
      toPlayer.normalize();
      enemy.group.rotation.y = Math.atan2(-toPlayer.x, -toPlayer.z);

      if (dist > 1.35) {
        enemy.group.position.addScaledVector(toPlayer, 4.4 * dt);
        enemy.walkCycle += dt * 13;
        enemy.leftLeg.rotation.x = Math.sin(enemy.walkCycle) * 0.85;
        enemy.rightLeg.rotation.x = -Math.sin(enemy.walkCycle) * 0.85;
        enemy.leftArm.rotation.x = 1.2 + Math.sin(enemy.walkCycle) * 0.3;
        enemy.rightArm.rotation.x = 1.2 - Math.sin(enemy.walkCycle) * 0.3;
      } else {
        // Swarm melee attack
        enemy.attackCooldown -= dt;
        if (enemy.attackCooldown <= 0) {
          enemy.attackCooldown = 1.05;
          damagePlayer(8);
        }
      }
    }

    resolveCircleAABBCollision(enemy.group.position, 0.38);
  }
}

function updateBoss(dt) {
  if (!boss || boss.dead) return;

  // Activate Boss when player enters Principal's Office (Z < -53)
  if (!bossActive && player.group.position.z < -53) {
    bossActive = true;
    document.getElementById('boss-bar-container').classList.remove('hidden');
  }

  if (!bossActive) return;

  document.getElementById('boss-hp-fill').style.width = `${(boss.hp / boss.maxHp) * 100}%`;

  if (boss.knockback.lengthSq() > 0.05) {
    boss.group.position.addScaledVector(boss.knockback, dt);
    boss.knockback.multiplyScalar(1 - 6 * dt);
  }

  const toPlayer = player.group.position.clone().sub(boss.group.position);
  toPlayer.y = 0;
  const dist = toPlayer.length();
  toPlayer.normalize();

  boss.group.rotation.y = Math.atan2(-toPlayer.x, -toPlayer.z);

  if (dist > 4.5) {
    boss.group.position.addScaledVector(toPlayer, 3.1 * dt);
    boss.walkCycle += dt * 7;
    boss.leftLeg.rotation.x = Math.sin(boss.walkCycle) * 0.55;
    boss.rightLeg.rotation.x = -Math.sin(boss.walkCycle) * 0.55;
  } else {
    boss.spitCooldown -= dt * 0.5;
  }

  // Nutella Spit Volley Attack
  boss.spitCooldown -= dt;
  if (boss.spitCooldown <= 0) {
    boss.spitCooldown = 2.6;
    const mouthPos = boss.group.position.clone().add(new THREE.Vector3(0, 4.3, 0));

    // Fire 3 gloppy Nutella globs in a spread
    [-0.18, 0, 0.18].forEach((spreadAngle) => {
      const dir = toPlayer.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spreadAngle);
      const spitVel = dir.multiplyScalar(15.5).add(new THREE.Vector3(0, 3.2, 0));
      physics.spawnTissueProjectile(mouthPos, spitVel, true);
    });
  }

  // Summon 4 Minions at 50% HP
  if (!boss.summonedWave && boss.hp <= boss.maxHp * 0.5) {
    boss.summonedWave = true;
    spawnMinion(-8, -58);
    spawnMinion(8, -58);
    spawnMinion(-6, -65);
    spawnMinion(6, -65);
  }

  resolveCircleAABBCollision(boss.group.position, 1.1);
}

function updateZoneAndHUD() {
  const z = player.group.position.z;
  const zoneEl = document.getElementById('zone-text');
  if (z > 0) zoneEl.textContent = '1. SCHOOL TOILETS';
  else if (z > -32) zoneEl.textContent = '2. MAIN CORRIDOR';
  else if (z > -54) zoneEl.textContent = '3. CAFETERIA';
  else zoneEl.textContent = "4. PRINCIPAL'S OFFICE";

  const aliveMinions = enemies.filter((e) => !e.dead).length;
  document.getElementById('enemy-count').textContent = aliveMinions;
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
