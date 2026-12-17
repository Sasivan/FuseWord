import { Component, createElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { domToPng } from 'modern-screenshot';
import JSZip from 'jszip';
import {
  EXPORT_TARGETS,
  type CapturedScreenshot,
  type ExportRenderContext,
  type ExportTargetId,
  type ExportTargetSpec,
  type ViewportPreset,
} from './exportTypes.js';

type CachedStyleBundle = {
  inlineCssChunks: string[];
  fontCssText: string | null;
};

let cachedFontCssPromise: Promise<string | null> | null = null;

class ExportErrorBoundary extends Component<
  { children?: ReactNode; onError: (err: Error) => void },
  { hasError: boolean; message: string }
> {
  constructor(props: { children?: ReactNode; onError: (err: Error) => void }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown) {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : String(error),
    };
  }

  override componentDidCatch(error: unknown) {
    this.props.onError(error instanceof Error ? error : new Error(String(error)));
  }

  override render() {
    if (this.state.hasError) {
      return createElement(
        'div',
        { style: { padding: 24, color: '#f87171', fontFamily: 'sans-serif' } },
        `Capture render error: ${this.state.message}`,
      );
    }
    return this.props.children;
  }
}

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function waitFrames(win: Window, count = 2): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };

    const guard = window.setTimeout(finish, Math.max(120, count * 60));
    let remaining = count;
    const step = () => {
      remaining -= 1;
      if (remaining <= 0) {
        window.clearTimeout(guard);
        finish();
      } else {
        win.requestAnimationFrame(step);
      }
    };

    try {
      win.requestAnimationFrame(step);
    } catch {
      window.clearTimeout(guard);
      window.setTimeout(finish, 32);
    }
  });
}

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read font blob'));
    reader.readAsDataURL(blob);
  });
}

async function resolveGoogleFontCssOnce(): Promise<string | null> {
  if (cachedFontCssPromise) return cachedFontCssPromise;

  cachedFontCssPromise = (async () => {
    try {
      const fontLinks = Array.from(
        document.head.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'),
      ).filter((el) => el.href.includes('fonts.googleapis.com'));

      if (fontLinks.length === 0) return null;

      const cssBlocks: string[] = [];
      for (const link of fontLinks) {
        const res = await fetchWithTimeout(link.href, 1500);
        if (!res.ok) continue;
        let cssText = await res.text();
        const urlMatches = Array.from(
          cssText.matchAll(/url\((['"]?)(https?:\/\/[^)'"]+)\1\)/g),
        );

        const uniqueUrls = Array.from(new Set(urlMatches.map((m) => m[2])));
        const dataMap = new Map<string, string>();

        await Promise.all(
          uniqueUrls.map(async (fontUrl) => {
            try {
              const fontRes = await fetchWithTimeout(fontUrl, 1500);
              if (!fontRes.ok) return;
              const blob = await fontRes.blob();
              const dataUrl = await blobToDataUrl(blob);
              if (dataUrl) dataMap.set(fontUrl, dataUrl);
            } catch {
              // Skip unreachable font asset
            }
          }),
        );

        for (const [remoteUrl, dataUrl] of dataMap.entries()) {
          cssText = cssText.split(remoteUrl).join(dataUrl);
        }

        if (dataMap.size > 0) {
          cssBlocks.push(cssText);
        }
      }

      return cssBlocks.length > 0 ? cssBlocks.join('\n') : null;
    } catch {
      return null;
    }
  })();

  return cachedFontCssPromise;
}

async function collectStyleBundle(): Promise<CachedStyleBundle> {
  const inlineCssChunks: string[] = [];
  const headNodes = Array.from(
    document.head.querySelectorAll('link[rel="stylesheet"], style'),
  );

  for (const node of headNodes) {
    if (node.tagName === 'STYLE') {
      const text = node.textContent ?? '';
      if (text.trim()) inlineCssChunks.push(text);
    } else if (node.tagName === 'LINK') {
      const linkEl = node as HTMLLinkElement;
      if (!linkEl.href) continue;
      const isSameOrigin = linkEl.href.startsWith(window.location.origin);
      if (!isSameOrigin) continue;
      try {
        const res = await fetchWithTimeout(linkEl.href, 2000);
        if (res.ok) {
          const css = await res.text();
          if (css.trim()) inlineCssChunks.push(css);
        }
      } catch {
        // Fallback: try reading accessible cssRules from document.styleSheets
        const sheet = Array.from(document.styleSheets).find((s) => s.href === linkEl.href);
        if (sheet) {
          try {
            const rules = Array.from(sheet.cssRules)
              .map((r) => r.cssText)
              .join('\n');
            if (rules.trim()) inlineCssChunks.push(rules);
          } catch {
            // ignore inaccessible stylesheet
          }
        }
      }
    }
  }

  const fontCssText = await resolveGoogleFontCssOnce();
  return { inlineCssChunks, fontCssText };
}

function injectExportHelperCss(
  targetDoc: Document,
  viewport: ViewportPreset,
  isModal: boolean,
): void {
  const helperStyle = targetDoc.createElement('style');
  helperStyle.textContent = `
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      width: ${viewport.width}px !important;
      background: var(--fw-bg) !important;
      color: var(--fw-text) !important;
      overflow: ${isModal ? 'hidden' : 'visible'} !important;
    }
    #export-root {
      position: relative !important;
      width: ${viewport.width}px !important;
      min-height: ${viewport.minHeight}px !important;
      ${isModal ? `height: ${viewport.minHeight}px !important; overflow: hidden !important;` : ''}
      background: var(--fw-bg) !important;
      color: var(--fw-text) !important;
      font-family: var(--fw-font-sans) !important;
    }
    .fw-app {
      position: relative !important;
      width: 100% !important;
      min-height: ${viewport.minHeight}px !important;
      ${isModal ? `height: ${viewport.minHeight}px !important; overflow: hidden !important;` : ''}
    }
    .fw-scroll-band,
    .fw-scroll-band--visible,
    .fw-screen-transition,
    .fw-practice-tile,
    .fw-gv-tile,
    .fw-notif-popover {
      opacity: 1 !important;
      transform: none !important;
    }
    *,
    *::before,
    *::after {
      animation: none !important;
      transition: none !important;
    }
    ${
      isModal
        ? `
    .fw-modal-backdrop {
      position: absolute !important;
      inset: 0 !important;
      width: 100% !important;
      height: 100% !important;
      backdrop-filter: none !important;
      background: rgba(6, 8, 12, 0.78) !important;
    }
    `
        : `
    .fw-header {
      position: relative !important;
      top: 0 !important;
      backdrop-filter: none !important;
      background: var(--fw-bg) !important;
    }
    `
    }
  `;
  targetDoc.head.appendChild(helperStyle);
}

async function waitForImages(doc: Document): Promise<void> {
  const imgs = Array.from(doc.images);
  await Promise.all(
    imgs.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete) {
            resolve();
            return;
          }
          const guard = window.setTimeout(resolve, 900);
          img.addEventListener(
            'load',
            () => {
              window.clearTimeout(guard);
              resolve();
            },
            { once: true },
          );
          img.addEventListener(
            'error',
            () => {
              window.clearTimeout(guard);
              resolve();
            },
            { once: true },
          );
        }),
    ),
  );
}

