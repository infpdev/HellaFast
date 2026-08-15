import { MESSAGE_TYPES, AutoDownloadResponse, Message } from '@/lib/types';
import logger from '@/lib/logger';
import { sendToBackground, sendToContent } from '@/lib/messaging';

const NAMESPACE = 'HELLAFAST';

interface PageMessage {
  namespace: typeof NAMESPACE;
  type: string;
  payload?: unknown;
  source?: string;
}

let interceptorReady = false;
let backgroundNotified = false;

/**
 * Notifies the background script that both the bridge and interceptor are ready.
 */
function notifyBackgroundIfReady() {
  if (!interceptorReady || backgroundNotified) return;

  logger.content('Both scripts ready. Notifying background.');

  backgroundNotified = true;

  void chrome.runtime
    .sendMessage({
      type: MESSAGE_TYPES.FF_PAGE_READY,
    } satisfies Message)
    .then((response) => {
      logger.content('Background response:', response);
    })
    .catch((error) => {
      logger.error('Content', 'Could not notify background:', error);
      backgroundNotified = false;
    });
}

/**
 * Checks with the background script if Auto Download is allowed.
 * @returns A promise that resolves to true if Auto Download is allowed, false otherwise.
 */
export async function checkAutoDownload(): Promise<boolean> {
  try {
    const response = (await sendToBackground({
      type: MESSAGE_TYPES.CHECK_AUTO_DOWNLOAD,
    })) as AutoDownloadResponse;

    return response?.allowed === true;
  } catch (error) {
    logger.error('Content', 'Auto Download check failed:', error);
    return false;
  }
}

/**
 * Forwards the extracted link result to the background script and waits for acknowledgment.
 * @param payload The extracted link data to forward.
 */
async function forwardExtractedResult(
  payload: Extract<Message, { type: MESSAGE_TYPES.LINK_EXTRACTED }>,
): Promise<void> {
  try {
    const response = await chrome.runtime.sendMessage(payload);

    if (
      response?.type !== MESSAGE_TYPES.LINK_EXTRACTED_ACK ||
      response.taskId !== payload.taskId ||
      response.id !== payload.id
    ) {
      throw new Error(`Background did not acknowledge extraction: ${payload.id}`);
    }

    sendToContent(MESSAGE_TYPES.LINK_EXTRACTED_ACK, {
      type: MESSAGE_TYPES.LINK_EXTRACTED_ACK,
      taskId: payload.taskId,
      id: payload.id,
    });
  } catch (error) {
    console.error('[HF Bridge] Could not persist extracted link:', error);
  }
}

// Background → Bridge → Interceptor
const handleBackgroundMessage: Parameters<typeof chrome.runtime.onMessage.addListener>[0] = (message: Message) => {
  switch (message.type) {
    case MESSAGE_TYPES.INTERCEPTOR_READY:
      logger.content('Interceptor reported ready.');
      interceptorReady = true;
      notifyBackgroundIfReady();
      break;
    case MESSAGE_TYPES.START_EXTRACTION:
    case MESSAGE_TYPES.STOP_EXTRACTION:
      sendToContent(message.type, message);
      break;
  }
};

// Interceptor → Bridge → Background
function handleInterceptorMessage(event: MessageEvent<PageMessage>): void {
  if (event.data?.source === 'cloudflare-challenge') {
    return;
  }

  if (event.source !== window || event.data?.namespace !== NAMESPACE) {
    logger.content('Ignoring message: source or namespace mismatch');
    return;
  }

  const { type, payload } = event.data;

  switch (type) {
    // Background → Bridge → Interceptor
    case MESSAGE_TYPES.CHECK_AUTO_DOWNLOAD: {
      void checkAutoDownload().then((allowed) => {
        sendToContent(MESSAGE_TYPES.CHECK_AUTO_DOWNLOAD_RESULT, { allowed });
      });
      break;
    }
    // Interceptor → Bridge → Background
    case MESSAGE_TYPES.INTERCEPTOR_READY:
      logger.content('INTERCEPTOR_READY received.');
      interceptorReady = true;
      notifyBackgroundIfReady();
      break;
    case MESSAGE_TYPES.LINK_EXTRACTED: {
      const data = payload as Extract<Message, { type: MESSAGE_TYPES.LINK_EXTRACTED }>;
      void forwardExtractedResult(data);
      break;
    }
    case MESSAGE_TYPES.LINK_FAILED: {
      const data = payload as Extract<Message, { type: MESSAGE_TYPES.LINK_FAILED }>;
      sendToBackground({ ...data, type });
      break;
    }
    case MESSAGE_TYPES.EXTRACTION_COMPLETE: {
      const data = payload as Extract<Message, { type: MESSAGE_TYPES.EXTRACTION_COMPLETE }>;
      sendToBackground({ ...data, type });
      break;
    }
    case MESSAGE_TYPES.DOWNLOAD_AND_CLOSE: {
      const data = payload as Extract<Message, { type: MESSAGE_TYPES.DOWNLOAD_AND_CLOSE }>;
      sendToBackground({ ...data, type });
      break;
    }
    default:
      logger.content('Ignoring message: unrecognized type', type);
      break;
  }
}

document.documentElement.dataset.hellafastBridgeReady = 'true';

if (document.documentElement.dataset.hellafastInterceptorReady === 'true') {
  logger.content('Interceptor was already ready.');
  interceptorReady = true;
  notifyBackgroundIfReady();
}

chrome.runtime.onMessage.addListener(handleBackgroundMessage);
window.addEventListener('message', handleInterceptorMessage);
logger.content('Bridge loaded.');
