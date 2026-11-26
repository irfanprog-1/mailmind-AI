import React from 'react';

export function BrandLogo({ size = 36 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="11" fill="#1C1917" />
      <rect x="0.75" y="0.75" width="38.5" height="38.5" rx="10.25" stroke="white" strokeOpacity="0.12" />
      <path
        d="M10 14.5C10 13.1193 11.1193 12 12.5 12H27.5C28.8807 12 30 13.1193 30 14.5V25.5C30 26.8807 28.8807 28 27.5 28H12.5C11.1193 28 10 26.8807 10 25.5V14.5Z"
        stroke="white"
        strokeWidth="1.8"
      />
      <path
        d="M11 14L20 21L29 14"
        stroke="#60A5FA"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="29.5" cy="11.5" r="3" fill="#3B82F6" stroke="#1C1917" strokeWidth="1.5" />
    </svg>
  );
}
