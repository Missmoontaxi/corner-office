// The conference room's scene layout, from its own manifest. The office's rules carry over unchanged.
import manifest from "../../rooms/conference/manifest.json";
import { sceneLayout, type SceneManifest } from "../scene/layout";

export const roomManifest = manifest;
export const room = sceneLayout(manifest as SceneManifest);

// The labels a tap reads on the gray-box, until each object is wired in #29 and #31.
export const ROOM_LABELS: Record<string, string> = {
  display: "Wall display",
  whiteboard: "Whiteboard",
  door: "Door back to the office",
  speakerphone: "Speakerphone",
  pastry_box: "Pastry box",
  sticky_notes: "Sticky notes",
  open_laptop: "Open laptop",
  agenda: "Printed agenda",
};
