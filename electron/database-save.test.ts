import assert from 'node:assert/strict';
import test from 'node:test';
import { createPendingDatabaseWriteDrainer, drainPendingDatabaseWrites } from './database-save.ts';

test('waits for an in-flight write even when no newer write is pending', async () => {
  let finished = false;
  let resolveWrite!: () => void;
  const write = new Promise<void>((resolve) => { resolveWrite = resolve; });

  const draining = drainPendingDatabaseWrites(
    () => false,
    async () => {
      await write;
      finished = true;
    }
  );

  await Promise.resolve();
  assert.equal(finished, false);
  resolveWrite();
  await draining;
  assert.equal(finished, true);
});

test('drains writes queued while an earlier write is in progress', async () => {
  let pending = true;
  let writeCount = 0;

  await drainPendingDatabaseWrites(
    () => pending,
    async () => {
      pending = false;
      writeCount += 1;
      await Promise.resolve();
      if (writeCount === 1) pending = true;
    }
  );

  assert.equal(writeCount, 2);
  assert.equal(pending, false);
});

test('shares one active drain across concurrent flush callers', async () => {
  const drain = createPendingDatabaseWriteDrainer();
  let pending = true;
  let writeCount = 0;
  let releaseFirstWrite!: () => void;
  let signalFirstWriteStarted!: () => void;
  const firstWriteStarted = new Promise<void>((resolve) => {
    signalFirstWriteStarted = resolve;
  });
  const firstWriteGate = new Promise<void>((resolve) => {
    releaseFirstWrite = resolve;
  });

  const flushOneWrite = async () => {
    pending = false;
    writeCount += 1;
    if (writeCount === 1) {
      signalFirstWriteStarted();
      await firstWriteGate;
    }
  };

  const firstFlush = drain(() => pending, flushOneWrite);
  await firstWriteStarted;

  pending = true;
  const shutdownFlush = drain(() => pending, flushOneWrite);
  assert.equal(shutdownFlush, firstFlush);

  releaseFirstWrite();
  await shutdownFlush;

  assert.equal(writeCount, 2);
  assert.equal(pending, false);
});

test('performs one flush pass when there is no pending write', async () => {
  let calls = 0;
  await drainPendingDatabaseWrites(
    () => false,
    async () => { calls += 1; }
  );
  assert.equal(calls, 1);
});
