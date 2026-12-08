type Row = Record<string, any>;

export function mapPublicUser(row: Row) {
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name ?? null,
    username: row.username ?? null,
    photoUrl: row.photo_url ?? null,
    isPremium: Boolean(row.is_premium),
    role: row.role ?? 'user',
    preferredLanguage: row.preferred_language ?? 'ar',
    createdAt: row.created_at,
    reviewsCount: row.reviews_count !== undefined ? Number(row.reviews_count) : undefined,
  };
}

export function mapUser(row: Row) {
  return {
    ...mapPublicUser(row),
    favoritesCount: row.favorites_count !== undefined ? Number(row.favorites_count) : undefined,
    businessesCount: row.businesses_count !== undefined ? Number(row.businesses_count) : undefined,
    lastSeenAt: row.last_seen_at ?? null,
  };
}

export function mapOwner(row: Row) {
  if (!row.owner_id) return null;
  return {
    id: row.owner_id,
    firstName: row.owner_first_name,
    lastName: row.owner_last_name ?? null,
    username: row.owner_username ?? null,
    photoUrl: row.owner_photo_url ?? null,
  };
}

export function mapBusiness(row: Row) {
  return {
    id: row.id,
    ownerId: row.owner_id ?? null,
    owner: mapOwner(row),
    kind: row.kind,
    name: row.name,
    slug: row.slug,
    category: row.category,
    description: row.description ?? null,
    city: row.city ?? null,
    address: row.address ?? null,
    contacts: row.contacts ?? {},
    openingHours: row.opening_hours ?? null,
    status: row.status ?? 'published',
    verified: Boolean(row.verified_at),
    viewsCount: Number(row.views_count ?? 0),
    rating: Number(row.rating ?? 0),
    reviewCount: Number(row.review_count ?? 0),
    isFavorite: Boolean(row.is_favorite),
    latitude: row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : null,
    longitude: row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : null,
    source: row.source ?? 'user',
    sourceUrl: row.source_url ?? null,
    attribution: row.attribution ?? null,
    coverImageUrl: row.cover_image_url ?? null,
    coverImageCaption: row.cover_image_caption ?? null,
    coverImageAttribution: row.cover_image_attribution ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapImage(row: Row) {
  return {
    id: row.id,
    url: row.url,
    source: row.source ?? 'wikimedia',
    license: row.license ?? null,
    attribution: row.attribution ?? null,
    caption: row.caption ?? null,
    isCover: Boolean(row.is_cover),
    sortOrder: Number(row.sort_order ?? 0),
  };
}

export function mapReview(row: Row) {
  return {
    id: row.id,
    rating: Number(row.rating),
    body: row.body ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    user: mapPublicUser(row),
  };
}
