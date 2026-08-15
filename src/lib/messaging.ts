import { Message } from '@/lib/types';

const NAMESPACE = 'HELLAFAST';

interface PageMessage {
  namespace: typeof NAMESPACE;
  type: string;
  payload?: unknown;
  source?: string;
}

export function sendToBackground(message: Message): Promise<unknown> {
  return chrome.runtime.sendMessage(message);
}

export function sendToContent(type: PageMessage['type'], payload: PageMessage['payload']): void {
  window.postMessage(
    {
      namespace: NAMESPACE,
      type,
      payload,
    } satisfies PageMessage,
    window.location.origin,
  );
}

export function sendToTab<M extends Message>(tabId: number, message: M): Promise<void> {
  return chrome.tabs.sendMessage(tabId, message);
}

export function requestTabMessage<R>(tabId: number, message: Message): Promise<R> {
  return chrome.tabs.sendMessage(tabId, message);
}
