import { Plus, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BusinessCard } from '../components/BusinessCard';
import { Chips } from '../components/Chips';
import { EmptyState } from '../components/EmptyState';
import { PageHeading } from '../components/PageHeading';
import { SearchInput } from '../components/SearchInput';
import { SkeletonList } from '../components/SkeletonList';
import {
  CITIES,
  KIND_META,
  PLACE_CATEGORIES,
  SORT_OPTIONS,
  STORE_CATEGORIES,
} from '../lib/categories';
import { formatNumber } from '../lib/format';
import { useBusinesses, useDebouncedValue } from '../lib/queries';
import type { BusinessKind, BusinessSort } from '../types';

interface BusinessListPageProps {
  kind: BusinessKind;
  title: string;
  subtitle: string;
}

export function BusinessListPage({ kind, title, subtitle }: BusinessListPageProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [city, setCity] = useState('all');
  const [sort, setSort] = useState<BusinessSort>('newest');
  const [page, setPage] = useState(1);
  const debouncedQuery = useDebouncedValue(query, 320);
  const Icon = KIND_META[kind].icon;
  const categories = kind === 'store' ? STORE_CATEGORIES : PLACE_CATEGORIES;

  const { data, isLoading, isFetching, isError, error, refetch } = useBusinesses({
    kind,
    q: debouncedQuery,
    category: category === 'all' ? '' : category,
    city: city === 'all' ? '' : city,
    sort,
    page,
    limit: 20,
  });

  const updateQuery = (value: string) => {
    setQuery(value);
    setPage(1);
  };

  const updateCategory = (value: string) => {
    setCategory(value);
    setPage(1);
  };

  const updateCity = (value: string) => {
    setCity(value);
    setPage(1);
  };

  const updateSort = (value: BusinessSort) => {
    setSort(value);
    setPage(1);
  };

  return (
    <div className="page list-page">
      <PageHeading
        title={title}
        subtitle={subtitle}
        icon={Icon}
        badge={data ? formatNumber(data.total) : undefined}
      />

      <SearchInput
        value={query}
        onChange={updateQuery}
        placeholder={kind === 'store' ? 'ابحث عن متجر أو منتج...' : 'ابحث عن مكان أو وجهة...'}
      />

      <Chips
        options={[
          { value: 'all', label: 'الكل' },
          ...categories.map((item) => ({ value: item, label: item })),
        ]}
        value={category}
        onChange={updateCategory}
        label="تصفية حسب التصنيف"
      />

      <div className="filter-row">
        <label className="select-field">
          <span>المدينة</span>
          <select value={city} onChange={(event) => updateCity(event.target.value)}>
            <option value="all">كل المدن</option>
            {CITIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <label className="select-field">
          <span>الترتيب</span>
          <select
            value={sort}
            onChange={(event) => updateSort(event.target.value as BusinessSort)}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {isError && (
        <div className="inline-error">
          <p>{error instanceof Error ? error.message : 'تعذّر تحميل النتائج.'}</p>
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
            <span>{formatNumber(data.total)} نتيجة</span>
            {isFetching && <span className="loading-inline">تحديث...</span>}
          </div>
          <div className="business-list">
            {data.items.map((business) => (
              <BusinessCard key={business.id} business={business} />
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
          icon={Icon}
          title={kind === 'store' ? 'لا توجد متاجر بعد' : 'لا توجد أماكن بعد'}
          text="جرّب تغيير البحث أو التصفية، أو أضف نشاطك ليكون أول من يظهر."
          action={
            <Link to="/add" className="btn btn-primary">
              <Plus size={18} />
              أضف نشاطك
            </Link>
          }
        />
      )}
    </div>
  );
}
