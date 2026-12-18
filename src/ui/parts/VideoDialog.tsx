import { useEffect, useRef } from 'preact/hooks';
import type { IntroVideo } from '../../lib/intro-video';

/**
 * The intro video in a pop-up, with captions on. Closing it removes the player, so the sound stops, and puts
 * focus back where it was (or on `returnFocusTo`, for a pop-up that opened by itself).
 */
export function VideoDialog({ video, onClose, returnFocusTo }: { video: IntroVideo; onClose: () => void; returnFocusTo?: () => HTMLElement | null }) {
  const box = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(document.activeElement);
  const back = useRef(returnFocusTo);
  back.current = returnFocusTo;

  useEffect(() => () => {
    const target = back.current?.() ?? (opener.current instanceof HTMLElement && opener.current !== document.body ? opener.current : null);
    target?.focus();
  }, []);

  useEffect(() => {
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div class="dialog-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div class="dialog card video-dialog" role="dialog" aria-modal="true" aria-label="How BTM Team Log works" tabIndex={-1} ref={box}>
        <div class="dialog-head">
          <h2 class="page-title" style={{ fontSize: '20px', margin: 0 }}>How BTM Team Log works</h2>
          <button class="btn btn-small" type="button" onClick={onClose}>Close</button>
        </div>
        <div class="video-frame">
          <iframe title="BTM Team Log: how it works" src={video.embedUrl}
            allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin" />
        </div>
        <p class="small muted" style={{ margin: 0 }}>About 80 seconds, with captions. <a href={video.watchUrl} target="_blank" rel="noopener noreferrer">Open on YouTube</a></p>
      </div>
    </div>
  );
}
