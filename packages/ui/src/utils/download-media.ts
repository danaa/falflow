function getExtensionFromUrl(url: string, fallback: string): string {
  try {
    const pathname = new URL(url).pathname;
    const ext = pathname.split('.').pop()?.toLowerCase();
    if (ext && ['png', 'jpg', 'jpeg', 'webp', 'gif', 'mp4', 'webm', 'mov', 'wav', 'mp3', 'ogg'].includes(ext)) {
      return ext;
    }
  } catch {}
  return fallback;
}

function getExtensionFromDataUrl(url: string, fallback: string): string {
  const match = url.match(/^data:(?:image|video|audio)\/([\w+]+);/);
  if (match) {
    const sub = match[1].toLowerCase();
    if (sub === 'jpeg') return 'jpg';
    return sub;
  }
  return fallback;
}

const DEFAULT_EXT: Record<string, string> = { image: 'png', video: 'mp4', audio: 'wav' };

export function generateFilename(mediaType: 'image' | 'video' | 'audio', url: string): string {
  const ext = url.startsWith('data:')
    ? getExtensionFromDataUrl(url, DEFAULT_EXT[mediaType])
    : getExtensionFromUrl(url, DEFAULT_EXT[mediaType]);
  return `falflow-${mediaType}-${Date.now()}.${ext}`;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mime = header.match(/:(.*?);/)?.[1] ?? 'application/octet-stream';
  const bytes = atob(base64);
  const arr = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function downloadMedia(url: string, filename: string): Promise<void> {
  if (url.startsWith('data:')) {
    triggerDownload(dataUrlToBlob(url), filename);
    return;
  }

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    triggerDownload(blob, filename);
  } catch {
    // CORS or network error — open in new tab as fallback
    window.open(url, '_blank');
  }
}
