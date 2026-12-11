import { Heart, PlusCircle, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Activity } from '../types';
import { fullName, safeImageUrl, timeAgo } from '../lib/format';
import { Avatar } from './Avatar';
import { RatingStars } from './RatingStars';

function actionLabel(activity: Activity): string {
  switch (activity.type) {
    case 'review':
      return 'شارك تجربة في';
    case 'favorite':
      return 'أضاف إلى مفضلته';
    case 'business_created':
      return 'أضاف نشاطًا جديدًا';
    case 'follow':
      return 'بدأ متابعة';
    default:
      return 'تفاعل مع';
  }
}

function ActionIcon({ type }: { type: Activity['type'] }) {
  if (type === 'favorite') return <Heart size={14} />;
  if (type === 'business_created') return <PlusCircle size={14} />;
  return <Star size={14} />;
}

interface ActivityCardProps {
  activity: Activity;
  compact?: boolean;
}

export function ActivityCard({ activity, compact = false }: ActivityCardProps) {
  const { actor, business } = activity;
  const businessHref = business
    ? `/business/${business.slug || business.id}`
    : undefined;
  const coverUrl = business ? safeImageUrl(business.coverImageUrl) : null;

  return (
    <article className={`activity-card ${compact ? 'is-compact' : ''}`}>
      <Link to={`/people/${actor.id}`} className="activity-avatar" aria-label={fullName(actor)}>
        <Avatar name={fullName(actor)} photoUrl={actor.photoUrl} size={compact ? 38 : 44} />
      </Link>

      <div className="activity-body">
        <div className="activity-head">
          <Link to={`/people/${actor.id}`} className="activity-actor">
            {fullName(actor)}
          </Link>
          <span className={`activity-action activity-${activity.type}`}>
            <ActionIcon type={activity.type} />
            {actionLabel(activity)}
          </span>
          <span className="activity-time">{timeAgo(activity.createdAt)}</span>
        </div>

        {activity.type === 'review' && activity.rating ? (
          <div className="activity-rating">
            <RatingStars value={activity.rating} size={13} />
            <span>{activity.rating.toFixed(1)}</span>
          </div>
        ) : null}

        {activity.excerpt && <p className="activity-excerpt">{activity.excerpt}</p>}

        {business && businessHref && (
          <Link to={businessHref} className="activity-business">
            <span className="activity-business-thumb" aria-hidden="true">
              {coverUrl ? (
                <img src={coverUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
              ) : (
                <Star size={16} />
              )}
            </span>
            <span className="activity-business-text">
              <strong>{business.name}</strong>
              <small>
                {business.category}
                {business.city ? ` · ${business.city}` : ''}
              </small>
            </span>
            <RatingStars value={business.rating} size={12} />
          </Link>
        )}
      </div>
    </article>
  );
}
