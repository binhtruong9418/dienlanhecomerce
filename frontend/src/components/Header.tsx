import { Menu, Phone, X } from 'lucide-react';
import { useState } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { useSettings } from '../hooks/useSettings';
import { getSafeImageUrl, optimizeImageUrl } from '../utils/imageUtils';
import { toTelHref } from '../utils/analytics';
import { HeaderSearchBox } from './header-search-box';

export function Header() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { companyInfo } = useSettings();
  const location = useLocation();
  const isHomePage = location.pathname === '/';

  const closeMenu = () => setMobileMenuOpen(false);

  const isModifiedClick = (e: React.MouseEvent) =>
    e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;

  const handleHomeClick = (e: React.MouseEvent) => {
    if (isModifiedClick(e)) return;
    closeMenu();
    window.scrollTo(0, 0);
  };

  const handleQuoteClick = (e: React.MouseEvent) => {
    if (isModifiedClick(e)) return;
    closeMenu();
    if (isHomePage) {
      e.preventDefault();
      // Scroll to #quote with exact offset for sticky header
      const el = document.getElementById('quote');
      const header = document.querySelector('header');
      if (el) {
        const top = el.getBoundingClientRect().top + window.scrollY - (header?.offsetHeight ?? 80);
        window.scrollTo({ top, behavior: 'smooth' });
      }
    }
  };

  return (
    <header className="bg-white shadow-sm sticky top-0 z-50">
      <div className="container mx-auto px-4 py-4">
        <div className="flex items-center justify-between gap-4">

          {/* Logo */}
          <Link to="/" onClick={handleHomeClick} className="flex items-center gap-2">
            <div className="bg-white shadow-sm text-white p-2 rounded-lg">
              <img
                src={getSafeImageUrl(optimizeImageUrl(companyInfo?.logoUrl, 96), 'https://res.cloudinary.com/dhiczfj7e/image/upload/v1774328232/LOGO-QHN_h3xglw.png')}
                alt={companyInfo?.companyName || 'Logo'}
                className="w-6 h-6 object-contain"
              />
            </div>
            <div>
              <div className="font-bold text-xl text-primary-700">{companyInfo?.companyName || 'PK Quạt hơi nước'}</div>
              {companyInfo?.headerTagline && (
                <div className="text-xs text-secondary-500 hidden sm:block truncate max-w-[200px]">{companyInfo.headerTagline}</div>
              )}
            </div>
          </Link>

          {/* Desktop nav */}
          <nav className="hidden lg:flex gap-8 items-center">
            <Link to="/products" onClick={closeMenu} className="text-secondary-700 hover:text-primary-600 font-medium transition-colors">
              Sản phẩm
            </Link>
            <Link to="/quote" onClick={handleQuoteClick} className="text-secondary-700 hover:text-primary-600 font-medium transition-colors">
              Yêu cầu báo giá
            </Link>
            <HeaderSearchBox className="w-64 xl:w-80" inputClassName="w-full" />
          </nav>

          {/* Hotline */}
          <a href={toTelHref(companyInfo?.phone)} className="hidden md:flex items-center gap-3 bg-primary-600 text-white px-6 py-3 rounded-lg hover:bg-primary-700 transition-colors">
            <Phone className="w-5 h-5" />
            <div>
              <div className="text-xs opacity-90">Hotline tư vấn</div>
              <div className="font-bold text-lg">{companyInfo?.phone || '1900 xxxx'}</div>
            </div>
          </a>

          {/* Mobile toggle */}
          <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="lg:hidden p-2 hover:bg-secondary-100 rounded-lg transition-colors">
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-secondary-200 bg-white shadow-lg pb-4">
          <nav className="container mx-auto px-4 py-4 flex flex-col gap-4">
            <Link to="/products" onClick={closeMenu} className="text-secondary-700 hover:text-primary-600 font-medium transition-colors py-2">
              Sản phẩm
            </Link>
            <Link to="/quote" onClick={handleQuoteClick} className="text-secondary-700 hover:text-primary-600 font-medium transition-colors py-2">
              Yêu cầu báo giá
            </Link>
            <a href={toTelHref(companyInfo?.phone)} onClick={closeMenu} className="flex items-center gap-3 bg-primary-600 text-white px-4 py-3 rounded-lg mt-2">
              <Phone className="w-5 h-5" />
              <div>
                <div className="text-xs opacity-90">Hotline</div>
                <div className="font-bold">{companyInfo?.phone || '1900 xxxx'}</div>
              </div>
            </a>
            <HeaderSearchBox className="mt-2" inputClassName="w-full py-3" onSelect={() => setMobileMenuOpen(false)} />
          </nav>
        </div>
      )}
    </header>
  );
}