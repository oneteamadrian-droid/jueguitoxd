import test from 'node:test';
import assert from 'node:assert/strict';
import { ObjectPool } from './ObjectPool';

interface Slot {
  active: boolean;
  id: number;
  priority: number;
}

const makeFactory = () => {
  let nextId = 1;
  return (): Slot => ({ active: false, id: nextId++, priority: 1 });
};

test('ObjectPool grow policy expands up to maxCapacity without stealing active items', () => {
  const pool = new ObjectPool(2, makeFactory(), { overflowPolicy: 'grow', maxCapacity: 4 });
  const acquired: Slot[] = [];
  for (let i = 0; i < 4; i++) {
    const slot = pool.acquire();
    assert.ok(slot);
    acquired.push(slot);
  }
  assert.equal(pool.capacity, 4);
  assert.equal(pool.maxCapacity, 4);
  assert.equal(pool.activeCount(), 4);
  assert.equal(pool.peakActive, 4);
  assert.equal(pool.overflowCount, 0);
  assert.equal(new Set(acquired).size, 4);
  assert.ok(acquired.every((s) => s.active));
});

test('ObjectPool grow policy applies deterministic fallback once maxCapacity is reached', () => {
  const dropGrow = new ObjectPool(2, makeFactory(), { overflowPolicy: 'grow', maxCapacity: 3 });
  assert.ok(dropGrow.acquire() && dropGrow.acquire() && dropGrow.acquire());
  assert.equal(dropGrow.acquire(), null);
  assert.equal(dropGrow.capacity, 3);
  assert.equal(dropGrow.peakActive, 3);
  assert.equal(dropGrow.overflowCount, 1);

  const prioGrow = new ObjectPool(2, makeFactory(), {
    overflowPolicy: 'grow',
    maxCapacity: 3,
    exhaustedFallback: 'recycle-oldest',
    recyclePriority: (item) => item.priority,
  });
  const [heavy, split, playerShot] = [prioGrow.acquire(), prioGrow.acquire(), prioGrow.acquire()];
  assert.ok(heavy && split && playerShot);
  heavy.priority = 3;
  split.priority = 0;
  playerShot.priority = 2;

  assert.equal(prioGrow.acquire(), split);
  assert.equal(heavy.active, true);
  assert.equal(playerShot.active, true);
  assert.equal(prioGrow.overflowCount, 1);
  assert.equal(prioGrow.peakActive, 3);
});

test('ObjectPool recycle-oldest and drop policies track overflowCount and peakActive accurately', () => {
  const recyclePool = new ObjectPool(2, makeFactory(), { overflowPolicy: 'recycle-oldest' });
  const [r1, r2] = [recyclePool.acquire(), recyclePool.acquire()];
  assert.ok(r1 && r2);
  assert.equal(recyclePool.acquire(), r1);
  assert.equal(recyclePool.acquire(), r2);
  assert.equal(recyclePool.capacity, 2);
  assert.equal(recyclePool.peakActive, 2);
  assert.equal(recyclePool.overflowCount, 2);

  const dropPool = new ObjectPool(2, makeFactory(), { overflowPolicy: 'drop' });
  assert.ok(dropPool.acquire() && dropPool.acquire());
  assert.equal(dropPool.acquire(), null);
  assert.equal(dropPool.acquire(), null);
  assert.equal(dropPool.capacity, 2);
  assert.equal(dropPool.peakActive, 2);
  assert.equal(dropPool.overflowCount, 2);
});
