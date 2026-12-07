import { CalendarDays, MessageSquare, Star } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { RatingStars } from '../components/RatingStars';
import { SkeletonList } from '../components/SkeletonList';
import { formatDate, fullName, pluralReviews, timeAgo } from '../lib/format';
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

  const { user, reviews } = data;

  return (
    <div className="page person-page">
      <PageHeader title="الملف الشخصي" backTo="/people" />

      <section className="profile-hero">
        <Avatar name={fullName(user)} photoUrl={user.photoUrl} size={84} />
        <h1>{fullName(user)}</h1>
        <div className="profile-username">
          {user.username ? `@${user.username}` : 'عضو مزاج'}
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
        </div>
      </section>

      <section className="home-section">
        <div className="section-header">
          <div>
            <h2>آخر المراجعات</h2>
            <p>تجارب {user.firstName} في مزاج</p>
          </div>
        </div>

        {reviews.length === 0 ? (
          <EmptyState
            icon={MessageSquare}
            title="لا توجد مراجعات بعد"
            text="لم يشارك هذا المستخدم أي تجربة حتى الآن."
          />
        ) : (
          <div className="review-list">
            {reviews.map((review) => (
              <article key={review.id} className="review-bubble">
                <div className="review-bubble-top">
                  <Link to={`/business/${review.business.slug || review.business.id}`} className="review-business">
                    {review.business.name}
                  </Link>
                  <span className="review-time">{timeAgo(review.createdAt)}</span>
                </div>
                <RatingStars value={review.rating} size={14} />
                {review.body && <p>{review.body}</p>}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
