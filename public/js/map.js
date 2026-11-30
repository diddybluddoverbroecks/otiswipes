import * as THREE from 'three';

/** Build the connected toilet, corridor, cafeteria, and principal's office level. */
export function buildSchoolMap(scene) {
  const colliders = [];

  const tileCanvas = document.createElement('canvas');
  tileCanvas.width = 512;
  tileCanvas.height = 512;
  const tileContext = tileCanvas.getContext('2d');
  tileContext.fillStyle = '#aaa99b';
  tileContext.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 16; col++) {
      const variation = Math.floor((Math.random() - 0.5) * 20);
      const base = 174 + variation;
      tileContext.fillStyle = `rgb(${base}, ${base + 2}, ${base - 8})`;
      tileContext.fillRect(col * 32 + 1, row * 32 + 1, 30, 30);
      // A few soft, cloudy marks give the old porcelain a lightly lived-in look.
      if (Math.random() > 0.69) {
        const stain = tileContext.createRadialGradient(
          col * 32 + Math.random() * 32,
          row * 32 + Math.random() * 32,
          1,
          col * 32 + 16,
          row * 32 + 16,
          13 + Math.random() * 9
        );
        stain.addColorStop(0, 'rgba(76, 73, 60, 0.13)');
        stain.addColorStop(1, 'rgba(76, 73, 60, 0)');
        tileContext.fillStyle = stain;
        tileContext.fillRect(col * 32 + 1, row * 32 + 1, 30, 30);
      }
    }
  }
  tileContext.fillStyle = '#55584f';
  for (let line = 0; line <= 512; line += 32) {
    tileContext.fillRect(line - 1, 0, 2, 512);
    tileContext.fillRect(0, line - 1, 512, 2);
  }
  const bathroomTileTexture = new THREE.CanvasTexture(tileCanvas);
  bathroomTileTexture.colorSpace = THREE.SRGBColorSpace;
  bathroomTileTexture.wrapS = THREE.RepeatWrapping;
  bathroomTileTexture.wrapT = THREE.RepeatWrapping;
  bathroomTileTexture.repeat.set(2, 1);

  const materials = {
    wall: new THREE.MeshStandardMaterial({ color: 0x29313b, roughness: 0.88 }),
    bathroomWall: new THREE.MeshStandardMaterial({ map: bathroomTileTexture, roughness: 0.92 }),
    floor: new THREE.MeshStandardMaterial({ color: 0x59616a, roughness: 0.82 }),
    tile: new THREE.MeshStandardMaterial({ color: 0x87939a, roughness: 0.7 }),
    darkTile: new THREE.MeshStandardMaterial({ color: 0x626e76, roughness: 0.76 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x583c2b, roughness: 0.72 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x87929b, metalness: 0.55, roughness: 0.38 }),
    accent: new THREE.MeshStandardMaterial({ color: 0xc24d42, roughness: 0.65 })
  };

  function box(name, x, y, z, width, height, depth, material, solid = false) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.castShadow = height > 0.5;
    mesh.receiveShadow = true;
    scene.add(mesh);
    if (solid) colliders.push(new THREE.Box3().setFromObject(mesh));
    return mesh;
  }

  function roomSegment(zCenter, length, width, floorMaterial, wallMaterial = materials.wall) {
    box('school floor', 0, -0.18, zCenter, width, 0.36, length, floorMaterial);
    box('school ceiling', 0, 5.4, zCenter, width, 0.3, length, wallMaterial);
    box('left wall', -width / 2, 2.6, zCenter, 0.3, 5.2, length, wallMaterial, true);
    box('right wall', width / 2, 2.6, zCenter, 0.3, 5.2, length, wallMaterial, true);
  }

  // The broad end rooms share open doorways with the connecting corridor.
  roomSegment(7, 18, 20, materials.tile, materials.bathroomWall);
  roomSegment(-18, 42, 10, materials.floor);
  roomSegment(-44, 18, 24, materials.darkTile);
  roomSegment(-67, 28, 24, materials.floor);

  // Close the level perimeter while leaving passages between each room.
  box('toilet back wall', 0, 2.6, 16.2, 20, 5.2, 0.3, materials.bathroomWall, true);
  box('toilet front left wall', -7.3, 2.6, -2.2, 5.4, 5.2, 0.3, materials.bathroomWall, true);
  box('toilet front right wall', 7.3, 2.6, -2.2, 5.4, 5.2, 0.3, materials.bathroomWall, true);
  box('corridor front wall left', -3.6, 2.6, -39.2, 2.8, 5.2, 0.3, materials.wall, true);
  box('corridor front wall right', 3.6, 2.6, -39.2, 2.8, 5.2, 0.3, materials.wall, true);
  box('cafeteria divider left', -8.5, 2.6, -53.2, 7, 5.2, 0.3, materials.wall, true);
  box('cafeteria divider right', 8.5, 2.6, -53.2, 7, 5.2, 0.3, materials.wall, true);
  box('office back wall', 0, 2.6, -81.2, 24, 5.2, 0.3, materials.wall, true);

  // Toilet cubicles, bowls, and sinks give the starting room recognizable landmarks.
  for (const x of [-6, 0, 6]) {
    box('toilet cubicle divider', x, 1.05, 11, 0.12, 2.1, 5.4, materials.wall, true);
    box('toilet cubicle door', x + 2.6, 1.05, 8.6, 0.12, 2.1, 3.2, materials.wood, true);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.58, 0.52, 16), materials.tile);
    bowl.position.set(x + 1.3, 0.28, 12.5);
    bowl.castShadow = true;
    scene.add(bowl);
    box('toilet cistern', x + 1.3, 0.98, 13.7, 0.9, 1.0, 0.34, materials.tile, true);
  }
  for (const x of [-7, -2.5, 2.5, 7]) {
    box('sink pedestal', x, 0.52, 1.5, 0.38, 1.0, 0.38, materials.metal, true);
    box('sink basin', x, 1.05, 1.5, 1.35, 0.2, 0.8, materials.tile, true);
    box('mirror', x, 2.4, 2.05, 1.5, 1.5, 0.08, materials.metal);
  }

  // Lockers and cafeteria tables are solid so players and enemies cannot pass through them.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      box('hall locker', side * 4.55, 1.25, -6 - i * 5.3, 0.8, 2.5, 1.8, materials.metal, true);
    }
    for (let i = 0; i < 3; i++) {
      box('cafeteria table', side * 7, 0.85, -41 - i * 5.2, 3.2, 0.18, 2.0, materials.wood, true);
      for (const dx of [-1.3, 1.3]) {
        box('cafeteria table leg', side * 7 + dx, 0.4, -41 - i * 5.2, 0.14, 0.8, 0.14, materials.metal, true);
      }
    }
  }

  // A principal's desk and a red school crest anchor the final room.
  box('principal desk', 0, 1.0, -74, 7, 1.8, 1.8, materials.wood, true);
  box('desk front panel', 0, 1.0, -72.95, 6.7, 1.3, 0.12, materials.wood);
  box('school crest', 0, 3.4, -81.0, 3.2, 2.0, 0.12, materials.accent);

  // Ceiling lights keep the level readable and establish a separate mood per room.
  for (const [x, z, color, intensity] of [
    [-5, 8, 0xfff0d6, 13], [5, 8, 0xfff0d6, 13],
    [0, -12, 0xdceaff, 11], [0, -26, 0xdceaff, 11],
    [-7, -43, 0xffe3b5, 12], [7, -43, 0xffe3b5, 12],
    [0, -66, 0xffe8cc, 15], [0, -76, 0xffe8cc, 10]
  ]) {
    const light = new THREE.PointLight(color, intensity, 19, 1.7);
    light.position.set(x, 4.7, z);
    light.castShadow = true;
    scene.add(light);
    const fixture = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.12, 0.55),
      new THREE.MeshBasicMaterial({ color })
    );
    fixture.position.set(x, 5.15, z);
    scene.add(fixture);
  }

  const toiletLight = new THREE.PointLight(0xffdfad, 15, 14, 1.8);
  toiletLight.position.set(0, 4.4, 7);
  scene.add(toiletLight);

  scene.add(new THREE.HemisphereLight(0xb8d4ff, 0x28211c, 1.1));
  const ambient = new THREE.AmbientLight(0xffffff, 0.18);
  scene.add(ambient);

  return { colliders, toiletLight };
}
