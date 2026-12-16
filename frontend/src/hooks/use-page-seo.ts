import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useSettings } from './useSettings';

interface PageSeoOptions {
  title?: string;
  description?: string;
  noindex?: boolean;
  canonicalPath?: string;
  enabled?: boolean;
}

const DESCRIPTION_MAX_LENGTH = 160;

export const parsePageParam = (value: string | null): number => {
  const page = Math.floor(Number(value));
  return Number.isFinite(page) && page > 1 ? page : 1;
};

export const toMetaDescription = (html?: string): string => {
  if (!html) return '';
  const body = new DOMParser().parseFromString(html, 'text/html').body;
  body.querySelectorAll('script, style, noscript, template').forEach((node) => node.remove());
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const parts: string[] = [];
  while (walker.nextNode()) parts.push(walker.currentNode.textContent || '');
  const collapsed = parts.join(' ').replace(/\s+/g, ' ').trim();
  if (collapsed.length <= DESCRIPTION_MAX_LENGTH) return collapsed;
  return `${collapsed.slice(0, DESCRIPTION_MAX_LENGTH - 1).trimEnd()}…`;
};

const upsertHeadElement = (selector: string, create: () => HTMLElement): HTMLElement => {
  const existing = document.head.querySelector<HTMLElement>(selector);
  if (existing) return existing;
  const element = create();
  document.head.appendChild(element);
  return element;
};

const setMetaName = (name: string, content: string) => {
  const meta = upsertHeadElement(`meta[name="${name}"]`, () => {
    const element = document.createElement('meta');
    element.setAttribute('name', name);
    return element;
  });
  meta.setAttribute('content', content);
};

const setCanonical = (href: string | null) => {
  if (!href) {
    document.head.querySelector('link[rel="canonical"]')?.remove();
    return;
  }
  const link = upsertHeadElement('link[rel="canonical"]', () => {
    const element = document.createElement('link');
    element.setAttribute('rel', 'canonical');
    return element;
  });
  link.setAttribute('href', href);
};

const normalizePath = (pathname: string): string => (pathname.length > 1 ? pathname.replace(/\/+$/, '') || '/' : pathname);

const removeStaleStructuredData = (pathname: string) => {
  const path = normalizePath(pathname);
  document.head
    .querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"][data-path]')
    .forEach((script) => {
      if (script.dataset.path !== path) script.remove();
    });
};

const buildCanonicalUrl = (pathname: string, search: string): string => {
  const origin = `${window.location.protocol}//${window.location.host.replace(/^www\./, '')}`;
  const path = normalizePath(pathname);
  const page = parsePageParam(new URLSearchParams(search).get('page'));
  return `${origin}${path}${page > 1 && path.startsWith('/products') ? `?page=${page}` : ''}`;
};

export const usePageSeo = ({
  title,
  description,
  noindex = false,
  canonicalPath,
  enabled = true,
}: PageSeoOptions = {}) => {
  const { companyInfo } = useSettings();
  const { pathname, search } = useLocation();

  useEffect(() => {
    removeStaleStructuredData(pathname);
  }, [pathname]);

  useEffect(() => {
    if (!enabled) return;

    const siteName = companyInfo?.companyName || '';
    const pageTitle = title
      ? [title, siteName].filter(Boolean).join(' | ')
      : companyInfo?.siteTitle || [siteName, companyInfo?.bannerText].filter(Boolean).join(' | ');
    if (pageTitle) document.title = pageTitle;

    const pageDescription = toMetaDescription(description || companyInfo?.siteDescription || companyInfo?.bannerSubtext || siteName);
    if (pageDescription) setMetaName('description', pageDescription);

    setMetaName('robots', noindex ? 'noindex, follow' : 'index, follow');
    setCanonical(noindex ? null : buildCanonicalUrl(canonicalPath || pathname, search));
  }, [enabled, title, description, noindex, canonicalPath, pathname, search, companyInfo]);
};
