/**
 * The print's own font, one file per page. Each page of the mushaf is drawn with a
 * font that carries exactly the shapes that page needs, which is why the paper can
 * set fifteen full lines at a size our general text face cannot reach.
 *
 * Loaded when a page is opened and then kept: the first look needs the network, every
 * look after it does not.
 */
const ORIGIN = 'https://verses.quran.foundation/fonts/quran/hafs/v2/woff2';
const loaded = new Map<number, Promise<string>>();

export function pageFont(page: number): Promise<string> {
  const hit = loaded.get(page);
  if (hit !== undefined) return hit;
  const family = `QCF-P${page}`;
  const promise = (async () => {
    if (!document.fonts.check(`1em '${family}'`)) {
      const face = new FontFace(family, `url(${ORIGIN}/p${page}.woff2) format('woff2')`, {
        display: 'block',
      });
      await face.load();
      document.fonts.add(face);
    }
    return family;
  })();
  loaded.set(page, promise);
  promise.catch(() => loaded.delete(page));
  return promise;
}
