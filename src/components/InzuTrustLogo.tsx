import type { CSSProperties } from "react";

interface InzuTrustLogoProps {
  /** "auto" follows the active theme; "light" is for dark surfaces such as the sidebar. */
  tone?: "auto" | "light" | "dark";
  /** Hide the INZUTRUST wordmark and render only the vector crest. */
  markOnly?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZES = {
  sm: { mark: 34, text: "text-base" },
  md: { mark: 42, text: "text-xl" },
  lg: { mark: 54, text: "text-2xl" },
};

export function InzuTrustLogo({
  tone = "auto",
  markOnly = false,
  size = "md",
  className = "",
}: InzuTrustLogoProps) {
  const { mark, text } = SIZES[size];
  const roofColor =
    tone === "light" ? "#F8FAFC" : tone === "dark" ? "#0F172A" : "var(--logo-roof)";
  const wordmarkColor = tone === "light" ? "#F8FAFC" : "var(--ink)";
  const style = { "--logo-roof-local": roofColor } as CSSProperties;

  return (
    <div
      className={`inline-flex items-center gap-3 ${className}`}
      style={style}
      aria-label="INZUTRUST LTD"
    >
      <svg
        width={mark}
        height={mark}
        viewBox="0 0 48 48"
        fill="none"
        role="img"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Pitched house roof & walls framing the shield */}
        <path
          d="M4.5 21.5 24 5 43.5 21.5"
          stroke="var(--logo-roof-local)"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M8.5 19.5V41.5H39.5V19.5"
          stroke="var(--logo-roof-local)"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.65"
        />
        {/* Champagne Gold security shield */}
        <path
          d="M24 14.2 32.4 17.4V25.1C32.4 30.7 28.8 34.9 24 36.9C19.2 34.9 15.6 30.7 15.6 25.1V17.4L24 14.2Z"
          fill="#D97706"
          stroke="#D97706"
          strokeWidth="1"
          strokeLinejoin="round"
        />
        {/* Verification checkmark in Royal Emerald Teal with contrast halo */}
        <path
          d="m20 25.7 2.9 2.9 5.4-5.8"
          stroke="#FFFFFF"
          strokeWidth="4.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.92"
        />
        <path
          d="m20 25.7 2.9 2.9 5.4-5.8"
          stroke="#0D9488"
          strokeWidth="2.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {!markOnly && (
        <span className="flex flex-col leading-none">
          <span
            className={`font-display font-extrabold tracking-[-0.04em] ${text}`}
            style={{ color: wordmarkColor }}
          >
            INZUTRUST
          </span>
          <span
            className="font-mono text-[0.6rem] font-medium tracking-[0.26em] uppercase"
            style={{ color: "var(--ink-muted)" }}
          >
            LTD · KIGALI
          </span>
        </span>
      )}
    </div>
  );
}

export default InzuTrustLogo;
