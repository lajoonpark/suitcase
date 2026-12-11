import { CASSETTE_SIZE, cassettePicture } from "./cassettePicture";

export const alt = "A cassette labelled: Type a feeling. The band plays it.";
export const size = CASSETTE_SIZE;
export const contentType = "image/png";

/** What the app looks like where its link is posted. */
export default function Image() {
  return cassettePicture("Type a feeling. The band plays it.");
}
