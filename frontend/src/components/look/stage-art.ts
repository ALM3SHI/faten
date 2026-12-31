/**
 * The painting of each page (public/look/pages, one per look, `-s` for phones)
 * and the colour of its sky at the top edge, which carries on above the picture
 * where the box is taller than it.
 */
export const STAGE_ART = {
  exams: "#3e3ea2",
  attendance: "#565bbc",
  schedule: "#5559b9",
  transcript: "#3c3b91",
  advisor: "#26266a",
  study: "#4a4b87",
  reviews: "#26276e",
  focus: "#5c62b9",
  profile: "#3a4190",
  offline: "#4f53a6",
  lost: "#222367",
  map: "#414898",
} as const;
export type StageArt = keyof typeof STAGE_ART;
