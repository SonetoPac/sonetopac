import { handleCallback } from '@vercel/queue';
import {
  ArrivalPendingError,
  processQueuedPackageArrival,
} from '@/integrations/queue/whatsapp-arrival';

export const POST = handleCallback(processQueuedPackageArrival, {
  retry: (error, metadata) => ({
    afterSeconds: error instanceof ArrivalPendingError
      ? error.retryAfterSeconds
      : Math.min(300, 5 * 2 ** metadata.deliveryCount),
  }),
});
