export interface SerialQueue {
  /** Queues the job unless one with the same key is already waiting or running. */
  schedule(key: string, job: () => Promise<void>): void;
  /** Resolves once every job queued so far has finished. */
  idle(): Promise<void>;
}

/**
 * Runs one job at a time in the background, without making the caller wait.
 * A failed job is reported and the next one still runs.
 */
export function createSerialQueue(
  onError: (key: string, error: unknown) => void,
): SerialQueue {
  const scheduled = new Set<string>();
  let queue: Promise<void> = Promise.resolve();
  return {
    schedule(key, job) {
      if (scheduled.has(key)) return;
      scheduled.add(key);
      queue = queue
        .then(job)
        .catch((error) => onError(key, error))
        .finally(() => {
          scheduled.delete(key);
        });
    },
    idle: () => queue,
  };
}
