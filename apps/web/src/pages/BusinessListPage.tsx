import { Plus, RefreshCw, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BusinessCard } from '../components/BusinessCard';
import { Chips } from '../components/Chips';
import { EmptyState } from '../components/EmptyState';
import { PageHeading } from '../components/PageHeading';
import { SearchInput } from '../components/SearchInput';
import { SkeletonList } from '../components/SkeletonList';
import { CITIES, KIND_META, SORT_OPTIONS, categoriesForKind } from '../lib/categories';
import { formatNumber } from '../lib/format';
import { useBusinesses, useDebouncedValue, useMeta } from '../lib/queries';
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
  const { data: meta } = useMeta();

  const { categoryOptions, cityOptions, kindTotal } = useMemo(() => {
    const categories: Array<{ value: string; label: string; count?: number }> = meta
      ? (meta.kindCategories ?? [])
          .filter((item) => item.kind === kind)
          .map((item) => ({ value: item.category, label: item.category, count: item.count }))
      : categoriesForKind(kind).map((item) => ({ value: item, label: item }));

    const cities: Array<{ value: string; label: string; count?: number }> = meta
      ? (meta.kindCities ?? [])
          .filter((item) => item.kind === kind)
          .map((item) => ({ value: item.city, label: item.city, count: item.count }))
      : CITIES.map((item) => ({ value: item, label: item }));

    return {
      categoryOptions: categories,
      cityOptions: cities,
      kindTotal: meta?.kindStats?.find((item) => item.kind === kind)?.count,
    };
  }, [meta, kind]);

  useEffect(() => {
    if (category !== 'all' && !categoryOptions.some((item) => item.value === category)) {
      setCategory('all');
      setPage(1);
    }
  }, [category, categoryOptions]);

  useEffect(() => {
    if (city !== 'all' && !cityOptions.some((item) => item.value === city)) {
      setCity('all');
      setPage(1);
    }
  }, [city, cityOptions]);

  const { data, isLoading, isFetching, isError, error, refetch } = useBusinesses({
    kind,
    q: debouncedQuery,
    category: category === 'all' ? '' : category,
    city: city === 'all' ? '' : city,
    sort,
    page,
    limit: 20,
  });

  const filtersActive = category !== 'all' || city !== 'all' || debouncedQuery.trim() !== '';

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

  const resetFilters = () => {
    setQuery('');
    setCategory('all');
    setCity('all');
    setPage(1);
  };

  return (
    <div className="page list-page">
      <PageHeading
        title={title}
        subtitle={subtitle}
        icon={Icon}
        badge={data ? formatNumber(data.total) : kindTotal ? formatNumber(kindTotal) : undefined}
      />

      <SearchInput
        value={query}
        onChange={updateQuery}
        placeholder={kind === 'store' ? 'ابحث عن متجر أو منتج...' : 'ابحث عن مكان أو وجهة...'}
      />

      <Chips
        options={[
          { value: 'all', label: 'الكل', count: kindTotal },
          ...categoryOptions,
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
            {cityOptions.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
                {typeof item.count === 'number' ? ` (${formatNumber(item.count)})` : ''}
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

      {filtersActive && (
        <div className="active-filters">
          <span>
            <SlidersHorizontal size={14} />
            {category !== 'all' && <b>{category}</b>}
            {category !== 'all' && city !== 'all' && <span className="dot" aria-hidden="true">·</span>}
            {city !== 'all' && <b>{city}</b>}
            {debouncedQuery.trim() && (
              <>
                {(category !== 'all' || city !== 'all') && (
                  <span className="dot" aria-hidden="true">·</span>
                )}
                <b>«{debouncedQuery.trim()}»</b>
              </>
            )}
          </span>
          <button type="button" className="clear-filters" onClick={resetFilters}>
            <X size={14} />
            مسح الفلاتر
          </button>
        </div>
      )}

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
      ) : filtersActive ? (
        <EmptyState
          icon={SlidersHorizontal}
          title="لا توجد نتائج بهذه الفلاتر"
          text="جرّب مدينة أو تصنيفًا آخر، أو امسح الفلاتر لعرض كل الأماكن."
          action={
            <button type="button" className="btn btn-primary" onClick={resetFilters}>
              <X size={17} />
              مسح الفلاتر
            </button>
          }
        />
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
