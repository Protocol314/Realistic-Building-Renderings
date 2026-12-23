# Research notes

English | [한국어](RESEARCH-ko.md)

No certain remains of the Hanging Gardens have been found, and no Babylonian text mentions them. What survives is a handful of descriptions by Greek and Latin writers, most of them centuries later, and Robert Koldewey's excavation of the palace at Babylon. This scene follows those descriptions as closely as they allow and fills in the rest with design assumptions. The two are listed separately below.

## Based on evidence

| Evidence | In the scene | Source |
|---|---|---|
| The gardens rose tier upon tier like a theatre, with vaulted galleries beneath the planted terraces. The top gallery was fifty cubits high, level with the city wall | Five storeys of 5 m, 25 m in all, each stepped back 10 m. The palace walls beside the gardens reach a similar height | [Diodorus 2.10](http://penelope.uchicago.edu/Thayer/E/Roman/Texts/Diodorus_Siculus/2A*.html) |
| Passages between the walls were ten feet wide | Galleries 3.05 m wide | Diodorus 2.10 |
| The roof was made of stone beams, a layer of reeds set in bitumen, two courses of baked brick in cement and sheets of lead, with deep soil on top | The same five layers, visible along the edge of every terrace | Diodorus 2.10 |
| Machines lifted river water to the top, hidden from anyone outside | A room behind the gate with a bucket chain over a shaft, hidden from the forecourt | Diodorus 2.10 |
| The terraces held royal lodges | A pavilion with hangings on the top terrace | Diodorus 2.10 |
| The gardens stood on vaults and cube-shaped piers of baked brick and asphalt. Screws beside the stairs carried water up from the Euphrates | Vaulted arcades of baked brick with asphalt joints. A pair of screws beside every flight of the outside stairs, ten in all | [Strabo 16.1.5](http://penelope.uchicago.edu/Thayer/E/Roman/Texts/Strabo/16A*.html) |
| The Euphrates flowed through the city and was a stadium wide | River 185 m wide, with a quay on the city side | Strabo 16.1.5 |
| Koldewey found a vaulted building of fourteen rooms and a well with three shafts, the middle one square and the outer two oblong, which he took for a bucket chain and for the gardens themselves | Three shafts side by side in the water-lifting room | [Koldewey, *The Excavations at Babylon*](https://gutenberg.org/files/71398/71398-h/71398-h.htm) |
| Baked bricks of Nebuchadnezzar measured about 33 × 33 × 8 cm, and were laid in bitumen with reed matting | Brick courses of 33.5 × 9.2 cm including the joint, with dark joints and asphalt seeping from them | Koldewey, [ISAW, New York University](https://isaw.nyu.edu/exhibitions/ishtar-gate/objects/brick-stamp-nebuchadnezzar-ii) |
| The Ishtar Gate, the Processional Way and the throne room were faced with glazed brick: lions, bulls, rosettes and palm columns on blue | The gate of the gardens is faced in the same manner | Koldewey, [The Met](https://www.metmuseum.org/toah/works-of-art/86.11.60) |
| Babylonians wore a linen tunic to the feet, a woollen one over it and a white cloak, kept their hair long and bound their heads with caps | Townspeople in long tunics and wraps with caps or headbands. Labourers in short tunics | [Herodotus 1.195](https://cts.perseids.org/read/greekLit/tlg0016/tlg001/perseus-eng2/1.195.1-1.195.2), [World History Encyclopedia](https://www.worldhistory.org/article/2198/fashion--dress-in-ancient-mesopotamia/) |
| Round boats of hide and rafts on inflated skins worked the rivers of Mesopotamia | Round boats at the quay and on the river, and rafts | [British Museum](https://www.britishmuseum.org/collection/object/W_1851-0902-4) |

## Where the sources disagree

- **Whether the gardens stood in Babylon at all.** Stephanie Dalley argues that they were Sennacherib's, at Nineveh ([summary](https://blog.oup.com/2013/06/mystery-hanging-garden-babylon/), [discussion in *Iraq*](https://www.cambridge.org/core/journals/iraq/article/hanging-gardens-of-nineveh/86051A98285BE231D9C153F691FD8F2E)). This scene follows the traditional setting: Babylon, in the reign of Nebuchadnezzar II.
- **Where in Babylon.** Koldewey placed them in the north-east corner of the Southern Palace, well away from the river. Others prefer the river bank, because Strabo has the screws draw from the Euphrates. The scene puts them on the bank.
- **Their size.** Diodorus and Strabo give four plethra a side, about 120 m. Koldewey thought this a confusion with the circumference. The front here is 116 m wide at the base, close to the ancient figure.
- **How the water was raised.** Strabo has screws, Koldewey a bucket chain. The scene shows both: a pair of screws beside each flight of stairs, and a bucket chain inside. The screws are in plain view, as Strabo describes them, although Diodorus says that nobody outside could see the machines. Whether the water screw was known before Archimedes is itself disputed.

## Design assumptions

- The outline of the terraces, the number of arches, the position of the outside stairs and the plan of the galleries
- The gate of glazed brick. No source mentions one; its size and design follow the Ishtar Gate and the Processional Way.
- The cascades, basins and open conduits on each terrace
- The way the water travels. Shadufs on the quay fill two basins, and covered conduits take the water under the forecourt to the lowest screws. Each screw empties into a trough that crosses the parapet to a basin on the next terrace. From there the water feeds that terrace's conduit and runs under the paving to the next screw, until it reaches the tanks at the top and comes back down as the cascades. The bucket chain draws from the well and feeds the conduit of the first terrace.
- The solid back wall of the gardens, the walled courts to the north and south, and the palace blocks to the east
- The choice of plants: date palm, pomegranate, fig, plane, willow, tamarisk, cypress, vine and flowering shrubs. The sources mention only trees of great height and of many kinds.
- The pavilion, its carpet, cushions and hangings, the pergolas, the braziers and torches
- The mechanism of the bucket chain and the windlasses
- The dye colours of the clothes, and where people stand and what they do
- The layout of the quay, the houses and the fields, and the distance and height of the ziggurat Etemenanki. Seven stages and about 91 m follow the figures usually quoted; the original source was not checked for this scene.
- The sounds. The crowd is made of random syllables, with no real words.

## Dimensions

1 unit = 1 m. Eye height is 1.67 m, and the building dimensions are collected in `DIM` in [js/lib/config.js](../js/lib/config.js). Storeys are 5 m, stairs have 30 steps of 16.7 × 32 cm and are 2.8 m wide, arches are 2.5 m wide, conduits 42 cm, and the gate is 12 m high.

## Time of day

Late afternoon (sun at 27°) is the default, with noon (60°), dusk (5.5°) and torchlight under the moon as alternatives. The sun's position was chosen to suit the scene. The colours of the sky and sunlight are computed from atmospheric scattering at that elevation.

## Realism

The results of asking reviewers whether each frame was real footage or CG are in the [README](../README.md#realism-review). The ambient occlusion and indirect light bounce draw on [visibility bitmasks](https://arxiv.org/abs/2301.11376) and an [implementation of them](https://cdrinmatane.github.io/posts/ssaovb-code), and the light passing through leaves on [Habel et al. 2007](https://www.cg.tuwien.ac.at/research/publications/2007/Habel_2007_RTT/) and [Wang et al. 2005](https://graphics.cs.yale.edu/sites/default/files/leaf2005.pdf).
