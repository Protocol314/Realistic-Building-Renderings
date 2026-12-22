# Research notes

English | [한국어](RESEARCH-ko.md)

No architectural plan and no confirmed remains of the Library of Alexandria survive. This scene takes its framework from the few words in ancient texts and from comparable buildings of the period, and fills in the rest with design assumptions. The two are listed separately below.

## Based on evidence

| Evidence | In the scene | Source |
|---|---|---|
| The Mouseion stood in the royal quarter and had a walk (peripatos), a place to sit and debate (exedra) and a large house (oikos) with a common dining hall | Colonnades around a courtyard, scholars debating in them, a large hall at the far end | Strabo's account, [Mouseion](https://en.wikipedia.org/wiki/Mouseion), [Encyclopaedia Romana](https://penelope.uchicago.edu/~grout/encyclopaedia_romana/library.html) |
| The main room of the library at Pergamum measured about 13.6 × 15.2 m and held a large statue on a base | Statue of a Muse in the niche at the end of the reading hall | [Library of Pergamum](https://www.wikipedia.com/wiki/Library_of_Pergamum), [Encyclopaedia Romana](https://penelope.uchicago.edu/~grout/encyclopaedia_Romana/greece/paganism/pergamumlibrary.html) |
| Scale and two-storey colonnades of Hellenistic stoas (Stoa of Attalos, 115 × 20 m) | Column spacing and depth of the colonnades, upper gallery of the reading hall | [Stoa of Attalus](https://EN.wikipedia.com/wiki/Stoa_of_Attalus) |
| Alexandrian Corinthian capitals were in use in the Ptolemaic period | Capitals of the front and of the reading hall's lower storey | [Archaeopress](https://www.archaeopress.com/Archaeopress/Products/9781803272399) |
| The Serapeum was laid out as a wide courtyard surrounded by colonnades | Reference for the proportions of the overall layout | [Journal of Roman Studies](https://www.cambridge.org/core/journals/journal-of-roman-studies/article/abs/reconstructing-the-serapeum-in-alexandria-from-the-archaeological-evidence/2B41066E2FD232545126880FC6D0E5F3) |
| Scrolls were stacked on their sides in divided shelves, with a name tag (sillybos) at the end | Compartmented shelves with hanging tags | [History of Information 3089](https://historyofinformation.com/detail.php?entryid=3089), [2678](https://www.historyofinformation.com/detail.php?id=2678), [UCL Digital Egypt](https://www.ucl.ac.uk/museums-static/digitalegypt/writing/library/anceg.html) |
| The Pharos lighthouse had three tiers, square, octagonal and cylindrical, with an estimated height of about 103–118 m | Three-tier tower about 113 m high | [Pharos](https://wikipedia.com/wiki/Pharos), [Encyclopaedia Romana](https://penelope.uchicago.edu/encyclopaedia_Romana/greece/paganism/pharos.html) |
| The Heptastadion causeway was about 1.2 km long | Causeway between the harbour and Pharos island | [Pharos](https://wikipedia.com/wiki/Pharos) |
| Men wore a himation over a chiton, draped over the left shoulder | Scholars in himatia, librarians and scribes in belted chitons | [Himation](https://en.wikipedia.org/wiki/Himation), [The Met](https://www.metmuseum.org/essays/the-chiton-peplos-and-himation-in-modern-dress) |

## Design assumptions

- The exact site and orientation of the building, the number of front columns (hexastyle), and the dimensions of the courtyard and reading hall
- The high side windows and grilles of the reading hall, the thin translucent stone panes in them, and the bronze railing of the upper gallery
- The stairs along the inner walls of the reading hall up to the gallery
- The courtyard pool with papyrus, and the cypress beds
- The pair of obelisks in the plaza. Their signs imitate the look of hieroglyphs and are not readable text.
- The writing on the scrolls. The strokes are drawn to look like continuous Greek capitals and are not real text.
- The clay lamps, baskets and writing tools on the desks, and where they sit. It is also unconfirmed whether lamps were kept near scrolls.
- The dye colours of the clothes, and where people stand and what they do
- The market on the quay, the number of moored ships, and the layout of houses in the city
- The positions of the sphinxes and statues
- The sounds. The crowd is made of random syllables built from the consonants and three vowels reconstructed for Egyptian, with many voices overlapping. No words are spoken. Egyptian writing left most vowels out, so the pronunciation is approximate, and Greek was also widely spoken in the city.

## Dimensions

1 unit = 1 m. Eye height is 1.67 m, and the building dimensions are collected in `DIM` in [src/config.js](../src/config.js). Columns are about ten lower diameters tall, with entasis and 24 flutes.

## Time of day

Late afternoon (sun at 28°) is the default, with noon (58°) and sunset (9°) as alternatives. The sun's azimuth and elevation were chosen to suit the scene. The colours of the sky and sunlight are computed from atmospheric scattering at that elevation.

## Realism

The results of asking reviewers whether each frame was real footage or CG are in the [README](../README.md#realism-review). The approach draws on a [study of how realistic rendered images are perceived to be](https://mdpi.com/2313-433X/12/3/113). The probe-based indirect light was written from scratch with reference to [DDGI implementation notes](https://cim.mcgill.ca/~derek/files/DDGI-lowres.pdf) and a [related paper](https://ar5iv.arxiv.org/html/2009.10796), and the ambient occlusion with reference to the [three.js GTAOPass documentation](https://threejs.org/docs/pages/GTAOPass.html).
