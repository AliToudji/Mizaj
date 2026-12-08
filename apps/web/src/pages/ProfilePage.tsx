import { BadgeCheck, Heart, Plus, Store, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AuthGate } from '../components/AuthGate';
import { Avatar } from '../components/Avatar';
import { PageHeading } from '../components/PageHeading';
import { SkeletonList } from '../components/SkeletonList';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatNumber, fullName, kindLabel } from '../lib/format';
import { useMyBusinesses } from '../lib/queries';

export function ProfilePage() {
  const { user, status } = useAuth();
  const { data, isLoading } = useMyBusinesses(status === 'authenticated');

  if (status !== 'authenticated' || !user) {
    return (
      <div className="page profile-page">
        <PageHeading title="حسابي" subtitle="ملفك في مجتمع مزاج" icon={UserRound} />
        <AuthGate
          title="سجّل حسابك تلقائيًا"
          text="افتح مزاج داخل تلغرام ليتم إنشاء حسابك من بياناتك مباشرة، مع اسمك وصورتك دون أي إعداد إضافي."
        />
      </div>
    );
  }

  return (
    <div className="page profile-page">
      <PageHeading title="حسابي" subtitle="ملفك في مجتمع مزاج" icon={UserRound} />

      <section className="profile-hero">
        <Avatar name={fullName(user)} photoUrl={user.photoUrl} size={84} />
        <h1>{fullName(user)}</h1>
        <div className="profile-username">
          {user.username ? `@${user.username}` : 'عضو مزاج'}
          {user.isPremium && (
            <span className="premium-badge">
              <BadgeCheck size={14} />
              مميز
            </span>
          )}
        </div>
        <div className="profile-badges">
          <span className="profile-badge">عضو منذ {formatDate(user.createdAt)}</span>
        </div>
        <div className="profile-stats">
          <div>
            <strong>{formatNumber(user.reviewsCount ?? 0)}</strong>
            <span>مراجعة</span>
          </div>
          <div>
            <strong>{formatNumber(user.favoritesCount ?? 0)}</strong>
            <span>مفضلة</span>
          </div>
          <div>
            <strong>{formatNumber(user.businessesCount ?? 0)}</strong>
            <span>نشاط</span>
          </div>
        </div>
      </section>

      <div className="profile-actions">
        <Link to="/favorites" className="profile-action">
          <Heart size={20} />
          المفضلة
        </Link>
        <Link to="/add" className="profile-action">
          <Plus size={20} />
          أضف نشاطًا
        </Link>
      </div>

      <section className="home-section">
        <div className="section-header">
          <div>
            <h2>أنشطتي</h2>
            <p>المتاجر والأماكن والخدمات التي أضفتها</p>
          </div>
        </div>

        {isLoading ? (
          <SkeletonList count={2} />
        ) : data && data.items.length > 0 ? (
          <div className="business-list">
            {data.items.map((business) => (
              <Link
                key={business.id}
                to={`/business/${business.slug || business.id}`}
                className="profile-business"
              >
                <span className="profile-business-icon" aria-hidden="true">
                  <Store size={20} />
                </span>
                <span className="profile-business-body">
                  <strong>{business.name}</strong>
                  <small>
                    {kindLabel(business.kind)} · {business.category}
                    {business.city ? ` · ${business.city}` : ''}
                  </small>
                </span>
                <span className="profile-business-rating">
                  {business.rating > 0 ? business.rating.toFixed(1) : 'جديد'}
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="profile-empty">
            <p>لم تضف أي نشاط بعد.</p>
            <Link to="/add" className="btn btn-primary">
              <Plus size={18} />
              أضف نشاطك الأول
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
