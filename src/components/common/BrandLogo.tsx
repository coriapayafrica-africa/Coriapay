import React from 'react';
import { OFFICIAL_ICON_URL, OFFICIAL_LOGO_URL, OFFICIAL_SLOGAN } from '../../config/catalogSeed';
import { useCoriapay } from '../../context/CoriapayContext';

interface BrandLogoProps {
  variant?: 'wordmark' | 'full' | 'icon' | 'sidebar';
  onClick?: () => void;
  className?: string;
}

export function BrandLogo({ variant = 'wordmark', onClick, className = '' }: BrandLogoProps) {
  const { registerLogoTap } = useCoriapay();

  const handleClick = () => {
    registerLogoTap();
    if (onClick) onClick();
  };

  const wrapperClass = onClick ? 'cursor-pointer focus:outline-none select-none' : 'select-none';

  if (variant === 'icon') {
    return (
      <div
        onClick={handleClick}
        className={`inline-flex items-center justify-center shrink-0 ${wrapperClass} ${className}`}
      >
        <img
          src={OFFICIAL_ICON_URL}
          alt="Icône CORIAPAY"
          referrerPolicy="no-referrer"
          draggable={false}
          className="w-11 h-11 rounded-xl object-contain bg-white shadow-sm"
        />
      </div>
    );
  }

  if (variant === 'full') {
    return (
      <div
        onClick={handleClick}
        className={`inline-flex flex-col items-center shrink-0 ${wrapperClass} ${className}`}
      >
        <div className="bg-white rounded-2xl p-2 shadow-sm">
          <img
            src={OFFICIAL_LOGO_URL}
            alt="CORIAPAY — L'argent de l'Afrique, pour l'Afrique."
            referrerPolicy="no-referrer"
            draggable={false}
            className="h-28 w-auto object-contain"
          />
        </div>
      </div>
    );
  }

  if (variant === 'sidebar') {
    return (
      <div
        onClick={handleClick}
        className={`flex flex-col items-center justify-center bg-white rounded-2xl p-3 shadow-sm ${wrapperClass} ${className}`}
      >
        <img
          src={OFFICIAL_LOGO_URL}
          alt="CORIAPAY"
          referrerPolicy="no-referrer"
          draggable={false}
          className="h-20 w-auto object-contain"
        />
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`inline-flex items-center gap-2.5 shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#27AE60] rounded-lg ${wrapperClass} ${className}`}
    >
      <img
        src={OFFICIAL_ICON_URL}
        alt="CORIAPAY"
        referrerPolicy="no-referrer"
        draggable={false}
        className="w-9 h-9 rounded-lg object-contain bg-white shadow-xs shrink-0"
      />
      <div className="flex flex-col items-start leading-none">
        <span className="font-display font-extrabold text-xl tracking-tight">
          <span className="text-[#123D2B] dark:text-white">CORIA</span>
          <span className="text-[#F28C28]">PAY</span>
        </span>
        <span className="text-[10px] text-[#4B5B52] dark:text-[#A9BEB2] font-medium mt-0.5 hidden sm:block">
          {OFFICIAL_SLOGAN}
        </span>
      </div>
    </button>
  );
}
