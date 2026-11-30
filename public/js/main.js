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
const playerRig = createPlayerRig();
scene.add(playerRig.root);

const player = {
  group: playerRig.root,
  rig: playerRig,
  hp: 100,
  maxHp: 100,
  vel: new THREE.Vector3(),
  yaw: 0,
  pitch: 0.18,
  isSprinting: false,
  isSliding: false,
  slideTimer: 0,
  slideDir: new THREE.Vector3(),
  isADS: false,
  hasNutella: true,
  isReloading: false,
  reloadTimer: 0,
  slapTimer: 0,
  walkCycle: 0
};

// Spawn in the School Toilets
player.group.position.set(0, 0, 8.5);

// Dynamic Flashlight / Rim Light attached to player for crisp specular glop highlights
const playerRimLight = new THREE.PointLight(0xfff7ed, 3.2, 9);
playerRimLight.position.set(0.6, 2.2, 0.6);
player.group.add(playerRimLight);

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
let boss = null;
let bossActive = false;

function spawnMinion(x, z) {
  const rig = createMinionRig(false);
  rig.group.position.set(x, 0, z);
  scene.add(rig.group);
  enemies.push({
    ...rig,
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

populateLevel();

// ==========================================
// 4. INPUT HANDLING & POINTER LOCK
// ==========================================
const keys = {};
let isLocked = false;

const overlay = document.getElementById('overlay');
const endScreen = document.getElementById('end-screen');
const startBtn = document.getElementById('start-btn');
const restartBtn = document.getElementById('restart-btn');
const crosshair = document.getElementById('crosshair');

startBtn.addEventListener('click', () => {
  document.body.requestPointerLock();
});

restartBtn.addEventListener('click', () => {
  location.reload();
});

document.addEventListener('pointerlockchange', () => {
  isLocked = document.pointerLockElement === document.body;
  if (isLocked) {
    overlay.classList.add('hidden');
  } else if (player.hp > 0 && (!boss || !boss.dead)) {
    overlay.classList.remove('hidden');
  }
});

window.addEventListener('keydown', (e) => {
  keys[e.code] = true;

  // Slide trigger (C or Control while moving)
  if ((e.code === 'KeyC' || e.code === 'ControlLeft') && !player.isSliding && isLocked) {
    const moveDir = getDesiredMoveDir();
    if (moveDir.lengthSq() > 0.01) {
      player.isSliding = true;
      player.slideTimer = 0.65;
      player.slideDir.copy(moveDir).normalize();
    }
  }

  // Reload trigger (R)
  if (e.code === 'KeyR' && !player.hasNutella && !player.isReloading && isLocked) {
    startTrouserWipeReload();
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

window.addEventListener('mousemove', (e) => {
  if (!isLocked) return;
  const sensitivity = player.isADS ? 0.0014 : 0.0022;
  player.yaw -= e.movementX * sensitivity;
  player.pitch = Math.max(-0.45, Math.min(0.75, player.pitch + e.movementY * sensitivity));
});

window.addEventListener('mousedown', (e) => {
  if (!isLocked) return;

  if (e.button === 2) {
    // Right Click: Aim Down Sights
    player.isADS = true;
    crosshair.classList.add('ads');
  } else if (e.button === 0) {
    // Left Click: Throw if aiming, else Slap
    if (player.isADS) {
      throwNutellaTissue();
    } else {
      performMeleeSlap();
    }
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 2) {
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

function damageEnemy(target, amount, knockDir) {
  if (target.dead) return;
  target.hp -= amount;
  target.knockback.copy(knockDir).multiplyScalar(target.isBoss ? 2.5 : 7.5);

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
  document.exitPointerLock();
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

  if (isLocked && player.hp > 0) {
    updatePlayer(dt);
    updateEnemies(dt);
    updateBoss(dt);
    physics.update(dt, enemies, boss, player, damageEnemy, damagePlayer);
    updateZoneAndHUD();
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
  if (player.isSliding) {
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
