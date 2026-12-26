import type { ReactElement, SVGProps } from "react";

export interface BrandIconProps extends Omit<SVGProps<SVGSVGElement>, "strokeWidth"> {
  size?: number;
  strokeWidth?: number;
}

const EMERALD = "#0D9488";
const GOLD = "#D97706";

function baseProps({ size = 24, strokeWidth = 1.75, className = "", ...rest }: BrandIconProps) {
  return {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: `shrink-0 ${className}`,
    "aria-hidden": true,
    ...rest,
  };
}

/** Duotone passport booklet with embossed verification shield. */
export function PassportIcon(props: BrandIconProps) {
  return (
    <svg {...baseProps(props)}>
      <rect x="4" y="2.5" width="16" height="19" rx="2.5" fill={EMERALD} fillOpacity="0.12" />
      <path d="M8 2.5v19" stroke={EMERALD} strokeOpacity="0.55" />
      <path
        d="M14.2 7.2 17.4 8.4v3.1c0 2.2-1.3 3.9-3.2 4.8-1.9-.9-3.2-2.6-3.2-4.8V8.4l3.2-1.2Z"
        fill={GOLD}
        fillOpacity="0.28"
        stroke={GOLD}
      />
      <path d="m12.8 11.3 1 1 1.9-2" stroke={EMERALD} strokeWidth={props.strokeWidth ?? 1.75} />
      <circle cx="6.5" cy="17.5" r="0.9" fill={GOLD} stroke="none" />
    </svg>
  );
}

/** Circular trust-score gauge with gold benchmark marker. */
export function ScoreGaugeIcon(props: BrandIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M4.2 17.5a9 9 0 1 1 15.6 0" fill={EMERALD} fillOpacity="0.12" />
      <path d="M4.2 17.5a9 9 0 1 1 15.6 0" />
      <path d="M8.6 15.8 12 9.6l3.4 6.2" stroke={EMERALD} />
      <path d="M12 3.2v1.8M20.4 8.6l-1.4 1.1M3.6 8.6l1.4 1.1" stroke={GOLD} />
      <circle cx="12" cy="17.2" r="1.6" fill={GOLD} stroke={GOLD} />
      <path d="M6 19.8h12" />
    </svg>
  );
}

/** Pitched-roof rent payment wallet with RWF coin. */
export function RentWalletIcon(props: BrandIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M2.8 9.2 12 3l9.2 6.2" stroke={EMERALD} />
      <rect x="4" y="10" width="16" height="10.5" rx="2.2" fill={EMERALD} fillOpacity="0.12" />
      <path d="M4 12.6h16" stroke={EMERALD} strokeOpacity="0.6" />
      <circle cx="15.6" cy="15.4" r="2.6" fill={GOLD} fillOpacity="0.35" stroke={GOLD} />
      <path d="M15.6 14.2v2.4M14.7 15h1.8" stroke={GOLD} />
      <path d="M7.2 15.6h4" />
    </svg>
  );
}

/** Receipt with perforated edge and verified seal. */
export function ReceiptSealIcon(props: BrandIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path
        d="M5.5 2.8h10.8l2.2 2.2v15.2l-1.8-1.1-1.8 1.1-1.8-1.1-1.8 1.1-1.8-1.1-1.8 1.1V4.5l0-1.7Z"
        fill={EMERALD}
        fillOpacity="0.12"
      />
      <path d="M8.2 7.5h6.8M8.2 10.5h6.8M8.2 13.5h3.8" stroke={EMERALD} />
      <circle cx="16.5" cy="16.5" r="3.6" fill={GOLD} fillOpacity="0.3" stroke={GOLD} />
      <path d="m15.1 16.5 1 1 1.9-2" stroke={EMERALD} />
    </svg>
  );
}

