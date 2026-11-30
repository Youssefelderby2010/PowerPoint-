/*
 * © 2026 FAST CODE. All Rights Reserved.
 * Owned and Developed by Engineering Yousef Eldeby.
 * Proprietary and Confidential. Unauthorized copying, distribution,
 * or modification of this source code is strictly prohibited.
 */

interface FastCodeLogoProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

export function FastCodeLogo({
  variant = 'light',
  size = 'md',
  showWordmark = true,
  className = '',
}: FastCodeLogoProps) {
  const iconDimensions = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
  const textSize = size === 'sm' ? 'text-sm tracking-[0.14em]' : size === 'lg' ? 'text-xl tracking-[0.16em]' : 'text-base tracking-[0.15em]';

  const isLight = variant === 'light';

  return (
    <span className={`inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0 ${className}`}>
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconDimensions} shrink-0`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`fc-bg-${variant}-${size}`} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={isLight ? '#8151A8' : '#35134F'} />
            <stop offset="100%" stopColor={isLight ? '#5A2D82' : '#5A2D82'} />
          </linearGradient>
          <linearGradient id={`fc-accent-${variant}-${size}`} x1="8" y1="8" x2="32" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E6D9F5" />
          </linearGradient>
        </defs>
        <rect
          x="1"
          y="1"
          width="38"
          height="38"
          rx="10"
          fill={`url(#fc-bg-${variant}-${size})`}
          stroke={isLight ? '#B58AD1' : '#8151A8'}
          strokeWidth="1.5"
        />
        {/* Crisp geometric FAST CODE angular emblem */}
        <path
          d="M11 13.5H27.5L24.5 18H16V20.5H23.2L20.5 24.5H16V29.5H11V13.5Z"
          fill={`url(#fc-accent-${variant}-${size})`}
        />
        <path
          d="M27 21.5L30.5 25.5L27 29.5H22.2L25.7 25.5L22.2 21.5H27Z"
          fill="#B58AD1"
        />
      </svg>
      {showWordmark && (
        <span
          className={`font-extrabold leading-none ${textSize} ${isLight ? 'text-white' : 'text-[#35134F]'}`}
          style={{ fontFamily: 'var(--font-display)' }}
        >
          FAST CODE
        </span>
      )}
    </span>
  );
}