function assertValidPngDataUrl(dataUrl: string, label: string): void {
  if (!dataUrl || !dataUrl.startsWith('data:image/png;base64,')) {
    throw new Error(`Invalid PNG data generated for ${label}.`);
  }
  const base64 = dataUrl.slice('data:image/png;base64,'.length);
  if (base64.length < 180) {
    throw new Error(`Empty PNG output for ${label}.`);
  }
}

async function captureSingleInIframe(params: {
  spec: ExportTargetSpec;
  viewport: ViewportPreset;
  context: ExportRenderContext;
  styleBundle: CachedStyleBundle;
}): Promise<CapturedScreenshot> {
  const { spec, viewport, context, styleBundle } = params;
  const { ExportSceneStage } = await import('./exportScenes.js');

  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.position = 'fixed';
  host.style.left = '0px';
  host.style.top = '0px';
  host.style.width = '0px';
  host.style.height = '0px';
  host.style.overflow = 'hidden';
  host.style.opacity = '0';
  host.style.pointerEvents = 'none';
  host.style.zIndex = '-1';

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.tabIndex = -1;
  iframe.style.width = `${viewport.width}px`;
  iframe.style.height = `${viewport.minHeight}px`;
  iframe.style.border = '0';
  iframe.style.display = 'block';

  host.appendChild(iframe);
  document.body.appendChild(host);

  let root: Root | null = null;
  let renderError: Error | null = null;

  try {
    const iframeDoc = iframe.contentDocument;
    const iframeWin = iframe.contentWindow;
    if (!iframeDoc || !iframeWin) {
      throw new Error('Could not initialize offscreen capture frame.');
    }

    iframeDoc.open();
    iframeDoc.write(`<!doctype html>
<html lang="en" data-theme="${context.themeId}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=${viewport.width}, initial-scale=1.0" />
    <base href="${window.location.origin}/" />
  </head>
  <body>
    <div id="export-root" data-theme="${context.themeId}"></div>
  </body>
</html>`);
    iframeDoc.close();

    iframeDoc.documentElement.dataset.theme = context.themeId;

    if (styleBundle.fontCssText) {
      const fontStyle = iframeDoc.createElement('style');
      fontStyle.textContent = styleBundle.fontCssText;
      iframeDoc.head.appendChild(fontStyle);
    }

    for (const cssText of styleBundle.inlineCssChunks) {
      const styleEl = iframeDoc.createElement('style');
      styleEl.textContent = cssText;
      iframeDoc.head.appendChild(styleEl);
    }

    injectExportHelperCss(iframeDoc, viewport, spec.isModal);

    const mountEl = iframeDoc.getElementById('export-root');
    if (!mountEl) {
      throw new Error('Missing export mount element.');
    }

    root = createRoot(mountEl);
    root.render(
      createElement(
        ExportErrorBoundary,
        {
          onError: (err) => {
            renderError = err;
          },
        },
        createElement(ExportSceneStage, { targetId: spec.id, context }),
      ),
    );

    await waitFrames(iframeWin, 3);
    if (iframeDoc.fonts?.ready) {
      await Promise.race([iframeDoc.fonts.ready.catch(() => {}), delayMs(350)]);
    }
    await waitForImages(iframeDoc);
    await delayMs(spec.settleMs ?? 80);

    if (renderError) {
      throw renderError;
    }

    const measuredHeight = Math.max(
      viewport.minHeight,
      Math.ceil(mountEl.getBoundingClientRect().height),
      mountEl.scrollHeight,
      iframeDoc.body.scrollHeight,
      iframeDoc.documentElement.scrollHeight,
    );
    const fullHeight = spec.isModal ? viewport.minHeight : Math.min(12000, measuredHeight);

    iframe.style.height = `${fullHeight}px`;
    iframeDoc.documentElement.style.minHeight = `${fullHeight}px`;
    iframeDoc.body.style.minHeight = `${fullHeight}px`;
    mountEl.style.minHeight = `${fullHeight}px`;

    await waitFrames(iframeWin, 3);
    await delayMs(50);

    const bgColor =
      iframeWin.getComputedStyle(mountEl).backgroundColor ||
      iframeWin.getComputedStyle(iframeDoc.body).backgroundColor ||
      '#0b0c0f';

    const commonOpts = {
      width: viewport.width,
      height: fullHeight,
      scale: viewport.scale,
      backgroundColor: bgColor,
      features: {
        removeAbnormalAttributes: true,
        removeControlCharacter: true,
      },
    };

    let dataUrl = '';
    try {
      dataUrl = await domToPng(mountEl, {
        ...commonOpts,
        font: styleBundle.fontCssText ? { cssText: styleBundle.fontCssText } : false,
      });
      assertValidPngDataUrl(dataUrl, `${viewport.shortLabel} · ${spec.label}`);
    } catch {
      dataUrl = await domToPng(mountEl, {
        ...commonOpts,
        font: false,
      });
      assertValidPngDataUrl(dataUrl, `${viewport.shortLabel} · ${spec.label}`);
    }

    return {
      id: `${viewport.id}:${spec.id}`,
      targetId: spec.id,
      targetLabel: spec.label,
      category: spec.category,
      viewport,
      fileName: `${spec.fileSlug}_${viewport.id}-${viewport.width}px.png`,
      width: viewport.width,
      height: fullHeight,
      dataUrl,
    };
  } finally {
    root?.unmount();
    host.remove();
  }
}

