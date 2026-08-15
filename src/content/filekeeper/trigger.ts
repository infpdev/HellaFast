import logger from '@/lib/logger';
import { MESSAGE_TYPES } from '@/lib/types';

/**
 * Automatically downloads the file from FileKeeper if the file_code cookie is present.
 * @returns {Promise<void>} A promise that resolves when the download attempt is complete.
 */
// function autoDownloadFK(): Promise<void> {
//   return new Promise((resolve, reject) => {
//     const cookie = document.cookie.split('; ').find((entry) => entry.startsWith('file_code='));

//     const id = cookie ? decodeURIComponent(cookie.substring('file_code='.length)) : null;

//     if (!id) {
//       logger.content('[FileKeeper] file_code cookie not found.');
//       resolve();
//       return;
//     }

//     logger.content(`[FileKeeper] Cookie ID detected: ${id}`);

//     const body = new URLSearchParams({
//       op: 'download2',
//       id,
//       rand: '',
//       referer: 'https://fitgirl-repacks.site/',
//       method_free: 'Free download',
//       down_direct: '1',
//     });

//     fetch('/download', {
//       method: 'POST',
//       credentials: 'same-origin',
//       headers: {
//         'Content-Type': 'application/x-www-form-urlencoded',
//       },
//       body,
//     })
//       .then(() => {
//         logger.content(`[FileKeeper] POST sent: ${id}`);
//         resolve();
//       })
//       .catch((error: unknown) => {
//         logger.error('Content', `[FileKeeper] POST failed: ${id}`, error);
//         reject(error);
//       });
//   });
// }

/**
 * Automatically downloads the file from FileKeeper if the Auto Download feature is enabled.
 * @returns {Promise<void>} A promise that resolves when the download attempt is complete.
 */
async function autoDownloadFK(): Promise<void> {
  const countdownElement = await waitForElement<HTMLElement>('#download-countdown');

  const fields: Record<string, string> = {
    op: 'download2',
    id: countdownElement.getAttribute('data-code') || '',
    rand: countdownElement.getAttribute('data-rand') || '',
    referer: countdownElement.getAttribute('data-referer') || '',
    method_free: countdownElement.getAttribute('data-method') || 'Free download',
    down_direct: '1',
  };

  const hasPassword = countdownElement.getAttribute('data-has-password') === 'true';

  if (hasPassword) {
    const password = document.getElementById('file-password') as HTMLInputElement | null;

    if (!password?.value) {
      logger.content('[FileKeeper] Password required.');
      return;
    }

    fields.password = password.value;
  }

  const form = document.createElement('form');
  form.method = 'POST';
  form.action = '';
  form.style.display = 'none';

  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }

  document.body.appendChild(form);
  logger.content('[FileKeeper] Submitting download request...');
  form.submit();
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

function waitForElement<T extends Element>(selector: string): Promise<T> {
  return new Promise((resolve) => {
    const existing = document.querySelector<T>(selector);

    if (existing) {
      resolve(existing);
      return;
    }

    const observer = new MutationObserver(() => {
      const element = document.querySelector<T>(selector);

      if (element) {
        observer.disconnect();
        resolve(element);
      }
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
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

async function init() {
  await waitForBridge();

  const allowed = await checkAutoDownload();

  if (!allowed) {
    logger.error('Content', '[FileKeeper] Auto Download disabled. Skipping download attempt.');
    return;
  }

  await autoDownloadFK();
}

void init();
