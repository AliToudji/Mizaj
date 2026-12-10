import type { BusinessKind, PublicUser } from '../types';

export function fullName(user: Pick<PublicUser, 'firstName' | 'lastName'> | null | undefined): string {
  if (!user) return 'مستخدم مزاج';
  return [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || 'مستخدم مزاج';
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'م';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`;
}

export function formatNumber(value: number): string {
  try {
    return new Intl.NumberFormat('ar-LY-u-nu-latn').format(value);
  } catch {
    return String(value);
  }
}

export function formatDate(value: string): string {
  try {
    return new Intl.DateTimeFormat('ar-LY-u-nu-latn', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(value));
  } catch {
    return value.slice(0, 10);
  }
}

export function timeAgo(value: string): string {
  const diffSeconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (diffSeconds < 60) return 'الآن';
  const minutes = Math.floor(diffSeconds / 60);
  if (minutes < 60) return `منذ ${minutes} ${minutes === 1 ? 'دقيقة' : 'دقائق'}`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `منذ ${hours} ${hours === 1 ? 'ساعة' : 'ساعات'}`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'أمس';
  if (days < 30) return `منذ ${days} ${days === 2 ? 'يومين' : 'أيام'}`;
  const months = Math.floor(days / 30);
  if (months < 12) return `منذ ${months} ${months === 1 ? 'شهر' : 'أشهر'}`;
  return formatDate(value);
}

export function avatarGradient(name: string): string {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = (hash * 31 + name.charCodeAt(index)) % 360;
  }
  const hue = hash;
  return `linear-gradient(135deg, hsl(${hue} 58% 42%), hsl(${(hue + 36) % 360} 62% 32%))`;
}

const CATEGORY_EMOJI: Record<string, string> = {
  مقاهي: '☕',
  مطاعم: '🍽️',
  حلويات: '🍰',
  إلكترونيات: '📱',
  أزياء: '👗',
  كتب: '📚',
  رياضة: '🏋️',
  صحة: '🩺',
  جمال: '💅',
  صيانة: '🛠️',
  تعليم: '🎓',
  نقل: '🚗',
  محاسبة: '📊',
  برمجة: '💻',
  تصميم: '🎨',
  تصوير: '📷',
  حدائق: '🌳',
  فنادق: '🏨',
  ترفيه: '🎡',
  معالم: '🏛️',
  'مواد غذائية': '🛒',
  'مستلزمات منزلية': '🏠',
  عطور: '🌸',
  ألعاب: '🎮',
  هواتف: '📞',
};

const KIND_EMOJI: Record<BusinessKind, string> = {
  store: '🛍️',
  place: '📍',
  service: '✨',
};

export function categoryEmoji(category: string | null | undefined, kind?: BusinessKind): string {
  if (category && CATEGORY_EMOJI[category]) return CATEGORY_EMOJI[category];
  return kind ? KIND_EMOJI[kind] : '✨';
}

export function kindLabel(kind: BusinessKind): string {
  if (kind === 'store') return 'متجر';
  if (kind === 'place') return 'مكان';
  return 'خدمة';
}

export function normalizePhone(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return digits.slice(1);
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('0')) return `218${digits.slice(1)}`;
  return digits;
}

export function whatsappUrl(phone: string): string {
  return `https://wa.me/${normalizePhone(phone)}`;
}

export function safeWebsite(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function safeImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  return /^https:\/\//i.test(url.trim()) ? url.trim() : null;
}

export function truncate(value: string, length: number): string {
  if (value.length <= length) return value;
  return `${value.slice(0, length).trimEnd()}…`;
}

export function pluralReviews(count: number): string {
  if (count === 0) return 'لا مراجعات';
  if (count === 1) return 'مراجعة واحدة';
  if (count === 2) return 'مراجعتان';
  if (count <= 10) return `${count} مراجعات`;
  return `${count} مراجعة`;
}
