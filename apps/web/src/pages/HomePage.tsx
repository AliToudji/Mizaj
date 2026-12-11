import {
  ArrowLeft,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Store,
  Users,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { fullName, formatNumber } from '../lib/format';
import { useHome } from '../lib/queries';
import { ActivityCard } from '../components/ActivityCard';
import { BusinessCard } from '../components/BusinessCard';
import { EmptyState } from '../components/EmptyState';
import { FollowButton } from '../components/FollowButton';
import { GuestBanner } from '../components/GuestBanner';
import { SectionHeader } from '../components/SectionHeader';
import { SkeletonList } from '../components/SkeletonList';
import { Avatar } from '../components/Avatar';

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'صباح الخير';
  if (hour < 17) return 'نهارك سعيد';
  return 'مساء الخير';
}

export function HomePage() {
  const navigate = useNavigate();
  const { user, status } = useAuth();
  const { data, isLoading, isError, error, refetch } = useHome();

  const name = user ? fullName(user).split(' ')[0] : '';
  const stats = data?.stats;

  return (
    <div className="page home-page">
      {status === 'guest' && <GuestBanner />}

      <section className="home-hero">
        <div className="home-hero-pattern" aria-hidden="true" />
        <div className="home-hero-content">
          <div className="home-greeting">
            {greeting()}{name ? `، ${name}` : ''}
          </div>
          <h1>اكتشف مزاجك اليوم</h1>
          <p>متاجر، أماكن، وخدمات قريبة منك — بتقييمات حقيقية من الناس.</p>
          <button type="button" className="hero-search" onClick={() => navigate('/search')}>
            <Search size={19} />
            <span>ابحث عن متجر، مكان، أو خدمة...</span>
          </button>
          <div className="hero-stats">
            <span>
              <strong>{formatNumber(stats?.businesses ?? 0)}</strong> نشاط
            </span>
            <span className="hero-stat-dot" aria-hidden="true" />
            <span>
              <strong>{formatNumber(stats?.reviews ?? 0)}</strong> مراجعة
            </span>
            <span className="hero-stat-dot" aria-hidden="true" />
            <span>
              <strong>{formatNumber(stats?.people ?? 0)}</strong> مستخدم
            </span>
          </div>
        </div>
      </section>

      <section className="quick-grid" aria-label="أقسام سريعة">
        <Link to="/stores" className="quick-card quick-store">
          <span className="quick-icon">
            <Store size={22} />
          </span>
          <span>
            <strong>متاجر</strong>
            <small>محلات وشركات</small>
          </span>
        </Link>
        <Link to="/places" className="quick-card quick-place">
          <span className="quick-icon">
            <MapPin size={22} />
          </span>
          <span>
            <strong>أماكن</strong>
            <small>مقاهي ومطاعم</small>
          </span>
        </Link>
        <Link to="/add" className="quick-card quick-add">
          <span className="quick-icon">
            <Plus size={22} />
          </span>
          <span>
            <strong>أضف نشاطك</strong>
            <small>ظهور مجاني</small>
          </span>
        </Link>
        <Link to="/people" className="quick-card quick-people">
          <span className="quick-icon">
            <Users size={22} />
          </span>
          <span>
            <strong>أشخاص</strong>
            <small>مجتمع مزاج</small>
          </span>
        </Link>
      </section>

      {isError && (
        <div className="inline-error">
          <p>{error instanceof Error ? error.message : 'تعذّر تحميل الصفحة الرئيسية.'}</p>
          <button type="button" className="btn btn-ghost" onClick={() => void refetch()}>
            إعادة المحاولة
          </button>
        </div>
      )}

      {status === 'authenticated' && data && (data.followingFeed ?? []).length > 0 && (
        <section className="home-section following-section">
          <SectionHeader
            title="من متابعتك"
            subtitle="أماكن تفاعل معها الأشخاص الذين تتابعهم"
            to="/following"
            linkLabel="عرض الكل"
          />
          <div className="activity-list">
            {(data.followingFeed ?? []).map((activity) => (
              <ActivityCard key={activity.id} activity={activity} compact />
            ))}
          </div>
        </section>
      )}

      <section className="home-section">
        <SectionHeader
          title="أُضيف حديثًا"
          subtitle="أحدث الأنشطة في دليل مزاج"
          to="/stores"
        />
        {isLoading ? (
          <SkeletonList count={3} />
        ) : data && data.latest.length > 0 ? (
          <div className="business-list">
            {data.latest.map((business) => (
              <BusinessCard key={business.id} business={business} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Sparkles}
            title="الدليل يبدأ بك"
            text="لا توجد أنشطة منشورة بعد. أضف أول متجر أو مكان وكن أول من يظهر في مزاج."
            action={
              <Link to="/add" className="btn btn-primary">
                <Plus size={18} />
                أضف نشاطك الآن
              </Link>
            }
          />
        )}
      </section>

      {data && data.topRated.length > 0 && (
        <section className="home-section">
          <SectionHeader title="الأعلى تقييمًا" subtitle="اختارها مجتمع مزاج" to="/stores" />
          <div className="business-list">
            {data.topRated.map((business) => (
              <BusinessCard key={business.id} business={business} />
            ))}
          </div>
        </section>
      )}

      {data && data.places.length > 0 && (
        <section className="home-section">
          <SectionHeader title="أماكن تستحق الزيارة" subtitle="مقاهي، مطاعم، ووجهات" to="/places" />
          <div className="business-list">
            {data.places.map((business) => (
              <BusinessCard key={business.id} business={business} />
            ))}
          </div>
        </section>
      )}

      {status === 'authenticated' && data && (data.suggestedPeople ?? []).length > 0 ? (
        <section className="home-section">
          <SectionHeader
            title="أشخاص قد يعجبونك"
            subtitle="تابعهم لتظهر تفاعلاتهم وأماكنهم هنا"
            to="/people"
          />
          <div className="people-suggest-list">
            {(data.suggestedPeople ?? []).map((person) => (
              <article key={person.id} className="person-suggest-card">
                <Link to={`/people/${person.id}`} className="person-suggest-main">
                  <Avatar name={fullName(person)} photoUrl={person.photoUrl} size={48} />
                  <span className="person-suggest-text">
                    <strong>{fullName(person)}</strong>
                    <small>
                      {formatNumber(person.followersCount ?? 0)} متابع ·{' '}
                      {formatNumber(person.reviewsCount ?? 0)} مراجعة
                    </small>
                  </span>
                </Link>
                <FollowButton user={person} />
              </article>
            ))}
          </div>
        </section>
      ) : data && data.people.length > 0 ? (
        <section className="home-section">
          <SectionHeader title="أشخاص في مزاج" subtitle="أحدث المنضمين للمجتمع" to="/people" />
          <div className="people-strip">
            {data.people.map((person) => (
              <Link key={person.id} to={`/people/${person.id}`} className="person-chip">
                <Avatar name={fullName(person)} photoUrl={person.photoUrl} size={54} />
                <span className="person-chip-name">{person.firstName}</span>
                <span className="person-chip-meta">
                  {formatNumber(person.reviewsCount ?? 0)} مراجعة
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <section className="home-cta">
        <div className="home-cta-icon" aria-hidden="true">
          <Store size={26} />
        </div>
        <div>
          <h2>عندك متجر أو مكان؟</h2>
          <p>أضفه مجانًا في مزاج، وشارك صفحته مع زبائنك.</p>
        </div>
        <Link to="/add" className="home-cta-link" aria-label="أضف نشاطك">
          <ArrowLeft size={20} />
        </Link>
      </section>

      <footer className="home-footer">
        <span>مزاج</span>
        <span className="dot" aria-hidden="true">·</span>
        <span>دليل اجتماعي للأعمال والخدمات</span>
      </footer>
    </div>
  );
}
