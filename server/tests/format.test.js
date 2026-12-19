import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatNumber } from '../../shared/format.js';

test('numbers look the same as the Persian ones of the browser', () => {
  const samples = [
    0, 1, 9, 14, 99.5, 100, 999, 1000, 14500, 1234567, 3.25, 2.5, 0.04, 320.7, -3, -1250.5,
  ];
  for (const value of samples) {
    for (const maximumFractionDigits of [0, 1]) {
      assert.equal(
        formatNumber(value, maximumFractionDigits),
        value.toLocaleString('fa-IR', { maximumFractionDigits }),
      );
    }
  }
});

test('numbers that come as text are formatted too', () => {
  assert.equal(formatNumber('5'), '۵');
});
