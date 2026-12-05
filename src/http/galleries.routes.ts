import { Router, type RequestHandler } from 'express';
import { AppError } from '../domain/errors.ts';
import type { GalleryService } from '../domain/galleries.ts';

function parseCreateGalleryName(body: unknown): string {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new AppError(400, 'VALIDATION_FAILED');
  }
  const keys = Object.keys(body);
  if (keys.length !== 1 || keys[0] !== 'name') {
    throw new AppError(400, 'VALIDATION_FAILED');
  }
  const { name } = body as { name: unknown };
  if (typeof name !== 'string') {
    throw new AppError(400, 'VALIDATION_FAILED');
  }
  return name;
}

export function galleriesRoutes(service: GalleryService, requireUser: RequestHandler): Router {
  const router = Router();

  // Spec 001: list my galleries
  router.get('/api/galleries', requireUser, (_req, res) => {
    res.json(service.listMine(res.locals.userId));
  });

  // Spec 002: create a gallery
  router.post('/api/galleries', requireUser, (req, res) => {
    const name = parseCreateGalleryName(req.body);
    const created = service.create(res.locals.userId, name);
    res.status(201).json(created);
  });
  // Spec 003: publish a gallery
  router.post('/api/galleries/:id/publish', requireUser, (req, res) => {
    const id = Number(req.params.id);
    const published = service.publish(res.locals.userId, id);
    res.json(published);
  });

  return router;
}
