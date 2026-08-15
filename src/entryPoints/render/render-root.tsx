import { ReactNode } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { renderFonts } from '@/entryPoints/render/render-font.tsx';

const ROOT_PROPERTY = '__hellafastReactRoot';
type RootElement = HTMLElement & { [ROOT_PROPERTY]?: Root };

if (import.meta.env.DEV) {
  // Only when vite in development mode `yarn dev`
  import('@/assets/fonts/index.css');
}

export default function renderRoot(rootElement: HTMLElement, rootNode: ReactNode) {
  if (import.meta.env.PROD) {
    // Inject custom font files resolved chrome ext path in production build
    renderFonts();
  }

  const rootHost = rootElement as RootElement;
  let root = rootHost[ROOT_PROPERTY];

  if (!root) {
    const rootContainer = document.createElement('div');
    rootElement.append(rootContainer);
    root = createRoot(rootContainer);
    rootHost[ROOT_PROPERTY] = root;
  }

  root.render(rootNode);
}
