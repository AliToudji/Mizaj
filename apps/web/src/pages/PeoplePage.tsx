import { ChevronLeft, RefreshCw, Users } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { EmptyState } from '../components/EmptyState';
import { FollowButton } from '../components/FollowButton';
import { PageHeading } from '../components/PageHeading';
import { SearchInput } from '../components/SearchInput';
import { SkeletonList } from '../components/SkeletonList';
import { formatDate, formatNumber, fullName, pluralReviews } from '../lib/format';
import { useDebouncedValue, usePeople } from '../lib/queries';

export function PeoplePage() {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const debouncedQuery = useDebouncedValue(query, 320);
  const { data, isLoading, isFetching, isError, error, refetch } = usePeople(
    debouncedQuery,
    page,
  );

  const updateQuery = (value: string) => {
    setQuery(value);
    setPage(1);
  };

  return (
    <div className="page people-page">
      <PageHeading
        title="الأشخاص"
        subtitle="مجتمع مزاج — تعرّف على أصحاب التجارب"
        icon={Users}
        badge={data ? formatNumber(data.total) : undefined}
      />

      <SearchInput
        value={query}
        onChange={updateQuery}
        placeholder="ابحث عن شخص بالاسم أو المعرف..."
      />

      {isError && (
        <div className="inline-error">
          <p>{error instanceof Error ? error.message : 'تعذّر تحميل الأشخاص.'}</p>
          <button type="button" className="btn btn-ghost" onClick={() => void refetch()}>
            <RefreshCw size={16} />
            إعادة المحاولة
          </button>
        </div>
      )}

      {isLoading ? (
        <SkeletonList count={5} />
      ) : data && data.items.length > 0 ? (
        <>
          <div className="result-bar">
            <span>{formatNumber(data.total)} شخص</span>
            {isFetching && <span className="loading-inline">تحديث...</span>}
          </div>
          <div className="people-list">
            {data.items.map((person) => (
              <article key={person.id} className="person-card">
                <Link to={`/people/${person.id}`} className="person-card-main">
                  <Avatar name={fullName(person)} photoUrl={person.photoUrl} size={54} />
                  <div className="person-card-body">
                    <div className="person-card-name">
                      {fullName(person)}
                      {person.isPremium && <span className="premium-dot" aria-label="عضو مميز" />}
                      {person.isFollowing && <span className="following-chip">تتابعه</span>}
                    </div>
                    <div className="person-card-meta">
                      {person.username ? `@${person.username}` : 'عضو مزاج'}
                    </div>
                    <div className="person-card-sub">
                      <span>{pluralReviews(person.reviewsCount ?? 0)}</span>
                      <span className="dot" aria-hidden="true">·</span>
                      <span>{formatNumber(person.followersCount ?? 0)} متابع</span>
                      <span className="dot" aria-hidden="true">·</span>
                      <span>عضو منذ {formatDate(person.createdAt)}</span>
                    </div>
                  </div>
                  <ChevronLeft size={18} className="card-chevron" aria-hidden="true" />
                </Link>
                <FollowButton user={person} />
              </article>
            ))}
          </div>
          {data.items.length < data.total && (
            <button
              type="button"
              className="btn btn-soft load-more"
              onClick={() => setPage((value) => value + 1)}
              disabled={isFetching}
            >
              {isFetching ? 'جارٍ التحميل...' : 'تحميل المزيد'}
            </button>
          )}
        </>
      ) : (
        <EmptyState
          icon={Users}
          title="لا يوجد أشخاص بعد"
          text="كن أول من ينضم لمجتمع مزاج وشارك تجاربك مع الآخرين."
        />
      )}
    </div>
  );
}
