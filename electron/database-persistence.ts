import * as fs from 'node:fs/promises';
import { dirname } from 'node:path';

type DatabaseFileOperations = Pick<typeof fs, 'mkdir' | 'writeFile' | 'rename' | 'rm'>;

/**
 * Replace the database with a complete snapshot.
 * The temporary file lives beside the target so rename stays on the same volume.
 */
export async function writeDatabaseAtomically(
  targetPath: string,
  payload: string,
  operations: DatabaseFileOperations = fs
): Promise<void> {
  const temporaryPath = `${targetPath}.tmp`;
  await operations.mkdir(dirname(targetPath), { recursive: true });

  try {
    await operations.writeFile(temporaryPath, payload, { encoding: 'utf8', flag: 'w' });
    await operations.rename(temporaryPath, targetPath);
  } catch (error) {
    await operations.rm(temporaryPath, { force: true }).catch(() => undefined);
    throw error;
  }
}
