import { createContext, type ComponentChildren } from 'preact';
import { useContext, useMemo, useState } from 'preact/hooks';
import { firstIntroVisitFor, introVideo } from '../lib/intro-video';
import { useSession } from './context';
import { VideoDialog } from './parts/VideoDialog';

type Intro = { /** Is there an intro video to watch? */ available: boolean; /** Open it. */ watch: () => void };
const IntroContext = createContext<Intro>({ available: false, watch: () => {} });
export const useIntro = () => useContext(IntroContext);

/**
 * The intro video after signing in: it opens by itself the first time each person signs in from this browser
 * (never on the sign-in page, which doesn't load the video), and `useIntro().watch()` opens it again.
 * It is only a pop-up over a page that is already there, so it never gets in the app's way.
 */
export function IntroProvider({ children }: { children: ComponentChildren }) {
  const { me } = useSession();
  return <IntroFor key={me.email} email={me.email}>{children}</IntroFor>;
}

function IntroFor({ email, children }: { email: string; children: ComponentChildren }) {
  const video = introVideo();
  const [open, setOpen] = useState<'auto' | 'link' | null>(() => (video && firstIntroVisitFor(email) ? 'auto' : null));
  const value = useMemo<Intro>(() => ({ available: !!video, watch: () => setOpen('link') }), [video]);
  return (
    <IntroContext.Provider value={value}>
      {children}
      {open && video && (
        <VideoDialog video={video} onClose={() => setOpen(null)}
          returnFocusTo={() => document.querySelector<HTMLElement>(open === 'link' ? '.nav-intro' : '.nav-link[aria-current="page"]')} />
      )}
    </IntroContext.Provider>
  );
}