/** Plaza / landlord building with roofline and gold windows. */
export function OwnerBuildingIcon(props: BrandIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M3 8.4 12 3l9 5.4" stroke={GOLD} />
      <rect x="4.2" y="8.6" width="15.6" height="12.4" rx="1.6" fill={EMERALD} fillOpacity="0.12" />
      <path d="M9.4 21v-5.2h5.2V21" />
      <rect x="6.6" y="11" width="2" height="2" fill={GOLD} stroke="none" />
      <rect x="15.4" y="11" width="2" height="2" fill={GOLD} stroke="none" />
      <rect x="6.6" y="15.2" width="2" height="2" fill={EMERALD} stroke="none" />
      <rect x="15.4" y="15.2" width="2" height="2" fill={EMERALD} stroke="none" />
    </svg>
  );
}

/** Applicant screening clipboard with trust check. */
export function ScreenLeaseIcon(props: BrandIconProps) {
  return (
    <svg {...baseProps(props)}>
      <rect x="4.5" y="3.5" width="15" height="18" rx="2" fill={EMERALD} fillOpacity="0.12" />
      <path d="M9 3.5V2.4h6v1.1" stroke={GOLD} />
      <circle cx="10.4" cy="10" r="1.7" stroke={EMERALD} />
      <path d="M7.6 14.4c.5-1.6 1.5-2.4 2.8-2.4s2.3.8 2.8 2.4" stroke={EMERALD} />
      <path d="m14.6 14.5 1.1 1.1 2.1-2.2" stroke={GOLD} />
      <path d="M7.8 18h8.4" />
    </svg>
  );
}

/** Banking institution with classical columns. */
export function BankLandmarkIcon(props: BrandIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M2.8 8.2 12 3.2l9.2 5H2.8Z" fill={GOLD} fillOpacity="0.3" stroke={GOLD} />
      <path d="M4.6 10.2v7M9.5 10.2v7M14.5 10.2v7M19.4 10.2v7" stroke={EMERALD} />
      <path d="M3 18.2h18M2.5 20.8h19" />
    </svg>
  );
}

/** USSD button-phone handset with keypad and signal arcs. */
export function UssdPhoneIcon(props: BrandIconProps) {
  return (
    <svg {...baseProps(props)}>
      <rect x="6.8" y="2.5" width="10.4" height="19" rx="2.2" fill={EMERALD} fillOpacity="0.12" />
      <path d="M9.6 5.6h4.8" stroke={GOLD} />
      <rect x="9.4" y="7.6" width="5.2" height="3.2" rx="0.6" stroke={EMERALD} />
      <circle cx="10" cy="13.2" r="0.7" fill={GOLD} stroke="none" />
      <circle cx="12" cy="13.2" r="0.7" fill={GOLD} stroke="none" />
      <circle cx="14" cy="13.2" r="0.7" fill={GOLD} stroke="none" />
      <circle cx="10" cy="15.6" r="0.7" fill={EMERALD} stroke="none" />
      <circle cx="12" cy="15.6" r="0.7" fill={EMERALD} stroke="none" />
      <circle cx="14" cy="15.6" r="0.7" fill={EMERALD} stroke="none" />
      <circle cx="12" cy="18.6" r="1" fill={GOLD} stroke={GOLD} />
    </svg>
  );
}

/** Mobile money transfer with directional swoosh. */
export function MoMoIcon(props: BrandIconProps) {
  return (
    <svg {...baseProps(props)}>
      <rect x="6.2" y="2.6" width="11.6" height="18.8" rx="2.2" fill={GOLD} fillOpacity="0.14" />
      <path d="M9.6 5.4h4.8M10 18.4h4" stroke={GOLD} />
      <path d="M8.2 12.2h7.6m0 0-2.3-2.3m2.3 2.3-2.3 2.3" stroke={EMERALD} />
      <circle cx="12" cy="12.2" r="4.2" stroke={EMERALD} strokeOpacity="0.45" />
    </svg>
  );
}

