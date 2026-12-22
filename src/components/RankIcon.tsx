import type { CSSProperties } from 'react';
import { getLeagueTierByLabel, type LeagueTierId } from '../lib/league.js';

type RankIconProps = {
  /** Accepts either a tier id ('bronze') or display label ('Bronze', 'Ace', etc.) */
  tier?: string | null;
  size?: number;
  className?: string;
  title?: string;
  glow?: boolean;
};

type TierVisual = {
  primary: string;
  secondary: string;
  highlight: string;
  rim: string;
  label: string;
};

const TIER_VISUALS: Record<LeagueTierId, TierVisual> = {
  unranked: {
    primary: '#64748b',
    secondary: '#334155',
    highlight: '#cbd5e1',
    rim: '#475569',
    label: 'Unranked',
  },
  bronze: {
    primary: '#cd7f32',
    secondary: '#6b3e16',
    highlight: '#f5b982',
    rim: '#92400e',
    label: 'Bronze',
  },
  silver: {
    primary: '#cbd5e1',
    secondary: '#475569',
    highlight: '#f8fafc',
    rim: '#94a3b8',
    label: 'Silver',
  },
  gold: {
    primary: '#f0b90b',
    secondary: '#854d0e',
    highlight: '#fef08a',
    rim: '#ca8a04',
    label: 'Gold',
  },
  platinum: {
    primary: '#38bdf8',
    secondary: '#0c4a6e',
    highlight: '#bae6fd',
    rim: '#0284c7',
    label: 'Platinum',
  },
  diamond: {
    primary: '#818cf8',
    secondary: '#312e81',
    highlight: '#e0e7ff',
    rim: '#6366f1',
    label: 'Diamond',
  },
  crown: {
    primary: '#c084fc',
    secondary: '#581c87',
    highlight: '#f3e8ff',
    rim: '#9333ea',
    label: 'Crown',
  },
  ace: {
    primary: '#fb7185',
    secondary: '#881337',
    highlight: '#ffe4e6',
    rim: '#e11d48',
    label: 'Ace',
  },
  legendary: {
    primary: '#fbbf24',
    secondary: '#78350f',
    highlight: '#fef9c3',
    rim: '#f59e0b',
    label: 'Legendary',
  },
};

/**
 * Distinct geometric SVG crest emblems for each competitive league tier.
 * Renders crisply at inline name sizes (14–18px) and showcase sizes (48–88px).
 */
