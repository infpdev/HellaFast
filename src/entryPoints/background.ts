import logger from '@/lib/logger';
import { requestTabMessage, sendToTab } from '@/lib/messaging';
import { ExtractionMode, MESSAGE_TYPES, Message, PageDetails, PopupState } from '@/lib/types';

const STATE_STORAGE_KEY = 'fitgirlPopupState';
const PAGE_TITLE_STORAGE_KEY = 'fitgirlCurrentPageTitles';
const EXTRACTION_MODE_STORAGE_KEY = 'fitgirlExtractionMode';
const AUTO_DOWNLOAD_ENABLED_STORAGE_KEY = 'fitgirlAutoDownloadEnabled';
const AVAILABLE_UPDATE_VERSION_STORAGE_KEY = 'hellafastAvailableUpdateVersion';
const UPDATE_CHECK_ALARM_NAME = 'hellafast-update-check';
const UPDATE_CHECK_PERIOD_MINUTES = 60;
const VERSION_FILE_URL = 'https://raw.githubusercontent.com/infpdev/HellaFast/main/ver.json';
const DEFAULT_EXTRACTION_MODE: ExtractionMode = 'concurrent';
const DEFAULT_AUTO_DOWNLOAD_ENABLED = true;
const currentPageTitles = new Map<number, string>();

let popupState: PopupState | undefined;
let updateCheckPromise: Promise<void> | undefined;

interface PendingFileKeeperDownload {
  id: string;
  tabId: number;
}

const pendingFileKeeperDownloads = new Map<string, PendingFileKeeperDownload>();

const fileKeeperFilter = {
  urls: ['https://filekeeper.net/download'],
};

const fileKeeperRequests = new Map<string, { id: string; tabId: number }>();

const pageTitleCacheReady = chrome.storage.session.get(PAGE_TITLE_STORAGE_KEY).then((stored) => {
  const cachedTitles = stored[PAGE_TITLE_STORAGE_KEY] as Record<string, unknown> | undefined;
  for (const [tabId, title] of Object.entries(cachedTitles ?? {})) {
    if (typeof title === 'string') {
      currentPageTitles.set(Number(tabId), title);
    }
  }
});

// =============================================================
// FitGirl page detection and state management
// =============================================================

async function persistPageTitles(): Promise<void> {
  await chrome.storage.session.set({
    [PAGE_TITLE_STORAGE_KEY]: Object.fromEntries(currentPageTitles),
  });
}

function isFitGirlPage(pageUrl?: string): boolean {
  if (!pageUrl) {
    return false;
  }

  try {
    return new URL(pageUrl).hostname === 'fitgirl-repacks.site';
  } catch {
    return false;
  }
}

function isSamePage(firstUrl?: string, secondUrl?: string): boolean {
  if (!firstUrl || !secondUrl) {
    return false;
  }

  try {
    const first = new URL(firstUrl);
    const second = new URL(secondUrl);
    return first.origin === second.origin && first.pathname === second.pathname && first.search === second.search;
  } catch {
    return false;
  }
}

// =============================================================
// Popup state management
// =============================================================

function createEmptyState(tabId: number, pageUrl?: string): PopupState {
  return {
    tabId,
    ...(pageUrl ? { pageUrl } : {}),
    title: '',
    links: [],
    extraction: { status: 'idle', completed: 0, total: 0 },
  };
}

/**
 * Retrieves the current popup state from memory or storage.
 * @returns The current popup state, or undefined if not found.
 */
async function getState(): Promise<PopupState | undefined> {
  if (popupState) {
    return popupState;
  }

  const stored = await chrome.storage.local.get(STATE_STORAGE_KEY);
  popupState = stored[STATE_STORAGE_KEY] as PopupState | undefined;
  return popupState;
}

/**
 * Saves the current popup state to memory and storage.
 * @param state The popup state to save.
 */
async function saveState(state: PopupState): Promise<void> {
  popupState = state;
  await chrome.storage.local.set({ [STATE_STORAGE_KEY]: state });
}

