import express from 'express';
import { getFavicon, getRobotsTxt, getSitemapXml } from '../controllers/seo-controller';

const router = express.Router();

router.get('/robots.txt', getRobotsTxt);
router.get('/sitemap.xml', getSitemapXml);
router.get('/favicon.ico', getFavicon);

export default router;
