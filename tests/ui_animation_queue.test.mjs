import assert from 'node:assert/strict';
import test from 'node:test';
import {
  UIAnimationQueue,
  call,
  tween,
} from '../src/ui/animation/UIAnimationQueue.ts';

test('runs groups sequentially and clips within a group in parallel', () => {
  const queue = new UIAnimationQueue();
  const values = { first: 0, second: 0, parallel: 0 };

  queue.enqueueParallel([
    tween(100, (progress) => { values.first = progress; }),
    tween(200, (progress) => { values.parallel = progress; }),
  ]);
  queue.enqueue(tween(100, (progress) => { values.second = progress; }));

  queue.update(100);
  assert.equal(values.first, 1);
  assert.equal(values.parallel, 0.5);
  assert.equal(values.second, 0);

  queue.update(100);
  assert.equal(values.parallel, 1);
  assert.equal(values.second, 0);

  queue.update(50);
  assert.equal(values.second, 0.5);
  assert.equal(queue.isBusy, true);

  queue.update(50);
  assert.equal(values.second, 1);
  assert.equal(queue.isBusy, false);
});

test('applies speed and resolves idle waiters', async () => {
  const queue = new UIAnimationQueue();
  let value = 0;
  queue.speed = 2;
  queue.enqueue(tween(100, (progress) => { value = progress; }));

  const idle = queue.whenIdle();
  queue.update(25);
  assert.equal(value, 0.5);
  queue.update(25);
  await idle;
  assert.equal(value, 1);
  assert.equal(queue.isBusy, false);
});

test('finishAll applies final states and runs queued callbacks', () => {
  const queue = new UIAnimationQueue();
  let value = 0;
  let called = false;
  queue.enqueue(tween(1000, (progress) => { value = progress; }));
  queue.enqueue(call(() => { called = true; }));

  queue.finishAll();
  assert.equal(value, 1);
  assert.equal(called, true);
  assert.equal(queue.isBusy, false);
});

test('cancelAll invokes cancellation and releases idle waiters', async () => {
  const queue = new UIAnimationQueue();
  let cancelled = false;
  queue.enqueue(tween(100, () => {}, {
    onCancel: () => { cancelled = true; },
  }));

  const idle = queue.whenIdle();
  queue.cancelAll();
  await idle;
  assert.equal(cancelled, true);
  assert.equal(queue.isBusy, false);
});

test('a failing clip does not wedge the queue', () => {
  const queue = new UIAnimationQueue();
  const originalError = console.error;
  console.error = () => {};
  try {
    queue.enqueue(tween(10, () => { throw new Error('expected'); }));
    queue.enqueue(call(() => {}));
    queue.update(10);
    assert.equal(queue.isBusy, false);
  } finally {
    console.error = originalError;
  }
});
