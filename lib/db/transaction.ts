import mongoose, { type ClientSession } from 'mongoose';

const MAX_TX_RETRIES = 3;

export async function withTransaction<T>(
  fn: (session: ClientSession) => Promise<T>
): Promise<T> {
  let attempt = 0;
  while (true) {
    attempt += 1;
    const session = await mongoose.startSession();
    try {
      let result!: T;
      await session.withTransaction(async () => {
        result = await fn(session);
      });
      return result;
    } catch (err: unknown) {
      const hasTransientLabel =
        typeof err === 'object' &&
        err !== null &&
        'hasErrorLabel' in err &&
        typeof (err as { hasErrorLabel: (label: string) => boolean }).hasErrorLabel === 'function' &&
        (err as { hasErrorLabel: (label: string) => boolean }).hasErrorLabel('TransientTransactionError');

      if (hasTransientLabel && attempt < MAX_TX_RETRIES) {
        continue;
      }
      throw err;
    } finally {
      await session.endSession();
    }
  }
}
