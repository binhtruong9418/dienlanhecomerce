import { Outlet, useLocation } from 'react-router-dom';
import { useEffect } from 'react';

// Scrolls to top on every route change
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}
import { Header } from '../components/Header';
import { Footer } from '../components/Footer';
import { useSettings } from '../hooks/useSettings';

export const MainLayout = () => {
  const { companyInfo } = useSettings();

  useEffect(() => {
    if (companyInfo?.faviconUrl) {
      let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = companyInfo.faviconUrl;
    }
  }, [companyInfo]);

  return (
    <>
      <ScrollToTop />
      <Header />
      <Outlet />
      <Footer />
    </>
  );
};
