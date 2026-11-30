import type { ButtonHTMLAttributes, ReactNode, SVGProps } from "react";

type Variant = "primary" | "secondary" | "ghost";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-brand-600 text-white shadow-[0_6px_16px_-6px_rgba(15,122,85,0.6)] hover:bg-brand-700 active:translate-y-px",
  secondary: "bg-card text-brand-700 ring-1 ring-inset ring-brand-600/40 hover:bg-brand-50",
  ghost: "text-brand-700 hover:bg-brand-50",
};

export function Button({ variant = "primary", fit = false, className = "", children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; fit?: boolean }) {
  return (
    <button
      className={`inline-flex min-h-12 ${fit ? "w-auto shrink-0" : "w-full"} items-center justify-center gap-2 rounded-2xl px-5 text-base font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Card({ className = "", children }: { className?: string; children: ReactNode }) {
  return <div className={`rounded-3xl bg-card p-5 ring-1 ring-line ${className}`}>{children}</div>;
}

type Tone = "green" | "amber" | "grey" | "red";
const TONES: Record<Tone, string> = {
  green: "bg-brand-50 text-brand-700 ring-brand-600/20",
  amber: "bg-saffron-50 text-saffron-700 ring-saffron-500/30",
  grey: "bg-paper text-muted ring-line",
  red: "bg-danger-50 text-danger-700 ring-danger-700/20",
};

export function Chip({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${TONES[tone]}`}>{children}</span>;
}

/* ---------- Icons (inline, 24px grid, currentColor) ---------- */
const base = (p: SVGProps<SVGSVGElement>) => ({ width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true, ...p });

export const Icon = {
  Camera: (p: SVGProps<SVGSVGElement>) => (<svg {...base(p)}><path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h1.6l1.2-1.8A1.5 1.5 0 0 1 9.5 3.5h5a1.5 1.5 0 0 1 1.2.7L16.9 6h1.6A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z" /><circle cx="12" cy="13" r="3.5" /></svg>),
  Image: (p: SVGProps<SVGSVGElement>) => (<svg {...base(p)}><rect x="3" y="4" width="18" height="16" rx="2.5" /><circle cx="9" cy="10" r="1.8" /><path d="m21 16-5-5-8 8" /></svg>),
  Check: (p: SVGProps<SVGSVGElement>) => (<svg {...base(p)}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>),
  Arrow: (p: SVGProps<SVGSVGElement>) => (<svg {...base(p)}><path d="M5 12h14m-6-6 6 6-6 6" /></svg>),
  Share: (p: SVGProps<SVGSVGElement>) => (<svg {...base(p)}><path d="M12 15V3m0 0-4 4m4-4 4 4" /><path d="M5 12v6.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V12" /></svg>),
  Map: (p: SVGProps<SVGSVGElement>) => (<svg {...base(p)}><path d="M12 21s-6.5-5.6-6.5-11A6.5 6.5 0 0 1 18.5 10c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></svg>),
  Phone: (p: SVGProps<SVGSVGElement>) => (<svg {...base(p)}><path d="M5 4h3l1.5 4-2 1.3a11 11 0 0 0 7.2 7.2l1.3-2L20 16v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" /></svg>),
  Info: (p: SVGProps<SVGSVGElement>) => (<svg {...base(p)}><circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-8.5v.5" /></svg>),
  Alert: (p: SVGProps<SVGSVGElement>) => (<svg {...base(p)}><path d="M10.3 3.9 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4.5m0 3v.5" /></svg>),
  Refresh: (p: SVGProps<SVGSVGElement>) => (<svg {...base(p)}><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" /></svg>),
  Lock: (p: SVGProps<SVGSVGElement>) => (<svg {...base(p)}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>),
  Speaker: (p: SVGProps<SVGSVGElement>) => (<svg {...base(p)}><path d="M4 10v4h3l5 4V6L7 10z" /><path d="M16 9a4 4 0 0 1 0 6m2.5-8.5a7.5 7.5 0 0 1 0 11" /></svg>),
};

export function Spinner({ className = "" }: { className?: string }) {
  return <span className={`inline-block h-5 w-5 animate-spin rounded-full border-[3px] border-brand-100 border-t-brand-600 ${className}`} aria-hidden />;
}

/** The capsule mark used in the header and on the home screen. */
export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden>
      <rect width="512" height="512" rx="112" fill="#0f7a55" />
      <g transform="rotate(-40 256 256)">
        <rect x="136" y="196" width="240" height="120" rx="60" fill="#fff" />
        <path d="M256 196h60a60 60 0 0 1 0 120h-60z" fill="#e8890c" />
      </g>
    </svg>
  );
}
