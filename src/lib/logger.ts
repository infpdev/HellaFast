type LogScope = 'BG' | 'Content' | 'Popup';

const scopeStyles: Record<LogScope, string> = {
  BG: 'color: #38bdf8; font-weight: bold;',
  Content: 'color: #4ade80; font-weight: bold;',
  Popup: 'color: #c084fc; font-weight: bold;',
};

const errorStyle = 'color: #f87171; font-weight: bold;';

function log(scope: LogScope, ...args: unknown[]): void {
  console.log(`%c[${scope}]`, scopeStyles[scope], ...args);
}

function logWarning(scope: LogScope, ...args: unknown[]): void {
  console.warn(`%c[${scope}]`, scopeStyles[scope], ...args);
}

function logError(scope: LogScope, ...args: unknown[]): void {
  console.error(`%c[ERROR] %c[${scope}]`, errorStyle, scopeStyles[scope], ...args);
}

const logger = {
  bg: (...args: unknown[]) => log('BG', ...args),
  content: (...args: unknown[]) => log('Content', ...args),
  popup: (...args: unknown[]) => log('Popup', ...args),
  warn: logWarning,
  error: logError,
};

export default logger;
