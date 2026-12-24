import type { ReactNode } from "react";

function Icon({ children, size = 20, className }: { children: ReactNode; size?: number; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const FolderIcon = () => (
  <Icon className="icon-granted">
    <path
      fill="currentColor"
      stroke="none"
      d="M2 5.2C2 4.3 2.7 3.6 3.6 3.6h3.7c.5 0 .9.2 1.2.5l1.3 1.4h6.6c.9 0 1.6.7 1.6 1.6v7.7c0 .9-.7 1.6-1.6 1.6H3.6c-.9 0-1.6-.7-1.6-1.6Z"
    />
  </Icon>
);

export const FileIcon = () => (
  <Icon className="icon-granted">
    <path fill="currentColor" stroke="none" d="M5.6 2h5.6L16 6.8v9.6c0 .9-.7 1.6-1.6 1.6H5.6c-.9 0-1.6-.7-1.6-1.6V3.6C4 2.7 4.7 2 5.6 2Z" />
  </Icon>
);

export const ComputerIcon = () => (
  <Icon className="icon-muted">
    <rect x="2.5" y="3.5" width="15" height="10" rx="1.8" />
    <path d="M7 17h6M10 13.5V17" />
  </Icon>
);

export const ChevronIcon = () => (
  <Icon className="chevron" size={16}>
    <path d="M7.5 4.5 13 10l-5.5 5.5" />
  </Icon>
);

/** Marks access that is new (`more`) or gone (`less`). */
export const ChangeIcon = ({ kind }: { kind: "more" | "less" }) => (
  <Icon className="icon-change" size={18}>
    <circle cx="10" cy="10" r="9" fill="currentColor" stroke="none" />
    <path stroke="#1c1c1e" strokeWidth="2.2" d={kind === "more" ? "M6 10h8M10 6v8" : "M6 10h8"} />
  </Icon>
);

export const WarningIcon = () => (
  <Icon className="icon-warning" size={18}>
    <path d="M10 3 18 16.8H2ZM10 8.2v3.8M10 14.4v.1" />
  </Icon>
);

export const FoundIcon = () => (
  <Icon className="icon-found" size={18}>
    <circle cx="10" cy="10" r="9" fill="var(--write-bg)" stroke="none" />
    <path d="m6.2 10.3 2.6 2.6 5-5.4" />
  </Icon>
);

export const NotFoundIcon = () => (
  <Icon className="icon-muted" size={18}>
    <circle cx="10" cy="10" r="8" strokeDasharray="2.8 2.8" strokeLinecap="butt" />
  </Icon>
);

export const ScanIcon = () => (
  <Icon>
    <path d="M16.5 10a6.5 6.5 0 1 1-1.9-4.6l1.9 1.9M16.5 3.3v4h-4" />
  </Icon>
);

export const MoreIcon = () => (
  <Icon>
    <path strokeWidth="3.2" d="M4 10h.01M10 10h.01M16 10h.01" />
  </Icon>
);

export const OpenIcon = () => (
  <Icon size={16}>
    <path d="M6 14 14 6M7.5 6H14v6.5" />
  </Icon>
);
