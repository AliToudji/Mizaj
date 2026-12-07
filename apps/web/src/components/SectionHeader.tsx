import { ChevronLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  to?: string;
  linkLabel?: string;
}

export function SectionHeader({ title, subtitle, to, linkLabel = 'الكل' }: SectionHeaderProps) {
  return (
    <div className="section-header">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {to && (
        <Link to={to} className="section-link">
          {linkLabel}
          <ChevronLeft size={16} />
        </Link>
      )}
    </div>
  );
}
