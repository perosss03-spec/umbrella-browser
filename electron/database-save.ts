export async function drainPendingDatabaseWrites(
  hasPendingWrite: () => boolean,
  flushOneWrite: () => Promise<void>
): Promise<void> {
  do {
    await flushOneWrite();
  } while (hasPendingWrite());
}
