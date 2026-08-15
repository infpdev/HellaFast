import logger from '@/lib/logger';
import {
  DownloadLink,
  ExtractionOptions,
  ExtractionResult,
  HtmxApi,
  MESSAGE_TYPES,
  PendingAcknowledgement,
  PendingExtraction,
} from '@/lib/types';

const NAMESPACE = 'HELLAFAST';

interface PageMessage {
  namespace: typeof NAMESPACE;
  type: string;
  payload?: unknown;
}

let activeTaskId: string | null = null;

let reportChain: Promise<void> = Promise.resolve();
let pendingExtraction: PendingExtraction | null = null;
const pendingAcknowledgements = new Map<string, PendingAcknowledgement>();

const concurrentExtractions = new Map<string, PendingExtraction>();
const concurrentXhrs = new Map<XMLHttpRequest, PendingExtraction>();

const cancelledTasks = new Set<string>();

// =============================================================
// Sequential Extraction Logic
// =============================================================

function getResultKey(taskId: string, id: string): string {
  return `${taskId}:${id}`;
}

async function waitForHtmx(timeout = 15000): Promise<HtmxApi> {
  const start = Date.now();

  while (Date.now() - start < timeout) {
    const htmx = (window as Window & { htmx?: HtmxApi }).htmx;

    if (htmx) {
      return htmx;
    }

    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  throw new Error('HTMX did not load in time.');
}

/**
 * Starts the extraction process for a list of download links.
 * @param taskId The unique identifier for the extraction task.
 * @param links The list of download links to extract.
 * @param options The extraction options, including mode and concurrency.
 */
async function startExtraction(taskId: string, links: DownloadLink[], options: ExtractionOptions): Promise<void> {
  logger.content('Received extraction request:', {
    taskId,
    linkCount: links.length,
    activeTaskId,
    links: links.map((link) => link.id),
  });

  if (activeTaskId) {
    logger.warn('Content', 'Cannot start extraction. Another task is already running:', activeTaskId);
    return;
  }

  activeTaskId = taskId;
  cancelledTasks.delete(taskId);

  logger.content(`Starting extraction of ${links.length} links.`, taskId);

  try {
    if (options.mode === 'concurrent') {
      await extractConcurrently(taskId, links, options.concurrency ?? 3);
    } else {
      for (let i = 0; i < links.length; i++) {
        const link = links[i];

        logger.content(`Loop ${i + 1}/${links.length}:`, {
          taskId,
          id: link.id,
          activeTaskId,
        });

        if (activeTaskId !== taskId) {
          logger.warn('Content', 'Extraction stopped before processing link:', link.id);
          break;
        }

        try {
          logger.content(`[${i + 1}/${links.length}] Requesting direct URL:`, link.id);

          const directUrl = await triggerGo(taskId, link.id);

          logger.content(`[${i + 1}/${links.length}] Successfully extracted:`, {
            id: link.id,
            directUrl,
          });
        } catch (error) {
          if (activeTaskId !== taskId) {
            logger.warn('Content', 'Extraction cancelled while processing:', link.id);
            break;
          }

          logger.error('Content', `[${i + 1}/${links.length}] Failed to extract:`, {
            id: link.id,
            error,
          });

          window.postMessage(
            {
              namespace: NAMESPACE,
              type: MESSAGE_TYPES.LINK_FAILED,
              payload: {
                type: MESSAGE_TYPES.LINK_FAILED,
                taskId,
                id: link.id,
                error: error instanceof Error ? error.message : String(error),
              },
            },
            '*',
          );
        }

        logger.content(`Loop ${i + 1}/${links.length} finished.`);
      }
    }
  } catch (error) {
    logger.error('Content', 'Unexpected extraction error:', error);
  } finally {
    logger.content('Extraction loop exited:', {
      taskId,
      activeTaskId,
    });

    if (activeTaskId === taskId) {
      activeTaskId = null;

      logger.content('Sending EXTRACTION_COMPLETE:', taskId);

      await reportChain;

      window.postMessage(
        {
          namespace: NAMESPACE,
          type: MESSAGE_TYPES.EXTRACTION_COMPLETE,
          payload: {
            type: MESSAGE_TYPES.EXTRACTION_COMPLETE,
            taskId,
          },
        },
        '*',
      );
    } else {
      logger.content('Skipping EXTRACTION_COMPLETE because task is no longer active.');
    }
  }
}

/**
 * Triggers the extraction of a direct download URL for a given link ID.
 * @param taskId The unique identifier for the extraction task.
 * @param id The unique identifier for the download link.
 * @returns A promise that resolves with the direct download URL.
 */
async function triggerGo(taskId: string, id: string): Promise<string> {
  const htmx = await waitForHtmx();

  if (pendingExtraction) {
    throw new Error('Another extraction request is already running.');
  }

  return new Promise<string>((resolve, reject) => {
    const pending: PendingExtraction = {
      taskId,
      id,
      resolve,
      reject,
      timeout: undefined as unknown as ReturnType<typeof setTimeout>,
    };

    pendingExtraction = pending;

    pending.timeout = setTimeout(() => {
      if (pendingExtraction === pending) {
        pendingExtraction = null;
      }

      reject(new Error(`Extraction timed out for ${id}.`));
    }, 15000);

    void htmx
      .ajax('POST', `/f/${encodeURIComponent(id)}/go`, {
        source: document.body,
        target: document.body,
        swap: 'none',
      })
      .catch((error: unknown) => {
        clearTimeout(pending.timeout);

        if (pendingExtraction === pending) {
          pendingExtraction = null;
        }

        reject(error instanceof Error ? error : new Error(String(error)));
      });
  });
}

/**
 * Cancels the ongoing extraction process for a given task ID.
 * @param taskId The unique identifier for the extraction task to cancel.
 */
function cancelExtraction(taskId: string): void {
  if (activeTaskId !== taskId) return;

  logger.content('Extraction cancelled:', taskId);

  cancelledTasks.add(taskId);
  activeTaskId = null;
}

// =============================================================
// Concurrent Extraction Logic
// =============================================================

function getConcurrentKey(taskId: string, id: string): string {
  return `${taskId}:${id}`;
}

/**
 * Extracts a list of download links concurrently.
 * @param taskId The unique identifier for the extraction task.
 * @param links The list of download links to extract.
 * @param concurrency The number of concurrent extractions to perform.
 * @returns A promise that resolves when all extractions are complete.
 */
async function extractConcurrently(taskId: string, links: DownloadLink[], concurrency = 3): Promise<void> {
  let nextIndex = 0;

  const worker = async (): Promise<void> => {
    while (activeTaskId === taskId) {
      const index = nextIndex++;

      if (index >= links.length) return;

      const link = links[index];

      try {
        logger.content('Concurrent extraction started:', link.id);

        const directUrl = await triggerGoConcurrent(taskId, link.id);

        if (activeTaskId !== taskId) return;

        logger.content('Concurrent extraction succeeded:', link.id);

        void reportExtractionResult({
          taskId,
          id: link.id,
          directUrl,
        }).catch((error) => {
          logger.error('Content', 'Failed to report concurrent result:', {
            id: link.id,
            error,
          });
        });
      } catch (error) {
        if (activeTaskId !== taskId) return;

        logger.error('Content', 'Concurrent extraction failed:', {
          id: link.id,
          error,
        });

        window.postMessage(
          {
            namespace: NAMESPACE,
            type: MESSAGE_TYPES.LINK_FAILED,
            payload: {
              type: MESSAGE_TYPES.LINK_FAILED,
              taskId,
              id: link.id,
              error: error instanceof Error ? error.message : String(error),
            },
          },
          '*',
        );
      }
    }
  };

  const workerCount = Math.min(Math.max(1, Math.floor(concurrency)), links.length);

  await Promise.all(Array.from({ length: workerCount }, () => worker()));
}

/**
 * Triggers the extraction of a direct download URL for a given link ID in concurrent mode.
 * @param taskId The unique identifier for the extraction task.
 * @param id The unique identifier for the download link.
 * @returns A promise that resolves with the direct download URL.
 */
async function triggerGoConcurrent(taskId: string, id: string): Promise<string> {
  if (activeTaskId !== taskId) {
    throw new Error('Extraction cancelled.');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(`/f/${encodeURIComponent(id)}/go`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        Accept: '*/*',
        'Content-Type': 'application/x-www-form-urlencoded',
        'HX-Request': 'true',
        'HX-Current-URL': location.href,
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Request failed for ${id}: HTTP ${response.status}`);
    }

    const directUrl = response.headers.get('HX-Redirect');

    if (!directUrl?.startsWith('https://dl.fuckingfast.co/dl/')) {
      throw new Error(`Missing or invalid HX-Redirect for ${id}.`);
    }

    if (activeTaskId !== taskId) {
      throw new Error('Extraction cancelled.');
    }

    return directUrl;
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error(`Extraction timed out for ${id}.`);
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Reports the extraction result to the background script and waits for acknowledgment.
 * @param result The extraction result containing taskId, id, and directUrl.
 * @returns A promise that resolves when the result is acknowledged by the background script.
 */
function reportExtractionResult(result: ExtractionResult): Promise<void> {
  const key = getResultKey(result.taskId, result.id);

  const report = reportChain.then(
    () =>
      new Promise<void>((resolve, reject) => {
        if (cancelledTasks.has(result.taskId)) {
          throw new Error('Extraction cancelled.');
        }

        const timeout = setTimeout(() => {
          pendingAcknowledgements.delete(key);
          reject(new Error(`Background acknowledgement timed out for ${result.id}.`));
        }, 15000);

        pendingAcknowledgements.set(key, {
          resolve,
          reject,
          timeout,
        });

        window.postMessage(
          {
            namespace: NAMESPACE,
            type: MESSAGE_TYPES.LINK_EXTRACTED,
            payload: {
              type: MESSAGE_TYPES.LINK_EXTRACTED,
              ...result,
            },
          },
          '*',
        );
      }),
  );

  // Keep the chain usable if one result fails to persist.
  reportChain = report.catch((error) => {
    logger.error('Content', 'Could not report extraction result:', error);
  });

  return report;
}

function cleanupConcurrentExtraction(pending: PendingExtraction): void {
  clearTimeout(pending.timeout);

  const key = getConcurrentKey(pending.taskId, pending.id);

  if (concurrentExtractions.get(key) === pending) {
    concurrentExtractions.delete(key);
  }

  if (pending.xhr) {
    concurrentXhrs.delete(pending.xhr);
  }
}

/**
 * Automatically triggers the download for the current FuckingFast file page if Auto Download is allowed.
 */
async function autoDownloadFF(): Promise<void> {
  const filename = decodeURIComponent(location.hash.slice(1));
  const id = location.pathname.split('/').filter(Boolean).pop();

  if (!id) {
    logger.content('[FuckingFast] Could not extract file ID.');
    return;
  }

  try {
    logger.content(`[FuckingFast] Triggering automatic download: ${id}`);

    const response = await fetch(`/f/${encodeURIComponent(id)}/go`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        Accept: '*/*',
        'Content-Type': 'application/x-www-form-urlencoded',
        'HX-Request': 'true',
        'HX-Current-URL': location.href,
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const directUrl = response.headers.get('HX-Redirect');

    if (!directUrl?.startsWith('https://dl.fuckingfast.co/dl/')) {
      throw new Error('Missing or invalid download URL.');
    }

    logger.content(`[FuckingFast] Direct URL extracted: ${id}`);

    window.postMessage(
      {
        namespace: NAMESPACE,
        type: MESSAGE_TYPES.DOWNLOAD_AND_CLOSE,
        payload: {
          url: directUrl,
          filename,
        },
      },
      '*',
    );
  } catch (error) {
    logger.content('[FuckingFast] Automatic download failed:', error);
  }
}

function checkAutoDownload(): Promise<boolean> {
  return new Promise((resolve) => {
    const handleResponse = (event: MessageEvent) => {
      if (
        event.source !== window ||
        event.data?.namespace !== 'HELLAFAST' ||
        event.data?.type !== MESSAGE_TYPES.CHECK_AUTO_DOWNLOAD_RESULT
      ) {
        return;
      }

      window.removeEventListener('message', handleResponse);
      resolve(event.data.payload?.allowed === true);
    };

    logger.content('[FileKeeper] Checking if Auto Download is allowed...');
    window.addEventListener('message', handleResponse);

    window.postMessage(
      {
        namespace: 'HELLAFAST',
        type: MESSAGE_TYPES.CHECK_AUTO_DOWNLOAD,
      },
      '*',
    );
  });
}

/**
 * Handles the htmx:beforeOnLoad event to capture direct download URLs from XMLHttpRequests.
 * @param event The htmx:beforeOnLoad event.
 */
function handleHtmxBeforeOnLoad(event: Event): void {
  const detail = (event as CustomEvent).detail;
  const xhr = detail?.xhr as XMLHttpRequest | undefined;

  if (!xhr) return;

  const directUrl = xhr.getResponseHeader('HX-Redirect');

  if (!directUrl?.startsWith('https://dl.fuckingfast.co/dl/')) {
    return;
  }

  const sequentialPending = pendingExtraction;

  if (sequentialPending?.xhr === xhr) {
    event.preventDefault();

    clearTimeout(sequentialPending.timeout);
    pendingExtraction = null;

    logger.content('Captured direct download URL:', {
      id: sequentialPending.id,
      directUrl,
    });

    void reportExtractionResult({
      taskId: sequentialPending.taskId,
      id: sequentialPending.id,
      directUrl,
    }).catch((error) => {
      logger.error('Content', 'Failed to report extracted link:', error);
    });

    sequentialPending.resolve(directUrl);
    return;
  }

  // Concurrent request handling
  const concurrentPending = concurrentXhrs.get(xhr);

  if (!concurrentPending) return;

  event.preventDefault();

  cleanupConcurrentExtraction(concurrentPending);

  logger.content('Captured concurrent direct download URL:', {
    id: concurrentPending.id,
    directUrl,
  });

  concurrentPending.resolve(directUrl);
}

/**
 * Handles the htmx:beforeRequest event to track XMLHttpRequests for extraction.
 * @param event The htmx:beforeRequest event.
 */
function handleHtmxBeforeRequest(event: Event): void {
  const detail = (event as CustomEvent).detail;
  const xhr = detail?.xhr as XMLHttpRequest | undefined;
  const path = detail?.requestConfig?.path;

  logger.content(`beforeRequest | path=${path} | xhr=${!!xhr}`);

  if (!xhr || !path) return;

  const sequentialPending = pendingExtraction;

  if (sequentialPending && path === `/f/${encodeURIComponent(sequentialPending.id)}/go`) {
    sequentialPending.xhr = xhr;
    return;
  }

  // Additional concurrent request tracking
  for (const pending of concurrentExtractions.values()) {
    if (path === `/f/${encodeURIComponent(pending.id)}/go`) {
      logger.content(`MATCHED | id=${pending.id}`);
      pending.xhr = xhr;
      concurrentXhrs.set(xhr, pending);
      return;
    }
  }
}

function handleBridgeMessage(event: MessageEvent<PageMessage>): void {
  if (event.source !== window || event.data?.namespace !== NAMESPACE) {
    return;
  }

  switch (event.data.type) {
    case MESSAGE_TYPES.START_EXTRACTION: {
      logger.content('START_EXTRACTION message received:', event.data.payload);

      const payload = event.data.payload as {
        taskId: string;
        links: DownloadLink[];
        options: ExtractionOptions;
      };

      void startExtraction(payload.taskId, payload.links, payload.options);
      break;
    }
    case MESSAGE_TYPES.STOP_EXTRACTION: {
      const payload = event.data.payload as { taskId: string };

      cancelExtraction(payload.taskId);
      break;
    }
    case MESSAGE_TYPES.LINK_EXTRACTED_ACK: {
      const payload = event.data.payload as {
        taskId: string;
        id: string;
      };

      const key = getResultKey(payload.taskId, payload.id);
      const pending = pendingAcknowledgements.get(key);

      if (pending) {
        clearTimeout(pending.timeout);
        pendingAcknowledgements.delete(key);
        pending.resolve();

        logger.content('Background acknowledged extraction:', payload.id);
      }
      break;
    }
  }
}

function waitForBridge(): Promise<void> {
  return new Promise((resolve) => {
    const isReady = () => document.documentElement.dataset.hellafastBridgeReady === 'true';

    if (isReady()) {
      resolve();
      return;
    }

    const observer = new MutationObserver(() => {
      if (isReady()) {
        observer.disconnect();
        resolve();
      }
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-hellafast-bridge-ready'],
    });
  });
}

async function init() {
  document.documentElement.dataset.hellafastInterceptorReady = 'true';

  logger.content('Interceptor script loaded.');

  await waitForBridge();

  logger.content('Bridge ready. Sending INTERCEPTOR_READY.');

  window.postMessage(
    {
      namespace: NAMESPACE,
      type: MESSAGE_TYPES.INTERCEPTOR_READY,
    },
    '*',
  );

  logger.content('INTERCEPTOR_READY sent.');

  const allowed = await checkAutoDownload();

  if (!allowed) {
    logger.error('Content', '[FuckingFast] Auto Download disabled. Skipping download attempt.');

    document.addEventListener('htmx:beforeOnLoad', handleHtmxBeforeOnLoad);
    document.addEventListener('htmx:beforeRequest', handleHtmxBeforeRequest);
    window.addEventListener('message', handleBridgeMessage);

    return;
  }

  await autoDownloadFF();
}

void init();
