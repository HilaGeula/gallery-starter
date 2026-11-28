import { AppError } from './errors.ts';

/** A gallery as the rest of the system sees it. The owner is implied by who asked. */
export type Gallery = {
  id: number;
  name: string;
  status: 'draft' | 'published';
  createdAt: string;
  publishedAt: string | null;
};

/** Data required to persist a new gallery. */
export type NewGallery = {
  ownerId: string;
  name: string;
  status: 'draft';
  createdAt: string;
  publishedAt: null;
};

/** What the domain needs from storage. The data layer implements it. */
export type GalleryStore = {
  listByOwner(ownerId: string): Gallery[];
  insert(gallery: NewGallery): Gallery;
};

export function createGalleryService(store: GalleryStore, now: () => Date = () => new Date()) {
  return {
    /** Spec 001: a photographer sees only her own galleries. */
    listMine(ownerId: string): Gallery[] {
      return store.listByOwner(ownerId);
    },

    /** Spec 002: create a new draft gallery owned by the caller. */
    create(ownerId: string, rawName: string): Gallery {
      const name = rawName.trim();
      if (name.length < 1 || name.length > 100) {
        throw new AppError(400, 'VALIDATION_FAILED');
      }
      return store.insert({
        ownerId,
        name,
        status: 'draft',
        createdAt: now().toISOString(),
        publishedAt: null,
      });
    },
  };
}

export type GalleryService = ReturnType<typeof createGalleryService>;
