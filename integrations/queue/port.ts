export interface QueueDispatchResult {
  dispatched: boolean;
  reason?: string;
}

export interface QueueAdapter {
  triggerOutboxProcessing(): Promise<QueueDispatchResult>;
}
