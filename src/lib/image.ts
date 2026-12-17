// Turns a picked picture into a small square JPEG (160 px) for a profile photo. Browser only.
const SIZE = 160;
const LIMIT = 40000;

export async function photoFromFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Pick a picture file (JPEG or PNG).');
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser couldn’t prepare the photo.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  for (let q = 0.85; q >= 0.4; q -= 0.15) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.length < LIMIT) return url;
  }
  throw new Error('That photo is too large. Try a smaller picture.');
}
