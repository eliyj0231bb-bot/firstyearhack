import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TREE_SPECIES, treeDescriptor, treeRandom, treeTileNear } from './tree-species.js';

const UP = new THREE.Vector3(0, 1, 0);
const TAU = Math.PI * 2;
const TILE = 640;
const barkKinds = ['plane', 'rough', 'birch', 'smooth', 'pine', 'cherry'];

function fallbackAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 384;
  const ctx = canvas.getContext('2d');
  for (let species = 0; species < 12; species++) {
    const x = species % 4 * 128, y = Math.floor(species / 4) * 128;
    ctx.strokeStyle = '#796448'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x + 64, y + 115); ctx.lineTo(x + 64, y + 14); ctx.stroke();
    for (let j = 0; j < 7; j++) {
      ctx.fillStyle = species === 10 ? '#596c4e' : '#637c39';
      ctx.beginPath();
      ctx.ellipse(x + 64 + (j % 2 ? 19 : -19), y + 24 + j * 11, species === 6 ? 5 : 14, 23, j % 2 ? .6 : -.6, 0, TAU);
      ctx.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.userData.fallback = true;
  return texture;
}

export async function loadTreeAtlas() {
  let texture;
  try {
    texture = await new THREE.TextureLoader().loadAsync(new URL('../assets/trees/foliage-atlas.png', import.meta.url).href);
  } catch {
    texture = fallbackAtlas();
  }
  texture.name = 'Twelve botanical foliage cutouts';
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

function crownRadius(species, t) {
  if (species.shape === 'column') return species.radius * Math.pow(Math.sin(Math.PI * t), .45);
  if (species.shape === 'conical') return species.radius * (1 - t) * 1.1;
  if (species.shape === 'vase') return species.radius * Math.sin(Math.PI * (.18 + t * .82));
  if (species.shape === 'tiered') return species.radius * (.55 + .45 * Math.sin(t * Math.PI)) * (1 - .45 * t);
  return species.radius * Math.sqrt(Math.max(.03, 1 - ((t - .43) / .59) ** 2));
}

function limb(parts, start, end, lower, upper, kind, radial = 7) {
  const delta = end.clone().sub(start), length = delta.length();
  if (length < .005) return;
  const geometry = new THREE.CylinderGeometry(upper, lower, length, radial, 1, true);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * TAU * (lower + upper) / 2 / 1.1,
    (uv.getY(i) * length + start.y) / 2.2);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, delta.normalize()));
  geometry.translate(...start.clone().add(end).multiplyScalar(.5).toArray());
  geometry.setAttribute('barkKind', new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count).fill(kind), 1));
  parts.push(geometry);
}

