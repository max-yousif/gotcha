/**
 * Verkleint een gekozen afbeelding (bv. een logo) tot max. `size` pixels en geeft ze terug
 * als data-URL, klein genoeg om in de browser te bewaren en scherp genoeg om af te drukken.
 */
export function shrinkImage(file: File, size = 240): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Kies een afbeelding (bv. .png of .jpg).'));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, size / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Deze afbeelding kon niet geopend worden.'));
    };
    img.src = url;
  });
}
