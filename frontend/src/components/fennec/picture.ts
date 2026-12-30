/** فطن's parts for a look, fetched and decoded once for the whole site. */
const pictures = new Map<string, Promise<HTMLImageElement>>();

export function fennecPicture(look: string) {
  let p = pictures.get(look);
  if (!p) {
    const img = new Image();
    img.src = `/fennec/${look}.webp`;
    p = img.decode().then(() => img);
    // a failed fetch (offline) may succeed later
    p.catch(() => pictures.delete(look));
    pictures.set(look, p);
  }
  return p;
}
