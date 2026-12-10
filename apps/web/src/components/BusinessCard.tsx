import { BadgeCheck, ChevronLeft } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Business } from '../types';
import { categoryEmoji, formatNumber, kindLabel, pluralReviews, safeImageUrl } from '../lib/format';
import { RatingStars } from './RatingStars';

export function BusinessCard({ business }: { business: Business }) {
  const href = `/business/${business.slug || business.id}`;
  const emoji = categoryEmoji(business.category, business.kind);
  const coverUrl = safeImageUrl(business.coverImageUrl);
  const [coverFailed, setCoverFailed] = useState(false);
  const showCover = coverUrl && !coverFailed;

  return (
    <Link to={href} className="business-card" aria-label={`${business.name} — ${business.category}`}>
      <div className="business-thumb" aria-hidden="true">
        {showCover ? (
          <img
            src={coverUrl}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setCoverFailed(true)}
          />
        ) : (
          <span>{emoji}</span>
        )}
      </div>
      <div className="business-card-body">
        <div className="business-card-top">
          <div className="business-name">
            <span>{business.name}</span>
            {business.verified && <BadgeCheck size={17} className="verified-icon" aria-label="موثّق" />}
          </div>
          <ChevronLeft size={18} className="card-chevron" aria-hidden="true" />
        </div>
        <div className="business-meta">
          <span className="kind-pill">{kindLabel(business.kind)}</span>
          <span>{business.category}</span>
          {business.city && (
            <>
              <span className="dot" aria-hidden="true">·</span>
              <span>{business.city}</span>
            </>
          )}
        </div>
        <div className="business-card-bottom">
          <span className="rating-line">
            <RatingStars value={business.rating} size={14} />
            <strong>{business.rating > 0 ? business.rating.toFixed(1) : 'جديد'}</strong>
            <span className="muted">({formatNumber(business.reviewCount)})</span>
          </span>
          <span className="reviews-label">{pluralReviews(business.reviewCount)}</span>
        </div>
      </div>
    </Link>
  );
}