/**
 * Retrieves the current extraction mode from storage.
 * @returns The current extraction mode, or the default mode if not set.
 */
async function getExtractionMode(): Promise<ExtractionMode> {
  const stored = await chrome.storage.local.get(EXTRACTION_MODE_STORAGE_KEY);
  const mode = stored[EXTRACTION_MODE_STORAGE_KEY];
  return mode === 'concurrent' || mode === 'sequential' ? mode : DEFAULT_EXTRACTION_MODE;
}

/**
 * Retrieves the current Auto Download setting from storage.
 * @returns True if Auto Download is enabled, false otherwise.
 */
async function getAutoDownloadEnabled(): Promise<boolean> {
  const stored = await chrome.storage.local.get(AUTO_DOWNLOAD_ENABLED_STORAGE_KEY);
  const enabled = stored[AUTO_DOWNLOAD_ENABLED_STORAGE_KEY];
  return typeof enabled === 'boolean' ? enabled : DEFAULT_AUTO_DOWNLOAD_ENABLED;
}

/**
 * Loads the FitGirl page links for the given tab ID, and saves the state to storage.
 * @param tabId The ID of the tab to load links from.
 * @returns The loaded popup state, or an error message if the links could not be loaded.
 */
async function loadPageLinks(tabId: number): Promise<unknown> {
  const previousState = await getState();

  if (previousState?.extraction.status === 'running') {
    const ffTabId = previousState.extraction.ffTabId;

    if (ffTabId !== undefined) {
      await chrome.tabs.remove(ffTabId).catch(() => {});
    }
  }

  const tab = await chrome.tabs.get(tabId);
  const initialState = createEmptyState(tabId, tab.url);
  await saveState(initialState);

  try {
    const details = await requestTabMessage<PageDetails>(tabId, {
      type: MESSAGE_TYPES.EXTRACT_LINKS,
    });
    const discoveredState: PopupState = {
      ...initialState,
      title: details.title,
      links: details.links.map((link) => ({ ...link, defaultSelected: link.selected })),
    };
    await saveState(discoveredState);

    return discoveredState.links.length
      ? { state: discoveredState }
      : { state: discoveredState, error: 'No FuckingFast links found. Open a FitGirl page first.' };
  } catch (error) {
    logger.error('BG', 'Could not request FitGirl links from the current page:', error);
    return { error: 'Could not read this page. Open a FitGirl page first.' };
  }
}

// =============================================================
// Update check
// =============================================================

