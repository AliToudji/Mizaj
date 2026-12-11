export type BusinessKind = 'store' | 'place' | 'service';
export type BusinessSort = 'newest' | 'rating' | 'reviews' | 'name';

export interface PublicUser {
  id: string;
  firstName: string;
  lastName: string | null;
  username: string | null;
  photoUrl: string | null;
  isPremium: boolean;
  role: string;
  createdAt: string;
  reviewsCount?: number;
  followersCount?: number;
  followingCount?: number;
  isFollowing?: boolean;
  followsYou?: boolean;
}

export interface User extends PublicUser {
  favoritesCount?: number;
  businessesCount?: number;
  lastSeenAt?: string | null;
}

export interface BusinessOwner {
  id: string;
  firstName: string;
  lastName: string | null;
  username: string | null;
  photoUrl: string | null;
}

export interface Business {
  id: string;
  ownerId: string | null;
  owner: BusinessOwner | null;
  kind: BusinessKind;
  name: string;
  slug: string;
  category: string;
  description: string | null;
  city: string | null;
  address: string | null;
  contacts: Record<string, string>;
  openingHours: string | null;
  verified: boolean;
  viewsCount: number;
  rating: number;
  reviewCount: number;
  isFavorite: boolean;
  coverImageUrl?: string | null;
  coverImageCaption?: string | null;
  coverImageAttribution?: string | null;
  createdAt: string;
  updatedAt: string;
  /** Coordinates are optional in the payload but required to place a business on the map. */
  latitude?: number | null;
  longitude?: number | null;
}

export interface BusinessImage {
  id: string;
  url: string;
  source: 'wikimedia' | 'upload' | string;
  license: string | null;
  caption: string | null;
  attribution: string | null;
  matchType: 'exact' | 'nearby' | 'category' | 'upload' | string;
  sourceUrl: string | null;
  uploadedBy: string | null;
  width: number | null;
  height: number | null;
  isCover: boolean;
  sortOrder: number;
}

export type ActivityType = 'review' | 'favorite' | 'business_created' | 'follow';

export interface ActivityBusiness {
  id: string;
  name: string;
  slug: string;
  kind: BusinessKind;
  category: string;
  city: string | null;
  rating: number;
  reviewCount: number;
  coverImageUrl: string | null;
}

export interface Activity {
  id: string;
  type: ActivityType;
  rating: number | null;
  excerpt: string | null;
  createdAt: string;
  actor: PublicUser;
  business: ActivityBusiness | null;
}

export interface Review {
  id: string;
  rating: number;
  body: string | null;
  createdAt: string;
  updatedAt: string;
  user: PublicUser;
}

export interface BusinessDetail {
  business: Business;
  reviews: Review[];
  distribution: Array<{ rating: number; count: number }>;
  images: BusinessImage[];
  myReview: Review | null;
  followedActivity: Activity[];
}

export interface HomeData {
  latest: Business[];
  topRated: Business[];
  places: Business[];
  categories: Array<{ category: string; count: number }>;
  stats: { businesses: number; reviews: number; people: number };
  people: PublicUser[];
  suggestedPeople: PublicUser[];
  followingFeed: Activity[];
}

export interface PagedBusinesses {
  items: Business[];
  total: number;
  page: number;
  limit: number;
}

export interface PagedPeople {
  items: PublicUser[];
  total: number;
}

export interface PersonDetail {
  user: PublicUser;
  reviews: Array<{
    id: string;
    rating: number;
    body: string | null;
    createdAt: string;
    business: { id: string; name: string; slug: string; kind: BusinessKind };
  }>;
  activities: Activity[];
}

export interface SearchResults {
  businesses: Business[];
  people: PublicUser[];
}

export interface MetaData {
  categories: Array<{ category: string; count: number }>;
  cities: Array<{ city: string; count: number }>;
  kinds: BusinessKind[];
  kindStats: Array<{ kind: BusinessKind; count: number }>;
  kindCategories: Array<{ kind: BusinessKind; category: string; count: number }>;
  kindCities: Array<{ kind: BusinessKind; city: string; count: number }>;
}

export interface AuthResponse {
  token: string;
  isNew: boolean;
  user: User;
}

export interface BusinessInput {
  kind: BusinessKind;
  name: string;
  category: string;
  description?: string | null;
  city: string;
  address?: string | null;
  contacts: Record<string, string>;
  openingHours?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

/* ------------------------------------------------------------------
   Geo / map (server-side clustering + viewport queries)
   ------------------------------------------------------------------ */

/** A business reduced to what the map needs, plus its distance from the query centre. */
export interface GeoPoint {
  id: string;
  name: string;
  slug: string;
  kind: BusinessKind;
  category: string;
  city: string | null;
  latitude: number;
  longitude: number;
  rating: number;
  reviewCount: number;
  coverImageUrl: string | null;
  distanceMeters?: number | null;
}

/** `bbox` is `minLng,minLat,maxLng,maxLat` as required by the API. */
export interface GeoPointsQuery {
  bbox: string;
  lat?: number;
  lng?: number;
  kind?: BusinessKind;
  category?: string;
  q?: string;
  limit?: number;
}

export interface GeoPointsResponse {
  items: GeoPoint[];
  total: number;
  truncated: boolean;
}

/** One grid cell. Business fields are only present when `count === 1`. */
export interface GeoCluster {
  latitude: number;
  longitude: number;
  count: number;
  id?: string;
  name?: string;
  slug?: string;
  kind?: BusinessKind;
  rating?: number;
  reviewCount?: number;
  coverImageUrl?: string | null;
}

export interface GeoClustersQuery {
  bbox: string;
  zoom: number;
  kind?: BusinessKind;
  category?: string;
  q?: string;
}

export interface GeoClustersResponse {
  items: GeoCluster[];
  total: number;
}

export interface NearbyQuery {
  lat: number;
  lng: number;
  radius?: number;
  limit?: number;
  kind?: BusinessKind;
  category?: string;
}

export interface NearbyResponse {
  center: { latitude: number; longitude: number };
  radiusMeters: number;
  items: GeoPoint[];
}

export interface BusinessQuery {
  kind?: BusinessKind;
  q?: string;
  category?: string;
  city?: string;
  sort?: BusinessSort;
  page?: number;
  limit?: number;
}
