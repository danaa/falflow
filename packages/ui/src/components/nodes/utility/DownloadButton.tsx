import { downloadMedia, generateFilename } from '../../../utils/download-media.js';

export function DownloadButton({ url, mediaType }: { url: string; mediaType: 'image' | 'video' | 'audio' }) {
  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    downloadMedia(url, generateFilename(mediaType, url));
  };

  return (
    <button
      className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-blue-400 text-xs px-1 transition-opacity"
      onClick={handleClick}
      title={`Download ${mediaType}`}
    >
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 2v6M3.5 5.5 6 8l2.5-2.5M2.5 10h7" />
      </svg>
    </button>
  );
}
