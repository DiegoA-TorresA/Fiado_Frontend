import { useId } from 'react';

type BrandLogoProps = {
  size?: number;
  className?: string;
};

export default function BrandLogo({ size = 60, className = '' }: BrandLogoProps) {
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
          <stop offset="0%" stopColor="#16DFCA" />
          <stop offset="50%" stopColor="#1AB3EE" />
          <stop offset="100%" stopColor="#287CF6" />
        </linearGradient>
      </defs>

      {/* Rounded square badge */}
      <rect x="2" y="2" width="60" height="60" rx="15" fill={`url(#${gradId})`} />

      {/* 5-stripe storefront awning matching reference */}
      <g>
        {/* Stripe 1 (left - white) */}
        <path
          d="M14.2 11H21L19.9 21.4C19.6 23.6 17.8 25.1 15.6 25.1C13.1 25.1 11.4 22.9 11.8 20.5L13.1 12.1C13.2 11.4 13.6 11 14.2 11Z"
          fill="#FFFFFF"
        />
        {/* Stripe 2 (mint) */}
        <path
          d="M21 11H28.3L27.9 21.4C27.8 23.5 26 25.1 23.9 25.1C21.7 25.1 19.8 23.5 19.9 21.4L21 11Z"
          fill="#A1F7D8"
        />
        {/* Stripe 3 (center - white) */}
        <path
          d="M28.3 11H35.7L36.1 21.4C36.2 23.5 34.3 25.1 32 25.1C29.7 25.1 27.8 23.5 27.9 21.4L28.3 11Z"
          fill="#FFFFFF"
        />
        {/* Stripe 4 (mint) */}
        <path
          d="M35.7 11H43L44.1 21.4C44.2 23.5 42.3 25.1 40.1 25.1C38 25.1 36.2 23.5 36.1 21.4L35.7 11Z"
          fill="#A1F7D8"
        />
        {/* Stripe 5 (right - white) */}
        <path
          d="M43 11H49.8C50.4 11 50.8 11.4 50.9 12.1L52.2 20.5C52.6 22.9 50.9 25.1 48.4 25.1C46.2 25.1 44.4 23.6 44.1 21.4L43 11Z"
          fill="#FFFFFF"
        />
      </g>

      {/* Mint trust ring touching awning */}
      <circle cx="32" cy="39.5" r="12.6" stroke="#A1F7D8" strokeWidth="4.2" />

      {/* Centered mint checkmark */}
      <path
        d="M26.4 39.9L30.2 43.7L37.8 35.8"
        stroke="#A1F7D8"
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
