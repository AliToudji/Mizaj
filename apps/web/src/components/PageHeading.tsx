import type { LucideIcon } from 'lucide-react';

interface PageHeadingProps {
  title: string;
  subtitle?: string;
  icon: LucideIcon;
  badge?: string;
}

export function PageHeading({ title, subtitle, icon: Icon, badge }: PageHeadingProps) {
  return (
    <div className="page-heading">
      <div className="page-heading-icon" aria-hidden="true">
        <Icon size={24} />
      </div>
      <div className="page-heading-text">
        <div className="page-heading-title-row">
          <h1>{title}</h1>
          {badge && <span className="page-heading-badge">{badge}</span>}
        </div>
        {subtitle && <p>{subtitle}</p>}
      </div>
    </div>
  );
}
