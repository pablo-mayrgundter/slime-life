import test from 'node:test';
import assert from 'node:assert/strict';
import { Mold, W, N, CM_CELLS } from '../src/mold.js';

const grow = (hours, foods = [], lights = []) => {
  const m = new Mold(new Float32Array(N)); m.reset([[140, 80]], 3);
  foods.forEach(f => m.addFood(...f)); lights.forEach(l => m.addLight(...l));
  for (let i = 0; i < hours * 10; i++) m.step(.1);
  return m;
};

test('the front creeps at roughly the kit\'s 1 cm per hour', () => {
  const m = grow(3), far = Math.max(...m.order.map(c => Math.hypot(c % W - 140, (c / W | 0) - 80)));
  const rate = far / CM_CELLS / 3;
  assert.ok(rate > .5 && rate < 1.7, `${rate.toFixed(2)} cm/h`);
});

test('it finds oats, nearest first, and keeps them connected', () => {
  const m = grow(30, [[170, 80], [70, 90]]);
  assert.ok(m.foods.every(f => f.eaten != null)); assert.ok(m.foods[0].eaten < m.foods[1].eaten);
  assert.ok(m.path(m.foods[0].cell, m.foods[1].cell).length > 80);
});

test('without food it shrinks back', () => assert.ok(grow(50).order.length < grow(10).order.length / 2));

test('it avoids light', () => {
  const lit = m => m.order.filter(c => Math.hypot(c % W - 180, (c / W | 0) - 80) < 20).length;
  assert.ok(lit(grow(5, [], [[180, 80]])) < lit(grow(5)) / 2);
});