async function performUpdateCheck(): Promise<void> {
  try {
    const response = await fetch(`${VERSION_FILE_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`Version check returned HTTP ${response.status}.`);
    }

    const versionInfo: unknown = await response.json();
    if (
      !versionInfo ||
      typeof versionInfo !== 'object' ||
      Array.isArray(versionInfo) ||
      Object.keys(versionInfo).length !== 1 ||
      !('ver' in versionInfo) ||
      typeof versionInfo.ver !== 'string' ||
      !/^\d+\.\d+\.\d+$/.test(versionInfo.ver)
    ) {
      throw new Error('Version file must contain only a valid "ver" field.');
    }

    const availableVersion = versionInfo.ver === chrome.runtime.getManifest().version ? undefined : versionInfo.ver;
    if (availableVersion) {
      await chrome.storage.local.set({ [AVAILABLE_UPDATE_VERSION_STORAGE_KEY]: availableVersion });
      logger.bg('HellaFast update available:', availableVersion);
    } else {
      await chrome.storage.local.remove(AVAILABLE_UPDATE_VERSION_STORAGE_KEY);
      logger.bg('HellaFast is up to date.');
    }
  } catch (error) {
    logger.error('BG', 'Could not check for HellaFast updates:', error);
  }
}

function checkForUpdate(): Promise<void> {
  if (!updateCheckPromise) {
    updateCheckPromise = performUpdateCheck().finally(() => {
      updateCheckPromise = undefined;
    });
  }
  return updateCheckPromise;
}

async function ensureUpdateCheckAlarm(): Promise<void> {
  const alarm = await chrome.alarms.get(UPDATE_CHECK_ALARM_NAME);
  if (!alarm) {
    await chrome.alarms.create(UPDATE_CHECK_ALARM_NAME, {
      periodInMinutes: UPDATE_CHECK_PERIOD_MINUTES,
    });
  }
}

async function getAvailableUpdateVersion(): Promise<string | undefined> {
  const stored = await chrome.storage.local.get(AVAILABLE_UPDATE_VERSION_STORAGE_KEY);
  const version = stored[AVAILABLE_UPDATE_VERSION_STORAGE_KEY];
  return typeof version === 'string' ? version : undefined;
}

// =============================================================
// FileKeeper download interception
// =============================================================

/**
 * Captures the "id" parameter from the POST request to filekeeper.
 * @param details The web request details containing the request body.
 */
function CaptureID(details: chrome.webRequest.WebRequestBodyDetails) {
  if (details.method !== 'POST') return;

  const id = details.requestBody?.formData?.id?.[0];

  if (!id) return;

  fileKeeperRequests.set(details.requestId, {
    id,
    tabId: details.tabId,
  });

  logger.bg('FileKeeper POST captured:', { id, tabId: details.tabId });
}

/**
 * Captures the redirect URL from the response to a filekeeper request, initiates the download, and closes the tab.
 * @param details The web request details containing the redirect URL.
 */
async function CaptureRedirects(details: chrome.webRequest.WebRedirectionResponseDetails) {
  if (!(await getAutoDownloadEnabled())) return;

  const request = fileKeeperRequests.get(details.requestId);

  if (!request) {
    logger.warn('BG', 'FileKeeper redirect received without a matching ID:', details.requestId);
    return;
  }

  const { id, tabId } = request;
  const directUrl = details.redirectUrl;

  fileKeeperRequests.delete(details.requestId);

  if (!directUrl.startsWith('https://')) {
    logger.warn('BG', 'Rejected non-HTTPS FileKeeper redirect:', { id, directUrl });
    return;
  }

  pendingFileKeeperDownloads.set(directUrl, { id, tabId });

  logger.bg(`FileKeeper redirect captured:`, { id });
}

function CaptureDownloads(item: chrome.downloads.DownloadItem) {
  const pending = pendingFileKeeperDownloads.get(item.finalUrl);

  logger.bg(`${new Date().toISOString()}: Download created:`, {
    downloadId: item.id,
    filename: item.filename,
    url: item.finalUrl,
  });

  if (!pending) return;

  pendingFileKeeperDownloads.delete(item.finalUrl);

  const { id, tabId } = pending;

  logger.bg('FileKeeper download detected:', { id, downloadId: item.id });

  if (tabId >= 0) {
    chrome.tabs.remove(tabId, () => {
      if (chrome.runtime.lastError) {
        logger.error('BG', 'Could not close FileKeeper tab:', {
          tabId,
          error: chrome.runtime.lastError.message,
        });
        return;
      }

      logger.bg('Closed FileKeeper tab:', { tabId });
    });
  }
}

/**
 * Handles errors that occur during a filekeeper.net/download request.
 * @param details The web request details containing the error information.
 */
function OnErrorOccurred(details: chrome.webRequest.WebResponseErrorDetails) {
  const request = fileKeeperRequests.get(details.requestId);

  if (request) {
    logger.error('BG', 'FileKeeper request failed:', {
      id: request.id,
      tabId: request.tabId,
      error: details.error,
    });
  }

  fileKeeperRequests.delete(details.requestId);
}

// =============================================================
// Event listeners and message handling
// =============================================================

async function handleMessage(message: Message, sender: chrome.runtime.MessageSender): Promise<unknown> {
  switch (message.type) {
    // =========================
    // BG <-> Popup messages
    // =========================

    case MESSAGE_TYPES.GET_UPDATE_STATUS: {
      if (updateCheckPromise) {
        await updateCheckPromise;
      }
      return { availableVersion: await getAvailableUpdateVersion() };
      // return { availableVersion: '1.0.1' };
    }

    // Returns the current extraction mode. Sequential or concurrent.
    case MESSAGE_TYPES.GET_EXTRACTION_MODE: {
      return { mode: await getExtractionMode() };
    }

    // Sets the current extraction mode. Sequential or concurrent.
    case MESSAGE_TYPES.SET_EXTRACTION_MODE: {
      logger.bg('Setting extraction mode to:', message.mode);
      await chrome.storage.local.set({ [EXTRACTION_MODE_STORAGE_KEY]: message.mode });
      return { mode: message.mode };
    }

    case MESSAGE_TYPES.GET_AUTO_DOWNLOAD: {
      return { enabled: await getAutoDownloadEnabled() };
    }

    case MESSAGE_TYPES.SET_AUTO_DOWNLOAD: {
      logger.bg('Setting Auto Download enabled:', message.enabled);
      await chrome.storage.local.set({ [AUTO_DOWNLOAD_ENABLED_STORAGE_KEY]: message.enabled });
      return { enabled: message.enabled };
    }

    // Returns the current FitGirl page's title.
    case MESSAGE_TYPES.GET_PAGE_TITLE: {
      await pageTitleCacheReady;
      return { title: currentPageTitles.get(message.tabId) ?? '' };
    }

    // Returns the current popup state, if it matches the requested tab ID and page URL.
    case MESSAGE_TYPES.GET_POPUP_STATE: {
      const state = await getState();
      if (!state) {
        return { state: undefined };
      }

      if (state.extraction.status === 'running') {
        return { state };
      }

      const tab = await chrome.tabs.get(message.tabId);
      if (state.tabId === message.tabId && (!state.pageUrl || isSamePage(state.pageUrl, tab.url))) {
        return { state };
      }

      if (state.extraction.status === 'cancelled') {
        if (!isFitGirlPage(tab.url)) {
          return { state };
        }
      }

      return {
        state: undefined,
      };
    }

    // Requests the current FitGirl page's links and returns them to the popup.
    case MESSAGE_TYPES.SHOW_FILES: {
      const state = await getState();
      if (state?.extraction.status === 'running') {
        return { state };
      }
      return loadPageLinks(message.tabId);
    }

    // Updates the selection state of a specific link in the popup.
    case MESSAGE_TYPES.UPDATE_LINK_SELECTION: {
      const state = await getState();
      if (!state || state.tabId !== message.tabId) {
        return { error: 'Page state is out of date. Select “Show files” and try again.' };
      }
      if (state.extraction.status === 'running') {
        return { error: 'Wait for extraction to finish before changing file selection.' };
      }

      const links = state.links.map((link) =>
        link.id === message.linkId ? { ...link, selected: message.selected } : link,
      );
      await saveState({
        ...state,
        links,
        extraction: { status: 'idle', completed: 0, total: 0 },
      });
      return { state: popupState };
    }

    // Updates the selection state of all links in the popup.
    case MESSAGE_TYPES.UPDATE_ALL_LINK_SELECTIONS: {
      const state = await getState();
      if (!state || state.tabId !== message.tabId) {
        return { error: 'Page state is out of date. Select “Show files” and try again.' };
      }
      if (state.extraction.status === 'running') {
        return { error: 'Wait for extraction to finish before changing file selection.' };
      }

      await saveState({
        ...state,
        links: state.links.map((link) => ({ ...link, selected: message.selected })),
        extraction: { status: 'idle', completed: 0, total: 0 },
      });
      return { state: popupState };
    }

    // Resets the selection state of all links in the popup to their default values.
    case MESSAGE_TYPES.RESET_LINK_SELECTIONS: {
      const state = await getState();
      if (!state || state.tabId !== message.tabId) {
        return { error: 'Page state is out of date. Select “Show files” and try again.' };
      }
      if (state.extraction.status === 'running') {
        return { error: 'Wait for extraction to finish before changing file selection.' };
      }

      if (state.links.some((link) => link.defaultSelected === undefined)) {
        const tab = await chrome.tabs.get(message.tabId);
        if (!isFitGirlPage(tab.url) || (state.pageUrl && !isSamePage(state.pageUrl, tab.url))) {
          return { error: 'Reopen the original FitGirl page and select “Show files” to reset defaults.' };
        }

        try {
          const details = await requestTabMessage<PageDetails>(message.tabId, {
            type: MESSAGE_TYPES.EXTRACT_LINKS,
          });
          const refreshedState: PopupState = {
            ...state,
            title: details.title,
            links: details.links.map((link) => ({ ...link, defaultSelected: link.selected })),
            extraction: { status: 'idle', completed: 0, total: 0 },
          };
          await saveState(refreshedState);
          return { state: refreshedState };
        } catch (error) {
          logger.error('BG', 'Could not reload default file selections:', error);
          return { error: 'Could not reload the default file selections from this page.' };
        }
      }

      await saveState({
        ...state,
        links: state.links.map((link) => ({
          ...link,
          selected: link.defaultSelected ?? link.selected,
        })),
        extraction: { status: 'idle', completed: 0, total: 0 },
      });
      return { state: popupState };
    }

    // =========================
    // BG <-> FF extraction tab (Content) messages
    // =========================

    // Updates the cached FitGirl page title when the content script detects a title change.
    case MESSAGE_TYPES.PAGE_TITLE_UPDATED: {
      const tabId = sender.tab?.id;
      if (tabId !== undefined && isFitGirlPage(sender.url) && isFitGirlPage(sender.tab?.url)) {
        await pageTitleCacheReady;
        currentPageTitles.set(tabId, message.title);
        await persistPageTitles();
      }
      return;
    }

    // Starts the extraction of the selected links using the interceptor.
    case MESSAGE_TYPES.EXTRACT_SELECTED_LINKS: {
      const state = await getState();

      if (!state) {
        return { error: 'Page state is out of date. Select “Show files” and try again.' };
      }

      if (state.extraction.status === 'running') {
        return { state };
      }

      if (state.tabId !== message.tabId) {
        return { error: 'Page state is out of date. Select “Show files” and try again.' };
      }

      const links = state.links.map((link) => {
        if (!link.selected || !link.directUrl) {
          return link;
        }

        const resetLink = { ...link };
        delete resetLink.directUrl;
        return resetLink;
      });
      const selectedLinks = links.filter((link) => link.selected);

      if (selectedLinks.length === 0) {
        return { error: 'Select at least one file to extract.' };
      }

      const taskId = crypto.randomUUID();

      const runningState: PopupState = {
        ...state,
        links,
        extraction: {
          status: 'running',
          completed: 0,
          total: selectedLinks.length,
          taskId,
        },
      };

      try {
        const ffTab = await chrome.tabs.create({
          url: 'about:blank',
          active: false,
        });

        const updatedState: PopupState = {
          ...runningState,
          extraction: {
            ...runningState.extraction,
            ffTabId: ffTab.id,
          },
        };

        await saveState(updatedState);

        await chrome.tabs.update(ffTab.id!, {
          url: selectedLinks[0].url,
        });

        logger.bg('Opened FF extraction tab:', ffTab.id);
        logger.bg('Extraction task:', taskId);

        return { state: updatedState };
      } catch (error) {
        logger.error('BG', 'Could not open FF extraction tab:', error);

        const failedState: PopupState = {
          ...state,
          extraction: {
            status: 'failed',
            completed: 0,
            total: selectedLinks.length,
            taskId,
            error: 'Could not open the FuckingFast page.',
          },
        };

        await saveState(failedState);

        return { state: failedState, error: failedState.extraction.error };
      }
    }

    // Cancels the extraction of links if it is currently running.
    case MESSAGE_TYPES.CANCEL_EXTRACTION: {
      const state = await getState();

      if (!state || state.extraction.status !== 'running' || state.extraction.taskId !== message.taskId) {
        return { state };
      }

      const ffTabId = state.extraction.ffTabId;

      // Tell the interceptor to stop.
      if (ffTabId !== undefined) {
        try {
          await sendToTab(ffTabId, {
            type: MESSAGE_TYPES.STOP_EXTRACTION,
            taskId: message.taskId,
          });
        } catch (error) {
          logger.error('BG', 'Could not send extraction cancellation:', error);
        }
      }

      // Update state.
      const cancelledState: PopupState = {
        ...createEmptyState(state.tabId, state.pageUrl),
        title: state.title,
        links: state.links,
        extraction: {
          status: 'cancelled',
          completed: 0,
          total: 0,
        },
      };

      await saveState(cancelledState);

      // Close the temporary FF tab.
      if (ffTabId !== undefined) {
        try {
          await chrome.tabs.remove(ffTabId);
        } catch {
          // Tab may already be closed.
        }
      }

      logger.bg('Extraction cancelled:', message.taskId);

      return { state: cancelledState };
    }

    // Updates the state of a specific link when it has been extracted.
    case MESSAGE_TYPES.LINK_EXTRACTED: {
      const state = await getState();

      if (!state || state.extraction.status !== 'running' || state.extraction.taskId !== message.taskId) {
        return;
      }

      const linkExists = state.links.some((link) => link.id === message.id);

      if (!linkExists) {
        return;
      }

      const alreadyExtracted = Boolean(state.links.find((link) => link.id === message.id)?.directUrl);

      const links = state.links.map((link) =>
        link.id === message.id ? { ...link, directUrl: message.directUrl } : link,
      );

      await saveState({
        ...state,
        links,
        extraction: {
          ...state.extraction,
          completed: state.extraction.completed + (alreadyExtracted ? 0 : 1),
        },
      });

      logger.bg('Extracted:', message.id);

      return {
        type: MESSAGE_TYPES.LINK_EXTRACTED_ACK,
        taskId: message.taskId,
        id: message.id,
      };
    }

    // Indicates that the extraction of links is complete.
    case MESSAGE_TYPES.EXTRACTION_COMPLETE: {
      const tabId = sender.tab?.id;
      const state = await getState();

      if (
        tabId === undefined ||
        !state ||
        state.extraction.status !== 'running' ||
        state.extraction.taskId !== message.taskId ||
        state.extraction.ffTabId !== tabId
      ) {
        return;
      }

      const endedAt = Date.now();
      const startedAt = state.extraction.startedAt;
      const durationMs = startedAt === undefined ? undefined : endedAt - startedAt;
      const completedState: PopupState = {
        ...state,
        extraction: {
          ...state.extraction,
          status: 'complete',
          completed: state.extraction.total,
          endedAt,
          ...(durationMs === undefined ? {} : { durationMs }),
        },
      };

      await saveState(completedState);

      logger.bg('Extraction benchmark:', {
        taskId: message.taskId,
        mode: state.extraction.mode ?? 'unknown',
        startedAt: startedAt === undefined ? 'unknown' : new Date(startedAt).toISOString(),
        endedAt: new Date(endedAt).toISOString(),
        durationMs,
      });
      logger.bg(`Extraction complete: ${completedState.extraction.completed}/${completedState.extraction.total}`);

      // Close the temporary FF tab.
      try {
        await chrome.tabs.remove(tabId);
        logger.bg('Closed FF extraction tab:', tabId);
      } catch (error) {
        logger.error('BG', 'Could not close FF extraction tab:', error);
      }

      return { state: completedState };
    }

    case MESSAGE_TYPES.CHECK_AUTO_DOWNLOAD: {
      const [state, autoDownloadEnabled] = await Promise.all([getState(), getAutoDownloadEnabled()]);

      logger.bg('Auto Download enabled:', autoDownloadEnabled && state?.extraction.status !== 'running');
      return {
        allowed: autoDownloadEnabled && state?.extraction.status !== 'running',
      };
    }

    // Downloads a file from the given URL and closes the sender tab.
    case MESSAGE_TYPES.DOWNLOAD_AND_CLOSE: {
      const url = message.url;
      const filename = message.filename;
      const tabId = sender.tab?.id;
      const host = sender.url ? new URL(sender.url).hostname : 'Unknown';

      const isValidUrl =
        url?.startsWith('https://dl.fuckingfast.co/dl/') || url?.startsWith('https://tunnel5.dlproxy.uk/download/');

      if (!isValidUrl || tabId === undefined) {
        logger.warn('BG', `${host} Invalid download request:`, { url, tabId });
        return;
      }

      chrome.downloads.download(
        {
          url,
          filename,
          saveAs: false,
          conflictAction: 'uniquify',
        },
        () => {
          if (chrome.runtime.lastError) {
            logger.bg(`${host} Download failed:`, chrome.runtime.lastError.message);
            return;
          }

          logger.bg(`${host} Download started: ${filename}`);
          chrome.tabs.remove(tabId);
        },
      );

      return;
    }

    // Indicates that the FF page is ready for extraction.
    case MESSAGE_TYPES.FF_PAGE_READY: {
      logger.bg('FF_PAGE_READY message received:', {
        senderTabId: sender.tab?.id,
        senderUrl: sender.url,
      });

      const tabId = sender.tab?.id;
      if (tabId === undefined) return;

      const state = await getState();

      if (
        !state ||
        state.extraction.status !== 'running' ||
        state.extraction.ffTabId !== tabId ||
        !state.extraction.taskId
      ) {
        return 'OK';
      }

      const taskId = state.extraction.taskId;
      const selectedLinks = state.links.filter((link) => link.selected);
      const extractionMode = await getExtractionMode();
      const startedAt = Date.now();
      const startedState: PopupState = {
        ...state,
        extraction: {
          ...state.extraction,
          mode: extractionMode,
          startedAt,
        },
      };
      await saveState(startedState);

      await sendToTab(tabId, {
        type: MESSAGE_TYPES.START_EXTRACTION,
        taskId,
        links: selectedLinks,
        options: {
          mode: extractionMode,
          concurrency: 10,
        },
      });

      logger.bg('FF bridge and interceptor ready. Starting extraction.');
      return 'OK';
    }
  }
}

const handleRuntimeMessage: Parameters<typeof chrome.runtime.onMessage.addListener>[0] = (
  message: Message,
  sender,
  sendResponse,
) => {
  void handleMessage(message, sender)
    .then(sendResponse)
    .catch((error: unknown) => {
      logger.error('BG', 'Background message failed:', error);
      sendResponse({ error: 'The extension could not complete that request.' });
    });
  return true;
};

/**
 * Handles tab updates to track the current FitGirl page title and manage extraction state.
 */
function handleTabUpdated(tabId: number, changeInfo: chrome.tabs.TabChangeInfo, tab: chrome.tabs.Tab): void {
  if (changeInfo.url === undefined && changeInfo.status !== 'loading' && changeInfo.status !== 'complete') {
    return;
  }

  const pageUrl = changeInfo.url ?? tab.url;
  void pageTitleCacheReady
    .then(async () => {
      if (changeInfo.url !== undefined || changeInfo.status === 'loading') {
        if (isFitGirlPage(pageUrl)) {
          currentPageTitles.set(tabId, '');
        } else {
          currentPageTitles.delete(tabId);
        }
        await persistPageTitles();

        const state = await getState();
        if (
          state?.tabId === tabId &&
          state.extraction.status !== 'running' &&
          isFitGirlPage(pageUrl) &&
          !isSamePage(state.pageUrl, pageUrl)
        ) {
          await saveState(createEmptyState(tabId, pageUrl));
        }
      }

      const shouldRefreshTitle =
        changeInfo.status === 'complete' || (changeInfo.url !== undefined && changeInfo.status !== 'loading');
      if (shouldRefreshTitle && isFitGirlPage(pageUrl)) {
        try {
          const response = await requestTabMessage<{ title?: string }>(tabId, {
            type: MESSAGE_TYPES.GET_GAME_TITLE,
          });
          if (typeof response?.title === 'string') {
            currentPageTitles.set(tabId, response.title);
            await persistPageTitles();
          }
        } catch (error) {
          logger.error('BG', 'Could not refresh current FitGirl page title:', error);
        }
      }
    })
    .catch((error: unknown) => {
      logger.error('BG', 'Could not update cached FitGirl page title:', error);
    });
}

/**
 * Cancels any running extraction if the FF tab is closed, and removes the cached page title for the closed tab.
 * @param tabId The ID of the removed tab.
 */
function handleTabRemoved(tabId: number): void {
  void pageTitleCacheReady
    .then(async () => {
      currentPageTitles.delete(tabId);
      await persistPageTitles();

      const state = await getState();

      // Check whether the closed tab was running an extraction.
      if (state?.extraction.status === 'running' && state.extraction.ffTabId === tabId) {
        const cancelledState: PopupState = {
          ...state,
          extraction: {
            ...state.extraction,
            status: 'cancelled',
          },
        };

        await saveState(cancelledState);

        logger.bg('Extraction cancelled because FF tab was closed:', state.extraction.taskId);
      }
    })
    .catch((error: unknown) => {
      logger.error('BG', 'Could not handle removed tab:', error);
    });
}

function handleRuntimeStartup(): void {
  void ensureUpdateCheckAlarm().catch((error: unknown) => {
    logger.error('BG', 'Could not schedule hourly update checks:', error);
  });
  void checkForUpdate();
}

function handleRuntimeInstalled(): void {
  reloadSupportedTabs();
  void ensureUpdateCheckAlarm().catch((error: unknown) => {
    logger.error('BG', 'Could not schedule hourly update checks:', error);
  });
  void checkForUpdate();
}

function handleUpdateCheckAlarm(alarm: chrome.alarms.Alarm): void {
  if (alarm.name === UPDATE_CHECK_ALARM_NAME) {
    void checkForUpdate();
  }
}

function reloadSupportedTabs(): void {
  chrome.tabs.query(
    {
      url: [
        'https://fitgirl-repacks.site/*',
        'https://fuckingfast.co/*',
        'https://filekeeper.net/*',
        'https://datanodes.to/*',
      ],
    },
    (tabs) => {
      for (const tab of tabs) {
        if (tab.id !== undefined) {
          chrome.tabs.reload(tab.id);
          logger.bg('Reloading supported tab:', {
            tabId: tab.id,
            url: tab.url,
          });
        }
      }
    },
  );
}

// Message and tab event listeners
chrome.runtime.onMessage.addListener(handleRuntimeMessage);
chrome.tabs.onUpdated.addListener(handleTabUpdated);
chrome.tabs.onRemoved.addListener(handleTabRemoved);

// Update check event listeners
chrome.runtime.onStartup.addListener(handleRuntimeStartup);
chrome.runtime.onInstalled.addListener(handleRuntimeInstalled);
chrome.alarms.onAlarm.addListener(handleUpdateCheckAlarm);

// FileKeeper download interception event listeners
chrome.webRequest.onBeforeRequest.addListener(CaptureID, fileKeeperFilter, ['requestBody']);
chrome.webRequest.onBeforeRedirect.addListener(CaptureRedirects, fileKeeperFilter);
chrome.webRequest.onErrorOccurred.addListener(OnErrorOccurred, fileKeeperFilter);
chrome.downloads.onCreated.addListener(CaptureDownloads);
chrome.webRequest.onCompleted.addListener((details) => fileKeeperRequests.delete(details.requestId), fileKeeperFilter);

logger.bg('HellaFast background ready.');
