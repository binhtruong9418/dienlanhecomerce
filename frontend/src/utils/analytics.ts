type EventParams = Record<string, string | number | undefined>;

declare global {
  interface Window {
    gtag?: (command: 'event', name: string, params?: EventParams) => void;
  }
}

export const toTelHref = (phone?: string) => {
  const digits = phone?.replace(/[^\d+]/g, '');
  return digits ? `tel:${digits}` : undefined;
};

export const trackEvent = (name: string, params?: EventParams) => {
  if (window.location.pathname.startsWith('/admin')) return;
  window.gtag?.('event', name, params);
};

const ZALO_HOST = /(^|\.)zalo\.me$/i;

const contactEventName = (link: HTMLAnchorElement) => {
  if (link.protocol === 'tel:') return 'click_call';
  if (ZALO_HOST.test(link.hostname)) return 'click_zalo';
  return undefined;
};

const linkLocation = (link: HTMLAnchorElement) => {
  if (link.closest('header')) return 'header';
  if (link.closest('footer')) return 'footer';
  return 'content';
};

export const initContactTracking = () => {
  document.addEventListener(
    'click',
    (event) => {
      const target = event.target;
      const link = target instanceof Element ? target.closest('a[href]') : null;
      if (!(link instanceof HTMLAnchorElement)) return;
      const name = contactEventName(link);
      if (name) trackEvent(name, { link_location: linkLocation(link) });
    },
    { capture: true },
  );
};
