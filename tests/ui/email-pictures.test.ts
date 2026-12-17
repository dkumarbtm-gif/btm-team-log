// The invite's inline pictures: only real pictures are attached, and nothing goes out without them.
import { describe, expect, it } from 'vitest';
import { emailPictures, fileBase64 } from '../../src/ui/admin/email-pictures';

const reply = (status: number, type: string, body = 'PNGDATA') =>
  (async () => new Response(body, { status, headers: { 'content-type': type } })) as unknown as typeof fetch;

describe('the invite email’s pictures', () => {
  it('reads a picture, and refuses a missing file or a page that isn’t a picture', async () => {
    expect(await fileBase64('/brand/x.png', reply(200, 'image/png'))).toBe(btoa('PNGDATA'));
    await expect(fileBase64('/brand/x.png', reply(404, 'text/html'))).rejects.toThrow();
    await expect(fileBase64('/brand/x.png', reply(200, 'text/html', '<!doctype html>'))).rejects.toThrow();
  });

  it('needs both the ribbon band and the logo; adds the photo when there is one', () => {
    const logo = 'data:image/png;base64,TE9HTw==';
    const ribbons = 'data:image/png;base64,UklC';
    expect(() => emailPictures({ logo, ribbons: '', photo: null })).toThrow();
    expect(() => emailPictures({ logo: '', ribbons, photo: null })).toThrow();
    expect(emailPictures({ logo, ribbons, photo: 'data:image/jpeg;base64,UEhP' }).map((f) => [f.cid, f.base64])).toEqual([
      ['btm-logo', 'TE9HTw=='], ['btm-ribbons', 'UklC'], ['btm-sig-photo', 'UEhP'],
    ]);
  });
});
