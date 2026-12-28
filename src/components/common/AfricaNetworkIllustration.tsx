import React from 'react';

interface Props {
  variant?: 'hero' | 'dark' | 'banner';
  className?: string;
}

export function AfricaNetworkIllustration({ variant = 'hero', className = '' }: Props) {
  const isLightBg = variant === 'hero';
  return (
    <svg
      viewBox="0 0 420 420"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`select-none pointer-events-none ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`africaFill-${variant}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={isLightBg ? '#16834B' : '#27AE60'} stopOpacity={isLightBg ? '0.92' : '0.45'} />
          <stop offset="100%" stopColor={isLightBg ? '#123D2B' : '#16834B'} stopOpacity={isLightBg ? '0.98' : '0.25'} />
        </linearGradient>
        <linearGradient id={`arcGold-${variant}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#F28C28" stopOpacity="0.95" />
          <stop offset="50%" stopColor="#FFD166" stopOpacity="1" />
          <stop offset="100%" stopColor="#F28C28" stopOpacity="0.95" />
        </linearGradient>
        <filter id={`glow-${variant}`} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Subtle orbital rings */}
      <circle
        cx="210"
        cy="210"
        r="175"
        stroke={isLightBg ? '#16834B' : '#27AE60'}
        strokeOpacity="0.14"
        strokeWidth="1"
        strokeDasharray="6 8"
      />
      <circle
        cx="210"
        cy="210"
        r="138"
        stroke={isLightBg ? '#F28C28' : '#F28C28'}
        strokeOpacity="0.16"
        strokeWidth="1"
      />

      {/* Stylized Africa continent silhouette */}
      <path
        d="M174 44 L236 42 L274 62 L292 98 L314 140 L348 166 L342 198 L314 226 L300 264 L290 306 L264 344 L238 366 L216 376 L196 350 L186 308 L178 272 L166 236 L138 220 L108 214 L82 196 L64 166 L68 128 L94 94 L132 62 Z"
        fill={`url(#africaFill-${variant})`}
      />

      {/* Corridor transfer arcs */}
      <g filter={`url(#glow-${variant})`}>
        <path d="M138 158 Q166 112 194 140" stroke={`url(#arcGold-${variant})`} strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <path d="M104 166 Q142 118 194 140" stroke={`url(#arcGold-${variant})`} strokeWidth="1.8" fill="none" strokeDasharray="4 4" strokeLinecap="round" />
        <path d="M168 186 Q216 142 252 178" stroke={`url(#arcGold-${variant})`} strokeWidth="1.8" fill="none" strokeLinecap="round" />
        <path d="M194 140 Q232 206 236 272" stroke={`url(#arcGold-${variant})`} strokeWidth="1.6" fill="none" strokeDasharray="5 5" strokeLinecap="round" />
        <path d="M138 158 Q182 224 228 318" stroke={`url(#arcGold-${variant})`} strokeWidth="1.3" fill="none" strokeOpacity="0.65" />
      </g>

      {/* Hub nodes */}
      {[
        { x: 138, y: 158, r: 6.5, label: 'BJ' }, // Benin
        { x: 194, y: 140, r: 6.5, label: 'NE' }, // Niger
        { x: 104, y: 166, r: 4.5, label: 'SN' }, // Senegal
        { x: 126, y: 192, r: 4.5, label: 'CI' }, // Ivory Coast
        { x: 252, y: 178, r: 4.5, label: 'CM' }, // Cameroon
        { x: 236, y: 272, r: 4, label: '' },
      ].map((n, idx) => (
        <g key={idx}>
          <circle cx={n.x} cy={n.y} r={n.r + 5} fill="#F28C28" fillOpacity="0.22" />
          <circle cx={n.x} cy={n.y} r={n.r} fill="#FFFFFF" stroke="#F28C28" strokeWidth="2.5" />
        </g>
      ))}
    </svg>
  );
}
