import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIXED_NOW, startTestApp } from './helpers.ts';

const allGalleries = 'SELECT id, owner_id, name, status, created_at, published_at FROM galleries ORDER BY id';

test('002 AC-1: create', async () => {
  const app = await startTestApp();
  try {
    const before = app.rows(allGalleries);
    assert.equal(before.length, 3);
    assert.equal(before.filter((g) => g.owner_id === 'dana').length, 2);

    const res = await app.call('POST', '/api/galleries', {
      user: 'dana',
      body: { name: 'Rosen engagement' },
    });

    assert.equal(res.status, 201);
    assert.equal(typeof res.body?.id, 'number');
    assert.equal(Number.isInteger(res.body.id), true);
    assert.deepEqual(res.body, {
      id: res.body.id,
      name: 'Rosen engagement',
      status: 'draft',
      createdAt: FIXED_NOW.toISOString(),
      publishedAt: null,
    });

    const after = app.rows(allGalleries);
    assert.equal(after.length, 4);
    const created = after.find((g) => g.id === res.body.id);
    assert.deepEqual(created, {
      id: res.body.id,
      owner_id: 'dana',
      name: 'Rosen engagement',
      status: 'draft',
      created_at: FIXED_NOW.toISOString(),
      published_at: null,
    });
  } finally {
    await app.close();
  }
});

test('002 AC-2: the name is trimmed', async () => {
  const app = await startTestApp();
  try {
    const res = await app.call('POST', '/api/galleries', {
      user: 'dana',
      body: { name: '  Rosen engagement  ' },
    });

    assert.equal(res.status, 201);
    assert.equal(typeof res.body?.id, 'number');
    assert.deepEqual(res.body, {
      id: res.body.id,
      name: 'Rosen engagement',
      status: 'draft',
      createdAt: FIXED_NOW.toISOString(),
      publishedAt: null,
    });

    const stored = app.rows(
      'SELECT id, owner_id, name, status, created_at, published_at FROM galleries WHERE id = ?',
      res.body.id,
    );
    assert.deepEqual(stored, [
      {
        id: res.body.id,
        owner_id: 'dana',
        name: 'Rosen engagement',
        status: 'draft',
        created_at: FIXED_NOW.toISOString(),
        published_at: null,
      },
    ]);
  } finally {
    await app.close();
  }
});

test('002 AC-3: the owner cannot be chosen', async () => {
  const app = await startTestApp();
  try {
    const before = app.rows(allGalleries);

    const res = await app.call('POST', '/api/galleries', {
      user: 'dana',
      body: { name: 'Spring', ownerId: 'noa' },
    });

    assert.equal(res.status, 400);
    assert.deepEqual(res.body, { error: 'VALIDATION_FAILED' });
    assert.deepEqual(app.rows(allGalleries), before, 'no gallery is created for dana or for noa');
  } finally {
    await app.close();
  }
});

test('002 AC-4: status cannot be chosen', async () => {
  const app = await startTestApp();
  try {
    const before = app.rows(allGalleries);

    const res = await app.call('POST', '/api/galleries', {
      user: 'dana',
      body: { name: 'Spring', status: 'published' },
    });

    assert.equal(res.status, 400);
    assert.deepEqual(res.body, { error: 'VALIDATION_FAILED' });
    assert.deepEqual(app.rows(allGalleries), before, 'no gallery is created');
  } finally {
    await app.close();
  }
});

