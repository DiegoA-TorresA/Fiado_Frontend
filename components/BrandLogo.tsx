import { useId } from 'react';

type BrandLogoProps = {
  size?: number;
  className?: string;
};

export default function BrandLogo({ size = 48, className = '' }: BrandLogoProps) {
  const gradId = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={gradId} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#18D4CF" />
          <stop offset="52%" stopColor="#16A8E4" />
          <stop offset="100%" stopColor="#2282F2" />
        </linearGradient>
      </defs>
      {/* Rounded app badge */}
      <rect x="2" y="2" width="60" height="60" rx="15" fill={`url(#${gradId})`} />

      {/* Storefront 5-stripe awning (Option 3) */}
      <g>
        {/* Stripe 1 (left - white) */}
        <path d="M16.5 14H23.2L21.4 23.2C21.1 25.3 19.3 26.8 17.1 26.8C14.7 26.8 12.9 24.7 13.3 22.3L15.1 15.2C15.3 14.5 15.8 14 16.5 14Z" fill="#FFFFFF" />
        {/* Stripe 2 (mint) */}
        <path d="M23.2 14H29.1L28.3 23.3C28.1 25.3 26.5 26.8 24.6 26.8C22.6 26.8 21.1 25.2 21.4 23.2L23.2 14Z" fill="#8BF3DB" />
        {/* Stripe 3 (center - white) */}
        <path d="M29.1 14H34.9L35.7 23.3C35.9 25.3 34.3 26.8 32 26.8C29.7 26.8 28.1 25.3 28.3 23.3L29.1 14Z" fill="#FFFFFF" />
        {/* Stripe 4 (mint) */}
        <path d="M34.9 14H40.8L42.6 23.2C42.9 25.2 41.4 26.8 39.4 26.8C37.5 26.8 35.9 25.3 35.7 23.3L34.9 14Z" fill="#8BF3DB" />
        {/* Stripe 5 (right - white) */}
        <path d="M40.8 14H47.5C48.2 14 48.7 14.5 48.9 15.2L50.7 22.3C51.1 24.7 49.3 26.8 46.9 26.8C44.7 26.8 42.9 25.3 42.6 23.2L40.8 14Z" fill="#FFFFFF" />
      </g>

      {/* Circular 360 trust ring */}
      <circle cx="32" cy="40.5" r="13" stroke="#8BF3DB" strokeWidth="3.8" />

      {/* Centered checkmark */}
      <path
        d="M25.8 40.8L30.2 45.1L38.8 36.2"
        stroke="#8BF3DB"
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
