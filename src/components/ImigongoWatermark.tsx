interface ImigongoWatermarkProps {
  className?: string;
}

/** Subtle geometric Imigongo line-art inspired by Rwandan cow-dung mural motifs. */
export function ImigongoWatermark({ className = "" }: ImigongoWatermarkProps) {
  return (
    <svg
      aria-hidden="true"
      className={`decorative pointer-events-none select-none ${className}`}
      viewBox="0 0 320 320"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <pattern id="imigongo-grid" width="80" height="80" patternUnits="userSpaceOnUse">
          <path
            d="M40 2 78 40 40 78 2 40 40 2Z"
            stroke="currentColor"
            strokeWidth="1"
            opacity="0.22"
          />
          <path
            d="M40 14 66 40 40 66 14 40 40 14Z"
            stroke="currentColor"
            strokeWidth="1"
            opacity="0.35"
          />
          <path
            d="M40 26 54 40 40 54 26 40 40 26Z"
            stroke="currentColor"
            strokeWidth="1.2"
            opacity="0.5"
          />
          <path
            d="M0 0 20 20M80 0 60 20M0 80 20 60M80 80 60 60"
            stroke="currentColor"
            strokeWidth="1"
            opacity="0.25"
          />
        </pattern>
      </defs>
      <rect width="320" height="320" fill="url(#imigongo-grid)" />
    </svg>
  );
}

export default ImigongoWatermark;
