import * as THREE from 'three';
import { createSplatterTexture } from './textures.js';

export class GloppyNutellaPhysics {
  constructor(scene, colliders) {
    this.scene = scene;
    this.colliders = colliders; // Array of THREE.Box3
    this.projectiles = [];
    this.droplets = [];
    this.decals = [];
    this.splatterTex = createSplatterTexture();

    // Shared glossy gloppy material
    this.nutellaMat = new THREE.MeshPhysicalMaterial({
      color: 0x2a1005,
      roughness: 0.14,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
      sheen: 0.4,
      sheenColor: 0x5c2810
    });

    this.decalMat = new THREE.MeshPhysicalMaterial({
      map: this.splatterTex,
      transparent: true,
      roughness: 0.16,
      clearcoat: 0.9,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2
    });
  }

  spawnTissueProjectile(origin, velocity, isBossSpit = false) {
    const group = new THREE.Group();
    group.position.copy(origin);

    if (isBossSpit) {
      // Thick gloppy Nutella glob
      const glob = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 14), this.nutellaMat);
      glob.scale.set(1.1, 0.9, 1.4);
      group.add(glob);
    } else {
      // Draped white tissue with Nutella smear
      const tissueGeo = new THREE.ConeGeometry(0.18, 0.38, 12, 1, true);
      const tissueMat = new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        side: THREE.DoubleSide,
        roughness: 0.85
      });
      const tissue = new THREE.Mesh(tissueGeo, tissueMat);
      tissue.rotation.x = Math.PI / 2;
      group.add(tissue);

      const smear = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), this.nutellaMat);
      smear.scale.set(1.2, 0.6, 1.4);
      group.add(smear);
    }

    this.scene.add(group);
    this.projectiles.push({
      mesh: group,
      vel: velocity.clone(),
      isBossSpit,
      age: 0,
      trailTimer: 0
    });
  }

  spawnGloppySplash(pos, normal, count = 18, scaleMult = 1.0) {
    for (let i = 0; i < count; i++) {
      const radius = (0.03 + Math.random() * 0.055) * scaleMult;
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 8, 8), this.nutellaMat);
      mesh.position.copy(pos).addScaledVector(normal, 0.06);

      // Scatter outward along normal + random cone
      const spread = new THREE.Vector3(
        (Math.random() - 0.5) * 6.5,
        1.5 + Math.random() * 5.0,
        (Math.random() - 0.5) * 6.5
      );
      const vel = normal.clone().multiplyScalar(2.5 + Math.random() * 3.5).add(spread);

      this.scene.add(mesh);
      this.droplets.push({
        mesh,
        vel,
        baseRadius: radius,
        age: 0
      });
    }
  }

  spawnSplatterDecal(pos, normal, size = 0.75) {
    const geo = new THREE.PlaneGeometry(size, size);
    const mesh = new THREE.Mesh(geo, this.decalMat);
    mesh.position.copy(pos).addScaledVector(normal, 0.015);

    const lookTarget = pos.clone().add(normal);
    mesh.lookAt(lookTarget);
    mesh.rotateZ(Math.random() * Math.PI * 2);

    this.scene.add(mesh);
    this.decals.push({ mesh, age: 0 });

    // Cap decals for performance
    if (this.decals.length > 90) {
      const oldest = this.decals.shift();
      this.scene.remove(oldest.mesh);
      oldest.mesh.geometry.dispose();
    }
  }

  update(dt, enemies, boss, player, onEnemyHit, onPlayerHit) {
    const gravity = -22.0;

    // 1. Update Active Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      p.trailTimer += dt;

      // Viscous air drag + gravity
      p.vel.y += gravity * dt;
      p.vel.multiplyScalar(1 - 0.4 * dt);

      const nextPos = p.mesh.position.clone().addScaledVector(p.vel, dt);
      p.mesh.rotation.x += 8 * dt;
      p.mesh.rotation.z += 5 * dt;

      // Dripping glop trail while flying
      if (p.trailTimer > 0.045) {
        p.trailTimer = 0;
        const drip = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), this.nutellaMat);
        drip.position.copy(p.mesh.position);
        this.scene.add(drip);
        this.droplets.push({
          mesh: drip,
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.8, -0.5, (Math.random() - 0.5) * 0.8),
          baseRadius: 0.035,
          age: 0
        });
      }

      let impacted = false;
      let hitPos = nextPos.clone();
      let hitNormal = new THREE.Vector3(0, 1, 0);

      // Floor hit
      if (nextPos.y <= 0.12) {
        impacted = true;
        hitPos.y = 0.02;
        hitNormal.set(0, 1, 0);
      }

      // Wall/Prop AABB hit
      if (!impacted) {
        for (const box of this.colliders) {
          if (box.containsPoint(nextPos)) {
            impacted = true;
            // Approximate hit normal from box center
            const center = new THREE.Vector3();
            box.getCenter(center);
            const diff = p.mesh.position.clone().sub(center);
            if (Math.abs(diff.x) > Math.abs(diff.z)) {
              hitNormal.set(Math.sign(diff.x), 0, 0);
            } else {
              hitNormal.set(0, 0, Math.sign(diff.z));
            }
            hitPos.copy(p.mesh.position);
            break;
          }
        }
      }

      // Character hits
      if (!impacted && !p.isBossSpit) {
        for (const enemy of enemies) {
          if (enemy.dead) continue;
          const enemyCenter = enemy.group.position.clone().add(new THREE.Vector3(0, 1.0, 0));
          if (nextPos.distanceTo(enemyCenter) < 0.75) {
            impacted = true;
            hitNormal.copy(p.vel).normalize().negate();
            onEnemyHit(enemy, 3, p.vel.clone().normalize()); // Thrown tissue = 3 dmg (instant KO)
            break;
          }
        }
        if (!impacted && boss && !boss.dead) {
          const bossCenter = boss.group.position.clone().add(new THREE.Vector3(0, 2.6, 0));
          if (nextPos.distanceTo(bossCenter) < 1.8) {
            impacted = true;
            hitNormal.copy(p.vel).normalize().negate();
            onEnemyHit(boss, 4, p.vel.clone().normalize());
          }
        }
      } else if (!impacted && p.isBossSpit) {
        const playerCenter = player.group.position.clone().add(new THREE.Vector3(0, 1.0, 0));
        if (nextPos.distanceTo(playerCenter) < 0.75) {
          impacted = true;
          hitNormal.set(0, 1, 0);
          onPlayerHit(18);
        }
      }

      if (impacted || p.age > 4.0) {
        if (impacted) {
          const splashCount = p.isBossSpit ? 26 : 18;
          const scaleMult = p.isBossSpit ? 1.4 : 1.0;
          this.spawnGloppySplash(hitPos, hitNormal, splashCount, scaleMult);
          this.spawnSplatterDecal(hitPos, hitNormal, p.isBossSpit ? 1.5 : 0.9);
        }
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      } else {
        p.mesh.position.copy(nextPos);
      }
    }

    // 2. Update Gloppy Droplets (Stretching along velocity + splatting flat on surfaces)
    for (let i = this.droplets.length - 1; i >= 0; i--) {
      const d = this.droplets[i];
      d.age += dt;
      d.vel.y += gravity * dt;
      d.mesh.position.addScaledVector(d.vel, dt);

      // Gloppy velocity stretch effect
      const speed = d.vel.length();
      if (speed > 0.5) {
        const dir = d.vel.clone().normalize();
        d.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        const stretch = Math.min(2.4, 1.0 + speed * 0.14);
        const squash = 1.0 / Math.sqrt(stretch);
        d.mesh.scale.set(squash, stretch, squash);
      }

      // Floor splat
      if (d.mesh.position.y <= 0.02) {
        if (Math.random() < 0.45) {
          this.spawnSplatterDecal(
            new THREE.Vector3(d.mesh.position.x, 0.01, d.mesh.position.z),
            new THREE.Vector3(0, 1, 0),
            0.25 + Math.random() * 0.25
          );
        }
        this.scene.remove(d.mesh);
        d.mesh.geometry.dispose();
        this.droplets.splice(i, 1);
      } else if (d.age > 2.2) {
        this.scene.remove(d.mesh);
        d.mesh.geometry.dispose();
        this.droplets.splice(i, 1);
      }
    }
  }
}
