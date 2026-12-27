import type { SVGProps } from "react";

type IconName =
  | "bag"
  | "calendar"
  | "list"
  | "plus"
  | "chevron"
  | "check"
  | "close"
  | "phone"
  | "stroller"
  | "pencil"
  | "arrowUp"
  | "arrowDown"
  | "trash"
  | "sliders";

const paths: Record<IconName, React.ReactNode> = {
  bag: (
    <>
      <path d="M5 8h14l1 13H4L5 8Z" />
      <path d="M8 9V6a4 4 0 0 1 8 0v3" />
      <path d="m9 15 2 2 4-4" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M7 3v4m10-4v4M3 11h18m-13 5h2m4 0h2" />
    </>
  ),
  list: (
    <>
      <path d="m3 6 1 1 2-2m3 1h12M3 12l1 1 2-2m3 1h12M3 18l1 1 2-2m3 1h12" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  chevron: <path d="m8 4 8 8-8 8" />,
  check: <path d="m5 12 4 4L19 6" />,
  close: <path d="m6 6 12 12M6 18 18 6" />,
  phone: (
    <>
      <rect x="6" y="2" width="12" height="20" rx="3" />
      <path d="M10 18h4" />
    </>
  ),
  stroller: (
    <>
      <path d="M3 10h14a7 7 0 0 1-14 0Z" />
      <path d="M10 10V3a7 7 0 0 1 7 7h2.4L21 5" />
      <circle cx="6.5" cy="20" r="1.6" />
      <circle cx="13.5" cy="20" r="1.6" />
    </>
  ),
  pencil: <path d="m15.5 4.5 4 4L8 20l-4.5.5L4 16 15.5 4.5Z" />,
  arrowUp: <path d="M12 19V5m-6 6 6-6 6 6" />,
  arrowDown: <path d="M12 5v14m-6-6 6 6 6-6" />,
  trash: <path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" />,
  sliders: (
    <>
      <path d="M3 6h10m5 0h3M3 12h3m5 0h10M3 18h8m5 0h5" />
      <circle cx="15.5" cy="6" r="2.2" />
      <circle cx="8.5" cy="12" r="2.2" />
      <circle cx="13.5" cy="18" r="2.2" />
    </>
  ),
};

export function Icon({
  name,
  ...props
}: SVGProps<SVGSVGElement> & { name: IconName }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {paths[name]}
    </svg>
  );
}

export function BrandMark({ icon = "bag" }: { icon?: "bag" | "stroller" }) {
  return (
    <span className="brand-mark">
      <Icon name={icon} width="28" height="28" />
    </span>
  );
}