// Two different branch skeletons per species; each instance also varies age,
// aspect ratio, orientation, colour and upper-trunk bend.
export function createTreeGeometry(speciesIndex, variant = 0) {
  const species = TREE_SPECIES[speciesIndex];
  const random = treeRandom(9187 + speciesIndex * 103 + variant * 2707);
  const parts = [], farParts = [], twigs = [], kind = barkKinds.indexOf(species.bark);
  const trunkHeight = species.shape === 'vase' ? species.height * .54 : species.height * .90;
  let previous = new THREE.Vector3();
  const bend = new THREE.Vector3((random() - .5) * .65, 0, (random() - .5) * .65);
  for (let i = 1; i <= 6; i++) {
    const t = i / 6;
    const next = bend.clone().multiplyScalar(t * t).setY(trunkHeight * t);
    limb(parts, previous, next, species.trunk * (1 - (i - 1) / 6 * .91), species.trunk * (1 - t * .91), kind, 9);
    limb(farParts, previous, next, species.trunk * (1 - (i - 1) / 6 * .91), species.trunk * (1 - t * .91), kind, 5);
    previous = next;
  }
  // Buttress roots taper into the ground instead of ending in a flat cylinder.
  for (let i = 0; i < 5; i++) {
    const a = i * TAU / 5 + random() * .6;
    limb(parts, new THREE.Vector3(0, .34, 0), new THREE.Vector3(Math.cos(a) * species.trunk * 1.9, -.015, Math.sin(a) * species.trunk * 1.9), species.trunk * .45, .018, kind);
  }
  for (let i = 0; i < species.branches; i++) {
    const t = .08 + i / species.branches * .79;
    const a = i * 2.39996 + random() * .8 + variant;
    const y = species.base + t * (species.height - species.base);
    const radius = crownRadius(species, t) * (.74 + random() * .23);
    const origin = new THREE.Vector3(bend.x * t, y - .9, bend.z * t);
    const elbow = new THREE.Vector3(Math.cos(a) * radius * .5, y + .1 + random() * .6, Math.sin(a) * radius * .5);
    const tip = new THREE.Vector3(Math.cos(a) * radius, y + (species.shape === 'column' ? 1.7 : .7), Math.sin(a) * radius);
    const thick = species.trunk * (.38 - t * .21);
    limb(parts, origin, elbow, thick, thick * .63, kind);
    limb(parts, elbow, tip, thick * .63, .024, kind, 6);
    limb(farParts, origin, tip, thick, .024, kind, 4);
    for (let j = 0; j < 3; j++) {
      const angle = a + (j - 1) * .48;
      const end = new THREE.Vector3(Math.cos(angle) * radius * (1.05 + random() * .17),
        tip.y + (random() - .3) * 1.2, Math.sin(angle) * radius * (1.05 + random() * .17));
      limb(parts, elbow.clone().lerp(tip, .3 + j * .22), end, .037, .009, kind, 5);
      twigs.push(end);
      if (species.shape === 'weeping' || species.shape === 'airy') {
        const hang = end.clone().add(new THREE.Vector3(Math.cos(angle) * .35, species.shape === 'weeping' ? -3.4 - random() * 1.8 : -1.25, Math.sin(angle) * .35));
        limb(parts, end, hang, .013, .003, kind, 4);
      }
    }
  }
  const wood = mergeGeometries(parts); parts.forEach(part => part.dispose());
  const farWood = mergeGeometries(farParts); farParts.forEach(part => part.dispose());
  wood.computeBoundingSphere();

  const leaves = [];
  const count = Math.round(species.radius * species.radius * 36 + (species.height - species.base) * 28);
  for (let i = 0; i < count; i++) {
    const angle = random() * TAU;
    const t = .025 + random() * .95;
    const radial = Math.pow(random(), .38);
    const radius = crownRadius(species, t) * radial;
    let centre = new THREE.Vector3(Math.cos(angle) * radius, species.base + t * (species.height - species.base), Math.sin(angle) * radius);
    if (species.shape === 'tiered') {
      // Irregular needle tufts at bough tips, not evenly stacked cone rings.
      centre.copy(twigs[i % twigs.length]).add(new THREE.Vector3((random() - .5) * 1.65, (random() - .5) * 1.35, (random() - .5) * 1.65));
    } else if (i % 4 === 0) {
      centre.lerp(twigs[i % twigs.length], .75);
    }
    if (species.shape === 'weeping') {
      // Cascades follow the branch tips, rather than a solid dome-shaped shell.
      const tip = twigs[i % twigs.length];
      const drop = random();
      centre.copy(tip).add(new THREE.Vector3((random() - .5) * 1.25, -drop * (3.1 + random() * 1.5), (random() - .5) * 1.25));
      centre.y = Math.max(1.1, centre.y);
    }
    if (species.shape === 'airy' && i % 3 === 0) centre.lerp(twigs[i % twigs.length], .65);
    leaves.push({ centre, angle: random() * TAU, tilt: (random() - .5) * 2.1,
      size: species.leafSize * (.70 + random() * .55), shade: .62 + radial * .28 + random() * .09 });
  }
  return { wood, farWood, near: leafGeometry(leaves, speciesIndex, 1), far: leafGeometry(leaves, speciesIndex, 12) };
}

