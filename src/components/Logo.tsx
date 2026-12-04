import React from 'react';

export function CommunityFixLogo({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="cfx-grad" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#059669" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
      </defs>
      <path
        d="M20 3C12.268 3 6 9.268 6 17c0 9.8 11.4 18.6 13.1 19.85a1.5 1.5 0 0 0 1.8 0C22.6 35.6 34 26.8 34 17 34 9.268 27.732 3 20 3Z"
        fill="url(#cfx-grad)"
      />
      <circle cx="20" cy="16.5" r="7.5" fill="white" fillOpacity="0.18" />
      <path
        d="M15.2 16.8l3.2 3.2 6.6-6.6"
        stroke="white"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
