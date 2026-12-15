import express from 'express';
import { getRobotsTxt, getSitemapXml } from '../controllers/seo-controller';

const router = express.Router();

router.get('/robots.txt', getRobotsTxt);
router.get('/sitemap.xml', getSitemapXml);

export default router;
