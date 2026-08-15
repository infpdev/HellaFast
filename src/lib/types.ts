export interface PageDetails {
  title: string;
  links: DownloadLink[];
}

export type ExtractionMode = 'sequential' | 'concurrent';

export interface ExtractionOptions {
  mode: ExtractionMode;
  concurrency?: number;
}

export interface BackgroundResponse {
  state?: PopupState;
  error?: string;
}

export interface ExtractionModeResponse {
  mode?: ExtractionMode;
  error?: string;
}

export interface AutoDownloadSettingsResponse {
  enabled?: boolean;
  error?: string;
}

export interface UpdateStatusResponse {
  availableVersion?: string;
  error?: string;
}

export interface DownloadLink {
  id: string;
  url: string;
  directUrl?: string;
  filename: string;
  selected: boolean;
  defaultSelected?: boolean;
}

export interface PopupState {
  tabId: number;
  pageUrl?: string;
  title: string;
  links: DownloadLink[];
  extraction: {
    status: 'idle' | 'running' | 'complete' | 'cancelled' | 'failed';
    completed: number;
    total: number;
    taskId?: string;
    ffTabId?: number;
    mode?: ExtractionMode;
    startedAt?: number;
    endedAt?: number;
    durationMs?: number;
    error?: string;
  };
}

export interface HtmxApi {
  ajax(
    verb: string,
    path: string,
    context: {
      source: Element;
      target: Element;
      swap: string;
    },
  ): Promise<void>;
}

export interface PendingExtraction {
  taskId: string;
  id: string;
  resolve: (url: string) => void;
  reject: (error: Error) => void;
  timeout: ReturnType<typeof setTimeout>;
  xhr?: XMLHttpRequest;
}

export interface ExtractionResult {
  taskId: string;
  id: string;
  directUrl: string;
}

export interface PendingAcknowledgement {
  resolve: () => void;
  reject: (error: Error) => void;
  timeout: ReturnType<typeof setTimeout>;
}

export interface AutoDownloadResponse {
  allowed: boolean;
}

export enum MESSAGE_TYPES {
  SHOW_FILES = 'SHOW_FILES',
  GET_PAGE_TITLE = 'GET_PAGE_TITLE',
  GET_POPUP_STATE = 'GET_POPUP_STATE',
  GET_GAME_TITLE = 'GET_GAME_TITLE',
  GET_EXTRACTION_MODE = 'GET_EXTRACTION_MODE',
  SET_EXTRACTION_MODE = 'SET_EXTRACTION_MODE',
  GET_AUTO_DOWNLOAD = 'GET_AUTO_DOWNLOAD',
  SET_AUTO_DOWNLOAD = 'SET_AUTO_DOWNLOAD',
  GET_UPDATE_STATUS = 'GET_UPDATE_STATUS',
  PAGE_TITLE_UPDATED = 'PAGE_TITLE_UPDATED',
  EXTRACT_LINKS = 'EXTRACT_LINKS',
  UPDATE_LINK_SELECTION = 'UPDATE_LINK_SELECTION',
  UPDATE_ALL_LINK_SELECTIONS = 'UPDATE_ALL_LINK_SELECTIONS',
  RESET_LINK_SELECTIONS = 'RESET_LINK_SELECTIONS',
  EXTRACT_SELECTED_LINKS = 'EXTRACT_SELECTED_LINKS',
  CANCEL_EXTRACTION = 'CANCEL_EXTRACTION',
  FF_PAGE_READY = 'FF_PAGE_READY',
  START_EXTRACTION = 'START_EXTRACTION',
  STOP_EXTRACTION = 'STOP_EXTRACTION',
  LINK_EXTRACTED = 'LINK_EXTRACTED',
  LINK_FAILED = 'LINK_FAILED',
  EXTRACTION_COMPLETE = 'EXTRACTION_COMPLETE',
  INTERCEPTOR_READY = 'INTERCEPTOR_READY',
  LINK_EXTRACTED_ACK = 'LINK_EXTRACTED_ACK',
  CHECK_AUTO_DOWNLOAD = 'CHECK_AUTO_DOWNLOAD',
  CHECK_AUTO_DOWNLOAD_RESULT = 'CHECK_AUTO_DOWNLOAD_RESULT',
  DOWNLOAD_AND_CLOSE = 'DOWNLOAD_AND_CLOSE',
}

export type Message =
  | { type: MESSAGE_TYPES.SHOW_FILES; tabId: number }
  | { type: MESSAGE_TYPES.GET_PAGE_TITLE; tabId: number }
  | { type: MESSAGE_TYPES.GET_POPUP_STATE; tabId: number }
  | { type: MESSAGE_TYPES.GET_GAME_TITLE }
  | { type: MESSAGE_TYPES.GET_EXTRACTION_MODE }
  | { type: MESSAGE_TYPES.SET_EXTRACTION_MODE; mode: ExtractionMode }
  | { type: MESSAGE_TYPES.GET_AUTO_DOWNLOAD }
  | { type: MESSAGE_TYPES.SET_AUTO_DOWNLOAD; enabled: boolean }
  | { type: MESSAGE_TYPES.GET_UPDATE_STATUS }
  | { type: MESSAGE_TYPES.PAGE_TITLE_UPDATED; title: string }
  | { type: MESSAGE_TYPES.EXTRACT_LINKS }
  | { type: MESSAGE_TYPES.UPDATE_LINK_SELECTION; tabId: number; linkId: string; selected: boolean }
  | { type: MESSAGE_TYPES.UPDATE_ALL_LINK_SELECTIONS; tabId: number; selected: boolean }
  | { type: MESSAGE_TYPES.RESET_LINK_SELECTIONS; tabId: number }
  | { type: MESSAGE_TYPES.EXTRACT_SELECTED_LINKS; tabId: number }
  | { type: MESSAGE_TYPES.CANCEL_EXTRACTION; tabId: number; taskId: string }
  | { type: MESSAGE_TYPES.FF_PAGE_READY }
  | { type: MESSAGE_TYPES.START_EXTRACTION; taskId: string; links: DownloadLink[] }
  | { type: MESSAGE_TYPES.STOP_EXTRACTION; taskId: string }
  | { type: MESSAGE_TYPES.LINK_EXTRACTED; taskId: string; id: string; directUrl: string }
  | { type: MESSAGE_TYPES.LINK_FAILED; taskId: string; id: string; error: string }
  | { type: MESSAGE_TYPES.EXTRACTION_COMPLETE; taskId: string }
  | { type: MESSAGE_TYPES.INTERCEPTOR_READY }
  | {
      type: MESSAGE_TYPES.START_EXTRACTION;
      taskId: string;
      links: DownloadLink[];
      options: ExtractionOptions;
    }
  | {
      type: MESSAGE_TYPES.LINK_EXTRACTED_ACK;
      taskId: string;
      id: string;
    }
  | { type: MESSAGE_TYPES.CHECK_AUTO_DOWNLOAD }
  | {
      type: MESSAGE_TYPES.DOWNLOAD_AND_CLOSE;
      url: string;
      filename: string;
    };
