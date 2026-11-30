/** Serializable scene shape handed from the server page to the client explorer. */
export type SceneLite = {
  date: string;
  /** Preformatted label such as "Sem 12 · 26". */
  weekLabel: string;
  satellite: string;
  cloudPct: number | null;
  /** True when the scene passed the quality criteria and has an image. */
  usable: boolean;
  imageUrl: string | null;
  reason: string | null;
  sunZenithDeg: number | null;
  elevationM: number | null;
  areaM2: number | null;
};

export type Slot = "a" | "b";
export type ViewMode = "swipe" | "side" | "fade";

export const SLOT_STYLE: Record<Slot, { dot: string; bg: string; ring: string; text: string; label: string }> = {
  a: { dot: "bg-copper", bg: "bg-copper", ring: "border-copper ring-1 ring-copper", text: "text-copper", label: "A" },
  b: {
    dot: "bg-huasco",
    bg: "bg-huasco-deep",
    ring: "border-huasco-deep ring-1 ring-huasco-deep",
    text: "text-huasco-deep",
    label: "B",
  },
};
