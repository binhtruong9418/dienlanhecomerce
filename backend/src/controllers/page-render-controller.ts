import { Request, Response } from 'express';
import Product from '../models/Product';
import Category from '../models/Category';
import CompanyInfo from '../models/CompanyInfo';
import { getSiteOrigin, toFaviconUrl } from './seo-controller';

const TEMPLATE_TIMEOUT_MS = 2000;
const RENDER_TIMEOUT_MS = 3000;
const CACHE_TTL_MS = 60 * 1000;
const SEARCH_KEYWORD_MAX_LENGTH = 100;
const GA4_PATTERN = /^G-[A-Z0-9]+$/;
const DESCRIPTION_MAX_LENGTH = 160;
const NOT_FOUND_PRODUCT_TITLE = 'Không tìm thấy sản phẩm';
const ALL_PRODUCTS_TITLE = 'Tất cả sản phẩm';

interface SiteInfo {
  companyName: string;
  siteTitle: string;
  siteDescription: string;
  bannerText: string;
  bannerSubtext: string;
  logoUrl: string;
  faviconUrl: string;
  bannerImageUrl: string;
  phone: string;
  email: string;
  address: string;
  facebookLink: string;
  zaloLink: string;
  policyContent: string;
}

interface PageHead {
  status: number;
  title?: string;
  description?: string;
  noindex?: boolean;
  canonicalPath?: string;
  image?: string;
  ogType?: 'website' | 'product';
  jsonLd?: Record<string, unknown>[];
  redirectPath?: string;
}

interface RenderContext {
  origin: string;
  path: string;
  page: number;
  searchKeyword: string;
  site: SiteInfo;
}

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const serializeJsonLd = (data: Record<string, unknown>): string =>
  JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

const HTML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

const decodeEntities = (value: string): string =>
  value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === '#') {
      const code = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    return HTML_ENTITIES[entity.toLowerCase()] ?? match;
  });

const toMetaDescription = (html?: string): string => {
  if (!html) return '';
  const text = decodeEntities(
    html
      .replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= DESCRIPTION_MAX_LENGTH) return text;
  return `${text.slice(0, DESCRIPTION_MAX_LENGTH - 1).trimEnd()}…`;
};

const parsePage = (value: unknown): number => {
  const page = Math.floor(Number(value));
  return Number.isFinite(page) && page > 1 ? page : 1;
};

const toAbsoluteUrl = (origin: string, url?: string): string | undefined => {
  if (!url) return undefined;
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith('/')) return `${origin}${url}`;
  return undefined;
};

const decodeSegment = (segment: string): string | null => {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
};

const breadcrumbJsonLd = (origin: string, items: Array<{ name: string; path: string }>) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map((item, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name: item.name,
    item: `${origin}${item.path}`,
  })),
});

const loadSiteInfo = async (): Promise<SiteInfo> => {
  const info = await CompanyInfo.findOne().lean();
  return {
    companyName: info?.companyName || '',
    siteTitle: info?.siteTitle || '',
    siteDescription: info?.siteDescription || '',
    bannerText: info?.bannerText || '',
    bannerSubtext: info?.bannerSubtext || '',
    logoUrl: info?.logoUrl || '',
    faviconUrl: info?.faviconUrl || '',
    bannerImageUrl: info?.bannerImageUrl || '',
    phone: info?.phone || '',
    email: info?.email || '',
    address: info?.address || '',
    facebookLink: info?.facebookLink || '',
    zaloLink: info?.zaloLink || '',
    policyContent: info?.policyContent || '',
  };
};

