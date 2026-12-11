import { RefreshCw, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ActivityCard } from '../components/ActivityCard';
import { AuthGate } from '../components/AuthGate';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { SkeletonList } from '../components/SkeletonList';
import { useAuth } from '../context/AuthContext';
import { useFollowingFeed } from '../lib/queries';
import type { Activity } from '../types';

export function FollowingPage() {
  const { status } = useAuth();
  const [page, setPage] = useState(1);
  const [activities, setActivities] = useState<Activity[]>([]);
  const { data, isLoading, isFetching, isError, error, refetch } = useFollowingFeed(
    page,
    status === 'authenticated',
  );

  useEffect(() => {
    if (!data) return;
    setActivities((current) => {
      const incoming = data.items;
      if (page === 1) return incoming;
      const seen = new Set(current.map((activity) => activity.id));
      return [...current, ...incoming.filter((activity) => !seen.has(activity.id))];
    });
  }, [data, page]);

  if (status !== 'authenticated') {
    return (
      <div className="page feed-page">
        <PageHeader title="من متابعتك" backTo="/" />
        <AuthGate />
      </div>
    );
  }

  const hasMore = Boolean(data && activities.length < data.total);

  return (
    <div className="page feed-page">
      <PageHeader
        title="من متابعتك"
        subtitle="أماكن تفاعل معها الأشخاص الذين تتابعهم"
        backTo="/"
      />

      {isLoading ? (
        <SkeletonList count={5} />
      ) : isError ? (
        <div className="inline-error">
          <p>{error instanceof Error ? error.message : 'تعذّر تحميل موجز المتابعة.'}</p>
          <button type="button" className="btn btn-ghost" onClick={() => void refetch()}>
            <RefreshCw size={16} />
            إعادة المحاولة
          </button>
        </div>
      ) : activities.length === 0 ? (
        <EmptyState
          icon={Users}
          title="موجزك فارغ"
          text="تابع أشخاصًا لترى الأماكن التي يقيّمونها ويضيفونها إلى مفضلتهم."
          action={
            <Link to="/people" className="btn btn-primary">
              اكتشف أشخاصًا
            </Link>
          }
        />
      ) : (
        <>
          <div className="activity-list">
            {activities.map((activity) => (
              <ActivityCard key={activity.id} activity={activity} />
            ))}
          </div>
          {hasMore && (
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
      )}
    </div>
  );
}
