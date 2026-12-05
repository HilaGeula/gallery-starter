
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIXED_NOW, startTestApp } from './helpers.ts';

const allGalleries =
  'SELECT id, owner_id, name, status, created_at, published_at FROM galleries ORDER BY id';

test('003 AC-1: publish a draft', async () => {
  const app = await startTestApp();
  try {
    const res = await app.call('POST', '/api/galleries/1/publish', {
      user: 'dana',
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'published');
    assert.equal(res.body.publishedAt, FIXED_NOW.toISOString());

    const stored = app.rows(
      'SELECT status, published_at FROM galleries WHERE id = 1 AND owner_id = ?',
      'dana',
    );
    assert.deepEqual(stored, [{
      status: 'published',
      published_at: FIXED_NOW.toISOString(),
    }]);
  } finally {
    await app.close();
  }
});

test('003 AC-2: another owner gallery returns 404', async () => {
  const app = await startTestApp();
  try {
    const res = await app.call('POST', '/api/galleries/3/publish', {
      user: 'dana',
    });

    assert.equal(res.status, 404);
    assert.deepEqual(res.body, { error: 'GALLERY_NOT_FOUND' });

    const stored = app.rows(
      'SELECT status, published_at FROM galleries WHERE id = 3 AND owner_id = ?',
      'noa',
    );
    assert.deepEqual(stored, [{
      status: 'draft',
      published_at: null,
    }]);
  } finally {
    await app.close();
  }
});

test('003 AC-3: already published gallery keeps its date', async () => {
  const app = await startTestApp();
  try {
    const originalDate = '2026-11-03T18:30:00.000Z';

    const res = await app.call('POST', '/api/galleries/2/publish', {
      user: 'dana',
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.publishedAt, originalDate);

    const stored = app.rows(
      'SELECT status, published_at FROM galleries WHERE id = 2 AND owner_id = ?',
      'dana',
    );
    assert.deepEqual(stored, [{
      status: 'published',
      published_at: originalDate,
    }]);
  } finally {
    await app.close();
  }
});

test('003 AC-4: publishing twice keeps the same date', async () => {
  const app = await startTestApp();
  try {
    const first = await app.call('POST', '/api/galleries/1/publish', {
      user: 'dana',
    });
    const second = await app.call('POST', '/api/galleries/1/publish', {
      user: 'dana',
    });

    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    assert.equal(second.body.publishedAt, first.body.publishedAt);
  } finally {
    await app.close();
  }
});

test('003 AC-5: invalid and missing ids return 404', async () => {
  const app = await startTestApp();
  try {
    for (const id of ['999', 'abc']) {
      const res = await app.call('POST', `/api/galleries/${id}/publish`, {
        user: 'dana',
      });
      assert.equal(res.status, 404);
      assert.deepEqual(res.body, { error: 'GALLERY_NOT_FOUND' });
    }
  } finally {
    await app.close();
  }
});

test('003 AC-6: identity', async () => {
  const app = await startTestApp();
  try {
    const missing = await app.call('POST', '/api/galleries/1/publish');
    assert.equal(missing.status, 401);

    const unknown = await app.call('POST', '/api/galleries/1/publish', {
      user: 'rina',
    });
    assert.equal(unknown.status, 401);
  } finally {
    await app.close();
  }
});