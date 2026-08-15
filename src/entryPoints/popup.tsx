import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, FolderOpen, Globe, MousePointerClick, RotateCcw, Wind, X } from 'lucide-react';
import renderRoot from '@/entryPoints/render/render-root.tsx';
import {
  BackgroundResponse,
  ExtractionMode,
  ExtractionModeResponse,
  AutoDownloadSettingsResponse,
  UpdateStatusResponse,
  MESSAGE_TYPES,
  Message,
  PopupState,
} from '@/lib/types';
import logger from '@/lib/logger';
import { Button } from '@/components/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/tooltip';
import { UpdateCheck } from '@/components/update-check';
import { GitHubLink } from '@/components/github-link';
import '@/entryPoints/main.css';

const element = document.getElementById('popup-root')!;

async function getCurrentPageTitle(tabId: number): Promise<{ title: string }> {
  return (await chrome.runtime.sendMessage({
    type: MESSAGE_TYPES.GET_PAGE_TITLE,
    tabId,
  } satisfies Message)) as { title: string };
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

function getLinksFileName(title: string, count: number): string {
  const safeTitle =
    Array.from(title, (character) => (/[<>:"/\\|?*]/.test(character) || character.charCodeAt(0) < 32 ? '-' : character))
      .join('')
      .replace(/\s+/g, ' ')
      .replace(/[. ]+$/g, '')
      .trim() || 'FitGirl';
  return `${safeTitle}-${count}-${count === 1 ? 'link' : 'links'}.txt`;
}

function Popup() {
  console.count('[Popup] Render');

  const [tabId, setTabId] = useState<number>();
  const activeTabId = useRef<number>();
  const activePageUrl = useRef<string>();
  const activePageIsFitGirl = useRef(false);
  const selectAllCheckboxRef = useRef<HTMLInputElement>(null);
  const [currentPageIsFitGirl, setCurrentPageIsFitGirl] = useState(false);
  const [pageTitle, setPageTitle] = useState('');
  const [state, setState] = useState<PopupState>();
  const [extractionMode, setExtractionMode] = useState<ExtractionMode>('sequential');
  const [modeSaving, setModeSaving] = useState(false);
  const [autoDownloadEnabled, setAutoDownloadEnabled] = useState(true);
  const [autoDownloadSaving, setAutoDownloadSaving] = useState(false);
  const currentVersion = chrome.runtime.getManifest().version;
  const [availableUpdateVersion, setAvailableUpdateVersion] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;

    const handleStorageChange = (changes: { [key: string]: chrome.storage.StorageChange }, areaName: string) => {
      const newValue = changes.fitgirlPopupState?.newValue as PopupState | undefined;
      if (areaName !== 'local' || !newValue) {
        return;
      }

      setState((current) => {
        if (newValue.extraction.status === 'running') {
          return newValue;
        }

        if (newValue.extraction.status === 'cancelled' && !activePageIsFitGirl.current) {
          return newValue;
        }

        if (newValue.tabId === activeTabId.current) {
          if (!newValue.pageUrl || isSamePage(activePageUrl.current, newValue.pageUrl)) {
            return newValue;
          }

          return current?.tabId === newValue.tabId ? undefined : current;
        }

        return current?.tabId === newValue.tabId ? undefined : current;
      });
    };

    const handlePageTitle = (message: Message, sender: chrome.runtime.MessageSender) => {
      if (message.type === MESSAGE_TYPES.PAGE_TITLE_UPDATED && sender.tab?.id === activeTabId.current) {
        setPageTitle(message.title);
        activePageUrl.current = sender.url ?? sender.tab?.url ?? activePageUrl.current;
        activePageIsFitGirl.current = isFitGirlPage(activePageUrl.current);
        setCurrentPageIsFitGirl(activePageIsFitGirl.current);
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);
    chrome.runtime.onMessage.addListener(handlePageTitle);

    void (async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab?.id === undefined) {
          throw new Error('No active browser tab was found.');
        }

        if (active) {
          activeTabId.current = tab.id;
          activePageUrl.current = tab.url;
          activePageIsFitGirl.current = isFitGirlPage(tab.url);
          setCurrentPageIsFitGirl(activePageIsFitGirl.current);
          setTabId(tab.id);
        }
        const [titleResponse, stateResponse, modeResponse, autoDownloadResponse, updateStatusResponse] =
          await Promise.all([
            getCurrentPageTitle(tab.id),
            chrome.runtime.sendMessage({
              type: MESSAGE_TYPES.GET_POPUP_STATE,
              tabId: tab.id,
            } satisfies Message) as Promise<BackgroundResponse>,
            chrome.runtime.sendMessage({
              type: MESSAGE_TYPES.GET_EXTRACTION_MODE,
            } satisfies Message) as Promise<ExtractionModeResponse>,
            chrome.runtime.sendMessage({
              type: MESSAGE_TYPES.GET_AUTO_DOWNLOAD,
            } satisfies Message) as Promise<AutoDownloadSettingsResponse>,
            chrome.runtime.sendMessage({
              type: MESSAGE_TYPES.GET_UPDATE_STATUS,
            } satisfies Message) as Promise<UpdateStatusResponse>,
          ]);
        if (active) {
          if (titleResponse.title) setPageTitle(titleResponse.title);
          if (stateResponse.state) setState(stateResponse.state);
          if (modeResponse.mode) setExtractionMode(modeResponse.mode);
          if (autoDownloadResponse.enabled !== undefined) {
            setAutoDownloadEnabled(autoDownloadResponse.enabled);
          }
          setAvailableUpdateVersion(updateStatusResponse.availableVersion);
        }
      } catch (requestError) {
        logger.error('Popup', 'Could not load the current page title:', requestError);
        if (active) {
          setError('Could not connect to the extension background. Try reopening the popup.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
      chrome.storage.onChanged.removeListener(handleStorageChange);
      chrome.runtime.onMessage.removeListener(handlePageTitle);
    };
  }, []);

  async function showFiles(): Promise<void> {
    if (tabId === undefined || !activePageIsFitGirl.current) {
      return;
    }

    setLoading(true);
    setError('');
    setCopied(false);
    setState(undefined);

    try {
      const response = (await chrome.runtime.sendMessage({
        type: MESSAGE_TYPES.SHOW_FILES,
        tabId,
      } satisfies Message)) as BackgroundResponse;
      setState(response.state);
      setPageTitle(response.state?.title ?? '');
      setError(response.error ?? '');
    } catch (requestError) {
      logger.error('Popup', 'Could not request current page links:', requestError);
      setError('Could not request files from this page.');
    } finally {
      setLoading(false);
    }
  }

  async function updateSelection(linkId: string, selected: boolean): Promise<void> {
    if (tabId === undefined) {
      return;
    }

    setState((current) =>
      current
        ? {
            ...current,
            links: current.links.map((link) => (link.id === linkId ? { ...link, selected } : link)),
          }
        : current,
    );

    try {
      const response = (await chrome.runtime.sendMessage({
        type: MESSAGE_TYPES.UPDATE_LINK_SELECTION,
        tabId: state?.tabId ?? tabId,
        linkId,
        selected,
      } satisfies Message)) as BackgroundResponse;
      if (response.state) {
        setState(response.state);
      }
      setError(response.error ?? '');
    } catch (requestError) {
      logger.error('Popup', 'Could not save file selection:', requestError);
      setError('Could not save your file selection.');
    }
  }

  async function updateAllSelections(selected: boolean): Promise<void> {
    if (tabId === undefined || !state) {
      return;
    }

    setState((current) =>
      current
        ? {
            ...current,
            links: current.links.map((link) => ({ ...link, selected })),
          }
        : current,
    );

    try {
      const response = (await chrome.runtime.sendMessage({
        type: MESSAGE_TYPES.UPDATE_ALL_LINK_SELECTIONS,
        tabId: state.tabId,
        selected,
      } satisfies Message)) as BackgroundResponse;
      if (response.state) {
        setState(response.state);
      }
      setError(response.error ?? '');
    } catch (requestError) {
      logger.error('Popup', 'Could not save all file selections:', requestError);
      setError('Could not save file selections.');
    }
  }

  async function resetSelection(): Promise<void> {
    if (tabId === undefined || !state) {
      return;
    }

    setState((current) =>
      current
        ? {
            ...current,
            links: current.links.map((link) => ({
              ...link,
              selected: link.defaultSelected ?? link.selected,
            })),
          }
        : current,
    );

    try {
      const response = (await chrome.runtime.sendMessage({
        type: MESSAGE_TYPES.RESET_LINK_SELECTIONS,
        tabId: state.tabId,
      } satisfies Message)) as BackgroundResponse;
      if (response.state) {
        setState(response.state);
      }
      setError(response.error ?? '');
    } catch (requestError) {
      logger.error('Popup', 'Could not reset file selection:', requestError);
      setError('Could not reset file selection.');
    }
  }

  async function extractSelectedLinks(): Promise<void> {
    if (tabId === undefined) {
      return;
    }

    setError('');
    try {
      const response = (await chrome.runtime.sendMessage({
        type: MESSAGE_TYPES.EXTRACT_SELECTED_LINKS,
        tabId: state?.tabId ?? tabId,
      } satisfies Message)) as BackgroundResponse;
      if (response.state) {
        setState(response.state);
      }
      setError(response.error ?? '');
    } catch (requestError) {
      logger.error('Popup', 'Could not start link extraction:', requestError);
      setError('Could not start extraction.');
    }
  }

  async function toggleExtractionMode(): Promise<void> {
    const nextMode = extractionMode === 'sequential' ? 'concurrent' : 'sequential';
    setModeSaving(true);
    setError('');

    try {
      const response = (await chrome.runtime.sendMessage({
        type: MESSAGE_TYPES.SET_EXTRACTION_MODE,
        mode: nextMode,
      } satisfies Message)) as ExtractionModeResponse;
      if (response.error || !response.mode) {
        throw new Error(response.error || 'The background did not confirm the extraction mode.');
      }
      setExtractionMode(response.mode);
    } catch (requestError) {
      logger.error('Popup', 'Could not save extraction mode:', requestError);
      setError('Could not save extraction mode.');
    } finally {
      setModeSaving(false);
    }
  }

  async function toggleAutoDownload(): Promise<void> {
    const nextEnabled = !autoDownloadEnabled;
    setAutoDownloadSaving(true);
    setError('');

    try {
      const response = (await chrome.runtime.sendMessage({
        type: MESSAGE_TYPES.SET_AUTO_DOWNLOAD,
        enabled: nextEnabled,
      } satisfies Message)) as AutoDownloadSettingsResponse;
      if (response.error || response.enabled === undefined) {
        throw new Error(response.error || 'The background did not confirm the Auto Download setting.');
      }
      setAutoDownloadEnabled(response.enabled);
    } catch (requestError) {
      logger.error('Popup', 'Could not save Auto Download setting:', requestError);
      setError('Could not save Auto Download setting.');
    } finally {
      setAutoDownloadSaving(false);
    }
  }

  async function cancelExtraction(): Promise<void> {
    if (tabId === undefined || !state?.extraction.taskId) {
      return;
    }

    try {
      const response = (await chrome.runtime.sendMessage({
        type: MESSAGE_TYPES.CANCEL_EXTRACTION,
        tabId,
        taskId: state.extraction.taskId,
      } satisfies Message)) as BackgroundResponse;
      if (response.state) {
        const keepCancelledSelection = response.state.extraction.status === 'cancelled' && !activePageIsFitGirl.current;
        const isCurrentSourcePage =
          response.state.tabId === tabId &&
          (response.state.extraction.status !== 'cancelled' ||
            isSamePage(activePageUrl.current, response.state.pageUrl));
        setState(isCurrentSourcePage || keepCancelledSelection ? response.state : undefined);
      }
    } catch (requestError) {
      logger.error('Popup', 'Could not cancel link extraction:', requestError);
      setError('Could not cancel extraction.');
    }
  }

  async function copyExtractedLinks(): Promise<void> {
    if (resultLinks.length === 0) {
      return;
    }

    try {
      await navigator.clipboard.writeText(resultLinks.join('\r\n'));
      setCopied(true);
      setError('');
    } catch (copyError) {
      logger.error('Popup', 'Could not copy extracted links:', copyError);
      setError('Could not copy links to the clipboard.');
    }
  }

  function downloadExtractedLinks(): void {
    if (!state || resultLinks.length === 0) {
      return;
    }

    try {
      const file = new Blob([resultLinks.join('\r\n')], { type: 'text/plain;charset=utf-8' });
      const objectUrl = URL.createObjectURL(file);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = getLinksFileName(state.title, resultLinks.length);
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (downloadError) {
      logger.error('Popup', 'Could not download extracted links:', downloadError);
      setError('Could not download the links file.');
    }
  }

  const selectedCount = state?.links.filter((link) => link.selected).length ?? 0;
  const allSelected = selectedCount > 0 && selectedCount === state?.links.length;
  const hasPartialSelection = selectedCount > 0 && selectedCount < (state?.links.length ?? 0);
  const extraction = state?.extraction;
  const progress = extraction?.total ? Math.round((extraction.completed / extraction.total) * 100) : 0;
  const isComplete = extraction?.status === 'complete';
  const resultLinks = state?.links.flatMap((link) => (link.selected && link.directUrl ? [link.directUrl] : [])) ?? [];
  const hasRemoteCancelledState = state !== undefined && state.tabId !== tabId && extraction?.status === 'cancelled';
  const hasCurrentPageLinks =
    state !== undefined &&
    state.tabId === tabId &&
    state.links.length > 0 &&
    (!state.pageUrl || isSamePage(activePageUrl.current, state.pageUrl));

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = hasPartialSelection;
    }
  }, [hasPartialSelection]);

  return (
    <main
      className="dark ext-flex ext-max-h-[460px] ext-w-[22rem] ext-flex-col ext-overflow-hidden ext-rounded-xl ext-border ext-border-neutral-800 ext-bg-neutral-950 ext-p-4 ext-m-1 ext-select-none ext-text-neutral-100 ext-shadow-2xl"
      style={{ colorScheme: 'dark', fontFamily: 'Inter, sans-serif' }}
    >
      <header className="ext-mb-4">
        <div className="ext-flex ext-items-center ext-gap-2.5">
          <img
            src="/icons/icon-48.png"
            alt=""
            className="ext-h-8 ext-w-8 ext-rounded-lg ext-border ext-border-neutral-700 ext-object-cover"
          />
          <div className="ext-min-w-0 ext-flex-1">
            <p className="ext-flex ext-items-baseline ext-gap-2 ext-text-base ext-font-semibold ext-uppercase ext-tracking-[0.16em] ext-text-neutral-200">
              HellaFast
              <span className="ext-text-xs ext-font-normal ext-normal-case ext-tracking-normal ext-text-neutral-500">
                v{currentVersion}
              </span>
            </p>
            <p className="ext-mt-0.5 ext-text-[11px] ext-text-neutral-400">BYPASS THE BUTTON MAZE</p>
          </div>
          {currentPageIsFitGirl && (
            <TooltipProvider delayDuration={300}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    aria-label={`${autoDownloadEnabled ? 'Disable' : 'Enable'} Auto Download`}
                    aria-pressed={autoDownloadEnabled}
                    className={`ext-h-9 ext-w-9 ext-shrink-0 ext-border ${
                      autoDownloadEnabled
                        ? 'ext-border-white/80 ext-bg-white/80 ext-text-neutral-950 hover:ext-border-white hover:ext-bg-white/90 hover:ext-text-neutral-950'
                        : 'ext-border-neutral-800 ext-bg-neutral-900 ext-text-neutral-500 hover:ext-bg-neutral-800 hover:ext-text-neutral-300'
                    }`}
                    disabled={loading || autoDownloadSaving || extraction?.status === 'running'}
                    onClick={() => void toggleAutoDownload()}
                    size="icon"
                    type="button"
                    variant="outline"
                  >
                    <MousePointerClick aria-hidden="true" size={16} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top">
                  {autoDownloadEnabled ? 'Disable Auto Download' : 'Enable Auto Download'}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
          {availableUpdateVersion ? <UpdateCheck availableVersion={availableUpdateVersion} /> : <GitHubLink />}
        </div>
        {(state?.title || pageTitle) && (
          <h1 className="ext-mt-4 ext-break-words ext-select-text ext-text-xl ext-font-semibold ext-leading-6 ext-tracking-tight">
            {state?.title || pageTitle}
          </h1>
        )}
      </header>

      {currentPageIsFitGirl && pageTitle && !hasCurrentPageLinks && (
        <div className="ext-mb-3">
          <Button
            className="ext-w-full ext-px-3"
            disabled={loading || tabId === undefined || extraction?.status === 'running' || hasRemoteCancelledState}
            onClick={() => void showFiles()}
            type="button"
          >
            <FolderOpen aria-hidden="true" size={15} />
            {loading ? 'Loading...' : 'Show files'}
          </Button>
        </div>
      )}

      {error && (state?.links.length ?? 0) > 0 && <p className="ext-mb-2 ext-text-xs ext-text-neutral-400">{error}</p>}

      {state && state.links.length > 0 && (
        <>
          <div className="ext-mb-2 ext-flex ext-items-center ext-justify-between ext-px-1">
            <label className="ext-flex ext-cursor-pointer ext-items-center ext-gap-2.5">
              <input
                checked={allSelected}
                className="ext-accent-neutral-200"
                disabled={loading || extraction?.status === 'running' || isComplete}
                onChange={(event) => void updateAllSelections(event.currentTarget.checked)}
                ref={selectAllCheckboxRef}
                type="checkbox"
              />
              <span className="ext-text-xs ext-font-medium ext-text-neutral-300">Select all</span>
            </label>
            <TooltipProvider delayDuration={300}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    aria-label="Reset selection"
                    className="ext-w-6 ext-p-0"
                    disabled={loading || extraction?.status === 'running' || isComplete}
                    onClick={() => void resetSelection()}
                    size="xs"
                    type="button"
                    variant="outline"
                  >
                    <RotateCcw aria-hidden="true" size={14} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top">Reset selection</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
          <div
            className={`popup-link-list ext-max-h-56 ext-overflow-y-auto ext-rounded-lg ext-border ext-border-neutral-800 ext-bg-neutral-900/60 ${
              isComplete ? 'ext-opacity-50 ext-saturate-50' : ''
            }`}
          >
            {state.links.map((link, index) => (
              <label
                className="ext-flex ext-cursor-pointer ext-items-start ext-gap-2.5 ext-border-b ext-border-neutral-800 ext-px-3 ext-py-2.5 ext-transition-colors hover:ext-bg-neutral-800/60 last:ext-border-b-0"
                key={`${link.id}-${index}`}
              >
                <input
                  checked={link.selected}
                  className="ext-mt-0.5 ext-accent-neutral-200"
                  disabled={loading || extraction?.status === 'running' || isComplete}
                  onChange={(event) => void updateSelection(link.id, event.currentTarget.checked)}
                  type="checkbox"
                />
                <span className="ext-min-w-0 ext-break-words ext-text-xs ext-leading-5 ext-text-neutral-200">
                  {link.filename || link.id}
                </span>
              </label>
            ))}
          </div>

          <p className="ext-my-2 ext-text-[11px] ext-text-neutral-500">
            {selectedCount} of {state.links.length} selected
          </p>

          {extraction && extraction.status !== 'idle' && (
            <section className="ext-mb-2" aria-live="polite">
              <div className="ext-mb-1 ext-flex ext-justify-between ext-text-[11px] ext-text-neutral-300">
                <span>
                  {extraction.status === 'running'
                    ? 'Extracting selected links'
                    : extraction.status === 'complete'
                      ? 'Extraction complete'
                      : extraction.status === 'cancelled'
                        ? 'Extraction cancelled'
                        : extraction.error || 'Extraction failed'}
                </span>
                <span>{progress}%</span>
              </div>
              <div
                aria-label="Extraction progress"
                aria-valuemax={extraction.total || 1}
                aria-valuemin={0}
                aria-valuenow={extraction.completed}
                className="ext-h-1.5 ext-w-full ext-overflow-hidden ext-rounded-full ext-bg-neutral-800"
                role="progressbar"
              >
                <div
                  className="ext-h-full ext-rounded-full ext-bg-neutral-200 ext-transition-[width] ext-duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
              {extraction.status === 'running' ? (
                <Button
                  className="ext-mt-2 ext-w-full ext-px-3"
                  variant="outline"
                  onClick={() => void cancelExtraction()}
                  type="button"
                >
                  <X aria-hidden="true" size={14} />
                  Cancel extraction
                </Button>
              ) : extraction.status === 'complete' ? (
                <Button
                  className="ext-mt-2 ext-w-full ext-px-3"
                  variant="outline"
                  onClick={() => void showFiles()}
                  type="button"
                >
                  <FolderOpen aria-hidden="true" size={14} />
                  Start over
                </Button>
              ) : null}
            </section>
          )}

          {isComplete ? (
            <div className="ext-flex ext-gap-2">
              <Button
                className="ext-min-w-0 ext-flex-1 ext-px-3"
                disabled={resultLinks.length === 0}
                onClick={() => void copyExtractedLinks()}
                size="lg"
                type="button"
              >
                {copied ? <Check aria-hidden="true" size={16} /> : <Copy aria-hidden="true" size={16} />}
                {copied ? 'Copied!' : 'Copy links'}
              </Button>
              <TooltipProvider delayDuration={300}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      aria-label="Download links as a text file"
                      className="ext-h-10 ext-w-10 ext-shrink-0"
                      disabled={resultLinks.length === 0}
                      onClick={downloadExtractedLinks}
                      size="icon"
                      type="button"
                      variant="outline"
                    >
                      <Download aria-hidden="true" size={16} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top">Download links as .txt</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          ) : (
            <div className="ext-flex ext-gap-2">
              <Button
                className="ext-min-w-0 ext-flex-1 ext-px-3"
                disabled={loading || selectedCount === 0 || extraction?.status === 'running'}
                onClick={() => void extractSelectedLinks()}
                type="button"
              >
                <Download aria-hidden="true" size={15} />
                Extract links
              </Button>
              <TooltipProvider delayDuration={300}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      aria-label={`Extraction mode: ${extractionMode}. Click to switch to ${
                        extractionMode === 'sequential' ? 'concurrent' : 'sequential'
                      }.`}
                      aria-pressed={extractionMode === 'concurrent'}
                      className={`ext-h-9 ext-w-9 ext-shrink-0 ext-border ${
                        extractionMode === 'concurrent'
                          ? 'ext-border-white/80 ext-bg-white/80 ext-text-neutral-950 hover:ext-border-white hover:ext-bg-white/90 hover:ext-text-neutral-950'
                          : 'ext-border-neutral-800 ext-bg-neutral-900 ext-text-neutral-500 hover:ext-bg-neutral-800 hover:ext-text-neutral-300'
                      }`}
                      disabled={loading || modeSaving || extraction?.status === 'running'}
                      onClick={() => void toggleExtractionMode()}
                      size="icon"
                      type="button"
                      variant="outline"
                    >
                      <Wind aria-hidden="true" size={16} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    {extractionMode === 'concurrent' ? 'Disable 10x speed' : 'Extract 10x faster'}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          )}
          {isComplete && resultLinks.length === 0 && (
            <p className="ext-mt-2 ext-text-center ext-text-xs ext-text-neutral-500">
              No links were extracted successfully.
            </p>
          )}
        </>
      )}

      {!loading && (!state || state.links.length === 0) && (
        <div className="ext-flex ext-items-start ext-gap-3 ext-rounded-lg ext-border ext-border-neutral-800 ext-bg-neutral-900/60 ext-p-3">
          <Globe aria-hidden="true" className="ext-mt-0.5 ext-shrink-0 ext-text-neutral-500" size={15} />
          <div>
            <p className="ext-text-sm ext-font-semibold ext-text-neutral-100">
              {error ||
                (currentPageIsFitGirl
                  ? pageTitle
                    ? 'Ready to show this game’s files'
                    : 'FitGirl page detected'
                  : 'Open a FitGirl page first.')}
            </p>
            <p className="ext-mt-1 ext-text-xs ext-leading-4 ext-text-neutral-500">
              {currentPageIsFitGirl
                ? pageTitle
                  ? 'Show its links to choose files.'
                  : 'Select a game to view its files.'
                : 'Open a FitGirl page first.'}
            </p>
          </div>
        </div>
      )}
    </main>
  );
}

renderRoot(element, <Popup />);

export default Popup;
