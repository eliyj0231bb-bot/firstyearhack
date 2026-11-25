import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { ROUTE_WIDTH } from '../game/sightseeingRoute.js';

function strip(route, ranges, height, material, include = () => true) {
  const positions = [], indices = [];
  for (const [left, right] of ranges) {
    const base = positions.length / 3;
    route.samples.forEach(([x, y, z], index) => {
      const yaw = route.directions[index], rx = -Math.cos(yaw), rz = Math.sin(yaw);
      positions.push(x + rx * left, y + height, z + rz * left, x + rx * right, y + height, z + rz * right);
      const a = base + index * 2;
      if (index && include(route.distances[index - 1])) indices.push(a - 2, a - 1, a, a - 1, a + 1, a);
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return new THREE.Mesh(geometry, material);
}

export function createTourDeck(route, { translate, teleport, groundGuide }) {
  const group = new THREE.Group();
  group.name = 'Sightseeing light road';
  const material = (color, opacity) => new THREE.MeshBasicMaterial({
    color, opacity, transparent: true, side: THREE.DoubleSide, depthWrite: false,
  });
  const half = ROUTE_WIDTH / 2;
  const surface = strip(route, [[-half, half]], 0.085, material(0x238dab, 0.08));
  const borders = strip(route, [[-half, -half + 0.12], [half - 0.12, half]], 0.099, material(0x8ce6f3, 0.24));
  const center = strip(route, [[-0.045, 0.045]], 0.103, material(0xc2f6ff, 0.16), distance => distance % 8 < 4);
  surface.renderOrder = 2;
  borders.renderOrder = center.renderOrder = 3;
  group.add(surface, borders, center);
  group.userData.deckMaterials = [surface.material, borders.material, center.material];
  if (groundGuide.length) {
    const guide = new THREE.Group();
    guide.name = 'Sightseeing ground guide';
    const transform = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
    for (const [radius, color, opacity, height] of [[0.32, 0x49e3bd, 0.23, 0.011], [0.13, 0xbaffeb, 0.94, 0.014]]) {
      const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(radius, 10), material(color, opacity), groundGuide.length);
      groundGuide.forEach(([x, y, z], i) => dots.setMatrixAt(i, transform.setPosition(x, y + height, z)));
      dots.renderOrder = 4;
      guide.add(dots);
    }
    group.add(guide);
  }
  for (const [endpoint, point, label, action] of [
    ['start', route.samples[0], 'tourStart', 'tourJumpStart'],
    ['finish', route.samples.at(-1), 'tourFinish', 'tourJumpFinish'],
  ]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `lbl tour-endpoint tour-endpoint-${endpoint}`;
    button.dataset.i18n = label;
    button.dataset.tourEndpoint = endpoint;
    button.textContent = translate(label);
    button.title = translate(action);
    button.onclick = () => teleport(endpoint);
    const marker = new CSS2DObject(button);
    marker.position.set(point[0], point[1] + 2.25, point[2]);
    group.add(marker);
  }
  return group;
}

export function setTourDeckEmphasis(deck, emphasis) {
  const [surface, borders, center] = deck.userData.deckMaterials;
  surface.opacity = 0.08 + emphasis * 0.13;
  borders.opacity = 0.24 + emphasis * 0.28;
  center.opacity = 0.16 + emphasis * 0.24;
}

export function createTourMarkers(points) {
  const geometry = new THREE.SphereGeometry(0.55, 12, 8);
  const material = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const markers = new THREE.InstancedMesh(geometry, material, points.length);
  const transform = new THREE.Matrix4();
  const colour = new THREE.Color();
  points.forEach(([x, y, z], index) => {
    markers.setMatrixAt(index, transform.makeTranslation(x, y + 0.65, z));
    markers.setColorAt(index, colour.setHex(index === 0 ? 0x64ec9a : index === points.length - 1 ? 0xffad64 : 0x7be6f6));
  });
  return markers;
}

export function disposeTourVisual(scene, object) {
  if (!object) return;
  scene.remove(object);
  object.traverse(child => {
    if (child.isCSS2DObject) child.element.remove();
    if (child.isInstancedMesh) child.dispose();
    child.geometry?.dispose();
    child.material?.dispose();
  });
}
