import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { firstIntroVisit, introVideo } from '../lib/intro-video';
import { VideoDialog } from './parts/VideoDialog';

const base = import.meta.env.BASE_URL;

/**
 * The sign-in page, after the approved reference (pin 528821181261040070): lavender page, white frame,
 * a huge rounded headline with playful shapes between the words, dashed connectors and sparkles.
 * Only the system is taken: the words, logo and pictures are BTM's own.
 */
export function SignInPage({ message, children }: { message?: string; children?: ComponentChildren }) {
  // The intro video: it opens by itself the first time someone visits from this browser, and "Watch the intro"
  // opens it again. It is only a pop-up over the page: the sign-in button never waits for it. The "can't get in"
  // pages (those with a message) don't offer it.
  const video = message === undefined ? introVideo() : null;
  const [open, setOpen] = useState<'auto' | 'link' | null>(() => (video && firstIntroVisit() ? 'auto' : null));
  const link = useRef<HTMLButtonElement>(null);
  return (
    <div class="signin">
      <div class="signin-frame">
        <header class="signin-top">
          <img class="signin-logo" src={`${base}brand/btm-logo-ink.png`} alt="BTM Financial" width={130} height={54} />
          <span class="signin-pill">For the BTM team</span>
        </header>

        <h1 class="hero" aria-label="log your day, see the team">
          <span class="hero-line">
            log your
            <span class="shape circle circle-green" aria-hidden="true"><Arrow /></span>
            <span class="shape pill pill-gradient" aria-hidden="true"><span class="knob" /></span>
          </span>
          <span class="hero-line">
            <span class="shape circle circle-yellow" aria-hidden="true">
              <span class="glass-pill"><span class="dash" /></span>
              <span class="connector connector-down"><span class="tip tip-right" /></span>
            </span>
            day, see
            <span class="shape slider" aria-hidden="true">
              <span class="slider-dot" />
              <span class="connector connector-up"><Cursor /></span>
            </span>
          </span>
          <span class="hero-line">
            <span class="shape twin" aria-hidden="true">
              <span class="circle circle-purple" />
              <span class="circle circle-sky" />
              <span class="key-pill"><span class="key-mark">✓</span></span>
            </span>
            the team
          </span>
        </h1>

        <Sparkle class="sparkle s1" fill="#22a95b" />
        <Sparkle class="sparkle s2" fill="#2563eb" />
        <Sparkle class="sparkle s3" fill="#fbbf24" />
        <Sparkle class="sparkle s4" fill="#93c5fd" />

        <p class="signin-lead">{message ?? 'Write a line about what you’re working on for BTM, and see where the team is, every day.'}</p>
        <div class="signin-actions">
          {children}
          {video && <button class="link-btn signin-intro" type="button" ref={link} onClick={() => setOpen('link')}><span aria-hidden="true">▶ </span>Watch the intro</button>}
        </div>
      </div>
      {open && video && (
        <VideoDialog video={video} onClose={() => setOpen(null)}
          returnFocusTo={() => (open === 'link' ? link.current : document.querySelector<HTMLElement>('.signin-cta'))} />
      )}
    </div>
  );
}

/** Microsoft's four-square mark, for the "Sign in with Microsoft" button. */
export function MicrosoftMark() {
  return (
    <svg class="ms-mark" viewBox="0 0 21 21" width="18" height="18" aria-hidden="true">
      <rect x="1" y="1" width="9" height="9" fill="#f25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
      <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
      <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
    </svg>
  );
}

function Arrow() {
  return (
    <svg viewBox="0 0 24 24" class="arrow" aria-hidden="true">
      <path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="#14141b" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}

function Cursor() {
  return (
    <svg viewBox="0 0 24 24" class="cursor" aria-hidden="true">
      <circle cx="7" cy="7" r="5" fill="#3b82f6" stroke="#fff" stroke-width="2" />
      <path d="M10 10l11 4-5 1.6L14.4 21z" fill="#14141b" stroke="#fff" stroke-width="1.4" stroke-linejoin="round" />
    </svg>
  );
}

function Sparkle({ fill, class: cls }: { fill: string; class: string }) {
  return (
    <svg class={cls} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 0c1 6.6 5.4 11 12 12-6.6 1-11 5.4-12 12-1-6.6-5.4-11-12-12C6.6 11 11 6.6 12 0z" fill={fill} />
    </svg>
  );
}
