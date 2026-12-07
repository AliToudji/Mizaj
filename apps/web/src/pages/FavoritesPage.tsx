import { Heart, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AuthGate } from '../components/AuthGate';
import { BusinessCard } from '../components/BusinessCard';
import { EmptyState } from '../components/EmptyState';
import { PageHeading } from '../components/PageHeading';
import { SkeletonList } from '../components/SkeletonList';
import { useAuth } from '../context/AuthContext';
import { useFavorites } from '../lib/queries';

export function FavoritesPage() {
  const { status } = useAuth();
  const { data, isLoading } = useFavorites(status === 'authenticated');

  return (
    <div className="page favorites-page">
      <PageHeading
        title="المفضلة"
        subtitle="الأنشطة التي حفظتها للرجوع إليها"
        icon={Heart}
      />

      {status !== 'authenticated' ? (
        <AuthGate
          title="احفظ أنشطتك المفضلة"
          text="افتح مزاج من تلغرام لتتمكن من حفظ المتاجر والأماكن والخدمات التي تحبها والرجوع إليها بسرعة."
        />
      ) : isLoading ? (
        <SkeletonList count={4} />
      ) : data && data.items.length > 0 ? (
        <div className="business-list">
          {data.items.map((business) => (
            <BusinessCard key={business.id} business={business} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Heart}
          title="لا يوجد شيء في المفضلة"
          text="اضغط على القلب في صفحة أي نشاط لحفظه هنا."
          action={
            <Link to="/stores" className="btn btn-primary">
              <Plus size={18} />
              تصفّح الأنشطة
            </Link>
          }
        />
      )}
    </div>
  );
}
