import { MESSAGE_TYPES, Message, DownloadLink } from '@/lib/types';
import logger from '@/lib/logger';

/**
 * Extracts the game title from the FitGirl page.
 * @returns The extracted game title, or undefined if not found.
 */
function extractGameTitle(): string | undefined {
  const gameTitle = document.querySelector('h3 strong');
  return Array.from(gameTitle?.childNodes ?? [])
    .find((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())
    ?.textContent?.trim();
}

function getMultipartPart(filename: string): { prefix: string; part: number } | undefined {
  const match = /^(.*?\.part)(\d+)(\.rar)$/i.exec(filename);
  if (!match) {
    return undefined;
  }

  return { prefix: `${match[1]}${match[3]}`, part: Number(match[2]) };
}

/**
 * Selects the primary parts of a multipart download.
 * @param links The download links to process.
 * @returns The updated download links with the primary parts selected.
 */
function selectPrimaryParts(links: DownloadLink[]): DownloadLink[] {
  const parts = links.map((link) => getMultipartPart(link.filename));
  const primaryPrefix = parts.find((part) => part?.part === 1)?.prefix;
  if (!primaryPrefix) {
    return links;
  }

  const availableParts = new Set<number>();
  for (const part of parts) {
    if (part?.prefix === primaryPrefix) {
      availableParts.add(part.part);
    }
  }
  let lastConsecutivePart = 1;
  while (availableParts.has(lastConsecutivePart + 1)) {
    lastConsecutivePart += 1;
  }

  return links.map((link, index) => {
    const part = parts[index];
    return {
      ...link,
      selected: part?.prefix === primaryPrefix && part.part <= lastConsecutivePart,
    };
  });
}

/**
 * Extracts the page details, including the game title and download links.
 * @returns An object containing the extracted game title and download links.
 */
function extractPageDetails(): { title: string; links: DownloadLink[] } {
  const isDownloadHost = (anchor: HTMLAnchorElement): boolean => {
    const hostname = new URL(anchor.href).hostname;
    return hostname === 'fuckingfast.co' || hostname.endsWith('.fuckingfast.co');
  };

  const anchors = Array.from(document.querySelectorAll<HTMLAnchorElement>('.su-spoiler a[href], ul a[href]')).filter(
    isDownloadHost,
  );

  const title = extractGameTitle() ?? '';
  const links = anchors.map((anchor): DownloadLink => {
    const url = new URL(anchor.href);
    const id = url.pathname.split('/').filter(Boolean).pop() ?? anchor.href;
    let filename = anchor.textContent?.trim() ?? '';

    if (url.hash) {
      try {
        filename = decodeURIComponent(url.hash.slice(1));
      } catch {
        filename = url.hash.slice(1);
      }
    }

    return { id, url: anchor.href, filename, selected: true };
  });

  return { title, links: selectPrimaryParts(links) };
}

function init() {
  const handleMessage: Parameters<typeof chrome.runtime.onMessage.addListener>[0] = (
    message: Message,
    _sender,
    sendResponse,
  ) => {
    switch (message.type) {
      case MESSAGE_TYPES.GET_GAME_TITLE:
        sendResponse({ title: extractGameTitle() });
        break;
      case MESSAGE_TYPES.EXTRACT_LINKS:
        sendResponse(extractPageDetails());
        break;
    }
  };

  const initialTitle = extractGameTitle();
  if (initialTitle) {
    void chrome.runtime
      .sendMessage({ type: MESSAGE_TYPES.PAGE_TITLE_UPDATED, title: initialTitle } satisfies Message)
      .catch((error: unknown) => {
        logger.error('Content', 'Could not publish the current FitGirl title:', error);
      });
  }

  chrome.runtime.onMessage.addListener(handleMessage);
}

const isHomePage = window.location.origin === 'https://fitgirl-repacks.site' && window.location.pathname === '/';

if (!isHomePage) init();
