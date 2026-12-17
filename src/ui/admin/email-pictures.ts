import type { InlineFile } from '../../store/graph';

/** A picture file from the website, as base64. Refuses a missing file or anything that isn't a picture. */
export async function fileBase64(url: string, get: typeof fetch = fetch): Promise<string> {
  const res = await get(url);
  if (!res.ok || !(res.headers.get('content-type') ?? '').startsWith('image/')) throw new Error(`Couldn’t load ${url}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** The invite's inline pictures. The ribbon band and logo are required; the sender's photo is optional. */
export function emailPictures(p: { logo: string; ribbons: string; photo: string | null }): InlineFile[] {
  if (!p.logo || !p.ribbons) throw new Error('The email’s pictures haven’t loaded yet. Reload the page and try again.');
  const data = (url: string) => url.split(',')[1];
  const files: InlineFile[] = [
    { cid: 'btm-logo', name: 'btm-logo.png', type: 'image/png', base64: data(p.logo) },
    { cid: 'btm-ribbons', name: 'ribbons.png', type: 'image/png', base64: data(p.ribbons) },
  ];
  if (p.photo) files.push({ cid: 'btm-sig-photo', name: 'photo.jpg', type: 'image/jpeg', base64: data(p.photo) });
  return files;
}