/** Signed Bank Integrity Certificate with gold ribbon. */
export function CertificateIcon(props: BrandIconProps) {
  return (
    <svg {...baseProps(props)}>
      <rect x="3.5" y="3" width="17" height="14" rx="2" fill={EMERALD} fillOpacity="0.12" />
      <path d="M7 7h10M7 10h6" stroke={EMERALD} />
      <circle cx="15.8" cy="13.8" r="2.4" fill={GOLD} fillOpacity="0.35" stroke={GOLD} />
      <path d="m14.8 13.8.7.7 1.4-1.5" stroke={EMERALD} />
      <path d="m9 17-1.4 4.4L12 19.4l4.4 2L15 17" fill={GOLD} fillOpacity="0.3" stroke={GOLD} />
    </svg>
  );
}

/** Consent padlock with verification tick. */
export function ConsentKeyIcon(props: BrandIconProps) {
  return (
    <svg {...baseProps(props)}>
      <rect x="4.6" y="10.2" width="14.8" height="10.5" rx="2.2" fill={EMERALD} fillOpacity="0.12" />
      <path d="M8 10.2V7.6a4 4 0 0 1 8 0v2.6" stroke={GOLD} />
      <path d="m10.1 15.4 1.4 1.4 2.7-2.9" stroke={EMERALD} />
      <circle cx="12" cy="15.6" r="5.2" stroke={EMERALD} strokeOpacity="0.3" />
    </svg>
  );
}

/** 12-month payment heatmap grid. */
export function HeatmapIcon(props: BrandIconProps) {
  return (
    <svg {...baseProps(props)}>
      {[0, 1, 2, 3].map((row) =>
        [0, 1, 2].map((col) => {
          const gold = (row + col) % 5 === 0;
          return (
            <rect
              key={`${row}-${col}`}
              x={3.5 + col * 6}
              y={3.2 + row * 4.6}
              width="4.6"
              height="3.4"
              rx="0.8"
              fill={gold ? GOLD : EMERALD}
              fillOpacity={gold ? 0.45 : 0.2 + ((row + col) % 3) * 0.14}
              stroke={gold ? GOLD : EMERALD}
              strokeOpacity="0.7"
            />
          );
        }),
      )}
    </svg>
  );
}

/** Formal dispute / support ticket with balance indicator. */
export function DisputeIcon(props: BrandIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M12 3.2 20 6v5.4c0 4.6-3.2 7.8-8 9.4-4.8-1.6-8-4.8-8-9.4V6l8-2.8Z" fill={GOLD} fillOpacity="0.15" stroke={GOLD} />
      <path d="M12 8v5" stroke={EMERALD} />
      <circle cx="12" cy="16" r="1" fill={EMERALD} stroke="none" />
      <path d="M9.6 5.1 7.8 5.8M14.4 5.1l1.8.7" stroke={EMERALD} />
    </svg>
  );
}

/** Unique owner invite chain link framed by a house roof. */
export function LinkInviteIcon(props: BrandIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M3 9.4 12 3.4l9 6" stroke={GOLD} />
      <path d="M9.2 14.2a3.3 3.3 0 0 1 0-4.6l1.9-1.9a3.3 3.3 0 0 1 4.6 4.6" stroke={EMERALD} />
      <path d="M14.8 15.8a3.3 3.3 0 0 1 0 4.6l-1.9 1.9a3.3 3.3 0 0 1-4.6-4.6" stroke={GOLD} />
      <path d="m10.4 13.6 3.2-3.2" stroke={EMERALD} />
    </svg>
  );
}

/** QR authenticity stamp with check. */
export function QrVerifyIcon(props: BrandIconProps) {
  return (
    <svg {...baseProps(props)}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1" fill={EMERALD} fillOpacity="0.16" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1" fill={GOLD} fillOpacity="0.16" stroke={GOLD} />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1" fill={GOLD} fillOpacity="0.16" stroke={GOLD} />
      <rect x="5.4" y="5.4" width="3.2" height="3.2" fill={EMERALD} stroke="none" />
      <path d="M14.2 17h1.8m2.2 0h1.8M14.2 19.6h1.8m2.2 0h1.8M17 14.2v1.8" stroke={EMERALD} />
    </svg>
  );
}