const loadTemplate = async (): Promise<string> => {
  const baseUrl = (process.env.FRONTEND_INTERNAL_URL || 'http://frontend').replace(/\/+$/, '');
  const response = await fetch(`${baseUrl}/index.html`, { signal: AbortSignal.timeout(TEMPLATE_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Template request failed with ${response.status}`);
  return response.text();
};

const cached = <T>(load: () => Promise<T>) => {
  let value: T | undefined;
  let expiresAt = 0;
  return async (): Promise<T> => {
    if (value !== undefined && Date.now() < expiresAt) return value;
    value = await load();
    expiresAt = Date.now() + CACHE_TTL_MS;
    return value;
  };
};

const getTemplate = cached(loadTemplate);
const getSiteInfo = cached(loadSiteInfo);

const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T> => {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Render timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
};

const homeHead = ({ origin, site }: RenderContext): PageHead => {
  if (!site.companyName) return { status: 200, canonicalPath: '/' };

  const sameAs = [site.facebookLink, site.zaloLink].filter((link) => /^https?:\/\//i.test(link));
  const organization: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: site.companyName,
    url: `${origin}/`,
  };
  const logo = toAbsoluteUrl(origin, site.logoUrl);
  if (logo) organization.logo = logo;
  if (site.phone) organization.telephone = site.phone;
  if (site.email) organization.email = site.email;
  if (site.address) organization.address = { '@type': 'PostalAddress', streetAddress: site.address, addressCountry: 'VN' };
  if (sameAs.length > 0) organization.sameAs = sameAs;

  return {
    status: 200,
    canonicalPath: '/',
    jsonLd: [
      organization,
      { '@context': 'https://schema.org', '@type': 'WebSite', name: site.companyName, url: `${origin}/`, inLanguage: 'vi' },
    ],
  };
};

const productListHead = async (context: RenderContext, categorySlug?: string): Promise<PageHead> => {
  const { origin, page, searchKeyword } = context;
  const category = categorySlug
    ? await Category.findOne({ $or: [{ slug: categorySlug }, { oldSlugs: categorySlug }], status: 'active' }).lean()
    : null;

  if (categorySlug && !category) {
    return { status: 404, title: ALL_PRODUCTS_TITLE, noindex: true };
  }
  if (category && category.slug !== categorySlug) {
    return { status: 301, redirectPath: `/products/${encodeURIComponent(category.slug)}` };
  }

  const listTitle = category?.name || ALL_PRODUCTS_TITLE;
  const listPath = category ? `/products/${encodeURIComponent(category.slug)}` : '/products';
  const crumbs = [
    { name: 'Trang chủ', path: '/' },
    { name: 'Sản phẩm', path: '/products' },
    ...(category ? [{ name: category.name, path: listPath }] : []),
  ];

  return {
    status: 200,
    title: searchKeyword ? `Tìm kiếm "${searchKeyword}"` : page > 1 ? `${listTitle} - Trang ${page}` : listTitle,
    description: category?.description || `Danh sách ${listTitle.toLowerCase()} chính hãng, giá tốt, tư vấn và báo giá nhanh.`,
    noindex: !!searchKeyword,
    canonicalPath: listPath,
    image: category?.image,
    jsonLd: [breadcrumbJsonLd(origin, crumbs)],
  };
};

const productHead = async ({ origin }: RenderContext, slug: string): Promise<PageHead> => {
  const product = await Product.findOne({ $or: [{ slug }, { oldSlugs: slug }], status: 'active' })
    .populate<{ category: { name: string; slug: string; status: string } | null }>('category', 'name slug status')
    .lean();

  if (!product) return { status: 404, title: NOT_FOUND_PRODUCT_TITLE, noindex: true };
  if (product.slug !== slug) return { status: 301, redirectPath: `/product/${encodeURIComponent(product.slug)}` };

  const productPath = `/product/${encodeURIComponent(product.slug)}`;
  const description = toMetaDescription(product.description) || product.name;
  const images = (product.images || [])
    .map((image) => toAbsoluteUrl(origin, image))
    .filter((image): image is string => !!image);
  const visibility = product.fieldVisibility || {};

  const productJsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description,
    url: `${origin}${productPath}`,
  };
  if (images.length > 0) productJsonLd.image = images;
  if (product.productModel && visibility.model !== false) productJsonLd.sku = product.productModel;
  if (product.brand && visibility.brand !== false) productJsonLd.brand = { '@type': 'Brand', name: product.brand };
  if (product.price > 0) {
    productJsonLd.offers = {
      '@type': 'Offer',
      url: `${origin}${productPath}`,
      priceCurrency: 'VND',
      price: product.price,
      availability: product.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
    };
  }

  const category = product.category && product.category.status === 'active' ? product.category : null;
  const crumbs = [
    { name: 'Trang chủ', path: '/' },
    { name: 'Sản phẩm', path: '/products' },
    ...(category ? [{ name: category.name, path: `/products/${encodeURIComponent(category.slug)}` }] : []),
    { name: product.name, path: productPath },
  ];

  return {
    status: 200,
    title: product.name,
    description,
    canonicalPath: productPath,
    image: images[0],
    ogType: 'product',
    jsonLd: [productJsonLd, breadcrumbJsonLd(origin, crumbs)],
  };
};

const resolveHead = async (context: RenderContext): Promise<PageHead> => {
  const { path, site } = context;
  const segments = path.split('/').filter(Boolean);

  if (path === '/') return homeHead(context);
  if (path === '/products') return productListHead(context);
  if (segments.length === 2 && segments[0] === 'products') {
    const slug = decodeSegment(segments[1]);
    return slug ? productListHead(context, slug) : { status: 404, title: ALL_PRODUCTS_TITLE, noindex: true };
  }
  if (segments.length === 2 && segments[0] === 'product') {
    const slug = decodeSegment(segments[1]);
    return slug ? productHead(context, slug) : { status: 404, title: NOT_FOUND_PRODUCT_TITLE, noindex: true };
  }
  if (path === '/chinh-sach') {
    return {
      status: 200,
      title: 'Chính sách',
      description: toMetaDescription(site.policyContent) || 'Chính sách bảo hành, đổi trả, vận chuyển và điều khoản sử dụng.',
      canonicalPath: path,
    };
  }
  if (path === '/quote') {
    return {
      status: 200,
      title: 'Yêu cầu báo giá',
      description: 'Gửi yêu cầu báo giá để nhận tư vấn và báo giá chi tiết, nhanh chóng cho sản phẩm bạn cần.',
      canonicalPath: path,
    };
  }
  if (segments[0] === 'admin') return { status: 200, title: 'Quản trị', noindex: true };
  return { status: 404, title: 'Không tìm thấy trang', noindex: true };
};

const buildHeadTags = (head: PageHead, context: RenderContext): string => {
  const { origin, page, site } = context;
  const siteName = site.companyName;
  const title = head.title
    ? [head.title, siteName].filter(Boolean).join(' | ')
    : site.siteTitle || [siteName, site.bannerText].filter(Boolean).join(' | ');
  const description = toMetaDescription(head.description || site.siteDescription || site.bannerSubtext || siteName);
  const canonical = !head.noindex && head.canonicalPath
    ? `${origin}${head.canonicalPath}${page > 1 && head.canonicalPath.startsWith('/products') ? `?page=${page}` : ''}`
    : null;
  const image = toAbsoluteUrl(origin, head.image) || toAbsoluteUrl(origin, site.bannerImageUrl) || toAbsoluteUrl(origin, site.logoUrl);
  const faviconSource = toAbsoluteUrl(origin, site.faviconUrl) || toAbsoluteUrl(origin, site.logoUrl);
  const favicon = faviconSource && toFaviconUrl(faviconSource);
  const measurementId = (process.env.GA4_MEASUREMENT_ID || '').trim();

  const tags = [
    `<title>${escapeHtml(title)}</title>`,
    description ? `<meta name="description" content="${escapeHtml(description)}" />` : '',
    `<meta name="robots" content="${head.noindex ? 'noindex, follow' : 'index, follow'}" />`,
    canonical ? `<link rel="canonical" href="${escapeHtml(canonical)}" />` : '',
    favicon ? `<link rel="icon" href="${escapeHtml(favicon)}" />` : '',
    `<meta property="og:type" content="${head.ogType || 'website'}" />`,
    `<meta property="og:locale" content="vi_VN" />`,
    siteName ? `<meta property="og:site_name" content="${escapeHtml(siteName)}" />` : '',
    title ? `<meta property="og:title" content="${escapeHtml(title)}" />` : '',
    description ? `<meta property="og:description" content="${escapeHtml(description)}" />` : '',
    canonical ? `<meta property="og:url" content="${escapeHtml(canonical)}" />` : '',
    image ? `<meta property="og:image" content="${escapeHtml(image)}" />` : '',
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}" />`,
    ...(head.noindex ? [] : head.jsonLd || []).map(
      (data) => `<script type="application/ld+json" data-path="${escapeHtml(context.path)}">${serializeJsonLd(data)}</script>`
    ),
  ];

  if (GA4_PATTERN.test(measurementId)) {
    tags.push(
      `<script async src="https://www.googletagmanager.com/gtag/js?id=${measurementId}"></script>`,
      `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${measurementId}');</script>`
    );
  }

  return tags.filter(Boolean).join('\n    ');
};

const injectHead = (template: string, tags: string): string => {
  const withoutTitle = template.replace(/<title>[\s\S]*?<\/title>/i, () => '');
  return withoutTitle.replace(/<\/head>/i, () => `    ${tags}\n  </head>`);
};

export const renderPage = async (req: Request, res: Response) => {
  const origin = getSiteOrigin(req);
  if (!origin) return res.status(400).type('text/plain').send('Invalid host');

  const path = req.path.length > 1 ? req.path.replace(/\/+$/, '') || '/' : '/';
  const query = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';

  const lowercasePath = path.replace(/%[0-9a-f]{2}|[^%]+/gi, (part) => (part.startsWith('%') ? part : part.toLowerCase()));
  if (lowercasePath !== path) {
    return res.set('Cache-Control', 'no-cache').redirect(301, `${lowercasePath}${query}`);
  }

  try {
    const searchKeyword = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, SEARCH_KEYWORD_MAX_LENGTH) : '';
    const { template, head, context } = await withTimeout(
      (async () => {
        const [template, site] = await Promise.all([getTemplate(), getSiteInfo()]);
        const context: RenderContext = { origin, path, page: parsePage(req.query.page), searchKeyword, site };
        return { template, context, head: await resolveHead(context) };
      })(),
      RENDER_TIMEOUT_MS
    );

    if (head.redirectPath) {
      return res.set('Cache-Control', 'no-cache').redirect(301, `${head.redirectPath}${query}`);
    }

    res
      .status(head.status)
      .type('html')
      .set('Cache-Control', 'no-cache')
      .send(injectHead(template, buildHeadTags(head, context)));
  } catch (error) {
    console.error('Render page error:', error);
    res.status(503).type('text/plain').send('Page render unavailable');
  }
};
