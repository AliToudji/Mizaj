import { Home, MapPin, Plus, Store, Users } from 'lucide-react';
import { NavLink } from 'react-router-dom';

const items = [
  { to: '/places', label: 'الأماكن', icon: MapPin },
  { to: '/stores', label: 'المتاجر', icon: Store },
  { to: '/', label: 'الرئيسية', icon: Home, end: true, home: true },
  { to: '/people', label: 'الأشخاص', icon: Users },
  { to: '/add', label: 'إضافة', icon: Plus, add: true },
];

export function BottomNav() {
  return (
    <nav className="bottom-nav" aria-label="التنقل الرئيسي">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              [
                'nav-item',
                isActive ? 'is-active' : '',
                item.home ? 'nav-home' : '',
                item.add ? 'nav-add' : '',
              ]
                .filter(Boolean)
                .join(' ')
            }
            aria-label={item.label}
            title={item.label}
          >
            <span className="nav-icon">
              <Icon size={item.home ? 25 : 23} strokeWidth={item.home ? 2.3 : 2} />
            </span>
            <span className="sr-only">{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
