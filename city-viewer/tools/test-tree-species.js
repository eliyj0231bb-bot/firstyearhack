const { test } = require('node:test');
const assert = require('node:assert/strict');
const speciesModule = import('../js/tree-species.js');

test('tree identities survive reloads and the two populations contain distinct species and forms', async () => {
  const { TREE_SPECIES, treeDescriptor } = await speciesModule;
  const park = new Set(), street = new Set(), variants = new Set(), sizes = new Set();
  for (let i = 0; i < 1200; i++) {
    const x = i * 17.3 - 2000, z = (i % 73) * 21.7 - 900;
    const tree = treeDescriptor(x,z,true);
    assert.deepEqual(treeDescriptor(x,z,true),tree);
    park.add(tree.species); street.add(treeDescriptor(x,z,false).species);
    variants.add(tree.species + ':' + tree.variant); sizes.add(tree.sy.toFixed(2));
    assert.ok([tree.sx,tree.sy,tree.sz,tree.yaw,tree.tint].every(Number.isFinite));
    assert.ok(tree.sx > .4 && tree.sy > .4 && tree.sz > .4);
  }
  assert.equal(park.size,12);
  assert.equal(variants.size,24);
  assert.ok(sizes.size > 50);
  assert.ok(!street.has(TREE_SPECIES.findIndex(species => species.id === 'willow')));
});

test('tree detail follows either split-screen camera and retains hysteresis when backing away', async () => {
  const { treeTileNear } = await speciesModule;
  const bounds = { minX:0,maxX:100,minZ:0,maxZ:100 };
  const distant = { position: { x:900,y:2,z:900 } };
  const nearby = { position: { x:50,y:2,z:120 } };
  assert.equal(treeTileNear(bounds,[distant],false),false);
  assert.equal(treeTileNear(bounds,[distant,nearby],false),true);
  const edge = { x:50,y:2,z:210 };
  assert.equal(treeTileNear(bounds,[edge],false),false);
  assert.equal(treeTileNear(bounds,[edge],true),true);
  assert.equal(treeTileNear(bounds,[{...edge,z:240}],true),false);
  assert.equal(treeTileNear(bounds,[{x:50,y:800,z:50}],true),false);
  assert.equal(treeTileNear(bounds,[{x:50,y:2,z:185}],false,'low'),false);
  assert.equal(treeTileNear(bounds,[{x:50,y:2,z:185}],false,'high'),true);
});
