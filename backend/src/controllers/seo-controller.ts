import { Request, Response } from 'express';
import Product from '../models/Product';
import Category from '../models/Category';
import CompanyInfo from '../models/CompanyInfo';

const HOST_PATTERN = /^[a-z0-9.-]+(:\d+)?$/i;

export const getSiteOrigin = (req: Request): string | null => {
  const host = req.get('host') || '';
  if (!HOST_PATTERN.test(host)) return null;
  return `${req.protocol}://${host.toLowerCase().replace(/^www\./, '')}`;
};

const escapeXml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const toUrlEntry = (loc: string, lastmod?: Date): string => {
  const lastmodTag = lastmod ? `<lastmod>${lastmod.toISOString().slice(0, 10)}</lastmod>` : '';
  return `<url><loc>${escapeXml(loc)}</loc>${lastmodTag}</url>`;
};

export const getRobotsTxt = (req: Request, res: Response) => {
  const origin = getSiteOrigin(req);
  if (!origin) return res.status(400).type('text/plain').send('Invalid host');

  res
    .type('text/plain')
    .set('Cache-Control', 'public, max-age=3600')
    .vary('Host')
    .send(['User-agent: *', 'Disallow: /admin', '', `Sitemap: ${origin}/sitemap.xml`, ''].join('\n'));
};

export const getSitemapXml = async (req: Request, res: Response) => {
  const origin = getSiteOrigin(req);
  if (!origin) return res.status(400).type('text/plain').send('Invalid host');

  try {
    const [categories, products] = await Promise.all([
      Category.find({ status: 'active' }).select('slug updatedAt').lean(),
      Product.find({ status: 'active' }).select('slug updatedAt').lean(),
    ]);

    const entries = [
      toUrlEntry(`${origin}/`),
      toUrlEntry(`${origin}/products`),
      toUrlEntry(`${origin}/chinh-sach`),
      ...categories.map((category) => toUrlEntry(`${origin}/products/${encodeURIComponent(category.slug)}`, category.updatedAt)),
      ...products.map((product) => toUrlEntry(`${origin}/product/${encodeURIComponent(product.slug)}`, product.updatedAt)),
    ];

    res
      .type('application/xml')
      .set('Cache-Control', 'public, max-age=3600')
      .vary('Host')
      .send(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`
      );
  } catch (error) {
    console.error('Generate sitemap error:', error);
    res.status(500).type('text/plain').send('Sitemap unavailable');
  }
};

const CLOUDINARY_UPLOAD = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/i;

export const toFaviconUrl = (url: string): string => {
  const match = url.match(CLOUDINARY_UPLOAD);
  return match ? `${match[1]}c_pad,w_96,h_96,b_white,f_png/${match[2]}` : url;
};

export const getFavicon = async (_req: Request, res: Response) => {
  try {
    const info = await CompanyInfo.findOne().select('faviconUrl logoUrl').lean();
    const iconUrl = [info?.faviconUrl, info?.logoUrl].find((url) => !!url && /^https?:\/\//i.test(url));
    if (!iconUrl) return res.status(404).type('text/plain').send('Not found');
    res.set('Cache-Control', 'public, max-age=86400').redirect(302, toFaviconUrl(iconUrl));
  } catch (error) {
    console.error('Get favicon error:', error);
    res.status(503).set('Cache-Control', 'no-store').type('text/plain').send('Favicon unavailable');
  }
};
