export type ThemePresetId =
  | "midnight-plum"
  | "emerald-flow"
  | "garden-light"
  | "warm-minimal"
  | "midnight-focus"
  | "aurora-focus"
  | "smart-day-classic";

type ThemePreset = {
  id: ThemePresetId;
  name: string;
  description: string;
  theme: "dark" | "light";
  accentColor: string;
  image: string;
};

export const themePresets: ThemePreset[] = [
  {
    id: "midnight-plum",
    name: "Midnight Plum",
    description: "Sunset coral on a rich plum canvas",
    theme: "dark",
    accentColor: "#FC826B",
    image: "/themes/midnight-plum.jpg",
  },
  {
    id: "emerald-flow",
    name: "Emerald Flow",
    description: "A focused, vivid green workspace",
    theme: "dark",
    accentColor: "#0AF272",
    image: "/themes/emerald-flow.jpg",
  },
  {
    id: "garden-light",
    name: "Garden Light",
    description: "A bright garden palette with soft green surfaces",
    theme: "light",
    accentColor: "#36866B",
    image: "/themes/garden-light.jpg",
  },
  {
    id: "warm-minimal",
    name: "Warm Minimal",
    description: "A calm, warm take on the daily planner",
    theme: "light",
    accentColor: "#B56D4D",
    image: "/themes/warm-minimal.jpg",
  },
  {
    id: "midnight-focus",
    name: "Midnight Focus",
    description: "Deep violet surfaces for distraction-free work",
    theme: "dark",
    accentColor: "#B28AFF",
    image: "/themes/midnight-focus.jpg",
  },
  {
    id: "aurora-focus",
    name: "Aurora Focus",
    description: "A deep green canvas with aurora-bright highlights",
    theme: "dark",
    accentColor: "#A6EF63",
    image: "/themes/aurora-focus.jpg",
  },
  {
    id: "smart-day-classic",
    name: "Smart Day Classic",
    description: "The original charcoal and emerald look",
    theme: "dark",
    accentColor: "#0AF272",
    image: "/themes/smart-day-classic.jpg",
  },
];