export function RankIcon({
  tier,
  size = 16,
  className = '',
  title,
  glow = false,
}: RankIconProps) {
  const def = getLeagueTierByLabel(tier);
  const id = def.id;
  const v = TIER_VISUALS[id] ?? TIER_VISUALS.unranked;
  const safeTitle = title ?? v.label;

  const style: CSSProperties | undefined = glow
    ? { filter: `drop-shadow(0 0 ${Math.max(4, Math.round(size * 0.16))}px ${v.primary}66)` }
    : undefined;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`fw-rank-icon fw-rank-icon--${id} ${className}`.trim()}
      style={style}
      role="img"
      aria-label={`${safeTitle} rank`}
    >
      <title>{safeTitle}</title>
      {id === 'unranked' && (
        <>
          <polygon
            points="16,4 26,10 26,22 16,28 6,22 6,10"
            fill={v.secondary}
            stroke={v.rim}
            strokeWidth="2"
            strokeDasharray="3 2"
          />
          <circle cx="16" cy="16" r="4" fill={v.primary} opacity="0.7" />
        </>
      )}

      {id === 'bronze' && (
        <>
          <path
            d="M16 3L27 8.5V17.5C27 23.2 22.1 27.6 16 29.5C9.9 27.6 5 23.2 5 17.5V8.5L16 3Z"
            fill={v.secondary}
            stroke={v.primary}
            strokeWidth="2.2"
          />
          <path d="M10.5 16L16 10.5L21.5 16L16 21.5L10.5 16Z" fill={v.primary} />
          <path d="M13.5 16L16 13.5L18.5 16L16 18.5L13.5 16Z" fill={v.highlight} />
        </>
      )}

      {id === 'silver' && (
        <>
          <path
            d="M16 3L27 8.5V18L16 29.5L5 18V8.5L16 3Z"
            fill={v.secondary}
            stroke={v.primary}
            strokeWidth="2.2"
          />
          <path d="M9.5 13L16 8.5L22.5 13L16 16.5L9.5 13Z" fill={v.highlight} opacity="0.92" />
          <path d="M10 18.5L16 23L22 18.5L16 15.8L10 18.5Z" fill={v.primary} />
        </>
      )}

      {id === 'gold' && (
        <>
          <path
            d="M16 2.5L28 9L25.5 22L16 29.5L6.5 22L4 9L16 2.5Z"
            fill={v.secondary}
            stroke={v.primary}
            strokeWidth="2.2"
          />
          <path d="M16 7.5L22 16L16 24.5L10 16L16 7.5Z" fill={v.primary} />
          <path d="M16 10.8L19.4 16L16 21.2L12.6 16L16 10.8Z" fill={v.highlight} />
        </>
      )}

      {id === 'platinum' && (
        <>
          <path
            d="M16 2L29 10L24 26L16 30L8 26L3 10L16 2Z"
            fill={v.secondary}
            stroke={v.primary}
            strokeWidth="2"
          />
          <path d="M7 12L16 6L25 12L16 25L7 12Z" fill={v.primary} />
          <path d="M11 12.5L16 9L21 12.5L16 20.5L11 12.5Z" fill={v.highlight} />
          <circle cx="16" cy="14" r="2.2" fill={v.secondary} />
        </>
      )}

      {id === 'diamond' && (
        <>
          <path d="M16 2L30 14.5L16 30L2 14.5L16 2Z" fill={v.secondary} stroke={v.primary} strokeWidth="2.2" />
          <path d="M16 5.5L25.5 14.5L16 26L6.5 14.5L16 5.5Z" fill={v.primary} />
          <path d="M16 5.5L21 14.5L16 26L11 14.5L16 5.5Z" fill={v.highlight} opacity="0.88" />
          <path d="M6.5 14.5H25.5" stroke={v.highlight} strokeWidth="1.2" opacity="0.7" />
        </>
      )}

      {id === 'crown' && (
        <>
          <path
            d="M16 2L28 8L29.5 19.5L16 30L2.5 19.5L4 8L16 2Z"
            fill={v.secondary}
            stroke={v.primary}
            strokeWidth="2"
          />
          <path
            d="M7.5 21L6.5 11.5L12 15.5L16 8.5L20 15.5L25.5 11.5L24.5 21H7.5Z"
            fill={v.primary}
            stroke={v.highlight}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <circle cx="16" cy="18.2" r="1.8" fill={v.highlight} />
        </>
      )}

      {id === 'ace' && (
        <>
          <path
            d="M16 1.5L29 7.5L27 21L16 30.5L5 21L3 7.5L16 1.5Z"
            fill={v.secondary}
            stroke={v.primary}
            strokeWidth="2.2"
          />
          <path
            d="M16 6.5C16 6.5 24 12.2 24 17.5C24 21.6 20.5 24 16 20.8C11.5 24 8 21.6 8 17.5C8 12.2 16 6.5 16 6.5Z"
            fill={v.primary}
          />
          <path d="M16 20L14.2 24.5H17.8L16 20Z" fill={v.highlight} />
          <path d="M16 10.5L18.8 15.2L16 17.6L13.2 15.2L16 10.5Z" fill={v.highlight} />
        </>
      )}

      {id === 'legendary' && (
        <>
          <polygon
            points="16,1.5 20.5,6.2 27.5,6.5 27.8,13.5 31,18.5 25.8,23.5 22.5,29.5 16,27.2 9.5,29.5 6.2,23.5 1,18.5 4.2,13.5 4.5,6.5 11.5,6.2"
            fill={v.secondary}
            stroke={v.primary}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M16 6.2L19.1 12.6L26 13.5L21 18.4L22.2 25.2L16 21.8L9.8 25.2L11 18.4L6 13.5L12.9 12.6L16 6.2Z"
            fill={v.primary}
            stroke={v.highlight}
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <circle cx="16" cy="16.2" r="3" fill={v.highlight} />
        </>
      )}
    </svg>
  );
}
