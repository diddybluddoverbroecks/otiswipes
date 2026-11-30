import * as THREE from 'three';
import { createNutellaTissueTexture, createPoloCrestTexture } from './textures.js';

export function createPlayerRig(character = 'blondini') {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const looks = {
    blondini: { skin: 0xe0b18a, shirt: 0x173545, hair: 0xe7c94e, eyes: 0x35d3c0 },
    stinklo: { skin: 0xc78d68, shirt: 0x2f6a51, hair: 0x171616, eyes: 0x4b382c },
    teo: { skin: 0xf0c79b, shirt: 0x6d4bcc, hair: 0xffd76b, eyes: 0x8ee9ff }
  };
  const look = looks[character] || looks.blondini;
  const skinMat = new THREE.MeshStandardMaterial({ color: look.skin, roughness: 0.65 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: look.shirt, roughness: 0.75, emissive: character === 'teo' ? 0x160b35 : 0x000000 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.85 });
  const hairMat = new THREE.MeshStandardMaterial({ color: look.hair, roughness: 0.45 });

  // Torso (Blocky low-poly silhouette matching reference)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.78, 0.34), shirtMat);
  torso.position.y = 1.18;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  // Collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.12, 12), shirtMat);
  collar.position.y = 1.6;
  bodyPivot.add(collar);

  // Head
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.82;
  bodyPivot.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 16), skinMat);
  head.scale.set(0.95, 1.08, 0.95);
  head.castShadow = true;
  headGroup.add(head);

  if (character === 'stinklo') {
    // Dense rounded curls and a soft fringe.
    const curlGeo = new THREE.IcosahedronGeometry(0.075, 1);
    for (let i = 0; i < 34; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / 34) * 0.72;
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const curl = new THREE.Mesh(curlGeo, hairMat);
      curl.position.set(0.22 * Math.sin(phi) * Math.cos(theta), 0.06 + 0.2 * Math.cos(phi), 0.2 * Math.sin(phi) * Math.sin(theta));
      headGroup.add(curl);
    }
  } else {
    // Blondini's signature spiked blond hair; Teo gets a brighter golden crown.
    const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.21, 0.14, 14), hairMat);
    crownBase.position.y = 0.12;
    headGroup.add(crownBase);
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(character === 'teo' ? 0.075 : 0.065, character === 'teo' ? 0.21 : 0.18, 6), hairMat);
      spike.position.set(Math.cos(angle) * 0.14, 0.23, Math.sin(angle) * 0.14);
      spike.rotation.z = -Math.cos(angle) * 0.25;
      spike.rotation.x = Math.sin(angle) * 0.25;
      headGroup.add(spike);
    }
    const centerSpike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 6), hairMat);
    centerSpike.position.y = 0.26;
    headGroup.add(centerSpike);
  }

  // Eyes & Lips (Facing -Z forward)
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pupilMat = new THREE.MeshBasicMaterial({ color: look.eyes });
  const lipMat = new THREE.MeshStandardMaterial({ color: 0xb85d6f, roughness: 0.4 });

  [-0.075, 0.075].forEach((x) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 10), eyeWhiteMat);
    eye.position.set(x, 0.02, -0.19);
    headGroup.add(eye);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), pupilMat);
    pupil.position.set(x, 0.02, -0.22);
    headGroup.add(pupil);
  });

  const lips = new THREE.Mesh(new THREE.TorusGeometry(0.036, character === 'blondini' ? 0.021 : 0.014, 8, 16), lipMat);
  lips.position.set(0, -0.08, -0.2);
  lips.scale.set(1.25, 0.85, 0.8);
  headGroup.add(lips);

  // Arms with shoulder pivots
  function makeArm(isRight) {
    const shoulder = new THREE.Group();
    shoulder.position.set(isRight ? 0.41 : -0.41, 1.5, 0);

    const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.18), shirtMat);
    upperArm.position.y = -0.26;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), skinMat);
    hand.position.y = -0.58;
    shoulder.add(hand);

    return { shoulder, hand };
  }

  const leftArm = makeArm(false);
  const rightArm = makeArm(true);
  bodyPivot.add(leftArm.shoulder);
  bodyPivot.add(rightArm.shoulder);

  // Draped Nutella Tissue in Right Hand
  const coatedTex = createNutellaTissueTexture(true);
  const cleanTex = createNutellaTissueTexture(false);

  const tissueMat = new THREE.MeshStandardMaterial({
    map: coatedTex,
    side: THREE.DoubleSide,
    roughness: 0.75
  });

  const tissueGeo = new THREE.ConeGeometry(0.16, 0.36, 14, 1, true);
  const tissueMesh = new THREE.Mesh(tissueGeo, tissueMat);
  tissueMesh.position.set(0, -0.74, -0.05);
  tissueMesh.rotation.x = 0.25;
  rightArm.shoulder.add(tissueMesh);

  // Hanging Nutella droplet under tissue
  const dropMat = new THREE.MeshPhysicalMaterial({
    color: 0x260e04,
    roughness: 0.12,
    clearcoat: 1.0
  });
  const hangingDrop = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 10), dropMat);
  hangingDrop.scale.set(0.85, 1.45, 0.85);
  hangingDrop.position.set(0, -0.2, 0.04);
  tissueMesh.add(hangingDrop);

  // Legs with hip pivots
  function makeLeg(isRight) {
    const hip = new THREE.Group();
    hip.position.set(isRight ? 0.17 : -0.17, 0.8, 0);

    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.8, 0.24), pantsMat);
    leg.position.y = -0.4;
    leg.castShadow = true;
    hip.add(leg);

    return hip;
  }

  const leftLeg = makeLeg(false);
  const rightLeg = makeLeg(true);
  bodyPivot.add(leftLeg);
  bodyPivot.add(rightLeg);

  return {
    root,
    bodyPivot,
    headGroup,
    leftArm: leftArm.shoulder,
    rightArm: rightArm.shoulder,
    leftLeg,
    rightLeg,
    tissueMesh,
    tissueMat,
    hangingDrop,
    coatedTex,
    cleanTex,
    character
  };
}

