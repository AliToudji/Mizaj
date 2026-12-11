import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Heart,
  Home,
  Info,
  LogOut,
  Map,
  MapPin,
  PlusCircle,
  Send,
  Store,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import mark from '../assets/mazaj-mark.png';
import { useAuth } from '../context/AuthContext';
import { fullName, formatDate } from '../lib/format';
import { openTelegramLink } from '../lib/telegram';
import { Avatar } from './Avatar';

interface DrawerProps {
  open: boolean;
  onClose: () => void;
}

const navItems = [
  { to: '/', label: 'الرئيسية', icon: Home, end: true },
  { to: '/stores', label: 'المتاجر', icon: Store },
  { to: '/places', label: 'الأماكن', icon: MapPin },
  { to: '/map', label: 'الخريطة', icon: Map },
  { to: '/people', label: 'الأشخاص', icon: Users },
  { to: '/favorites', label: 'المفضلة', icon: Heart },
  { to: '/add', label: 'أضف نشاطك', icon: PlusCircle },
  { to: '/profile', label: 'حسابي', icon: UserRound },
  { to: '/about', label: 'حول مزاج', icon: Info },
];

export function Drawer({ open, onClose }: DrawerProps) {
  const { user, status, logout } = useAuth();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => closeRef.current?.focus(), 120);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="drawer-layer" role="presentation">
      <button type="button" className="drawer-overlay" onClick={onClose} aria-label="إغلاق القائمة" />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="قائمة مزاج">
        <div className="drawer-head">
          <button
            ref={closeRef}
            type="button"
            className="icon-button drawer-close"
            onClick={onClose}
            aria-label="إغلاق القائمة"
          >
            <X size={22} />
          </button>
          <div className="drawer-brand">
            <span className="brand-mark" aria-hidden="true">
              <img src={mark} alt="" width={30} height={30} />
            </span>
            <div>
              <div className="drawer-brand-title">مزاج</div>
              <div className="drawer-brand-subtitle">دليل الأعمال والخدمات</div>
            </div>
          </div>
        </div>

        <div className="drawer-profile">
          {user ? (
            <>
              <Avatar name={fullName(user)} photoUrl={user.photoUrl} size={62} />
              <div className="drawer-profile-info">
                <div className="drawer-profile-name">{fullName(user)}</div>
                <div className="drawer-profile-meta">
                  {user.username ? `@${user.username}` : 'عضو مزاج'}
                </div>
                <div className="drawer-profile-since">معنا منذ {formatDate(user.createdAt)}</div>
              </div>
            </>
          ) : (
            <>
              <div className="drawer-guest-avatar" aria-hidden="true">
                <UserRound size={30} />
              </div>
              <div className="drawer-profile-info">
                <div className="drawer-profile-name">زائر مزاج</div>
                <div className="drawer-profile-meta">
                  {status === 'guest'
                    ? 'افتح التطبيق من تلغرام لتسجيل حسابك'
                    : 'جارٍ تجهيز حسابك...'}
                </div>
              </div>
            </>
          )}
        </div>

        <nav className="drawer-nav" aria-label="روابط القائمة">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `drawer-link ${isActive ? 'is-active' : ''}`}
                onClick={onClose}
              >
                <span className="drawer-link-icon">
                  <Icon size={20} />
                </span>
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="drawer-footer">
          {user ? (
            <button type="button" className="drawer-footer-button" onClick={logout}>
              <LogOut size={18} />
              تسجيل الخروج
            </button>
          ) : (
            <button
              type="button"
              className="drawer-footer-button"
              onClick={() => openTelegramLink('https://t.me/Mizaj_review_bot')}
            >
              <Send size={18} />
              افتح مزاج في تلغرام
            </button>
          )}
          <div className="drawer-version">مزاج · الإصدار 0.1.0</div>
        </div>
      </aside>
    </div>,
    document.body,
  );
}
