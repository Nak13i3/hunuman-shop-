import assert from 'node:assert/strict';
import test from 'node:test';
import { ageOn } from '../src/age.js';

test('age counts from the birthday', () => {
  assert.equal(ageOn('2008-12-21', '2026-12-21'), 18);
  assert.equal(ageOn('2008-12-22', '2026-12-21'), 17);
  assert.equal(ageOn('2008-02-30', '2026-12-21'), null);
});
