type IconName =
  | "bell"
  | "calendar"
  | "camera"
  | "chevronLeft"
  | "check"
  | "copy"
  | "edit"
  | "eye"
  | "filter"
  | "home"
  | "lock"
  | "logout"
  | "pause"
  | "play"
  | "plus"
  | "refresh"
  | "reward"
  | "search"
  | "stop"
  | "target"
  | "user"
  | "wallet";

type IconProps = {
  name: IconName;
  className?: string;
};

const icons: Record<IconName, string> = {
  bell: "M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 0 0-5-5.9V4a1 1 0 1 0-2 0v1.1A6 6 0 0 0 6 11v3.2a2 2 0 0 1-.6 1.4L4 17h5m6 0a3 3 0 0 1-6 0",
  calendar: "M8 2v4M16 2v4M4 9h16M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2Z",
  camera: "M4 7h3l1.5-2h7L17 7h3v12H4zM12 16a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z",
  chevronLeft: "m15 18-6-6 6-6",
  check: "m5 12 4 4L19 6",
  copy: "M8 8h10v12H8zM6 16H4V4h12v2",
  edit: "M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Zm11-13 2 2",
  eye: "M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Zm9.5 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  filter: "M4 6h16M7 12h10M10 18h4",
  home: "M3 11.5 12 4l9 7.5V20h-6v-5H9v5H3z",
  lock: "M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z",
  logout: "M10 17l5-5-5-5M15 12H3M21 4v16",
  pause: "M8 6v12M16 6v12",
  play: "M8 5v14l11-7z",
  plus: "M12 5v14M5 12h14",
  refresh: "M20 11a8 8 0 0 0-14.8-3M4 7v5h5M4 13a8 8 0 0 0 14.8 3M20 17v-5h-5",
  reward: "M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 7H4a3 3 0 0 0 3 3M17 7h3a3 3 0 0 1-3 3",
  search: "M10.5 18a7.5 7.5 0 1 1 5.3-2.2L21 21",
  stop: "M7 7h10v10H7z",
  target: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z",
  user: "M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z",
  wallet: "M4 7h15a2 2 0 0 1 2 2v9H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h13M17 13h4"
};

export function Icon({ name, className }: IconProps) {
  return (
    <svg
      className={className || "icon"}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
    >
      <path d={icons[name]} />
    </svg>
  );
}
