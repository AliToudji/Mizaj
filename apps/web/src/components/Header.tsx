import { Menu, Search } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Logo } from './Logo';

interface HeaderProps {
  onMenu: () => void;
}

export function Header({ onMenu }: HeaderProps) {
  const navigate = useNavigate();

  return (
    <header className="app-header">
      <div className="header-start">
        <button type="button" className="icon-button header-menu" onClick={onMenu} aria-label="فتح القائمة">
          <Menu size={24} />
        </button>
        <Logo />
      </div>
      <button
        type="button"
        className="icon-button header-search"
        onClick={() => navigate('/search')}
        aria-label="البحث في مزاج"
      >
        <Search size={23} />
      </button>
    </header>
  );
}
