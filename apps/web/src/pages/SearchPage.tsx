import { ChevronLeft, Search, Store, Users } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { BusinessCard } from '../components/BusinessCard';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { SearchInput } from '../components/SearchInput';
import { SkeletonList } from '../components/SkeletonList';
import { formatNumber, fullName } from '../lib/format';
import { useDebouncedValue, useSearch } from '../lib/queries';

const suggestions = ['مقاهي', 'مطاعم', 'إلكترونيات', 'أزياء', 'صحة', 'صيانة', 'حلويات'];

export function SearchPage() {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 320);
  const { data, isLoading, isFetching, isError, error } = useSearch(debouncedQuery);
  const hasQuery = debouncedQuery.trim().length >= 2;
  const hasResults = Boolean(data && (data.businesses.length > 0 || data.people.length > 0));

  return (
    <div className="page search-page">
      <PageHeader title="البحث" backTo="/" />
      <SearchInput
        value={query}
        onChange={setQuery}
        placeholder="ابحث عن متجر، مكان، خدمة، أو شخص..."
        autoFocus
      />

      {!hasQuery ? (
        <div className="search-suggestions">
          <div className="search-suggestion-block">
            <h2>جرّب البحث عن</h2>
            <div className="suggestion-chips">
              {suggestions.map((item) => (
                <button key={item} type="button" className="chip" onClick={() => setQuery(item)}>
                  {item}
                </button>
              ))}
            </div>
          </div>
          <div className="search-quick-links">
            <Link to="/stores" className="search-quick-card">
              <Store size={22} />
              <span>
                <strong>تصفّح المتاجر</strong>
                <small>محلات وشركات</small>
              </span>
              <ChevronLeft size={18} />
            </Link>
            <Link to="/people" className="search-quick-card">
              <Users size={22} />
              <span>
                <strong>تصفّح الأشخاص</strong>
                <small>مجتمع مزاج</small>
              </span>
              <ChevronLeft size={18} />
            </Link>
          </div>
        </div>
      ) : isError ? (
        <div className="inline-error">
          <p>{error instanceof Error ? error.message : 'تعذّر البحث.'}</p>
        </div>
      ) : isLoading ? (
        <SkeletonList count={4} />
      ) : hasResults ? (
        <div className="search-results">
          {isFetching && <div className="loading-inline">تحديث النتائج...</div>}

          {data && data.businesses.length > 0 && (
            <section className="home-section">
              <div className="section-header">
                <div>
                  <h2>الأنشطة</h2>
                  <p>{formatNumber(data.businesses.length)} نتيجة</p>
                </div>
              </div>
              <div className="business-list">
                {data.businesses.map((business) => (
                  <BusinessCard key={business.id} business={business} />
                ))}
              </div>
            </section>
          )}

          {data && data.people.length > 0 && (
            <section className="home-section">
              <div className="section-header">
                <div>
                  <h2>الأشخاص</h2>
                  <p>{formatNumber(data.people.length)} نتيجة</p>
                </div>
              </div>
              <div className="people-list">
                {data.people.map((person) => (
                  <Link key={person.id} to={`/people/${person.id}`} className="person-card">
                    <Avatar name={fullName(person)} photoUrl={person.photoUrl} size={48} />
                    <div className="person-card-body">
                      <div className="person-card-name">{fullName(person)}</div>
                      <div className="person-card-meta">
                        {person.username ? `@${person.username}` : 'عضو مزاج'}
                      </div>
                    </div>
                    <ChevronLeft size={18} className="card-chevron" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <EmptyState
          icon={Search}
          title="لا توجد نتائج"
          text={`لم نجد شيئًا يطابق «${debouncedQuery}». جرّب كلمة أخرى أو تصفّح الأقسام.`}
        />
      )}
    </div>
  );
}
