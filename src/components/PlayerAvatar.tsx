import { useState } from 'react';
import { getAvatarDataUri, sanitizeAvatarUrl } from '../lib/avatars.js';

type PlayerAvatarProps = {
  avatarId?: string | null;
  avatarUrl?: string | null;
  alt?: string;
  className?: string;
};

/**
 * Renders a player's avatar consistently across headers, cards, lobbies,
 * matches, and modals—preferring a validated HTTPS profile photo when
 * available and automatically falling back to the DiceBear avatarId.
 */
export function PlayerAvatar({
  avatarId,
  avatarUrl,
  alt = '',
  className,
}: PlayerAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const safeUrl = sanitizeAvatarUrl(avatarUrl);
  const src = safeUrl && failedUrl !== safeUrl ? safeUrl : getAvatarDataUri(avatarId);

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      referrerPolicy="no-referrer"
      onError={() => {
        if (safeUrl) setFailedUrl(safeUrl);
      }}
    />
  );
}
