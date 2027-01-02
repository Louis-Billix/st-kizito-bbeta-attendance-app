export const SCHOOL_ID = 'stk-bbeta';
export const SCHOOL_NAME = 'St Kizito Bbeta Primary School';
export const SCHOOL_MOTTO = 'Education is Wealth';

export function assetUrl(file: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${file.replace(/^\/+/, '')}`;
}

export const CLASSES = [
  'Baby',
  'Middle',
  'Top',
  'P1',
  'P2',
  'P3',
  'P4',
  'P5',
  'P6',
  'P7',
] as const;

export type ClassLevel = (typeof CLASSES)[number];
export const PREP_CLASSES: readonly ClassLevel[] = ['P3', 'P4', 'P5', 'P6', 'P7'];

export type LearnerType = 'Day' | 'Boarding';
export type SessionType = 'day' | 'preps';
export type AttendanceStatus = 'P' | 'A';
export type AnnouncementCategory = 'General' | 'Academic' | 'Boarding' | 'Urgent';

export type AppView = 'home' | 'day' | 'preps' | 'rec' | 'learners' | 'updates' | 'set';

export const SESSION_LABEL: Record<SessionType, string> = {
  day: 'Day Attendance',
  preps: 'Night Preps',
};

export const STATUS_LABEL: Record<AttendanceStatus, string> = {
  P: 'Present',
  A: 'Absent',
};

export interface Learner {
  id: string;
  schoolId: string;
  name: string;
  reg: string;
  cls: ClassLevel;
  type: LearnerType;
  gender: string;
  active: boolean;
  manual: boolean;
  hasPhoto: boolean;
  srcName?: string;
  srcReg?: string;
  srcCls?: string;
  srcType?: string;
  srcGender?: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LearnerPhoto {
  learnerId: string;
  schoolId: string;
  photoData: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface AttendanceRecord {
  id: string; // `${date}_${ses}_${learnerId}`
  schoolId: string;
  date: string; // YYYY-MM-DD
  ses: SessionType;
  learnerId: string;
  status: AttendanceStatus;
  cls: ClassLevel;
  type: LearnerType;
  name: string;
  reg: string;
  at: number;
  updatedBy: string;
  updatedByName: string;
  updatedAt?: unknown;
}

export interface Attachment {
  name: string;
  url?: string;
  fileId?: string;
  chunks?: number;
  type?: string;
  size?: number;
}

export interface Announcement {
  attachments?: Attachment[];
  id: string;
  schoolId: string;
  title: string;
  body: string;
  category: AnnouncementCategory;
  pinned: boolean;
  authorUid: string;
  authorName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SchoolMeta {
  schoolId: string;
  schoolName: string;
  lastImported: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface RollEntry {
  id: string;
  name: string;
  reg: string;
  cls: ClassLevel;
  type: LearnerType;
}

export type DraftMap = Record<string, Record<string, AttendanceStatus | ''>>; // key: `${date}|${ses}` -> learnerId -> status

export type SyncState = 'idle' | 'saving' | 'saved' | 'offline-pending' | 'error';

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatNiceDate(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatTimestamp(ts: unknown): string {
  if (!ts) return '';
  let date: Date | null = null;
  if (ts instanceof Date) {
    date = ts;
  } else if (typeof ts === 'number') {
    date = new Date(ts);
  } else if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as {toDate: () => Date}).toDate === 'function') {
    date = (ts as {toDate: () => Date}).toDate();
  }
  if (!date || Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function normalizeUpper(value: unknown): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim().toUpperCase();
}

export function classOrder(cls: string): number {
  const idx = CLASSES.indexOf(cls as ClassLevel);
  return idx === -1 ? 99 : idx;
}

export function normalizeClass(raw: unknown): ClassLevel {
  const s = String(raw ?? '').trim();
  const exact = CLASSES.find((c) => c.toLowerCase() === s.toLowerCase());
  if (exact) return exact;
  const pMatch = s.toLowerCase().replace(/^p\.\s*/, 'p').replace(/\s+/g, '');
  const found = CLASSES.find((c) => c.toLowerCase() === pMatch);
  return found ?? 'P1';
}

export function isPrepsEligible(item: {cls: string; type: string}): boolean {
  return item.type === 'Boarding' && (PREP_CLASSES as readonly string[]).includes(item.cls);
}

export function sortByName<T extends {name: string; cls: string}>(a: T, b: T): number {
  const co = classOrder(a.cls) - classOrder(b.cls);
  if (co !== 0) return co;
  return a.name.localeCompare(b.name);
}

export function sanitizeId(raw: string): string {
  const clean = String(raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!clean) {
    return `id_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }
  if (clean.length <= 80) return clean;
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = ((hash << 5) - hash + raw.charCodeAt(i)) | 0;
  }
  return `${clean.slice(0, 64)}_${Math.abs(hash).toString(36)}`;
}

export function attendanceDocId(date: string, ses: SessionType, learnerId: string): string {
  return `${date}_${ses}_${learnerId}`;
}

export function generateRecordId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function getInitials(name: string): string {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
}

export function isValidPhotoDataUrl(val: unknown): val is string {
  return (
    typeof val === 'string' &&
    val.length <= 60000 &&
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(val)
  );
}

/**
 * Resizes and center-crops a learner portrait photo to a compact JPEG data URL
 * so it stays well under Firestore storage and rule limits (<= 60,000 chars).
 */
export async function resizeImageToDataUrl(file: File | Blob, maxW = 180, maxH = 225): Promise<string> {
  const bitmap = await new Promise<HTMLImageElement>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not read image file.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });

  const canvas = document.createElement('canvas');
  canvas.width = maxW;
  canvas.height = maxH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  ctx.fillStyle = '#eaf1f6';
  ctx.fillRect(0, 0, maxW, maxH);

  const scale = Math.max(maxW / bitmap.width, maxH / bitmap.height);
  const sw = maxW / scale;
  const sh = maxH / scale;
  const sx = (bitmap.width - sw) / 2;
  const sy = (bitmap.height - sh) / 2;
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, maxW, maxH);

  let quality = 0.78;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > 56000 && quality > 0.35) {
    quality -= 0.1;
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }
  if (dataUrl.length > 58000) {
    throw new Error('Selected photo is too large. Please choose a smaller image.');
  }
  return dataUrl;
}
