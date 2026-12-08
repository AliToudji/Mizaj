import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';

export function NotFoundPage() {
  return (
    <div className="page not-found-page">
      <EmptyState
        icon={Compass}
        title="الصفحة غير موجودة"
        text="يبدو أنك وصلت إلى رابط غير صحيح أو صفحة تم نقلها."
        action={
          <Link to="/" className="btn btn-primary">
            العودة إلى الرئيسية
          </Link>
        }
      />
    </div>
  );
}
