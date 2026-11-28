// Mode photo du Replay Theater (COMPLETE-020) : enregistrer une image de la scène 3D vue par la caméra libre, interface masquée. Module sans dépendance au jeu (il prend un canvas) ;
// la mise en scène (pause, caméra libre, interface masquée) est dans theater/session.js. VISUEL SEULEMENT : il lit l'image du canvas, n'écrit rien dans la course.
import { FILE_PREFIX } from './version.js';
import { downloadBlob } from './videoExport.js';

// Nom de fichier sûr : « trackigami-photo-<circuit>-<minutes>m<secondes>s.png » (lettres, chiffres, tirets) ; le temps est celui du replay au moment de la prise.
export function photoFileName(name, seconds = 0) {
  const slug = String(name || 'replay').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'replay';
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${FILE_PREFIX}-photo-${slug}-${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s.png`;
}

export const photoSupported = (canvas) => !!(canvas && typeof canvas.toBlob === 'function');

// Image PNG du canvas, telle qu'elle est À CET INSTANT : à appeler juste après le rendu de la scène (sans cela, un canvas WebGL peut rendre une image vide).
export function canvasToPng(canvas) {
  return new Promise((resolve, reject) => {
    if (!photoSupported(canvas)) { reject(new Error('L’enregistrement d’image n’est pas disponible dans ce navigateur.')); return; }
    try { canvas.toBlob((b) => (b && b.size ? resolve(b) : reject(new Error('L’image n’a pas pu être créée.'))), 'image/png'); } catch (e) { reject(e); }
  });
}

// Prend la photo : renvoie le nom du fichier proposé au téléchargement.
export async function savePhoto(canvas, name, seconds) {
  const blob = await canvasToPng(canvas);
  const file = photoFileName(name, seconds);
  downloadBlob(blob, file);
  return file;
}
