# Sample credits

Piano (`piano/`), acoustic guitar (`guitar/`), electric bass (`bass/`), violin (`violin/`),
electric guitar (`electric-guitar/`), harp (`harp/`) and upright bass (`upright-bass/`) samples are from
[tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments) by Nicholas Brosowsky,
licensed [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The originals come from
public-domain sources and were edited (trimmed, volume-matched, normalized) by the author.
A subset of the notes is included; Tone.js pitch-shifts between them.

The violin, electric guitar, harp and upright bass were changed for this app: shortened to 4 or 5
seconds with a fade-out, and re-encoded as mono 96 kbps (see `scripts/fetch-samples.sh`).

Drum kit (`drum-kit/`) and brushes (`brushes/`) are from
[Big Rusty Drums](https://github.com/sfzinstruments/karoryfer.big-rusty-drums) by Karoryfer Samples,
released to the public domain ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)). The close
and overhead microphones were mixed together, and each hit was shortened and brought to one peak.

Music box, synth bass and the drum machine are synthesized in the browser with Tone.js (no samples).
