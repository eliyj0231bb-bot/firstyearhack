# Botanical tree assets

`foliage-atlas.png` is a 1448 × 1086 RGBA atlas generated with the built-in ImageGen tool on 2026-11-26. It contains twelve twig cutouts in a four-column, three-row grid. It is generated imagery, not a photograph of the trees at their mapped locations. The final background-extraction pass preserves real alpha; foliage and its wind-deformed shadows both use the same alpha cutoff.

| Row | Column 1 | Column 2 | Column 3 | Column 4 |
| --- | --- | --- | --- | --- |
| 1 | London plane | English oak | Small-leaved lime | Silver birch |
| 2 | Horse chestnut | Sycamore maple | Weeping willow | Lombardy poplar |
| 3 | European beech | Ornamental cherry | Scots pine | English holly |

The species have different crown envelopes, branch habits and trunk proportions. Two branch skeletons per species combine with seeded age, width, height, rotation, tint and bend variation. Willow has hanging sprays, poplar a narrow column, pine tiered clusters, cherry a low spreading vase, and holly a small conical crown. Birch uses a pale trunk with dark lenticels; cherry has horizontal bark marks; pine has warmer upper bark. All trunks reuse the bundled [CC0 photographed bark](../surfaces/README.md) with species-specific shader treatment. The cherry and holly atlas tiles contain a few decorative flowers/berries; this is an illustrative mixed seasonal planting, not a seasonal botanical simulation.

Mapped tree positions are retained where they clear buildings and water. Additional park trees and all species assignments are procedural; a mapped position does not imply a verified species. Street weighting favours plane and lime. Willow is restricted to park/garden placements, but water-edge suitability has not been individually surveyed.

## Reference checks

The geometry distinguishes leaf shape, overall habit and bark, as described in the [Woodland Trust identification guide](https://www.woodlandtrust.org.uk/trees-woods-and-wildlife/british-trees/how-to-identify-trees/). Plane foliage and mottled bark were cross-checked against [Kew's London plane account](https://www.kew.org/plants/london-plane) and [Royal Parks](https://www.royalparks.org.uk/visit/parks/brompton-cemetery/famous-graves-burials/london-plane). These links are references, not image licenses; their photos are not redistributed. Exact site matching and close botanical accuracy remain unscored.

## Rendering and recovery

The alpha-cutout cards use depth writing, double-sided lighting and matching wind-deformed depth materials. Nearby trees use the detailed variant skeleton and small twig cards. Distant trees use a simpler species skeleton and fewer, larger cards from the same atlas cell. Far instances are tiled; individual trees move into shared near batches using camera-distance hysteresis and the union of both players' cameras. A tree belongs to exactly one detail level. Missing atlas files fall back to a small locally drawn cutout texture so both game modes can start offline.

## Render previews

These screenshots show the actual Three.js models and alpha-tested shadows, rather than the image-generation concept alone. Left-to-right order follows the atlas table.

- [Plane, oak, lime and birch](../reference/trees/trees-0.png)
- [Chestnut, sycamore, willow and poplar](../reference/trees/trees-4.png)
- [Beech, cherry, pine and holly](../reference/trees/trees-8.png)
- [Trees in the city](../reference/trees/trees-city.png)

The mapped scene contains 14,215 trees in 1,212 instanced meshes. The same near-street test view measured 855 draw calls after batching, versus 2,547 in the initial botanical implementation (all scene geometry included). These are render counters, not an FPS benchmark. Previews are excluded from the desktop package.

## Generation prompt

Use case: photorealistic-natural. Asset type: ONE production foliage texture atlas for a 3D London city game, PNG with actual transparent background, wide 4:3 canvas ideally 2048 x 1536. Precisely four equal columns and three equal rows, twelve equal rectangular cells, NO borders, NO labels, NO text. Each cell contains ONE isolated realistic leafy twig cluster viewed face on, thin woody twig and multiple natural overlapping leaves, with visible gaps between leaves. Entire twig fits comfortably within its own cell with at least 8% transparent padding on every side. Never overlap cells. All cells have equal scale of cluster relative to cell.
Exact cell order left to right, top to bottom:
Row 1: London plane with large broad five-lobed plane leaves; English oak with rounded deeply lobed oak leaves; small-leaved lime with pointed heart-shaped leaves; silver birch with delicate triangular serrated leaves.
Row 2: horse chestnut with distinct large palmate fans of five to seven leaflets; sycamore maple with coarse five-lobed leaves; weeping willow with long narrow drooping leaves and hanging flexible twig; Lombardy poplar with small diamond-shaped leaves.
Row 3: European beech with smooth oval leaves and subtle wavy edges; ornamental cherry with serrated elongated leaves and just a few pale pink flowers; Scots pine with distinct long needle bundles on a woody shoot; English holly with dark glossy spiny evergreen leaves and a very few red berries.
Realistic leaf veins, varied orientation, a few curled edges, muted natural green pigmentation appropriate for summer London, pine blue-grey green and willow silvery green, soft neutral diffuse overcast lighting. Image must work as double sided alpha-tested leaf cards under real-time lighting: no cast shadows onto any background, no vignette, no ground, no pots, no whole trees, no decorative elements, no white fringe, no checkerboard painted in, genuine zero alpha between branches and around foliage. High botanical differentiation and crisp individual leaf silhouettes.

Background extraction prompt, using the generated atlas as the edit target:

> Precise background extraction for game foliage atlas. Preserve the 4 columns by 3 rows, positions, twelve botanical twig subjects, detailed leaf veins, stems and colours EXACTLY. Remove all white background and pale background shading throughout the image, including all gaps inside the leaves and between twigs. Return a PNG with genuine alpha=0 transparency in these background regions, NOT a white canvas and NOT painted checkerboard. Keep leaf and twig edges crisp without white fringe. Do not add anything. This is an alpha-tested texture for 3D tree foliage, so blank background pixels MUST have zero alpha.
