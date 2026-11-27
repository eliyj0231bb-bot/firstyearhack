// Atlas order is fixed: four columns, three rows. Dimensions are metres.
// These are plausible planted specimens, not an inventory of London's species.
export const TREE_SPECIES = [
  { id: 'plane', name: 'London plane', latin: 'Platanus × hispanica', shape: 'spreading', height: 13, radius: 4.5, base: 4.2, trunk: .40, bark: 'plane', leafSize: .86, branches: 9, street: 34, park: 15 },
  { id: 'oak', name: 'English oak', latin: 'Quercus robur', shape: 'broad', height: 12, radius: 5.1, base: 3.1, trunk: .48, bark: 'rough', leafSize: .65, branches: 10, street: 4, park: 15 },
  { id: 'lime', name: 'Small-leaved lime', latin: 'Tilia cordata', shape: 'ovoid', height: 13.5, radius: 3.4, base: 3.3, trunk: .29, bark: 'rough', leafSize: .57, branches: 10, street: 18, park: 10 },
  { id: 'birch', name: 'Silver birch', latin: 'Betula pendula', shape: 'airy', height: 11.5, radius: 2.65, base: 3.2, trunk: .18, bark: 'birch', leafSize: .50, branches: 9, street: 8, park: 9 },
  { id: 'chestnut', name: 'Horse chestnut', latin: 'Aesculus hippocastanum', shape: 'dome', height: 12, radius: 4.4, base: 3.4, trunk: .37, bark: 'rough', leafSize: 1.05, branches: 9, street: 9, park: 10 },
  { id: 'sycamore', name: 'Sycamore maple', latin: 'Acer pseudoplatanus', shape: 'spreading', height: 12.5, radius: 4.0, base: 3.5, trunk: .33, bark: 'plane', leafSize: .76, branches: 9, street: 9, park: 8 },
  { id: 'willow', name: 'Weeping willow', latin: 'Salix × sepulcralis', shape: 'weeping', height: 10.5, radius: 4.8, base: 3.7, trunk: .42, bark: 'rough', leafSize: 1.0, branches: 10, street: 0, park: 7 },
  { id: 'poplar', name: 'Lombardy poplar', latin: "Populus nigra 'Italica'", shape: 'column', height: 16, radius: 1.8, base: 2.8, trunk: .25, bark: 'rough', leafSize: .64, branches: 12, street: 3, park: 6 },
  { id: 'beech', name: 'European beech', latin: 'Fagus sylvatica', shape: 'dome', height: 12.5, radius: 4.2, base: 3.0, trunk: .38, bark: 'smooth', leafSize: .67, branches: 10, street: 2, park: 8 },
  { id: 'cherry', name: 'Ornamental cherry', latin: 'Prunus cultivar', shape: 'vase', height: 6.5, radius: 3.2, base: 2.0, trunk: .20, bark: 'cherry', leafSize: .62, branches: 7, street: 10, park: 5 },
  { id: 'pine', name: 'Scots pine', latin: 'Pinus sylvestris', shape: 'tiered', height: 14, radius: 3.3, base: 6.0, trunk: .29, bark: 'pine', leafSize: .82, branches: 12, street: 1, park: 5 },
  { id: 'holly', name: 'English holly', latin: 'Ilex aquifolium', shape: 'conical', height: 7, radius: 2.0, base: 1.0, trunk: .17, bark: 'smooth', leafSize: .56, branches: 11, street: 2, park: 5 },
];

export function treeRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let n = Math.imul(state ^ (state >>> 15), 1 | state);
    n ^= n + Math.imul(n ^ (n >>> 7), 61 | n);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

export function treeDescriptor(x, z, park = false) {
  const seed = Math.imul(Math.round(x * 10), 73856093) ^ Math.imul(Math.round(z * 10), 19349663);
  const random = treeRandom(seed);
  const key = park ? 'park' : 'street';
  let pick = random() * TREE_SPECIES.reduce((sum, species) => sum + species[key], 0);
  let species = TREE_SPECIES.length - 1;
  for (let i = 0; i < TREE_SPECIES.length; i++) {
    pick -= TREE_SPECIES[i][key];
    if (pick < 0) { species = i; break; }
  }
  const age = random();
  const size = age < .16 ? .58 + random() * .17 : .88 + random() * .30;
  return { x, z, species, variant: random() < .5 ? 0 : 1,
    sx: size * (.83 + random() * .32), sy: size * (.94 + random() * .15),
    sz: size * (.83 + random() * .32), yaw: random() * Math.PI * 2,
    tint: .88 + random() * .17, seed: seed >>> 0 };
}

// Use every active camera; hysteresis prevents oscillation at a tile edge.
export function treeTileNear(bounds, cameras, wasNear, quality = 'mid') {
  const range = ({ low: 60, mid: 100, high: 145 }[quality] ?? 100) + (wasNear ? 28 : 0);
  return cameras.some(camera => {
    const p = camera.position ?? camera;
    const dx = Math.max(bounds.minX - p.x, 0, p.x - bounds.maxX);
    const dz = Math.max(bounds.minZ - p.z, 0, p.z - bounds.maxZ);
    const dy = Math.max(0, p.y - 24);
    return dx * dx + dy * dy + dz * dz < range * range;
  });
}
