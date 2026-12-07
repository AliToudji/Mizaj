import { MapPin, Sparkles, Store, type LucideIcon } from 'lucide-react';
import type { BusinessKind, BusinessSort } from '../types';

export const KIND_META: Record<
  BusinessKind,
  { label: string; plural: string; icon: LucideIcon; description: string }
> = {
  store: {
    label: 'متجر',
    plural: 'متاجر',
    icon: Store,
    description: 'محلات، متاجر، وشركات',
  },
  place: {
    label: 'مكان',
    plural: 'أماكن',
    icon: MapPin,
    description: 'مقاهي، مطاعم، ووجهات',
  },
  service: {
    label: 'خدمة',
    plural: 'خدمات',
    icon: Sparkles,
    description: 'خدمات مهنية وعناية',
  },
};

export const STORE_CATEGORIES = [
  'إلكترونيات',
  'أزياء',
  'مواد غذائية',
  'مستلزمات منزلية',
  'كتب',
  'رياضة',
  'ألعاب',
  'عطور',
  'هواتف',
];

export const PLACE_CATEGORIES = [
  'مقاهي',
  'مطاعم',
  'حلويات',
  'حدائق',
  'فنادق',
  'ترفيه',
  'معالم',
];

export const SERVICE_CATEGORIES = [
  'صحة',
  'جمال',
  'تعليم',
  'صيانة',
  'نقل',
  'محاسبة',
  'برمجة',
  'تصميم',
  'تصوير',
];

export const CITIES = [
  'طرابلس',
  'بنغازي',
  'مصراتة',
  'الزاوية',
  'سبها',
  'طبرق',
  'البيضاء',
  'درنة',
  'سرت',
  'غات',
  'أجدابيا',
  'الخمس',
];

export const SORT_OPTIONS: Array<{ value: BusinessSort; label: string }> = [
  { value: 'newest', label: 'الأحدث' },
  { value: 'rating', label: 'الأعلى تقييمًا' },
  { value: 'reviews', label: 'الأكثر مراجعات' },
  { value: 'name', label: 'أبجديًا' },
];

export function categoriesForKind(kind: BusinessKind): string[] {
  if (kind === 'store') return STORE_CATEGORIES;
  if (kind === 'place') return PLACE_CATEGORIES;
  return SERVICE_CATEGORIES;
}
