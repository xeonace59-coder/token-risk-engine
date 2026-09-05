import { Router, Request, Response } from 'express';
import path from 'path';

const router = Router();

router.get('/openapi.json', (_req: Request, res: Response) => {
  res.sendFile(path.join(process.cwd(), 'openapi.json'));
});

export default router;