function leafGeometry(leaves, speciesIndex, stride) {
  const positions = [], normals = [], uvs = [], colours = [], indices = [];
  const col = speciesIndex % 4, row = Math.floor(speciesIndex / 4);
  const margin = .008;
  const rotation = new THREE.Euler(), quaternion = new THREE.Quaternion();
  for (let i = 0; i < leaves.length; i += stride) {
    const leaf = leaves[i], base = positions.length / 3;
    const size = leaf.size * (stride === 1 ? 1 : 3.25);
    rotation.set(leaf.tilt, leaf.angle, speciesIndex === 6 ? .1 * Math.sin(i) : .35 * Math.sin(i));
    quaternion.setFromEuler(rotation);
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(quaternion);
    // Bent cards and softened outward normals make the canopy read as a volume.
    for (const [x, y, u, v] of [[-.5,-.5,0,0],[.5,-.5,1,0],[.5,.5,1,1],[-.5,.5,0,1]]) {
      const p = new THREE.Vector3(x * size, y * size, x * y * size * .19).applyQuaternion(quaternion).add(leaf.centre);
      positions.push(p.x, p.y, p.z);
      const n = new THREE.Vector3(leaf.centre.x, 2.8, leaf.centre.z).normalize().multiplyScalar(.65).addScaledVector(normal, .35).normalize();
      normals.push(n.x, n.y, n.z);
      uvs.push((col + margin + u * (1 - margin * 2)) / 4, 1 - (row + 1 - margin - v * (1 - margin * 2)) / 3);
      colours.push(leaf.shade, leaf.shade, leaf.shade);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setIndex(indices); geometry.computeBoundingSphere();
  return geometry;
}

function windMaterial(material, time, foliage = false) {
  material.onBeforeCompile = shader => {
    shader.uniforms.uTreeTime = time;
    shader.vertexShader = 'uniform float uTreeTime;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 treeAnchor = vec3(0.0);
      #ifdef USE_INSTANCING
        treeAnchor = instanceMatrix[3].xyz;
      #endif
      float treePhase = treeAnchor.x * .13 + treeAnchor.z * .19;
      float treeHeight = max(position.y - .8, 0.0);
      // A permanent small bend gives each seeded tree a distinct silhouette.
      transformed.x += sin(treePhase) * treeHeight * treeHeight * .0021;
      transformed.z += cos(treePhase * 1.7) * treeHeight * treeHeight * .0016;
      float sway = sin(uTreeTime * .85 + treePhase) + .35 * sin(uTreeTime * 1.6 + treePhase * .7);
      transformed.x += sway * treeHeight * treeHeight * .00065;
      transformed.z += sway * treeHeight * .004;
      ${foliage ? 'transformed.x += sin(uTreeTime * 2.8 + position.y * 3.1 + position.x * 2.0 + treePhase) * .022;' : ''}
    `);
    if (!foliage && material.isMeshStandardMaterial) {
      shader.vertexShader = 'attribute float barkKind; varying float vBarkKind; varying vec3 vTreePoint;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBarkKind=barkKind;vTreePoint=position;');
      shader.fragmentShader = 'varying float vBarkKind; varying vec3 vTreePoint;\n' + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        float grain = dot(diffuseColor.rgb, vec3(.299,.587,.114));
        float fleck = sin(vTreePoint.y * 28.0 + sin(vTreePoint.x * 21.0) * 2.0 + sin(vTreePoint.z * 19.0));
        if(vBarkKind > 1.5 && vBarkKind < 2.5) {
          float mark = smoothstep(.91,1.0,fleck) * .48;
          diffuseColor.rgb = vec3(.73,.74,.69) * (.81 + grain * .45) - mark;
        } else if(vBarkKind > 2.5 && vBarkKind < 3.5) {
          diffuseColor.rgb = vec3(.36,.37,.34) * (.75 + grain * .45);
        } else if(vBarkKind > 3.5 && vBarkKind < 4.5) {
          diffuseColor.rgb *= mix(vec3(.86,.75,.62),vec3(1.3,.77,.47),smoothstep(4.0,8.0,vTreePoint.y));
        } else if(vBarkKind > 4.5) {
          diffuseColor.rgb *= vec3(.95,.72,.64) * (1.0 - smoothstep(.90,1.0,fleck) * .32);
        } else if(vBarkKind > .5) {
          diffuseColor.rgb *= vec3(.66,.62,.53);
        }
      `);
    }
  };
  material.customProgramCacheKey = () => 'botanical-tree-v1-' + foliage + '-' + material.type;
}

