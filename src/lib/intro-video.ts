/**
 * The intro video for Directors: an unlisted YouTube video, shown in a pop-up on the Dashboard.
 * Set INTRO_VIDEO_ID to the video's id (the part after v= in its address). While it is empty, no button shows.
 */
export const INTRO_VIDEO_ID = 'HGLI1aeHd1w';

const ID = /^[A-Za-z0-9_-]{6,20}$/;

export type IntroVideo = { embedUrl: string; watchUrl: string };

/** The player and watch-page addresses for a YouTube video id (refuses anything else). */
export function introVideoUrls(id: string): IntroVideo {
  if (!ID.test(id)) throw new Error('Not a YouTube video id');
  // The no-cookie host, captions on, no "related videos" from other channels at the end.
  return {
    embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0&cc_load_policy=1&modestbranding=1&playsinline=1`,
    watchUrl: `https://www.youtube.com/watch?v=${id}`,
  };
}

/** The configured video, or null until one is set. */
export function introVideo(): IntroVideo | null {
  return INTRO_VIDEO_ID ? introVideoUrls(INTRO_VIDEO_ID) : null;
}

/** The browser remembers (here) that the sign-in page has already shown the intro by itself. */
export const INTRO_SEEN_KEY = 'btm-team-log-intro-seen';

/**
 * True exactly once per browser: the first time the sign-in page asks. It reads and writes the flag in one go,
 * so a browser that blocks storage (and so can't remember) never gets the intro pushed on it at every visit.
 */
export function firstIntroVisit(): boolean {
  try {
    if (localStorage.getItem(INTRO_SEEN_KEY) !== null) return false;
    localStorage.setItem(INTRO_SEEN_KEY, '1');
    return true;
  } catch {
    return false;
  }
}
