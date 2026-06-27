const test = require('node:test');
const assert = require('node:assert');
const { nextTarget, step, clamp } = require('../src/utils/progression');

test('low RPE (too easy) pushes the target up', () => {
  assert.ok(nextTarget({ current: 10, rpe: 3 }) > 10);
});

test('high RPE (too hard) backs the target off', () => {
  assert.ok(nextTarget({ current: 10, rpe: 9 }) < 10);
});

test('a moderate session holds steady', () => {
  assert.equal(nextTarget({ current: 12, performed: [12, 12, 11], rpe: 7 }), 12);
});

test('beating the target every round pushes up', () => {
  assert.ok(nextTarget({ current: 10, performed: [12, 13, 12], rpe: 6 }) > 10);
});

test('badly missing the target backs off (even at moderate RPE)', () => {
  assert.ok(nextTarget({ current: 20, performed: [12, 10, 11], rpe: 6 }) < 20);
});

test('beating it but at max effort does NOT push up', () => {
  // avg above current but rpe high → effort cap blocks the increase
  assert.ok(nextTarget({ current: 10, performed: [11, 12], rpe: 9 }) <= 10);
});

test('time holds step by 5s and clamp to sane bounds', () => {
  assert.equal(step(30, 'time'), 5);
  assert.ok(nextTarget({ current: 30, rpe: 3, measure: 'time' }) === 35);
  assert.equal(clamp(5, 'time'), 10); // floor
  assert.equal(clamp(999, 'time'), 120); // ceiling
});

test('rep targets never drop below 1 or exceed 60', () => {
  assert.equal(clamp(0), 1);
  assert.equal(clamp(100), 60);
});

test('rep step is ~10% (min 1)', () => {
  assert.equal(step(10), 1);
  assert.equal(step(40), 4);
  assert.equal(step(3), 1); // floor at 1
});
