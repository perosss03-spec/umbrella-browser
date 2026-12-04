export async function drainPendingDatabaseWrites(
  hasPendingWrite: () => boolean,
  flushOneWrite: () => Promise<void>
): Promise<void> {
  do {
    await flushOneWrite();
  } while (hasPendingWrite());
}

// Timer and shutdown callers share one drain so every caller awaits the same queued writes.
export function createPendingDatabaseWriteDrainer() {
  let activeDrain: Promise<void> | null = null;

  return (
    hasPendingWrite: () => boolean,
    flushOneWrite: () => Promise<void>
  ): Promise<void> => {
    if (activeDrain) return activeDrain;

    const draining = drainPendingDatabaseWrites(hasPendingWrite, flushOneWrite);
    let coordinated: Promise<void>;
    coordinated = draining.finally(() => {
      if (activeDrain === coordinated) activeDrain = null;
    });
    activeDrain = coordinated;
    return coordinated;
  };
}
