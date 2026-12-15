import express from 'express';
import { renderPage } from '../controllers/page-render-controller';

const router = express.Router();

router.get('*', renderPage);

export default router;
