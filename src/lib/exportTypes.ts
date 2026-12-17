import type { User } from 'firebase/auth';
import type { UserGameHistoryEntry } from './cookies.js';
import type { UserProfileDoc } from './firebase.js';
import type { AppThemeId } from './light-mode.js';
import type { SocialState } from './social.js';

export type ViewportPresetId = 'desktop' | 'tablet' | 'mobile';

export type ViewportPreset = {
  id: ViewportPresetId;
  label: string;
  shortLabel: string;
  width: number;
  minHeight: number;
  scale: number;
  folderName: string;
};

export const VIEWPORT_PRESETS: readonly ViewportPreset[] = [
  {
    id: 'desktop',
    label: 'Desktop (1440px)',
    shortLabel: 'Desktop',
    width: 1440,
    minHeight: 900,
    scale: 1,
    folderName: 'Desktop-1440px',
  },
  {
    id: 'tablet',
    label: 'Tablet (768px)',
    shortLabel: 'Tablet',
    width: 768,
    minHeight: 1024,
    scale: 1,
    folderName: 'Tablet-768px',
  },
  {
    id: 'mobile',
    label: 'Mobile (390px)',
    shortLabel: 'Mobile',
    width: 390,
    minHeight: 844,
    scale: 1,
    folderName: 'Mobile-390px',
  },
] as const;

export type ExportTargetCategory = 'page' | 'popup';

export type ExportTargetId =
  | 'page-home'
  | 'page-menu'
  | 'page-lobby'
  | 'page-matchmaking'
  | 'page-game'
  | 'page-guide'
  | 'page-history'
  | 'page-profile'
  | 'popup-settings'
  | 'popup-themes'
  | 'popup-invite'
  | 'popup-identity'
  | 'popup-notifications'
  | 'popup-player-profile'
  | 'popup-gameover';

export type ExportTargetSpec = {
  id: ExportTargetId;
  fileSlug: string;
  label: string;
  category: ExportTargetCategory;
  isModal: boolean;
  settleMs?: number;
};

export const EXPORT_TARGETS: readonly ExportTargetSpec[] = [
  {
    id: 'page-home',
    fileSlug: '01-home-full',
    label: 'Home (All 3 Scroll Sections)',
    category: 'page',
    isModal: false,
    settleMs: 160,
  },
  {
    id: 'page-menu',
    fileSlug: '02-mode-menu',
    label: 'Game Modes Menu',
    category: 'page',
    isModal: false,
  },
  {
    id: 'page-lobby',
    fileSlug: '03-lobby-room',
    label: 'Private Lobby & Rules',
    category: 'page',
    isModal: false,
  },
  {
    id: 'page-matchmaking',
    fileSlug: '04-random-matchmaking',
    label: 'Random Matchmaking',
    category: 'page',
    isModal: false,
  },
  {
    id: 'page-game',
    fileSlug: '05-game-arena',
    label: 'Game Arena & Word Log',
    category: 'page',
    isModal: false,
    settleMs: 240,
  },
  {
    id: 'page-guide',
    fileSlug: '06-how-to-play-guide',
    label: 'How to Play Guide',
    category: 'page',
    isModal: false,
  },
  {
    id: 'page-history',
    fileSlug: '07-match-history',
    label: 'Match History & Replays',
    category: 'page',
    isModal: false,
  },
  {
    id: 'page-profile',
    fileSlug: '08-profile-friends',
    label: 'Profile & Friends Hub',
    category: 'page',
    isModal: false,
  },
  {
    id: 'popup-settings',
    fileSlug: '09-popup-settings',
    label: 'Settings Modal',
    category: 'popup',
    isModal: true,
  },
  {
    id: 'popup-themes',
    fileSlug: '10-popup-color-theme',
    label: 'Settings · Color Theme',
    category: 'popup',
    isModal: true,
  },
  {
    id: 'popup-invite',
    fileSlug: '11-popup-invite-friends',
    label: 'Invite Friends Modal',
    category: 'popup',
    isModal: true,
    settleMs: 200,
  },
  {
    id: 'popup-identity',
    fileSlug: '12-popup-edit-identity',
    label: 'Edit Username & Avatar',
    category: 'popup',
    isModal: true,
  },
  {
    id: 'popup-notifications',
    fileSlug: '13-popup-notifications',
    label: 'Notification Bell Popover',
    category: 'popup',
    isModal: true,
  },
  {
    id: 'popup-player-profile',
    fileSlug: '14-popup-player-profile',
    label: 'Player Profile Card Modal',
    category: 'popup',
    isModal: true,
    settleMs: 220,
  },
  {
    id: 'popup-gameover',
    fileSlug: '15-popup-game-over',
    label: 'Game Over Standings Modal',
    category: 'popup',
    isModal: true,
    settleMs: 220,
  },
] as const;

export type ExportRenderContext = {
  themeId: AppThemeId;
  nickname: string;
  avatarId: string;
  user: User | null;
  profile: UserProfileDoc | null;
  matchHistory: UserGameHistoryEntry[];
  social: SocialState;
};

export type CapturedScreenshot = {
  id: string;
  targetId: ExportTargetId;
  targetLabel: string;
  category: ExportTargetCategory;
  viewport: ViewportPreset;
  fileName: string;
  width: number;
  height: number;
  dataUrl: string;
};
