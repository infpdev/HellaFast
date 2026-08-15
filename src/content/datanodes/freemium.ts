import logger from '@/lib/logger';
import { MESSAGE_TYPES } from '@/lib/types';

/**
 * Skips the initial 5s wait and submits the download form to proceed to the next step.
 */
function skipToNextStep() {
  const unlockEvent = new CustomEvent('dn:scan-forced');
  document.dispatchEvent(unlockEvent);

  const button = document.querySelector<HTMLButtonElement>('#downloadReveal #method_free');

  if (!button) {
    logger.content('[DataNodes] Continue button not found.');
  } else {
    const form = button.form;

    if (!form) {
      logger.content('[DataNodes] Download form not found.');
    } else {
      button.disabled = false;
      HTMLFormElement.prototype.requestSubmit.call(form, button);
      logger.content('[DataNodes] Unlock event dispatched. Form submitted.');
    }
  }
}

/**
 * Automatically downloads the file from DataNodes if the Auto Download feature is enabled.
 * @returns {Promise<void>} A promise that resolves when the download attempt is complete.
 */
async function StartDownload(): Promise<void> {
  function captureDownload(): void {
    const originalFetch = window.fetch;

    window.fetch = async function (input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
      const requestedUrl = input instanceof Request ? input.url : input.toString();
      const requestMethod = init?.method ?? (input instanceof Request ? input.method : 'GET');

      const isDownloadRequest =
        new URL(requestedUrl, location.href).pathname === '/download' &&
        requestMethod.toUpperCase() === 'POST' &&
        new URL(requestedUrl, location.href).hostname === 'datanodes.to';

      const response = await originalFetch.call(this, input, init);

      if (!isDownloadRequest || !response.ok) {
        return response;
      }

      try {
        const data = (await response.clone().json()) as { url?: string };

        if (!data.url) {
          throw new Error('Download URL missing from response.');
        }

        const directUrl = decodeURIComponent(data.url);
        const filename = document.querySelector<HTMLHeadingElement>('h1.dl-fname')?.title;

        if (!filename) {
          throw new Error('Download filename not found.');
        }

        logger.content('[DataNodes] Download URL captured:', directUrl);

        window.postMessage(
          {
            namespace: 'HELLAFAST',
            type: MESSAGE_TYPES.DOWNLOAD_AND_CLOSE,
            payload: {
              url: directUrl,
              filename,
            },
          },
          '*',
        );

        const modifiedData = { ...data, url: '' };

        const headers = new Headers(response.headers);
        headers.delete('content-length');
        headers.delete('content-encoding');

        return new Response(JSON.stringify(modifiedData), {
          status: response.status,
          statusText: response.statusText,
          headers,
        });
      } catch (error) {
        logger.error('Content', '[DataNodes] Could not process download response:', error);
      }

      return response;
    };
  }

  function waitForTurnstile(): Promise<void> {
    return new Promise((resolve) => {
      const check = () => {
        const token = document.querySelector<HTMLInputElement>('input[name="cf-turnstile-response"]')?.value;

        if (token?.trim()) {
          logger.content('[DataNodes] Turnstile token detected.');
          originalSetTimeout(() => {
            observer.disconnect();
            resolve();
          }, 200);
          return;
        }

        originalSetTimeout(check, 100);
      };

      const observer = new MutationObserver(check);

      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
      });

      check();
    });
  }

  async function handleDownloadButton() {
    if (isWaiting) return;

    const button = document.querySelector<HTMLButtonElement>('button[data-dl-free]');

    if (!button || button.disabled) return;

    isWaiting = true;
    observer.disconnect();

    await waitForTurnstile();

    const currentButton = document.querySelector<HTMLButtonElement>('button[data-dl-free]');

    if (currentButton && !currentButton.disabled) {
      captureDownload();

      originalSetTimeout(() => {
        currentButton.click();
        logger.content('[DataNodes] Turnstile response received. Download clicked.');
      }, 200);
    }
  }

  await waitForBridge();
  const allowed = await checkAutoDownload();

  if (!allowed) {
    logger.error('Content', '[DataNodes] Auto Download disabled. Skipping download attempt.');
    return;
  }

  const observer = new MutationObserver(() => {
    void handleDownloadButton();
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });

  // Handle the case where the button already exists.
  void handleDownloadButton();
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

    logger.content('[DataNodes] Checking if Auto Download is allowed...');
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

function init() {
  window.setTimeout = ((callback: TimerHandler, delay?: number, ...args: unknown[]) => {
    return originalSetTimeout(callback, (delay ?? 0) / 1000, ...args);
  }) as typeof window.setTimeout;

  logger.content('[DataNodes] Timer acceleration enabled.');

  skipToNextStep();
  StartDownload();
}

let isWaiting = false;
const originalSetTimeout = window.setTimeout;

void init();
