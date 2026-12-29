import type { Timestamp } from 'firebase/firestore';
import thumbGaming from '../assets/images/tubeplay_thumb_gaming_1798560196873.jpg';
import thumbMusic from '../assets/images/tubeplay_thumb_music_1798560196942.jpg';
import thumbTech from '../assets/images/tubeplay_thumb_tech_1798560195931.jpg';
import thumbVlog from '../assets/images/tubeplay_thumb_vlog_1798560197957.jpg';
import bannerHero from '../assets/images/tubeplay_banner_hero_1798560195338.jpg';

export type VideoCategory =
  | 'gaming'
  | 'musica'
  | 'tech'
  | 'vlog'
  | 'tutorial'
  | 'sport'
  | 'intrattenimento'
  | 'cinema';

export const VIDEO_CATEGORIES: { id: VideoCategory; label: string }[] = [
  { id: 'gaming', label: 'Gaming' },
  { id: 'musica', label: 'Musica' },
  { id: 'tech', label: 'Tech' },
  { id: 'vlog', label: 'Vlog' },
  { id: 'tutorial', label: 'Tutorial' },
  { id: 'sport', label: 'Sport' },
  { id: 'intrattenimento', label: 'Intrattenimento' },
  { id: 'cinema', label: 'Cinema' },
];

export const CATEGORY_FALLBACK_THUMB: Record<VideoCategory, string> = {
  gaming: thumbGaming,
  musica: thumbMusic,
  tech: thumbTech,
  vlog: thumbVlog,
  tutorial: thumbTech,
  sport: thumbVlog,
  intrattenimento: bannerHero,
  cinema: bannerHero,
};

export const BANNER_SWATCHES = [
  '#b91c1c',
  '#1d4ed8',
  '#047857',
  '#7c2d12',
  '#3730a3',
  '#27272a',
];

export interface ChannelDoc {
  id: string;
  ownerId: string;
  name: string;
  handle: string;
  bio: string;
  avatarUrl: string;
  bannerColor: string;
  subscriberCount: number;
  videoCount: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface VideoDoc {
  id: string;
  ownerId: string;
  channelId: string;
  channelName: string;
  channelHandle: string;
  channelAvatar: string;
  title: string;
  description: string;
  category: VideoCategory;
  videoUrl: string;
  thumbnailUrl: string;
  durationSec: number;
  likeCount: number;
  viewCount: number;
  commentCount: number;
  searchKeywords: string[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CommentDoc {
  id: string;
  videoId: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  text: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface SubscriptionDoc {
  subscriberId: string;
  channelId: string;
  channelName: string;
  channelHandle: string;
  channelAvatar: string;
  createdAt?: Timestamp | null;
}

export interface LikedVideoRefDoc {
  userId: string;
  videoId: string;
  title: string;
  thumbnailUrl: string;
  channelName: string;
  durationSec: number;
  createdAt?: Timestamp | null;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatCompactCount(count: number): string {
  const n = Math.max(0, Math.floor(count || 0));
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.0', '')} M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace('.0', '')} mila`;
  return String(n);
}

export function formatTimeAgo(ts?: Timestamp | null): string {
  if (!ts) return 'Adesso';
  const date = typeof ts.toDate === 'function' ? ts.toDate() : new Date();
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Pochi secondi fa';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return diffMin === 1 ? '1 minuto fa' : `${diffMin} minuti fa`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return diffHr === 1 ? '1 ora fa' : `${diffHr} ore fa`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return diffDay === 1 ? '1 giorno fa' : `${diffDay} giorni fa`;
  const diffMo = Math.floor(diffDay / 30);
  if (diffMo < 12) return diffMo === 1 ? '1 mese fa' : `${diffMo} mesi fa`;
  const diffYr = Math.floor(diffMo / 12);
  return diffYr === 1 ? '1 anno fa' : `${diffYr} anni fa`;
}

export function getCategoryLabel(id: VideoCategory): string {
  return VIDEO_CATEGORIES.find((c) => c.id === id)?.label || id;
}

export function sanitizeHandle(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9_.]/g, '')
    .slice(0, 30);
}

export function buildSearchKeywords(title: string, channelName: string, category: string): string[] {
  const tokens = `${title} ${channelName} ${category}`
    .toLowerCase()
    .replace(/[^a-z0-9àèéìòù\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && w.length <= 60);
  return Array.from(new Set(tokens)).slice(0, 20);
}

export function isSafeDisplayUrl(url: string): boolean {
  if (!url) return false;
  return (
    url.startsWith('/api/media/') ||
    url.startsWith('/src/assets/images/') ||
    url.startsWith('https://')
  );
}
