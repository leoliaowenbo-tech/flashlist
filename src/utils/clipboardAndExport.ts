/**
 * 跨平台剪贴板、文件导出与打印工具
 * 兼容：macOS 原生 WKWebView (app://)、Windows Electron (file://) 与现代浏览器 (https://)
 */

declare global {
  interface Window {
    webkit?: {
      messageHandlers?: {
        nativeSpeech?: { postMessage: (msg: any) => void };
        windowDrag?: { postMessage: (msg: any) => void };
        saveFile?: { postMessage: (msg: { filename: string; content: string }) => void };
        nativePrint?: { postMessage: (msg: any) => void };
      };
    };
  }
}

/**
 * 复制文本到剪贴板（自动兼容非安全上下文如 macOS app:// 及焦点恢复）
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;

  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 回退到 execCommand
  }

  const previousFocus = document.activeElement as HTMLElement | null;
  const field = Object.assign(document.createElement('textarea'), { value: text });
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;inset-block-start:0;left:-9999px;opacity:0';
  document.body.append(field);
  field.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
    previousFocus?.focus?.({ preventScroll: true });
  }
}

/**
 * 导出文本文件（macOS 原生壳调用 NSSavePanel，Electron/浏览器延迟释放 Blob URL 防止下载中断）
 */
export function saveTextFile(
  filename: string,
  content: string,
  mimeType: string = 'text/plain;charset=utf-8'
): void {
  if (typeof window !== 'undefined' && window.webkit?.messageHandlers?.saveFile) {
    window.webkit.messageHandlers.saveFile.postMessage({ filename, content });
    return;
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/**
 * 打印当前报告（macOS 原生壳调用 NSPrintOperation，Electron/浏览器调用 window.print）
 */
export function printCurrentReport(): void {
  if (typeof window !== 'undefined' && window.webkit?.messageHandlers?.nativePrint) {
    window.webkit.messageHandlers.nativePrint.postMessage('print');
    return;
  }
  window.print();
}
