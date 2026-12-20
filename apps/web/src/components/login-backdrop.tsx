/**
 * Decorative background for the sign-in page: a deep blue gradient, two soft
 * glows and a faint tile of school doodles (books, pencil, cap, globe, ruler).
 * Pure SVG and CSS, so it ships no images and scales to any screen.
 */
export function LoginBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden bg-linear-to-br from-[#1e3a8a] via-brand to-[#4338ca]"
    >
      <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-sky-400/30 blur-3xl" />
      <div className="absolute -right-24 -bottom-40 h-[28rem] w-[28rem] rounded-full bg-amber-300/20 blur-3xl" />
      <svg
        className="absolute inset-0 h-full w-full"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            id="school-doodles"
            width="240"
            height="240"
            patternUnits="userSpaceOnUse"
          >
            <g
              fill="none"
              stroke="white"
              strokeOpacity="0.14"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {/* open book */}
              <path d="M20 40c10-6 22-6 30 0v30c-8-6-20-6-30 0zM50 40c8-6 20-6 30 0v30c-10-6-22-6-30 0" />
              {/* pencil */}
              <path d="M150 20l30 30-12 12-30-30zM138 32l-6 18 18-6M168 62l-4 4" />
              {/* graduation cap */}
              <path d="M110 120l36-16 36 16-36 16zM126 127v14c12 8 28 8 40 0v-14M182 120v18" />
              {/* globe */}
              <circle cx="40" cy="170" r="18" />
              <path d="M22 170h36M40 152c-8 10-8 26 0 36M40 152c8 10 8 26 0 36" />
              {/* ruler */}
              <path d="M170 190l40-40 10 10-40 40zM182 178l4 4M190 170l4 4M198 162l4 4" />
              {/* star */}
              <path d="M100 200l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z" />
              {/* a b c */}
              <path d="M200 90l6-16 6 16M202 85h8M218 74v16c6 0 8-2 8-4s-2-4-8-4M240 76c-6-4-10 0-10 6s4 10 10 6" />
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#school-doodles)" />
      </svg>
    </div>
  );
}
