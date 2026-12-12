"use client";

import { useId } from "react";

export function LogoMark({ className }: { className?: string }) {
  const gradientId = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" preserveAspectRatio="xMidYMid meet" className={`h-9 w-9 shrink-0 ${className ?? ""}`}>
      <defs>
        <linearGradient id={gradientId} x1="8" y1="6" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop stopColor="#12857C" />
          <stop offset=".55" stopColor="#0F6B63" />
          <stop offset="1" stopColor="#0A403C" />
        </linearGradient>
        <radialGradient id={`${gradientId}-glow`} cx="0" cy="0" r="1" gradientTransform="translate(14 8) rotate(45) scale(62)">
          <stop stopColor="#2DD4BF" stopOpacity=".32" />
          <stop offset="1" stopColor="#2DD4BF" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="4" y="4" width="56" height="56" rx="17" fill={`url(#${gradientId})`} />
      <rect x="4" y="4" width="56" height="56" rx="17" fill={`url(#${gradientId}-glow)`} />
      <rect x="5.4" y="5.4" width="53.2" height="53.2" rx="15.6" fill="none" stroke="#fff" strokeOpacity=".14" strokeWidth="1.2" />
      <rect x="13" y="15" width="38" height="34" rx="5" fill="#F8FAF9" />
      <circle cx="24" cy="27" r="5.2" fill="#0F766E" />
      <path d="M17.4 39.2c1.5-4.2 4.1-6 6.6-6s5.1 1.8 6.6 6" fill="#0F766E" />
      <rect x="34" y="24" width="11" height="2.8" rx="1.4" fill="#0F766E" />
      <rect x="34" y="30" width="8" height="2.8" rx="1.4" fill="#2DD4BF" />
      <circle cx="48" cy="46.5" r="9.2" fill="#99F6E4" stroke="#F8FAF9" strokeWidth="2.6" />
      <path d="M43.5 46.7 46.6 49.7 52.4 43.1" fill="none" stroke="#0B4A45" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
