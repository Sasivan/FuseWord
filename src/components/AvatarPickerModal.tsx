import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, RotateCcw, Upload, X } from 'lucide-react';
import {
  AVATAR_CATALOG,
  AVATAR_PACKS,
  DEFAULT_AVATAR_ID,
  clearCustomAvatarDataUrl,
  getAvatarDataUri,
  storeCustomAvatarDataUrl,
  type AvatarPackKey,
} from '../lib/avatars.js';
import { PlayerAvatar } from './PlayerAvatar.js';

type AvatarPickerModalProps = {
  open: boolean;
  uid?: string | null;
  currentAvatarId: string;
  currentAvatarUrl?: string | null;
  googlePhotoUrl?: string | null;
  onSelectAvatarId: (nextAvatarId: string) => Promise<void> | void;
  onCustomAvatarChange?: (nextUrl: string | undefined) => void;
  onClose: () => void;
};

/** Resizes uploaded image on an offscreen canvas to keep local storage compact and crisp. */
async function resizeImageToDataUrl(file: File, maxSize = 180): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = maxSize;
        canvas.height = maxSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas is unavailable in this browser.'));
          return;
        }
        // Center-crop to square
        const side = Math.min(img.width, img.height);
        const sx = Math.max(0, (img.width - side) / 2);
        const sy = Math.max(0, (img.height - side) / 2);
        ctx.drawImage(img, sx, sy, side, side, 0, 0, maxSize, maxSize);
        const dataUrl = canvas.toDataURL('image/webp', 0.86);
        resolve(dataUrl.startsWith('data:image/webp') ? dataUrl : canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function AvatarPickerModalBody({
  uid,
  currentAvatarId,
  currentAvatarUrl,
  googlePhotoUrl,
  onSelectAvatarId,
  onCustomAvatarChange,
  onClose,
}: Omit<AvatarPickerModalProps, 'open'>) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [packFilter, setPackFilter] = useState<AvatarPackKey | 'all'>('all');
  const [selectedAvatarId, setSelectedAvatarId] = useState(currentAvatarId || DEFAULT_AVATAR_ID);
  const [customPreview, setCustomPreview] = useState<string | null>(
    currentAvatarUrl && (currentAvatarUrl.startsWith('data:image/') || currentAvatarUrl.startsWith('https://'))
      ? currentAvatarUrl
      : null,
  );
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const visibleAvatars =
    packFilter === 'all'
      ? AVATAR_CATALOG
      : AVATAR_CATALOG.filter((item) => item.pack === packFilter);

  const isGoogleSelected = Boolean(googlePhotoUrl && customPreview === googlePhotoUrl);

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Please choose a PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setUploadError('Image must be under 6 MB.');
      return;
    }
    setUploadError(null);
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      setCustomPreview(dataUrl);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to process image.');
    }
  }

  async function handleSave() {
    setSaving(true);
    setUploadError(null);
    try {
      if (customPreview) {
        const stored = storeCustomAvatarDataUrl(customPreview, uid);
        if (!stored) {
          setUploadError('Could not save this image locally. Try a smaller image.');
          setSaving(false);
          return;
        }
        onCustomAvatarChange?.(customPreview);
      } else {
        clearCustomAvatarDataUrl(uid);
        onCustomAvatarChange?.(undefined);
      }
      if (selectedAvatarId !== currentAvatarId) {
        await onSelectAvatarId(selectedAvatarId);
      }
      onClose();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not update avatar.');
    } finally {
      setSaving(false);
    }
  }

  return createPortal(
    <div
      className="fw-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fw-avatar-picker-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="fw-modal fw-avatar-picker-modal">
        <div className="fw-modal__head">
          <div>
            <h2 id="fw-avatar-picker-title" className="fw-h3">
              Profile Picture
            </h2>
            <p className="fw-small">Upload your own photo, use your Google photo, or pick an avatar.</p>
          </div>
          <button
            type="button"
            className="fw-icon-box-btn"
            onClick={onClose}
            aria-label="Close avatar picker"
            disabled={saving}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="fw-avatar-picker__body">
          <div className="fw-avatar-picker__upload-row">
            <div className="fw-avatar-picker__preview">
              <PlayerAvatar
                avatarId={selectedAvatarId}
                avatarUrl={customPreview}
                alt="Selected avatar preview"
                className="fw-avatar-picker__preview-img"
              />
            </div>
            <div className="fw-avatar-picker__upload-controls">
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="fw-visually-hidden"
                onChange={(e) => void handleFileChange(e)}
              />
              <button
                type="button"
                className="fw-btn fw-btn--ghost fw-btn--sm"
                onClick={() => fileRef.current?.click()}
                disabled={saving}
              >
                <Upload size={14} aria-hidden="true" />
                <span>Upload Photo</span>
              </button>
              {customPreview ? (
                <button
                  type="button"
                  className="fw-btn fw-btn--ghost fw-btn--sm"
                  onClick={() => setCustomPreview(null)}
                  disabled={saving}
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  <span>Use Avatar</span>
                </button>
              ) : null}
              <span className="fw-small">PNG, JPG, or WebP · Square auto-crop</span>
            </div>
          </div>

          {uploadError ? (
            <p className="fw-small fw-text-danger" role="alert">
              {uploadError}
            </p>
          ) : null}

          {googlePhotoUrl ? (
            <div className="fw-avatar-picker__preset-section">
              <span className="fw-field-label" style={{ margin: 0 }}>
                Saved Account Preset
              </span>
              <button
                type="button"
                className={
                  isGoogleSelected
                    ? 'fw-avatar-google-card fw-avatar-google-card--selected'
                    : 'fw-avatar-google-card'
                }
                onClick={() => setCustomPreview(googlePhotoUrl)}
                aria-pressed={isGoogleSelected}
              >
                <img
                  src={googlePhotoUrl}
                  alt="Google profile photo"
                  className="fw-avatar-google-card__img"
                  referrerPolicy="no-referrer"
                />
                <div className="fw-avatar-google-card__meta">
                  <span className="fw-avatar-google-card__title">Google Profile Photo</span>
                  <span className="fw-small">Saved preset from your connected Google account</span>
                </div>
                {isGoogleSelected ? (
                  <span className="fw-avatar-tile__check fw-avatar-google-card__check" aria-hidden="true">
                    <Check size={12} />
                  </span>
                ) : null}
              </button>
            </div>
          ) : null}

          <div className="fw-avatar-picker__packs" role="tablist" aria-label="Avatar style packs">
            {AVATAR_PACKS.map((pack) => {
              const active = packFilter === pack.key;
              return (
                <button
                  key={pack.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={
                    active
                      ? 'fw-avatar-pack-btn fw-avatar-pack-btn--active'
                      : 'fw-avatar-pack-btn'
                  }
                  onClick={() => setPackFilter(pack.key)}
                >
                  {pack.label}
                </button>
              );
            })}
          </div>

          <div className="fw-avatar-picker__grid" role="listbox" aria-label="Avatar choices">
            {visibleAvatars.map((item) => {
              const selected = !customPreview && selectedAvatarId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={
                    selected
                      ? 'fw-avatar-tile fw-avatar-tile--selected'
                      : 'fw-avatar-tile'
                  }
                  title={item.label}
                  onClick={() => {
                    setCustomPreview(null);
                    setSelectedAvatarId(item.id);
                  }}
                >
                  <img
                    src={getAvatarDataUri(item.id)}
                    alt={item.label}
                    className="fw-avatar-tile__img"
                  />
                  {selected ? (
                    <span className="fw-avatar-tile__check" aria-hidden="true">
                      <Check size={12} />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className="fw-modal__foot">
          <button
            type="button"
            className="fw-btn fw-btn--ghost"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </button>
          <button
            type="button"
            className="fw-btn fw-btn--primary"
            onClick={() => void handleSave()}
            disabled={saving}
          >
            {saving ? 'Saving…' : 'Save Picture'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function AvatarPickerModal(props: AvatarPickerModalProps) {
  if (!props.open) return null;
  return <AvatarPickerModalBody {...props} />;
}
