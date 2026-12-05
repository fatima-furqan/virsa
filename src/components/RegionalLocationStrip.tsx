import { useId } from 'react';
import type { Province } from '../types';

interface RegionalLocationStripProps {
  province?: 'All' | Province;
  variant?: 'bar' | 'compact';
  className?: string;
}

export function RegionalLocationStrip({
  province = 'Pakistan',
  variant = 'bar',
  className = '',
}: RegionalLocationStripProps) {
  const uid = useId().replace(/:/g, '');
  const patId = `virsa-loc-strip-${uid}`;

  const motif = (() => {
    switch (province) {
      case 'Sindh':
        return 'sindh';
      case 'Punjab':
        return 'punjab';
      case 'Balochistan':
        return 'balochistan';
      case 'Khyber Pakhtunkhwa':
        return 'kpk';
      case 'Gilgit-Baltistan':
      case 'Azad Kashmir':
        return 'mountain';
      default:
        return 'neutral';
    }
  })();

  const sizeClass =
    variant === 'compact'
      ? 'w-20 h-[9px] shrink-0'
      : 'w-full h-[8px]';

  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} rounded-[3px] overflow-hidden border border-[var(--virsa-border)]/80 ${className}`}
    >
      <svg className="w-full h-full block" preserveAspectRatio="none">
        <defs>
          {motif === 'sindh' && (
            /* Sindh Ajrak block-print resist border (Indigo, Madder Crimson & Bone White) */
            <pattern id={patId} width="20" height="10" patternUnits="userSpaceOnUse">
              <rect width="20" height="10" fill="#142A4A" />
              <line x1="0" y1="0.8" x2="20" y2="0.8" stroke="#FAF6EE" strokeWidth="0.65" opacity="0.75" />
              <line x1="0" y1="9.2" x2="20" y2="9.2" stroke="#FAF6EE" strokeWidth="0.65" opacity="0.75" />
              <path d="M10 1.6 L14.5 5 L10 8.4 L5.5 5 Z" fill="#A82820" />
              <path d="M10 3 L12 5 L10 7 L8 5 Z" fill="#FAF6EE" />
              <path d="M0 1.8 L3.2 5 L0 8.2 Z" fill="#A82820" />
              <path d="M20 1.8 L16.8 5 L20 8.2 Z" fill="#A82820" />
              <circle cx="0" cy="5" r="0.9" fill="#FAF6EE" />
              <circle cx="20" cy="5" r="0.9" fill="#FAF6EE" />
            </pattern>
          )}
          {motif === 'punjab' && (
            /* Punjab Phulkari Bagh geometric silk embroidery */
            <pattern id={patId} width="20" height="10" patternUnits="userSpaceOnUse">
              <rect width="20" height="10" fill="#8E2B1E" />
              <path
                d="M0 8 L5 2 L10 8 L15 2 L20 8"
                stroke="#E8AD38"
                strokeWidth="1.7"
                strokeLinejoin="miter"
                fill="none"
              />
              <path
                d="M0 2 L5 8 L10 2 L15 8 L20 2"
                stroke="#196146"
                strokeWidth="1.25"
                strokeLinejoin="miter"
                fill="none"
              />
              <circle cx="5" cy="5" r="0.9" fill="#FAF6EE" />
              <circle cx="15" cy="5" r="0.9" fill="#FAF6EE" />
            </pattern>
          )}
          {motif === 'balochistan' && (
            /* Balochistan Doch & Shisha mirror-work border */
            <pattern id={patId} width="22" height="10" patternUnits="userSpaceOnUse">
              <rect width="22" height="10" fill="#5C1816" />
              <path d="M11 1.2 L15.8 5 L11 8.8 L6.2 5 Z" fill="#D9A441" />
              <circle cx="11" cy="5" r="2.1" fill="#DCEAF0" />
              <line x1="9.9" y1="4" x2="11.6" y2="5.7" stroke="#FFFFFF" strokeWidth="0.7" />
              <path d="M0 5 L3.6 2 L3.6 8 Z" fill="#C2562B" />
              <path d="M22 5 L18.4 2 L18.4 8 Z" fill="#C2562B" />
              <circle cx="0" cy="5" r="0.9" fill="#D9A441" />
              <circle cx="22" cy="5" r="0.9" fill="#D9A441" />
            </pattern>
          )}
          {motif === 'kpk' && (
            /* Khyber Pakhtunkhwa Swati geometric cross-stitch border */
            <pattern id={patId} width="18" height="10" patternUnits="userSpaceOnUse">
              <rect width="18" height="10" fill="#1A2620" />
              <path
                d="M0 7.6 L4.5 2.4 L9 7.6 L13.5 2.4 L18 7.6"
                stroke="#C2562B"
                strokeWidth="1.75"
                fill="none"
              />
              <circle cx="4.5" cy="6.6" r="1.0" fill="#D9A441" />
              <circle cx="13.5" cy="6.6" r="1.0" fill="#D9A441" />
              <circle cx="9" cy="3.2" r="0.85" fill="#FAF6EE" />
              <circle cx="0" cy="3.2" r="0.85" fill="#FAF6EE" />
              <circle cx="18" cy="3.2" r="0.85" fill="#FAF6EE" />
            </pattern>
          )}
          {motif === 'mountain' && (
            /* Gilgit-Baltistan & Azad Kashmir Karakoram peaks & Kashmiri khatamband motif */
            <pattern id={patId} width="22" height="10" patternUnits="userSpaceOnUse">
              <rect width="22" height="10" fill="#0F3D2E" />
              <path d="M0 9 L5.5 1.8 L11 9 Z" fill="#4B7E9E" />
              <path d="M5.5 1.8 L7.4 4.4 L3.6 4.4 Z" fill="#FAF6EE" />
              <path d="M16.5 1.8 L20.2 5.4 L16.5 9 L12.8 5.4 Z" fill="#D9A441" />
              <circle cx="16.5" cy="5.4" r="1.1" fill="#0F3D2E" />
            </pattern>
          )}
          {motif === 'neutral' && (
            /* Multani Kashigari & Pakistani geometric tile border */
            <pattern id={patId} width="20" height="10" patternUnits="userSpaceOnUse">
              <rect width="20" height="10" fill="#0F3D2E" />
              <path
                d="M10 1.4 L14 5 L10 8.6 L6 5 Z"
                fill="#1E7574"
                stroke="#FAF6EE"
                strokeWidth="0.65"
              />
              <circle cx="10" cy="5" r="1.2" fill="#D9A441" />
              <circle cx="0" cy="5" r="1" fill="#C2562B" />
              <circle cx="20" cy="5" r="1" fill="#C2562B" />
            </pattern>
          )}
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patId})`} />
      </svg>
    </div>
  );
}
