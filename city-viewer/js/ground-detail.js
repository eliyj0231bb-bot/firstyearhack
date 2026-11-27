import * as THREE from 'three';

const CELL = 12;

export function createSidewalkSurface() {
  const cells = new Map();
  const cell = value => Math.floor(value / CELL);
  return {
    addTriangle(a, b, c) {
      const e = [b[0] - a[0], b[2] - a[2]], f = [c[0] - a[0], c[2] - a[2]];
      const area = e[0] * f[1] - e[1] * f[0];
      if (Math.abs(area) < 1e-5) return;
      const triangle = { a, e, f, invArea: 1 / area, dyB: b[1] - a[1], dyC: c[1] - a[1] };
      const minX = cell(Math.min(a[0], b[0], c[0])), maxX = cell(Math.max(a[0], b[0], c[0]));
      const minZ = cell(Math.min(a[2], b[2], c[2])), maxZ = cell(Math.max(a[2], b[2], c[2]));
      for (let x = minX; x <= maxX; x++) {
        for (let z = minZ; z <= maxZ; z++) {
          const key = `${x},${z}`;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(triangle);
        }
      }
    },
    heightAt(x, z) {
      let height;
      const candidates = cells.get(`${cell(x)},${cell(z)}`);
      if (!candidates) return height;
      for (const { a, e, f, invArea, dyB, dyC } of candidates) {
        const px = x - a[0], pz = z - a[2];
        const u = (px * f[1] - pz * f[0]) * invArea;
        const v = (e[0] * pz - e[1] * px) * invArea;
        if (u < -1e-5 || v < -1e-5 || u + v > 1.00001) continue;
        const floor = a[1] + u * dyB + v * dyC;
        height = height === undefined ? floor : Math.max(height, floor);
      }
      return height;
    },
  };
}

function roundCover(ctx) {
  const circle = (radius, colour) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(64, 64, radius, 0, Math.PI * 2);
    ctx.fill();
  };
  circle(61, '#242624');
  circle(57, '#6e6b61');
  circle(53, '#353a38');
  circle(48, '#5f5e53');
  ctx.save();
  ctx.beginPath();
  ctx.arc(64, 64, 46, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(64, 64);
  ctx.rotate(Math.PI / 4);
  for (let y = -66; y < 66; y += 12) {
    for (let x = -66; x < 66; x += 12) {
      ctx.fillStyle = '#3b3c36';
      ctx.fillRect(x + 1, y + 2, 8, 5);
      ctx.fillStyle = '#838073';
      ctx.fillRect(x, y, 8, 3);
    }
  }
  ctx.restore();
  for (const x of [32, 96]) {
    ctx.fillStyle = '#282927';
    ctx.fillRect(x - 5, 61, 10, 5);
  }
}

function drainGrate(ctx) {
  ctx.fillStyle = '#292a27';
  ctx.fillRect(1, 1, 126, 126);
  ctx.fillStyle = '#747168';
  ctx.fillRect(6, 5, 116, 118);
  ctx.fillStyle = '#494a43';
  ctx.fillRect(12, 10, 104, 108);
  for (let y = 15; y < 110; y += 12) {
    for (const x of [17, 68]) {
      ctx.fillStyle = '#202323';
      ctx.fillRect(x, y, 43, 6);
      ctx.fillStyle = '#858176';
      ctx.fillRect(x, y + 7, 43, 2);
    }
  }
}

function tactilePaving(ctx) {
  ctx.fillStyle = '#ad9872';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#8c7959';
  ctx.fillRect(0, 63, 128, 2);
  ctx.fillRect(63, 0, 2, 128);
  for (const y of [16, 48, 80, 112]) {
    for (const x of [16, 48, 80, 112]) {
      const relief = ctx.createRadialGradient(x - 2, y - 3, 1, x, y, 9);
      relief.addColorStop(0, '#d2bd93');
      relief.addColorStop(0.7, '#b5a17b');
      relief.addColorStop(1, '#8a795c');
      ctx.fillStyle = relief;
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function fittingTexture(draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  draw(ctx);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < image.data.length; i += 4) {
    const variation = ((Math.imul(i + 1, 0x9e3779b1) ^ (i << 10)) >>> 27) - 16;
    for (let channel = 0; channel < 3; channel++) image.data[i + channel] += variation * 0.55;
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function addStreetFittings(scene, { drains, covers, tactile }) {
  const materials = [];
  const transform = new THREE.Matrix4();
  const group = new THREE.Group();
  group.name = 'Street surface fittings';
  for (const [name, points, draw, width, length, metalness] of [
    ['Kerbside drain grates', drains, drainGrate, 0.37, 0.52, 0.35],
    ['Cast iron access covers', covers, roundCover, 0.64, 0.64, 0.42],
    ['Tactile crossing paving', tactile, tactilePaving, 0.68, 1.7, 0],
  ]) {
    if (!points.length) continue;
    const geometry = new THREE.PlaneGeometry(width, length).rotateX(-Math.PI / 2);
    const material = new THREE.MeshStandardMaterial({
      map: fittingTexture(draw), roughness: metalness ? 0.72 : 0.94, metalness, alphaTest: 0.5,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    });
    const mesh = new THREE.InstancedMesh(geometry, material, points.length);
    mesh.name = name;
    points.forEach(({ x, y, z, yaw }, index) => {
      mesh.setMatrixAt(index, transform.makeRotationY(yaw).setPosition(x, y, z));
    });
    mesh.receiveShadow = true;
    group.add(mesh);
    materials.push(material);
  }
  scene.add(group);
  return materials;
}