let sharedPoloTex = null;

export function createMinionRig(isBoss = false) {
  if (!sharedPoloTex) {
    sharedPoloTex = createPoloCrestTexture();
  }

  const scale = isBoss ? 2.75 : 1.0;
  const group = new THREE.Group();
  const rigRoot = new THREE.Group();
  rigRoot.scale.setScalar(scale);
  group.add(rigRoot);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd8a986, roughness: 0.65 });
  const poloMat = new THREE.MeshStandardMaterial({ map: sharedPoloTex, roughness: 0.8 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1b1512, roughness: 0.92 });

  // Randomize pants style: jeans, grey joggers, or navy shorts
  const legStyles = [
    { color: 0x253f66, isShorts: false }, // Blue jeans
    { color: 0x6b7280, isShorts: false }, // Grey joggers
    { color: 0x162238, isShorts: true }   // Navy shorts
  ];
  const chosenStyle = isBoss
    ? { color: 0x181c24, isShorts: false }
    : legStyles[Math.floor(Math.random() * legStyles.length)];
  const legMat = new THREE.MeshStandardMaterial({ color: chosenStyle.color, roughness: 0.85 });

  // Polo Torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.25, 0.72, 14), poloMat);
  torso.position.y = 1.15;
  torso.castShadow = true;
  rigRoot.add(torso);

  // Polo Collar
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.14, 0.035, 8, 16),
    new THREE.MeshStandardMaterial({ color: 0x101d33, roughness: 0.8 })
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.52;
  rigRoot.add(collar);

  // Head
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.72;
  rigRoot.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 14), skinMat);
  headGroup.add(head);

  // Coily Mop Hair Cluster (matching curly hair reference)
  const curlGeo = new THREE.IcosahedronGeometry(0.085, 1);
  for (let i = 0; i < 34; i++) {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / 34) * 0.68; // Upper hemisphere + bangs
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const r = 0.19 + (i % 3) * 0.025;
    const curl = new THREE.Mesh(curlGeo, hairMat);
    curl.position.set(
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi) + 0.04,
      r * Math.sin(phi) * Math.sin(theta)
    );
    curl.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    headGroup.add(curl);
  }

  // Boss Wide Nutella Mouth
  if (isBoss) {
    const mouthMat = new THREE.MeshStandardMaterial({ color: 0x2b1106, roughness: 0.2 });
    const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), mouthMat);
    mouth.scale.set(1.3, 0.9, 0.6);
    mouth.position.set(0, -0.06, -0.17);
    headGroup.add(mouth);
  }

  // Arms
  function makeArm(isRight) {
    const shoulder = new THREE.Group();
    shoulder.position.set(isRight ? 0.31 : -0.31, 1.44, 0);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.22, 10), poloMat);
    sleeve.position.y = -0.1;
    shoulder.add(sleeve);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.34, 10), skinMat);
    forearm.position.y = -0.36;
    shoulder.add(forearm);

    return shoulder;
  }

  const leftArm = makeArm(false);
  const rightArm = makeArm(true);
  rigRoot.add(leftArm);
  rigRoot.add(rightArm);

  // Really Skinny Legs
  function makeSkinnyLeg(isRight) {
    const hip = new THREE.Group();
    hip.position.set(isRight ? 0.13 : -0.13, 0.8, 0);

    if (chosenStyle.isShorts) {
      const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.09, 0.32, 10), legMat);
      shorts.position.y = -0.16;
      hip.add(shorts);

      const skinnyShin = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.48, 8), skinMat);
      skinnyShin.position.y = -0.54;
      hip.add(skinnyShin);
    } else {
      const skinnyPant = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.048, 0.78, 10), legMat);
      skinnyPant.position.y = -0.39;
      hip.add(skinnyPant);
    }

    const shoe = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.07, 0.2),
      new THREE.MeshStandardMaterial({ color: 0x111111 })
    );
    shoe.position.set(0, -0.77, -0.04);
    hip.add(shoe);

    return hip;
  }

  const leftLeg = makeSkinnyLeg(false);
  const rightLeg = makeSkinnyLeg(true);
  rigRoot.add(leftLeg);
  rigRoot.add(rightLeg);

  return {
    group,
    rigRoot,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    isBoss
  };
}
