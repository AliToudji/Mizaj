import { Link } from 'react-router-dom';
import mark from '../assets/mazaj-mark.png';

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="brand" aria-label="مزاج — الصفحة الرئيسية">
      <span className="brand-mark" aria-hidden="true">
        <img src={mark} alt="" width={30} height={30} />
      </span>
      {!compact && <span className="brand-text">مزاج</span>}
    </Link>
  );
}