export async function runScreenshotCaptureBatch(params: {
  targetIds: readonly ExportTargetId[];
  viewports: readonly ViewportPreset[];
  context: ExportRenderContext;
  onProgress?: (completed: number, total: number, currentLabel: string) => void;
  isCancelled?: () => boolean;
}): Promise<CapturedScreenshot[]> {
  const { targetIds, viewports, context, onProgress, isCancelled } = params;
  const specs = EXPORT_TARGETS.filter((t) => targetIds.includes(t.id));
  const jobs: Array<{ spec: ExportTargetSpec; viewport: ViewportPreset }> = [];

  for (const viewport of viewports) {
    for (const spec of specs) {
      jobs.push({ spec, viewport });
    }
  }

  onProgress?.(0, jobs.length, 'Preparing styles & fonts…');
  const styleBundle = await collectStyleBundle();

  const results: CapturedScreenshot[] = [];
  for (let i = 0; i < jobs.length; i += 1) {
    if (isCancelled?.()) break;
    const { spec, viewport } = jobs[i];
    onProgress?.(i, jobs.length, `${viewport.shortLabel} · ${spec.label}`);
    const shot = await captureSingleInIframe({
      spec,
      viewport,
      context,
      styleBundle,
    });
    results.push(shot);
  }

  onProgress?.(results.length, jobs.length, 'Capture complete');
  return results;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  const header = dataUrl.slice(0, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  const mime = header.match(/data:([^;]+)/)?.[1] ?? 'image/png';
  const binary = window.atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export function triggerDataUrlDownload(dataUrl: string, fileName: string): void {
  if (dataUrl.startsWith('data:')) {
    const blob = dataUrlToBlob(dataUrl);
    const objectUrl = URL.createObjectURL(blob);
    try {
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } finally {
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
    }
    return;
  }

  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export async function downloadScreenshotsZip(
  captures: readonly CapturedScreenshot[],
  zipName = 'fuseword-screenshots.zip',
): Promise<void> {
  const zip = new JSZip();
  const multiViewport = new Set(captures.map((c) => c.viewport.id)).size > 1;

  for (const item of captures) {
    const base64 = item.dataUrl.split(',')[1] ?? '';
    const path = multiViewport
      ? `${item.viewport.folderName}/${item.fileName}`
      : item.fileName;
    zip.file(path, base64, { base64: true });
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  try {
    triggerDataUrlDownload(url, zipName);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
}
