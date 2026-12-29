import React, { useRef } from 'react';
import { OFFICIAL_ICON_URL, OFFICIAL_LOGO_URL, OFFICIAL_SLOGAN } from '../../config/catalogSeed';
import { useCoriapay } from '../../context/CoriapayContext';

interface BrandLogoProps {
  variant?: 'wordmark' | 'full' | 'icon' | 'sidebar';
  onClick?: () => void;
  className?: string;
}

// Shared module-level navigation debounce so rapid taps on the logo never navigate away
// or close the mobile drawer mid-sequence, and never cancel the 6th-tap owner gate open.
let pendingLogoNavTimer: number | null = null;
const LOGO_NAV_DELAY_MS = 320;
const DOUBLE_EVENT_GUARD_MS = 50;

export function BrandLogo({ variant = 'wordmark', onClick, className = '' }: BrandLogoProps) {
  const { registerLogoTap } = useCoriapay();
  const lastTapAtRef = useRef<number>(0);

  const clearPendingNav = () => {
    if (pendingLogoNavTimer !== null) {
      window.clearTimeout(pendingLogoNavTimer);
      pendingLogoNavTimer = null;
    }
  };

  const handleInteraction = (triggerNav: boolean) => {
    const now = Date.now();
    // Guard against duplicate touch/pointer/click events fired within 50ms
    if (now - lastTapAtRef.current < DOUBLE_EVENT_GUARD_MS) {
      return;
    }
    lastTapAtRef.current = now;

    // Always cancel any pending single-tap navigation before counting this tap
    clearPendingNav();

    const triggered = registerLogoTap();
    if (triggered) {
      // 6th tap reached within 4 seconds: NEVER fire onClick(), which would call
      // navigate() and reset ownerGateOpen back to false in the same render batch.
      clearPendingNav();
      return;
    }

    if (triggerNav && onClick) {
      pendingLogoNavTimer = window.setTimeout(() => {
        pendingLogoNavTimer = null;
        onClick();
      }, LOGO_NAV_DELAY_MS);
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    // Only handle primary mouse button, touch, or pen
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    handleInteraction(true);
  };

  const handleClick = (e: React.MouseEvent) => {
    // Prevent default link/button side effects and ignore pointer-generated clicks
    // (already handled cleanly in onPointerUp without touch+click double counting).
    e.preventDefault();
    e.stopPropagation();
    if (e.detail === 0) {
      // Keyboard activation (Enter / Space)
      handleInteraction(true);
    }
  };

  const wrapperClass = onClick
    ? 'cursor-pointer focus:outline-none select-none touch-manipulation'
    : 'select-none touch-manipulation cursor-default';

  if (variant === 'icon') {
    return (
      <button
        type="button"
        onPointerUp={handlePointerUp}
        onClick={handleClick}
        className={`inline-flex items-center justify-center shrink-0 bg-transparent border-0 p-0 ${wrapperClass} ${className}`}
      >
        <img
          src={OFFICIAL_ICON_URL}
          alt="Icône CORIAPAY"
          referrerPolicy="no-referrer"
          draggable={false}
          className="w-11 h-11 rounded-xl object-contain bg-white shadow-sm pointer-events-none"
        />
      </button>
    );
  }

  if (variant === 'full') {
    return (
      <button
        type="button"
        onPointerUp={handlePointerUp}
        onClick={handleClick}
        className={`inline-flex flex-col items-center shrink-0 bg-transparent border-0 p-0 ${wrapperClass} ${className}`}
      >
        <div className="bg-white rounded-2xl p-2 shadow-sm pointer-events-none">
          <img
            src={OFFICIAL_LOGO_URL}
            alt="CORIAPAY — L'argent de l'Afrique, pour l'Afrique."
            referrerPolicy="no-referrer"
            draggable={false}
            className="h-28 w-auto object-contain"
          />
        </div>
      </button>
    );
  }

  if (variant === 'sidebar') {
    return (
      <button
        type="button"
        onPointerUp={handlePointerUp}
        onClick={handleClick}
        className={`w-full flex flex-col items-center justify-center bg-white rounded-2xl p-3 shadow-sm border-0 ${wrapperClass} ${className}`}
      >
        <img
          src={OFFICIAL_LOGO_URL}
          alt="CORIAPAY"
          referrerPolicy="no-referrer"
          draggable={false}
          className="h-20 w-auto object-contain pointer-events-none"
        />
      </button>
    );
  }

  return (
    <button
      type="button"
      onPointerUp={handlePointerUp}
      onClick={handleClick}
      className={`inline-flex items-center gap-2.5 shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#27AE60] rounded-lg bg-transparent border-0 p-0 ${wrapperClass} ${className}`}
    >
      <img
        src={OFFICIAL_ICON_URL}
        alt="CORIAPAY"
        referrerPolicy="no-referrer"
        draggable={false}
        className="w-9 h-9 rounded-lg object-contain bg-white shadow-xs shrink-0 pointer-events-none"
      />
      <div className="flex flex-col items-start leading-none pointer-events-none">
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
