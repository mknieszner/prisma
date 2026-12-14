import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSearch } from './search.mjs';

test('spóźniona odpowiedź nie nadpisuje nowszej', async () => {
  const a = Promise.withResolvers();
  const b = Promise.withResolvers();
  const writes = [];
  const find = query => query === 'Java' ? a.promise : b.promise;
  const search = createSearch(find, result => writes.push(result));

  const first = search('Java');
  const second = search('JavaScript');

  b.resolve('JavaScript');
  await second;
  a.resolve('Java');
  await first;

  assert.deepEqual(writes, ['JavaScript']);
});

test('przy kolejności 2, 1, 3 wyświetlamy tylko trzeci wynik', async () => {
  const pending = new Map();
  const writes = [];
  const search = createSearch(query => {
    const request = Promise.withResolvers();
    pending.set(query, request);
    return request.promise;
  }, result => writes.push(result));

  const first = search('Ja');
  const second = search('Java');
  const third = search('JavaScript');
  for (const [query, done] of [['Java', second], ['Ja', first]]) {
    pending.get(query).resolve(query);
    await done;
    assert.deepEqual(writes, []);
  }
  pending.get('JavaScript').resolve('JavaScript');
  await third;
  assert.deepEqual(writes, ['JavaScript']);
});
