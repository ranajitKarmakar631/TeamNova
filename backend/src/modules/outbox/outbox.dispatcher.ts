import { dispatchOutboxEvents } from "./outbox.service";
import { logger } from "../../common/utils/logger";

let dispatcherInterval: NodeJS.Timeout | null = null;
let isDispatching = false;

/**
 * Trigger an immediate dispatch tick (non-blocking)
 */
export function triggerOutboxDispatchNow(): void {
  setImmediate(async () => {
    if (isDispatching) return;
    isDispatching = true;
    try {
      await dispatchOutboxEvents();
    } catch (err: any) {
      logger.warn("[OutboxDispatcher] Immediate dispatch error: " + err.message);
    } finally {
      isDispatching = false;
    }
  });
}

/**
 * Starts periodic background polling of the outbox table
 */
export function startOutboxDispatcher(intervalMs = 3000): void {
  if (dispatcherInterval) return;

  dispatcherInterval = setInterval(async () => {
    if (isDispatching) return;
    isDispatching = true;
    try {
      await dispatchOutboxEvents();
    } catch (err: any) {
      logger.warn("[OutboxDispatcher] Periodic poll error: " + err.message);
    } finally {
      isDispatching = false;
    }
  }, intervalMs);

  dispatcherInterval.unref();
  logger.info("outbox_dispatcher_started");
}

/**
 * Stops periodic outbox polling
 */
export function stopOutboxDispatcher(): void {
  if (dispatcherInterval) {
    clearInterval(dispatcherInterval);
    dispatcherInterval = null;
    logger.info("outbox_dispatcher_stopped");
  }
}
