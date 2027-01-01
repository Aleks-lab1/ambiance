// Petit travailleur (Worker) du téléphone de l'hôte : met une image du jeu en JPEG sans ralentir la partie (js/online/diffusion.js).
// Reçoit { n, b: ImageBitmap, q: qualité } ; rend { n, a: ArrayBuffer } ou { n, e: erreur }.
let cv = null, g = null;
self.onmessage = async (ev) => {
  const { n, b, q } = ev.data;
  try {
    if (!cv || cv.width !== b.width || cv.height !== b.height) { cv = new OffscreenCanvas(b.width, b.height); g = cv.getContext('2d', { alpha: false }); }
    g.drawImage(b, 0, 0);
    b.close();
    const a = await (await cv.convertToBlob({ type: 'image/jpeg', quality: q })).arrayBuffer();
    self.postMessage({ n, a }, [a]);
  } catch (e) { self.postMessage({ n, e: String(e) }); }
};
