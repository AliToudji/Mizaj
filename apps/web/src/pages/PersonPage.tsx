import { CalendarDays, MessageSquare, Star, Users } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { ActivityCard } from '../components/ActivityCard';
import { Avatar } from '../components/Avatar';
import { EmptyState } from '../components/EmptyState';
import { FollowButton } from '../components/FollowButton';
import { PageHeader } from '../components/PageHeader';
import { RatingStars } from '../components/RatingStars';
import { SkeletonList } from '../components/SkeletonList';
import { formatDate, formatNumber, fullName, pluralReviews, timeAgo } from '../lib/format';
import { usePerson } from '../lib/queries';

export function PersonPage() {
  const { id } = useParams<{ id: string }>();
  const { data, isLoading, isError } = usePerson(id);

  if (isLoading) {
    return (
      <div className="page">
        <PageHeader title="الملف الشخصي" backTo="/people" />
        <SkeletonList count={4} />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="page">
        <PageHeader title="الملف الشخصي" backTo="/people" />
        <EmptyState
          icon={MessageSquare}
          title="لم نجد هذا المستخدم"
          text="قد يكون الحساب غير متاح أو تم حذفه."
        />
      </div>
    );
  }

  const { user, reviews, activities } = data;
  const personActivities = activities ?? [];

  return (
    <div className="page person-page">
      <PageHeader title="الملف الشخصي" backTo="/people" />

      <section className="profile-hero">
        <Avatar name={fullName(user)} photoUrl={user.photoUrl} size={84} />
        <h1>{fullName(user)}</h1>
        <div className="profile-username">
          {user.username ? `@${user.username}` : 'عضو مزاج'}
        </div>

        <div className="profile-actions-row">
          <FollowButton user={user} size="md" />
          {user.followsYou && <span className="follows-you-badge">يتابعك</span>}
        </div>

        <div className="profile-stats">
          <div className="profile-stat">
            <strong>{formatNumber(user.reviewsCount ?? 0)}</strong>
            <span>{pluralReviews(user.reviewsCount ?? 0)}</span>
          </div>
          <div className="profile-stat">
            <strong>{formatNumber(user.followersCount ?? 0)}</strong>
            <span>متابع</span>
          </div>
          <div className="profile-stat">
            <strong>{formatNumber(user.followingCount ?? 0)}</strong>
            <span>يتابع</span>
          </div>
        </div>

        <div className="profile-badges">
          <span className="profile-badge">
            <CalendarDays size={15} />
            عضو منذ {formatDate(user.createdAt)}
          </span>
          <span className="profile-badge">
            <Star size={15} />
            {pluralReviews(user.reviewsCount ?? 0)}
          </span>
          {(user.followersCount ?? 0) > 0 && (
            <span className="profile-badge">
              <Users size={15} />
              {formatNumber(user.followersCount ?? 0)} متابع
            </span>
          )}
        </div>
      </section>

      <section className="home-section">
        <div className="section-header">
          <div>
            <h2>آخر النشاط</h2>
            <p>الأماكن التي تفاعل معها {user.firstName}</p>
          </div>
        </div>

        {personActivities.length > 0 ? (
          <div className="activity-list">
            {personActivities.map((activity) => (
              <ActivityCard key={activity.id} activity={activity} />
            ))}
          </div>
        ) : reviews.length > 0 ? (
          <div className="review-list">
            {reviews.map((review) => (
              <article key={review.id} className="review-bubble">
                <div className="review-bubble-top">
                  <Link
                    to={`/business/${review.business.slug || review.business.id}`}
                    className="review-business"
                  >
                    {review.business.name}
                  </Link>
                  <span className="review-time">{timeAgo(review.createdAt)}</span>
                </div>
                <RatingStars value={review.rating} size={14} />
                {review.body && <p>{review.body}</p>}
              </article>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={MessageSquare}
            title="لا يوجد نشاط بعد"
            text="لم يشارك هذا المستخدم أي تجربة حتى الآن."
          />
        )}
      </section>
    </div>
  );
}
