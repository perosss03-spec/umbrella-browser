import assert from 'node:assert/strict';
import test from 'node:test';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeDatabaseAtomically } from './database-persistence.ts';

test('atomically replaces a database snapshot using a same-directory temporary file', async () => {
  const directory = await fs.mkdtemp(join(tmpdir(), 'umbrella-database-write-'));
  try {
    const target = join(directory, 'browser-data.json');
    await fs.writeFile(target, '{"old":true}', 'utf8');

    await writeDatabaseAtomically(target, '{"new":true}');

    assert.equal(await fs.readFile(target, 'utf8'), '{"new":true}');
    await assert.rejects(fs.stat(`${target}.tmp`), { code: 'ENOENT' });
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('keeps the previous database intact and removes the temporary file when replacement fails', async () => {
  const directory = await fs.mkdtemp(join(tmpdir(), 'umbrella-database-write-failure-'));
  try {
    const target = join(directory, 'browser-data.json');
    const temporary = `${target}.tmp`;
    await fs.writeFile(target, '{"old":true}', 'utf8');

    const operations = {
      mkdir: fs.mkdir,
      writeFile: fs.writeFile,
      rename: async () => { throw new Error('simulated replacement failure'); },
      rm: fs.rm
    };

    await assert.rejects(
      writeDatabaseAtomically(target, '{"new":true}', operations),
      /simulated replacement failure/
    );
    assert.equal(await fs.readFile(target, 'utf8'), '{"old":true}');
    await assert.rejects(fs.stat(temporary), { code: 'ENOENT' });
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