test('002 AC-5: invalid names', async () => {
  const app = await startTestApp();
  try {
    const before = app.rows(allGalleries);
    const invalidBodies: unknown[] = [{}, { name: 42 }, { name: '   ' }, { name: 'a'.repeat(101) }, []];

    for (const body of invalidBodies) {
      const res = await app.call('POST', '/api/galleries', { user: 'dana', body });
      assert.equal(res.status, 400);
      assert.deepEqual(res.body, { error: 'VALIDATION_FAILED' });
      assert.deepEqual(app.rows(allGalleries), before, 'number of galleries is unchanged');
    }

    const maxName = 'a'.repeat(100);
    const accepted = await app.call('POST', '/api/galleries', {
      user: 'dana',
      body: { name: maxName },
    });
    assert.equal(accepted.status, 201);
    assert.equal(typeof accepted.body?.id, 'number');
    assert.deepEqual(accepted.body, {
      id: accepted.body.id,
      name: maxName,
      status: 'draft',
      createdAt: FIXED_NOW.toISOString(),
      publishedAt: null,
    });

    const stored = app.rows(
      'SELECT id, owner_id, name, status, created_at, published_at FROM galleries WHERE id = ?',
      accepted.body.id,
    );
    assert.deepEqual(stored, [
      {
        id: accepted.body.id,
        owner_id: 'dana',
        name: maxName,
        status: 'draft',
        created_at: FIXED_NOW.toISOString(),
        published_at: null,
      },
    ]);
    assert.equal(app.rows(allGalleries).length, before.length + 1);
  } finally {
    await app.close();
  }
});

test('002 AC-6: duplicate name for the same owner', async () => {
  const app = await startTestApp();
  try {
    const before = app.rows(allGalleries);
    assert.equal(
      app.rows("SELECT id FROM galleries WHERE owner_id = 'dana' AND name = 'Levi wedding'").length,
      1,
    );

    const res = await app.call('POST', '/api/galleries', {
      user: 'dana',
      body: { name: 'Levi wedding' },
    });

    assert.equal(res.status, 409);
    assert.deepEqual(res.body, { error: 'NAME_TAKEN' });
    assert.equal(
      app.rows("SELECT id FROM galleries WHERE owner_id = 'dana' AND name = 'Levi wedding'").length,
      1,
    );
    assert.deepEqual(app.rows(allGalleries), before);
  } finally {
    await app.close();
  }
});

test('002 AC-7: the same name for a different owner', async () => {
  const app = await startTestApp();
  try {
    const res = await app.call('POST', '/api/galleries', {
      user: 'noa',
      body: { name: 'Levi wedding' },
    });

    assert.equal(res.status, 201);
    assert.equal(typeof res.body?.id, 'number');
    assert.deepEqual(res.body, {
      id: res.body.id,
      name: 'Levi wedding',
      status: 'draft',
      createdAt: FIXED_NOW.toISOString(),
      publishedAt: null,
    });

    const matching = app.rows(
      "SELECT owner_id, name, status, created_at, published_at FROM galleries WHERE name = 'Levi wedding' ORDER BY owner_id",
    );
    assert.equal(matching.length, 2);
    assert.deepEqual(
      matching.map((r) => r.owner_id),
      ['dana', 'noa'],
    );
    assert.deepEqual(matching[1], {
      owner_id: 'noa',
      name: 'Levi wedding',
      status: 'draft',
      created_at: FIXED_NOW.toISOString(),
      published_at: null,
    });
  } finally {
    await app.close();
  }
});

test('002 AC-8: identity', async () => {
  const app = await startTestApp();
  try {
    const before = app.rows(allGalleries);

    const missing = await app.call('POST', '/api/galleries', {
      body: { name: 'Spring' },
    });
    assert.equal(missing.status, 401);
    assert.deepEqual(missing.body, { error: 'IDENTITY_MISSING' });

    const unknown = await app.call('POST', '/api/galleries', {
      user: 'rina',
      body: { name: 'Spring' },
    });
    assert.equal(unknown.status, 401);
    assert.deepEqual(unknown.body, { error: 'IDENTITY_UNKNOWN' });

    assert.deepEqual(app.rows(allGalleries), before, 'no gallery is created');
    assert.equal(
      app.rows("SELECT id FROM photographers WHERE id = 'rina'").length,
      0,
      'no photographer is created',
    );
  } finally {
    await app.close();
  }
});
