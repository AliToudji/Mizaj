import { Link } from 'react-router-dom';

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="brand" aria-label="مزاج — الصفحة الرئيسية">
      <span className="brand-mark" aria-hidden="true">
        م
      </span>
      {!compact && <span className="brand-text">مزاج</span>}
    </Link>
  );
}
