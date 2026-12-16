import React from 'react';

export type PowderHubAvatarState = 'idle' | 'active' | 'igniting';

export interface PowderHubAvatarProps {
  state?: PowderHubAvatarState;
  size?: number;
  label?: string;
  className?: string;
}

export const PowderHubAvatar: React.FC<PowderHubAvatarProps> = ({
  state = 'active',
  size = 136,
  label = 'POWDER HUB',
  className = '',
}) => {
  const isLit = state === 'active' || state === 'igniting';
  const isIgniting = state === 'igniting';

  return (
    <div
      className={`inline-flex flex-col items-center select-none ${className}`}
      style={{ width: size }}
    >
      <style>{`
        @keyframes fusewordFlameFlicker {
          0%, 100% { transform: scale(1) rotate(0deg); }
          35% { transform: scale(1.04, 0.96) rotate(-1.5deg); }
          70% { transform: scale(0.97, 1.05) rotate(1.5deg); }
        }
        @keyframes fusewordFlameIgnite {
          0% { transform: scale(0.92); }
          50% { transform: scale(1.16); }
          100% { transform: scale(1.04); }
        }
        .fw-flame-active {
          transform-origin: 128.5px 68px;
          animation: fusewordFlameFlicker 1.1s ease-in-out infinite;
        }
        .fw-flame-igniting {
          transform-origin: 128.5px 68px;
          animation: fusewordFlameIgnite 0.28s ease-out forwards;
        }
      `}</style>

      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 180 180"
        width={size}
        height={size}
        fill="none"
        role="img"
        aria-label="Powder Hub Lighter Operator"
      >
        <defs>
          <clipPath id="fw-hub-circle-clip">
            <circle cx="82" cy="100" r="49.5" />
          </clipPath>
          <radialGradient id="fw-flame-halo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#D9A427" stopOpacity={isIgniting ? '0.48' : '0.32'} />
            <stop offset="70%" stopColor="#D9A427" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#D9A427" stopOpacity="0" />
          </radialGradient>
        </defs>

        <g transform="translate(82, 100) rotate(26)">
          <rect x="-11" y="-58" width="22" height="10" rx="1.5" fill="#0A1410" />
          <line x1="0" y1="-58" x2="0" y2="-74" stroke="#EFECE6" strokeWidth="3.4" strokeLinecap="round" />
          <circle cx="0" cy="-79" r="5" fill="none" stroke="#EFECE6" strokeWidth="3" />
        </g>

        <circle cx="82" cy="100" r="51" fill="#274035" stroke="#0A1410" strokeWidth="4.5" />

        <g clipPath="url(#fw-hub-circle-clip)">
          <path
            d="M 24 154 C 26 128, 38 117, 56 113 L 82 117 L 101 124 L 114 111 L 124 120 L 107 139 C 103 143, 97 143, 92 140 L 78 132 L 78 156 Z"
            fill="#0A1410"
          />
          <path d="M 55 103 L 66 105 L 73 116 L 73 126 L 53 114 Z" fill="#EFECE6" />
          <path d="M 65 107 L 78 111 L 73 117 Z" fill="#0A1410" />
          <path
            d="M 52 93 L 63 91 L 71 95 L 81 88 L 86 98 L 81 99 L 80 110 L 69 110 L 61 106 L 58 112 L 53 106 C 51 101, 50 96, 52 93 Z"
            fill="#EFECE6"
          />
          <path
            d="M 46 86 C 45 69, 57 59, 73 60 C 82 61, 88 66, 90 73 L 47 89 Z"
            fill="#0A1410"
          />
          <path d="M 46 84 L 88 73 L 89 78 L 47 89 Z" fill="#EFECE6" />
          <path d="M 73 71 L 104 68 C 106 68, 106 71, 103 72 L 84 77 Z" fill="#0A1410" />
          <path
            d="M 64 81 C 68 78, 84 76, 90 78 C 94 80, 95 87, 92 91 C 89 94, 83 92, 80 89 C 77 93, 70 95, 65 92 C 61 89, 61 84, 64 81 Z"
            fill="#0A1410"
          />
          <path d="M 66 83 C 68 81, 71 81, 72 82 L 72 90 C 69 90, 66 88, 66 83 Z" fill="#EFECE6" />
        </g>

        <circle cx="82" cy="100" r="51" fill="none" stroke="#0A1410" strokeWidth="4.5" />

        <g>
          {isLit && <circle cx="129" cy="51" r="24" fill="url(#fw-flame-halo)" />}

          <g transform="translate(141, 61) rotate(24)">
            <rect x="0" y="0" width="12" height="24" rx="2.5" fill="#D9A427" stroke="#0A1410" strokeWidth="3.4" />
          </g>

          <circle cx="118" cy="79" r="3" fill="#EFECE6" stroke="#0A1410" strokeWidth="2.4" />

          <rect x="122" y="72" width="13" height="13" rx="1.5" fill="#EFECE6" stroke="#0A1410" strokeWidth="2.8" />
          <rect x="125" y="75" width="2.4" height="2.4" fill="#0A1410" />
          <rect x="129.5" y="75" width="2.4" height="2.4" fill="#0A1410" />
          <rect x="125" y="79.5" width="2.4" height="2.4" fill="#0A1410" />
          <rect x="129.5" y="79.5" width="2.4" height="2.4" fill="#0A1410" />

          <rect x="114" y="84" width="25" height="27" rx="3" fill="#D9A427" stroke="#0A1410" strokeWidth="3.6" />

          <path
            d="M 114 111 L 126 111 C 127 115, 123 118, 118 118 L 111 118 L 106 113 L 106 101 C 106 97, 110 95, 114 93 L 119 91 C 122 90, 124 93, 122 96 L 117 100 L 117 109 Z"
            fill="#EFECE6"
            stroke="#0A1410"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />

          {isLit && (
            <g className={isIgniting ? 'fw-flame-igniting' : 'fw-flame-active'}>
              {isIgniting && (
                <path
                  d="M 128.5 70 C 117 70, 114 59, 119 48 C 122.5 40, 125 33, 124.5 26 C 133 32, 141 44, 141 56 C 141 65, 135 70, 128.5 70 Z"
                  fill="#C93B2B"
                />
              )}
              <path
                d="M 128.5 69 C 120 69, 117 61, 120.5 52 C 123.5 45, 126 40, 125.5 34 C 132 39, 138 48, 138 58 C 138 65, 134 69, 128.5 69 Z"
                fill="#D9A427"
              />
              <path
                d="M 128.5 66.5 C 124 66.5, 122.5 62, 124.5 56.5 C 126 52.5, 127.5 49.5, 128 46.5 C 131.5 50.5, 133.5 55.5, 133.5 60.5 C 133.5 64.5, 131.5 66.5, 128.5 66.5 Z"
                fill="#F6DC7A"
              />
            </g>
          )}
        </g>
      </svg>

      {label && (
        <span
          style={{
            marginTop: '-6px',
            color: '#EFECE6',
            fontWeight: 700,
            fontSize: '11px',
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
          }}
        >
          {label}
        </span>
      )}
    </div>
  );
};

export default PowderHubAvatar;
