import type { SVGProps } from "react";

export type SmartIconName =
  | "home" | "tasks" | "calendar" | "stats" | "settings" | "focus" | "habit" | "routine"
  | "reminder" | "alarm" | "category" | "search" | "plus" | "check" | "chevron-left"
  | "chevron-right" | "edit" | "trash" | "close" | "play" | "pause" | "download"
  | "sun" | "moon" | "bell" | "user" | "clock" | "sparkles" | "more" | "folder"
  | "arrow-up" | "arrow-down" | "logout" | "menu" | "mic" | "eye" | "eye-off" | "mail" | "lock" | "message";

const paths: Record<SmartIconName, string> = {
  home: "M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z",
  tasks: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  calendar: "M7 3v4m10-4v4M4 9h16M5 5h14a1 1 0 0 1 1 1v14H4V6a1 1 0 0 1 1-1zM8 13h3m-3 4h3m3-4h2",
  stats: "M4 19V9m5 10V5m5 14v-7m5 7V3",
  settings: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm0-6v2m0 15v2m9-9h-2M5 12H3m15.36-6.36-1.42 1.42M7.06 16.94l-1.42 1.42m12.72 0-1.42-1.42M7.06 7.06 5.64 5.64",
  focus: "M12 3v3m0 12v3m9-9h-3M6 12H3m15.36-6.36-2.12 2.12M7.76 16.24l-2.12 2.12m12.72 0-2.12-2.12M7.76 7.76 5.64 5.64M12 8v4l2.5 1.5",
  habit: "M20 7v5h-5M4 17v-5h5m-4.1-3a7.5 7.5 0 0 1 12.2-2L20 12M4 12l2.9 5a7.5 7.5 0 0 0 12.2-2",
  routine: "M4 6h16M4 12h16M4 18h10M7 4v4m-3 2v4m5 2v4",
  reminder: "M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12h4",
  alarm: "M12 8v4l3 2M5 3 2 6m17-3 3 3M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z",
  category: "M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z",
  search: "m20 20-4.5-4.5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0z",
  plus: "M12 5v14m-7-7h14",
  check: "m5 12 4 4L19 6",
  "chevron-left": "m15 18-6-6 6-6",
  "chevron-right": "m9 18 6-6-6-6",
  edit: "m4 16.5-.5 4 4-.5L19 8.5 15.5 5 4 16.5zm9.5-10L17 10",
  trash: "M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3",
  close: "m6 6 12 12M18 6 6 18",
  play: "m8 5 11 7-11 7z",
  pause: "M8 5h3v14H8zm5 0h3v14h-3z",
  download: "M12 3v12m0 0 4-4m-4 4-4-4M5 18v3h14v-3",
  sun: "M12 3v2m0 14v2m9-9h-2M5 12H3m15.36-6.36-1.42 1.42M7.06 16.94l-1.42 1.42m12.72 0-1.42-1.42M7.06 7.06 5.64 5.64M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  moon: "M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.6 8.6 0 1 0 11 11z",
  bell: "M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12h4",
  user: "M20 21a8 8 0 0 0-16 0m8-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  clock: "M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  sparkles: "m12 3 1.3 5.7L19 10l-5.7 1.3L12 17l-1.3-5.7L5 10l5.7-1.3L12 3zm7 12 .7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7L19 15z",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  folder: "M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  "arrow-up": "M12 19V5m-7 7 7-7 7 7",
  "arrow-down": "M12 5v14m7-7-7 7-7-7",
  logout: "M10 17l5-5-5-5m5 5H3m9-9h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7",
  menu: "M4 6h16M4 12h16M4 18h16",
  mic: "M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zm7 10a7 7 0 0 1-14 0m7 7v3m-4 0h8",
  eye: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  "eye-off": "m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a15.4 15.4 0 0 1-3.1 3.8M6.2 6.2C3.5 8.1 2 12 2 12s3.6 7 10 7a10.7 10.7 0 0 0 4-.8",
  mail: "M3 5h18v14H3zM3 6l9 7 9-7",
  lock: "M6 10h12v11H6zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3",
  message: "M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z",
};

export function SmartIcon({ name, size = 20, ...props }: SVGProps<SVGSVGElement> & { name: SmartIconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d={paths[name]} />
    </svg>
  );
}
