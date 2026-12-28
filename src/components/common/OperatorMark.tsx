import React from 'react';
import type { Operator } from '../../types/coriapay';

export function OperatorMark({
  operator,
  size = 'md',
}: {
  operator: Pick<Operator, 'name' | 'shortCode' | 'color' | 'accentColor' | 'logoUrl'>;
  size?: 'sm' | 'md';
}) {
  if (operator.logoUrl && /^https?:\/\//i.test(operator.logoUrl)) {
    return (
      <img
        src={operator.logoUrl}
        alt={operator.name}
        referrerPolicy="no-referrer"
        className={`${size === 'sm' ? 'h-6 w-auto' : 'h-8 w-auto'} object-contain rounded`}
      />
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded-lg font-display font-bold tracking-tight shrink-0 ${
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-3 py-1 text-xs'
      }`}
      style={{
        backgroundColor: operator.color || '#123D2B',
        color: operator.accentColor || '#FFFFFF',
      }}
    >
      {operator.shortCode || operator.name.slice(0, 6)}
    </span>
  );
}
