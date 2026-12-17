import { useEffect, useState } from 'preact/hooks';
import { photoFromFile } from '../../lib/image';
import { useSession, useStore } from '../context';
import { Avatar } from '../parts/Avatar';

/** The signed-in person's own profile: photo, name, job title and phone. */
export function Profile() {
  const store = useStore();
  const { me } = useSession();
  const [name, setName] = useState(me.name);
  const [title, setTitle] = useState(me.title ?? '');
  const [phone, setPhone] = useState(me.phone ?? '');
  const [photo, setPhoto] = useState<string | null>(me.photo);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setPhoto(me.photo); }, [me.photo]);

  const pick = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setError('');
    try { setPhoto(await photoFromFile(file)); } catch (err) { setError((err as Error).message); }
  };
  const save = async (e: Event) => {
    e.preventDefault();
    setError('');
    setSaved(false);
    try {
      await store.updateProfile({ name, title, phone, photo });
      setSaved(true);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <>
      <div class="page-head">
        <div>
          <h1 class="page-title">My profile</h1>
          <p class="page-sub">Your photo and details show on your summary, the team pages and People.</p>
        </div>
      </div>
      <form class="card profile-form" onSubmit={save}>
        <div class="profile-photo">
          <Avatar person={{ name: name || me.name, photo }} size={96} />
          <div class="toolbar">
            <label class="btn">
              Choose photo
              <input type="file" accept="image/*" class="sr-only" onChange={pick} />
            </label>
            {photo && <button class="btn" type="button" onClick={() => setPhoto(null)}>Remove photo</button>}
          </div>
          <p class="muted small" style={{ margin: 0 }}>A square crop of your picture, kept small.</p>
        </div>
        <div class="profile-fields">
          <label class="field-label">Name<input class="field" type="text" aria-label="Name" maxLength={80} value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} /></label>
          <label class="field-label">Job title<input class="field" type="text" aria-label="Job title" maxLength={80} placeholder="For example: AI Sales Executive" value={title} onInput={(e) => setTitle((e.target as HTMLInputElement).value)} /></label>
          <label class="field-label">Phone<input class="field" type="text" inputMode="tel" aria-label="Phone" maxLength={30} value={phone} onInput={(e) => setPhone((e.target as HTMLInputElement).value)} /></label>
          <label class="field-label">Email<input class="field" type="text" aria-label="Email" value={me.email} disabled /></label>
          <div class="toolbar">
            <button class="btn btn-primary" type="submit">Save profile</button>
            {saved && <span class="small" role="status" style={{ color: '#15803d' }}>Saved.</span>}
          </div>
          {error && <p class="form-error" role="alert">{error}</p>}
        </div>
      </form>
    </>
  );
}