export function createTreePopulation({ scene, points, atlas, bark, time, ground, addCircle, occupy }) {
  const root = new THREE.Group(); root.name = 'London botanical trees'; scene.add(root);
  const leafMaterial = new THREE.MeshStandardMaterial({ map: atlas, alphaTest: .48, side: THREE.DoubleSide,
    roughness: .86, vertexColors: true, color: 0xb9c3af });
  leafMaterial.name = 'Botanical foliage · twelve generated leaf clusters';
  const woodMaterial = new THREE.MeshStandardMaterial({ map: bark, bumpMap: bark, bumpScale: .025, roughness: .96 });
  woodMaterial.name = 'Species bark · photographed texture and lenticels';
  const leafDepth = new THREE.MeshDepthMaterial({ map: atlas, alphaTest: .48, side: THREE.DoubleSide, depthPacking: THREE.RGBADepthPacking });
  const woodDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  for (const [material, foliage] of [[leafMaterial,true],[woodMaterial,false],[leafDepth,true],[woodDepth,false]]) windMaterial(material,time,foliage);
  const descriptors = [], farBuckets = new Map(), nearBuckets = new Map(), prototypes = new Map();
  const states = new Map();
  for (const [x,z,park] of points) {
    const tree = treeDescriptor(x,z,Boolean(park)); tree.y = ground(x,z);
    descriptors.push(tree);
    const farKey = Math.floor(x / TILE) + ',' + Math.floor(z / TILE) + ':' + tree.species;
    const nearKey = tree.species * 2 + tree.variant;
    if (!farBuckets.has(farKey)) farBuckets.set(farKey,{ trees: [], meshes: [], near: false });
    if (!nearBuckets.has(nearKey)) nearBuckets.set(nearKey,{ trees: [], meshes: [], near: true });
    const far = farBuckets.get(farKey), near = nearBuckets.get(nearKey);
    far.trees.push(tree); near.trees.push(tree);
    states.set(tree,{ near: false, farBucket: far, nearBucket: near,
      bounds: { minX:x,maxX:x,minZ:z,maxZ:z } });
    addCircle(x,z,TREE_SPECIES[tree.species].trunk * Math.max(tree.sx,tree.sz) + .045);
    occupy(x,z);
  }
  const matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), position = new THREE.Vector3(), scale = new THREE.Vector3();
  const colour = new THREE.Color();
  function instances(geometry, material, bucket, name, foliage) {
    const mesh = new THREE.InstancedMesh(geometry,material,bucket.trees.length); mesh.name = name;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0,colour); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.customDepthMaterial = foliage ? leafDepth : woodDepth;
    mesh.userData.species = bucket.trees[0].species;
    mesh.userData.variant = bucket.near ? bucket.trees[0].variant : 0;
    mesh.userData.treeDetail = bucket.near ? 'near' : 'far';
    bucket.meshes.push(mesh);
    root.add(mesh); return mesh;
  }
  function refill(bucket) {
    let count = 0;
    for (const tree of bucket.trees) {
      if (states.get(tree).near !== bucket.near) continue;
      matrix.compose(position.set(tree.x,tree.y,tree.z),quaternion.setFromAxisAngle(UP,tree.yaw),scale.set(tree.sx,tree.sy,tree.sz));
      colour.setRGB(tree.tint,tree.tint,tree.tint * .98);
      for (const mesh of bucket.meshes) { mesh.setMatrixAt(count,matrix); mesh.setColorAt(count,colour); }
      count++;
    }
    for (const mesh of bucket.meshes) {
      mesh.count = count; mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
      if (count) { mesh.computeBoundingSphere(); mesh.boundingSphere.radius += 2; }
    }
  }
  for (const bucket of [...nearBuckets.values(),...farBuckets.values()]) {
    const tree = bucket.trees[0], variant = bucket.near ? tree.variant : 0;
    const key = tree.species * 2 + variant;
    if (!prototypes.has(key)) prototypes.set(key,createTreeGeometry(tree.species,variant));
    const model = prototypes.get(key), name = TREE_SPECIES[tree.species].name;
    instances(bucket.near ? model.wood : model.farWood,woodMaterial,bucket,name + ' · branching trunks',false);
    instances(bucket.near ? model.near : model.far,leafMaterial,bucket,name + (bucket.near ? ' · near foliage' : ' · distant foliage'),true);
    refill(bucket);
  }
  let previousCameras = [], previousQuality;
  return { root, descriptors, materials: [leafMaterial,woodMaterial],
    update(cameras,quality) {
      const positions = cameras.map(camera => camera.position ?? camera);
      if (previousQuality === quality && positions.length === previousCameras.length &&
        positions.every((p,i) => previousCameras[i].distanceToSquared(p) < 9)) return;
      previousCameras = positions.map(p => new THREE.Vector3(p.x,p.y,p.z)); previousQuality = quality;
      const dirty = new Set();
      for (const tree of descriptors) {
        const state = states.get(tree);
        const next = treeTileNear(state.bounds,cameras,state.near,quality);
        if (next === state.near) continue;
        state.near = next; dirty.add(state.farBucket); dirty.add(state.nearBucket);
      }
      dirty.forEach(refill);
    },
  };
}
