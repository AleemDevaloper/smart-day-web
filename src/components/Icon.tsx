export type IconName =
  | "home"
  | "list"
  | "person"
  | "profile"
  | "chart"
  | "back"
  | "mail"
  | "call"
  | "globe"
  | "facebook"
  | "twitter"
  | "instagram"
  | "linkedin"
  | "time"
  | "today"
  | "calendar"
  | "check"
  | "edit"
  | "trash"
  | "bell"
  | "plus"
  | "download";

const paths: Record<IconName, string> = {
  home: "M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z",
  list: "M5 7h14M5 12h14M5 17h14",
  person: "M12 12a3.2 3.2 0 1 0-3.2-3.2A3.2 3.2 0 0 0 12 12zm0 1.6c-3.2 0-6.4 1.6-6.4 3.6V19h12.8v-1.8c0-2-3.2-3.6-6.4-3.6z",
  profile: "M12 12.2a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm0 1.4c-2.4 0-5 .9-5.6 2.2-.2.4.2.8.7.8h9.8c.5 0 .9-.4.7-.8-.6-1.3-3.2-2.2-5.6-2.2zM12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9zm0 1.6a7.4 7.4 0 1 1-7.4 7.4A7.4 7.4 0 0 1 12 4.6z",
  chart: "M5 19V10M12 19V5M19 19v-7",
  back: "M15 5 8 12l7 7",
  mail: "M4 7h16v10H4zm0 0 8 6 8-6",
  call: "M8 4h2l1 4-2 1a12 12 0 0 0 6 6l1-2 4 1v2a2 2 0 0 1-2 2A14 14 0 0 1 6 6a2 2 0 0 1 2-2z",
  globe: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM4 12h16M12 4c2 2.2 3 5 3 8s-1 5.8-3 8c-2-2.2-3-5-3-8s1-5.8 3-8z",
  facebook: "M14 9h2V6h-2c-2 0-3 1.2-3 3v2H9v3h2v6h3v-6h2l1-3h-3V9c0-.6.4-1 1-1z",
  twitter: "M6 6l5.2 6.6L6.4 18H8l3.6-4 3.2 4H18l-5.4-6.8L17.4 6H16l-3.3 3.7L9.8 6z",
  instagram: "M8 4h8a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4zm8.2 2.2a1 1 0 1 0 1 1 1 1 0 0 0-1-1zM12 8.2A3.8 3.8 0 1 0 15.8 12 3.8 3.8 0 0 0 12 8.2z",
  linkedin: "M7 9H4v11h3zm.2-3.2A1.8 1.8 0 1 1 5.4 4a1.8 1.8 0 0 1 1.8 1.8zM20 13.4c0-2.6-1.4-4.4-4-4.4a3.5 3.5 0 0 0-3 .16V9H10v11h3v-6c0-1.4.7-2.2 1.9-2.2s1.7.8 1.7 2.2V20H20z",
  time: "M12 7v5l3 2M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z",
  today: "M7 4v2M17 4v2M5 8h14M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z",
  calendar: "M7 4v2M17 4v2M5 9h14M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm3 6h2v2H9zm4 0h2v2h-2z",
  check: "M8 12.5 10.8 15 16 9",
  edit: "M4 16.5V20h3.5L18 9.5 14.5 6zM13.8 6.7l3.5 3.5",
  trash: "M5 8h14M9 8V5h6v3M8 8l1 11h6l1-11",
  bell: "M6 16h12l-1.2-2.2A6 6 0 0 1 16 9.2V8a4 4 0 0 0-8 0v1.2a6 6 0 0 1-.8 4.6zM10 17a2 2 0 0 0 4 0",
  plus: "M12 5v14M5 12h14",
  download: "M12 3v11m0 0 4-4m-4 4-4-4M5 17v3h14v-3",
};

export function Icon({ name, size = 26 }: { name: IconName; size?: number }) {
  const filled = name === "person" || name === "profile" || name === "home" || name === "facebook";
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d={paths[name]}
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={filled ? 0 : 1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
