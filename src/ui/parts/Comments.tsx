import { useEffect, useState } from 'preact/hooks';
import { canComment } from '../../lib/collab';
import { formatMoment } from '../../lib/dates';
import { COMMENT_MAX } from '../../store/checks';
import type { Comment, Item } from '../../store/types';
import { useSession, useStore, useWatch } from '../context';

/**
 * The conversation under a line. Anyone who can see the line reads it; the line's owner, their team
 * leader and admins write. Nothing is emailed: new comments show in the Inbox.
 */
export function Comments({ item, canWrite, onDraft }: {
  item: Item;
  /** Whether you may write here, when the page knows (a Project Manager on a task). */
  canWrite?: boolean;
  /** Told whether something is typed but not posted. */
  onDraft?: (has: boolean) => void;
}) {
  const store = useStore();
  const { access, team } = useSession();
  const list = useWatch<Comment[] | null>((cb) => store.watchComments(item.id, cb), [store, item.id], null);
  const can = canWrite ?? canComment(access, team, item.owner);
  const [body, setBody] = useState('');
  const typed = can && !!body.trim();
  useEffect(() => { onDraft?.(typed); }, [typed]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    setError('');
    setBusy(true);
    try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const post = (e: Event) => {
    e.preventDefault();
    void run(async () => { await store.addComment(item.id, body); setBody(''); });
  };

  return (
    <section class="comments" aria-label="Comments">
      {list === null ? <p class="muted small">Loading comments…</p>
        : list.length === 0 ? <p class="muted small">No comments yet.</p>
          : (
            <ul class="comment-list">
              {list.map((c) => (
                <li class="comment" key={c.id}>
                  <div class="comment-head">
                    <strong>{c.authorName}</strong>
                    <span class="muted small">{formatMoment(c.createdAt)}</span>
                    {c.author === access.email && (
                      <button class="link-btn small" aria-label="Delete comment" disabled={busy} onClick={() => {
                        if (window.confirm('Delete this comment?')) void run(() => store.deleteComment(c.id));
                      }}>Delete</button>
                    )}
                  </div>
                  <p class="comment-body">{c.body}</p>
                </li>
              ))}
            </ul>
          )}
      {can && (
        <form class="comment-form" onSubmit={post}>
          <textarea class="field" aria-label="Write a comment" rows={2} maxLength={COMMENT_MAX} placeholder="Write a comment…"
            value={body} onInput={(e) => setBody((e.target as HTMLTextAreaElement).value)} />
          <button class="btn btn-primary btn-small" type="submit" disabled={busy}>Post</button>
        </form>
      )}
      {error && <p class="form-error" role="alert">{error}</p>}
    </section>
  );
}