/** Robotic seal / authenticity rosette. */
export function VerifiedSealIcon(props: BrandIconProps) {
  return (
    <svg {...baseProps(props)}>
      <circle cx="12" cy="12" r="8.6" fill={EMERALD} fillOpacity="0.14" stroke={EMERALD} />
      <circle cx="12" cy="12" r="6.3" stroke={GOLD} strokeDasharray="2 1.6" />
      <path d="m8.6 12.2 2.3 2.3 4.6-4.8" stroke={EMERALD} strokeWidth={(props.strokeWidth ?? 1.75) + 0.5} />
    </svg>
  );
}

/** Analytical report with rising bars. */
export function ReportIcon(props: BrandIconProps) {
  return (
    <svg {...baseProps(props)}>
      <rect x="3.6" y="3" width="16.8" height="18" rx="2" fill={EMERALD} fillOpacity="0.12" />
      <path d="M7 16.6v-3.2M11 16.6v-6M15 16.6V8.2" stroke={EMERALD} />
      <circle cx="15" cy="7.2" r="1.3" fill={GOLD} stroke={GOLD} />
      <path d="M6.4 19.2h11.2" stroke={GOLD} />
    </svg>
  );
}

/** Partner billing card with gold chip. */
export function BillingIcon(props: BrandIconProps) {
  return (
    <svg {...baseProps(props)}>
      <rect x="2.8" y="5" width="18.4" height="14" rx="2.2" fill={EMERALD} fillOpacity="0.12" />
      <path d="M2.8 9.4h18.4" stroke={EMERALD} />
      <rect x="5.6" y="12" width="3.4" height="2.6" rx="0.5" fill={GOLD} fillOpacity="0.45" stroke={GOLD} />
      <path d="M14.4 14.6h4" />
    </svg>
  );
}

/** Settings cog with gold core. */
export function SettingsIcon(props: BrandIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path
        d="m12 2.8 1.2 2 2.3-.3.9 2.1 2 1.1-.5 2.3 1.4 1.9-1.4 1.9.5 2.3-2 1.1-.9 2.1-2.3-.3-1.2 2-1.9-1-1.9 1-1.2-2-2.3.3-.9-2.1-2-1.1.5-2.3L2.8 12l1.4-1.9-.5-2.3 2-1.1.9-2.1 2.3.3L10.1 2.8 12 3.8Z"
        fill={EMERALD}
        fillOpacity="0.12"
      />
      <circle cx="12" cy="12" r="2.7" stroke={GOLD} />
    </svg>
  );
}

/** Legal compliance document with gold seal. */
export function ComplianceIcon(props: BrandIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M5.5 2.8h9l4 4v14.4h-13V2.8Z" fill={EMERALD} fillOpacity="0.12" />
      <path d="M14.5 2.8v4h4" stroke={GOLD} />
      <path d="M8.2 11h7.6M8.2 14h5.2" stroke={EMERALD} />
      <circle cx="15.8" cy="16.8" r="2.2" fill={GOLD} fillOpacity="0.35" stroke={GOLD} />
    </svg>
  );
}

/** Notification bell with verification dot. */
export function BellIcon(props: BrandIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path
        d="M6.4 16.4V10.6a5.6 5.6 0 1 1 11.2 0v5.8l1.4 2H5l1.4-2Z"
        fill={EMERALD}
        fillOpacity="0.12"
      />
      <path d="M10 19.4a2.1 2.1 0 0 0 4 0" stroke={GOLD} />
      <circle cx="17.8" cy="6.2" r="1.6" fill={GOLD} stroke="none" />
    </svg>
  );
}

/** Bank-to-tenant integrity bridge. */
export function ReadinessIcon(props: BrandIconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M3 9.4 12 3.8l9 5.6" stroke={GOLD} />
      <path d="M5 10v8.4h14V10" />
      <path d="M8.4 14.4 11 17l4.8-5" stroke={EMERALD} strokeWidth={(props.strokeWidth ?? 1.75) + 0.3} />
      <circle cx="12" cy="19.8" r="1.2" fill={GOLD} stroke="none" />
    </svg>
  );
}

export type BrandIconComponent = (props: BrandIconProps) => ReactElement;
