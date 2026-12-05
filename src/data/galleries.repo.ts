import type { Db } from './db.ts';
import { AppError } from '../domain/errors.ts';
import type { Gallery, GalleryStore, NewGallery } from '../domain/galleries.ts';

type GalleryRow = {
  id: number;
  name: string;
  status: 'draft' | 'published';
  created_at: string;
  published_at: string | null;
};

export type GalleriesRepo = GalleryStore;

function toGallery(row: GalleryRow): Gallery {
  return {
    id: row.id,
    name: row.name,
    status: row.status,
    createdAt: row.created_at,
    publishedAt: row.published_at,
  };
}

const SQLITE_CONSTRAINT_UNIQUE = 2067;

function isUniqueConstraintError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const sqliteErr = err as { code?: unknown; errcode?: unknown; message?: unknown };
  return (
    sqliteErr.code === 'ERR_SQLITE_ERROR' &&
    (sqliteErr.errcode === SQLITE_CONSTRAINT_UNIQUE ||
      (typeof sqliteErr.message === 'string' && sqliteErr.message.includes('UNIQUE constraint failed')))
  );
}

export function createGalleriesRepo(db: Db): GalleriesRepo {
  const byOwner = db.prepare(
    'SELECT id, name, status, created_at, published_at FROM galleries WHERE owner_id = ? ORDER BY id',
  );
  const insertGallery = db.prepare(
    `INSERT INTO galleries (owner_id, name, status, created_at, published_at)
     VALUES (?, ?, ?, ?, ?)
     RETURNING id, name, status, created_at, published_at`,
  );
    const publishGallery = db.prepare(
    `UPDATE galleries
     SET status = 'published', published_at = ?
     WHERE id = ? AND owner_id = ? AND status = 'draft'
     RETURNING id, name, status, created_at, published_at`,
  );

  const galleryByIdAndOwner = db.prepare(
    `SELECT id, name, status, created_at, published_at
     FROM galleries
     WHERE id = ? AND owner_id = ?`,
  );

  return {
    listByOwner(ownerId) {
      return (byOwner.all(ownerId) as GalleryRow[]).map(toGallery);
    },

    insert(gallery: NewGallery): Gallery {
      try {
        const row = insertGallery.get(
          gallery.ownerId,
          gallery.name,
          gallery.status,
          gallery.createdAt,
          gallery.publishedAt,
        ) as GalleryRow;
        return toGallery(row);
      } catch (err) {
        if (isUniqueConstraintError(err)) {
          throw new AppError(409, 'NAME_TAKEN');
        }
        throw err;
      }
    },
        publishOwned(id: number, ownerId: string, publishedAt: string): Gallery | null {
      const updated = publishGallery.get(publishedAt, id, ownerId) as GalleryRow | undefined;

      if (updated) {
        return toGallery(updated);
      }

      const existing = galleryByIdAndOwner.get(id, ownerId) as GalleryRow | undefined;

      return existing ? toGallery(existing) : null;
    },
  };
}
