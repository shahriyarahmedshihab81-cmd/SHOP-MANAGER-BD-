import React from 'react';

interface BrandLogoProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ variant = 'dark', compact = false }) => {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#07865F] text-white shadow-sm">
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
          <line x1="3" y1="6" x2="21" y2="6" />
          <path d="M16 10a4 4 0 0 1-8 0" />
        </svg>
      </span>
      {!compact && (
        <span
          className={`text-lg font-bold tracking-tight ${
            variant === 'light' ? 'text-white' : 'text-[#172033]'
          }`}
        >
          ShopManager <span className="text-[#13B981]">BD</span>
        </span>
      )}
    </span>
  );
};
