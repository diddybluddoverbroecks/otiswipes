import * as THREE from 'three';

export function createTileTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Base off-white tile
  ctx.fillStyle = '#c8cbc4';
  ctx.fillRect(0, 0, 512, 512);

  // Grime patches
  for (let i = 0; i < 180; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 10 + Math.random() * 45;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, 'rgba(62, 66, 56, 0.18)');
    grad.addColorStop(1, 'rgba(62, 66, 56, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tile grout grid
  ctx.strokeStyle = '#3a3d37';
  ctx.lineWidth = 4;
  const step = 64;
  for (let x = 0; x <= 512; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (let y = 0; y <= 512; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createCorridorWallTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Upper painted wall
  ctx.fillStyle = '#dcdad1';
  ctx.fillRect(0, 0, 512, 300);

  // Lower brick/dado rail
  ctx.fillStyle = '#5c6b73';
  ctx.fillRect(0, 300, 512, 212);

  // Trim stripe
  ctx.fillStyle = '#2b343b';
  ctx.fillRect(0, 292, 512, 12);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createNutellaTissueTexture(coated = true) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Crisp white tissue paper with subtle fiber lines
  ctx.fillStyle = '#f5f6f7';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(200, 205, 210, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 256; i += 8) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  if (coated) {
    // Gloppy dark chocolate-hazelnut smear in center
    const grad = ctx.createRadialGradient(128, 132, 10, 128, 132, 72);
    grad.addColorStop(0, '#230e05');
    grad.addColorStop(0.65, '#3b190a');
    grad.addColorStop(0.88, 'rgba(68, 30, 12, 0.75)');
    grad.addColorStop(1, 'rgba(68, 30, 12, 0)');
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.ellipse(128, 132, 46, 68, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Glossy specular highlight painted onto smear
    ctx.fillStyle = 'rgba(255, 230, 210, 0.25)';
    ctx.beginPath();
    ctx.ellipse(116, 114, 10, 22, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

export function createPoloCrestTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Navy polo fabric
  ctx.fillStyle = '#15253f';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle fabric weave
  ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
  for (let y = 0; y < 256; y += 4) {
    ctx.fillRect(0, y, 256, 1);
  }

  // Left chest school emblem (circle ring matching reference)
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(178, 86, 16, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#f43f5e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(182, 86, 11, 0, Math.PI * 2);
  ctx.stroke();

  return new THREE.CanvasTexture(canvas);
}

export function createSplatterTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, 256, 256);

  // Main glop
  ctx.fillStyle = '#2d1206';
  ctx.beginPath();
  ctx.arc(128, 128, 52, 0, Math.PI * 2);
  ctx.fill();

  // Organic globby lobes & outer droplets
  for (let i = 0; i < 22; i++) {
    const angle = (i / 22) * Math.PI * 2 + Math.random() * 0.3;
    const dist = 35 + Math.random() * 68;
    const r = 6 + Math.random() * 20;
    ctx.beginPath();
    ctx.arc(128 + Math.cos(angle) * dist, 128 + Math.sin(angle) * dist, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glossy wet sheen highlights
  ctx.fillStyle = 'rgba(255, 220, 195, 0.28)';
  ctx.beginPath();
  ctx.ellipse(112, 110, 16, 8, -0.5, 0, Math.PI * 2);
  ctx.fill();

  return new THREE.CanvasTexture(canvas);
}
