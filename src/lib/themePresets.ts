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
    description: "Soft violet on a deep plum canvas",
    theme: "dark",
    accentColor: "#C084FC",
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
    description: "An easy-on-the-eyes light theme",
    theme: "light",
    accentColor: "#36866B",
    image: "/themes/garden-light.jpg",
  },
  {
    id: "warm-minimal",
    name: "Warm Minimal",
    description: "Warm neutral surfaces with a calm accent",
    theme: "light",
    accentColor: "#B56D4D",
    image: "/themes/warm-minimal.jpg",
  },
  {
    id: "midnight-focus",
    name: "Midnight Focus",
    description: "A quiet dark palette with a cool accent",
    theme: "dark",
    accentColor: "#6E9EFF",
    image: "/themes/midnight-focus.jpg",
  },
  {
    id: "aurora-focus",
    name: "Aurora Focus",
    description: "Deep night surfaces with bright highlights",
    theme: "dark",
    accentColor: "#72E5C2",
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
