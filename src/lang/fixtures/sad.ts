/** Hand-written 8-bar example program: the few-shot example in the system prompt. */
export const promptExample = `root = Song("Empty Rooms", 70, "A", "minor", 8, [
  Knob("loneliness", "tempo:-,loudness:-,brightness:-,space:+,density:-", 40),
  Toggle("let it resolve hopefully", "brightness:+,loudness:+", false)
], [
  DrumPattern(1, 8, "x.......x.......", "....x.......x...", "x.x.x.x.x.x.x.x."),
  Chord("Am", 1, 1, 4, true),
  Note("bass", "A2", 1, 1, 4, 0.8),
  Chord("F", 2, 1, 4, true),
  Note("bass", "F2", 2, 1, 4, 0.8),
  Note("piano", "A4", 2, 1, 1.5, 0.7),
  Note("piano", "G4", 2, 2.5, 0.5, 0.6),
  Note("piano", "F4", 2, 3, 1, 0.65),
  Note("piano", "E4", 2, 4, 1, 0.6),
  Chord("C", 3, 1, 4, true),
  Note("bass", "C3", 3, 1, 4, 0.8),
  Note("piano", "E4", 3, 1, 2, 0.7),
  Note("piano", "G4", 3, 3, 1, 0.65),
  Note("piano", "C5", 3, 4, 1, 0.75),
  Chord("G", 4, 1, 4, true),
  Note("bass", "G2", 4, 1, 4, 0.8),
  Note("piano", "B4", 4, 1, 1.5, 0.7),
  Note("piano", "A4", 4, 2.5, 0.5, 0.6),
  Note("piano", "G4", 4, 3, 2, 0.65),
  Chord("Am", 5, 1, 4, true),
  Note("bass", "A2", 5, 1, 4, 0.8),
  Note("piano", "C5", 5, 1, 1, 0.75),
  Note("piano", "B4", 5, 2, 1, 0.7),
  Note("piano", "A4", 5, 3, 2, 0.7),
  Chord("F", 6, 1, 4, true),
  Note("bass", "F2", 6, 1, 4, 0.8),
  Note("piano", "F4", 6, 1, 1, 0.6),
  Note("piano", "A4", 6, 2, 1, 0.65),
  Note("piano", "C5", 6, 3, 1.5, 0.75),
  Note("piano", "A4", 6, 4.5, 0.5, 0.6),
  Chord("Dm", 7, 1, 4, true),
  Note("bass", "D2", 7, 1, 4, 0.8),
  Note("piano", "D5", 7, 1, 1.5, 0.8),
  Note("piano", "C5", 7, 2.5, 0.5, 0.7),
  Note("piano", "A4", 7, 3, 1, 0.65),
  Note("piano", "F4", 7, 4, 1, 0.6),
  Chord("E", 8, 1, 4, true),
  Note("bass", "E2", 8, 1, 4, 0.8),
  Note("piano", "E4", 8, 1, 1, 0.65),
  Note("piano", "G#4", 8, 2, 1, 0.7),
  Note("piano", "B4", 8, 3, 2, 0.75)
])
`;

/** Test fixture: the example plus one deliberately invalid note (pitch "H4"). */
export const sadExample = promptExample.replace(
  '  Note("piano", "F4", 6, 1, 1, 0.6),',
  '  Note("piano", "H4", 5, 4, 1, 0.5),\n  Note("piano", "F4", 6, 1, 1, 0.6),',
);
