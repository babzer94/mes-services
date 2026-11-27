// Lecture du texte des captures, entièrement sur le téléphone (Tesseract).
// Les fichiers de l'outil sont chargés au premier import, puis gardés hors ligne.

import { pretraiter, facteurPour } from './pretraitement.js';
import { analyserCapture, fusionner } from './planning.js';

const DOSSIER = new URL('../vendor/tesseract/', import.meta.url).href;
const HORS_LIGNE = "Impossible de charger l'outil de lecture. La première lecture demande internet : vérifie la connexion et réessaie.";

function chargerScript(src) {
  return new Promise((ok, echec) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = ok;
    s.onerror = () => echec(new Error(HORS_LIGNE));
    document.head.append(s);
  });
}

// Une erreur lisible, quelle que soit la forme de ce que Tesseract renvoie.
function erreurLisible(e) {
  const brut = typeof e === 'string' ? e : e?.message || '';
  if (/fetch|network|load|404|Failed/i.test(brut)) return new Error(HORS_LIGNE);
  return new Error(`La lecture des captures a échoué${brut ? ` (${brut})` : ''}.`);
}

async function imageEnCanvas(fichier) {
  const image = await createImageBitmap(fichier);
  const source = document.createElement('canvas');
  source.width = image.width;
  source.height = image.height;
  const ctx = source.getContext('2d');
  ctx.drawImage(image, 0, 0);
  image.close();
  const facteur = facteurPour(source.width, source.height);
  const { data } = ctx.getImageData(0, 0, source.width, source.height);
  const p = pretraiter(data, source.width, source.height, facteur);
  source.width = source.height = 0; // libère la mémoire tout de suite
  const sortie = document.createElement('canvas');
  sortie.width = p.largeur;
  sortie.height = p.hauteur;
  sortie.getContext('2d').putImageData(new ImageData(p.donnees, p.largeur, p.hauteur), 0, 0);
  return sortie;
}

// fichiers : images choisies. progression(message) : pour afficher où on en est.
export async function lireCaptures(fichiers, progression = () => {}) {
  if (!window.Tesseract) {
    progression("Chargement de l'outil de lecture…");
    await chargerScript(DOSSIER + 'tesseract.min.js');
    // Hors ligne, le fichier peut « se charger » sans rien contenir d'utilisable.
    if (!window.Tesseract) throw new Error(HORS_LIGNE);
  }
  let worker;
  try {
    worker = await window.Tesseract.createWorker('fra', 1, {
      workerPath: DOSSIER + 'worker.min.js',
      corePath: DOSSIER,
      langPath: DOSSIER.replace(/\/$/, ''),
      workerBlobURL: false,
      errorHandler: () => {}, // l'erreur est traitée par le catch ci-dessous
    });
    const listes = [];
    for (const [i, fichier] of [...fichiers].entries()) {
      progression(`Lecture de la capture ${i + 1} sur ${fichiers.length}…`);
      const canvas = await imageEnCanvas(fichier);
      const { data } = await worker.recognize(canvas, {}, { blocks: true });
      canvas.width = canvas.height = 0;
      const lignes = [];
      for (const b of data.blocks || []) for (const p of b.paragraphs) for (const l of p.lines) {
        // Milieu de la ligne : plus fiable que le haut quand une case contient un encadré.
        lignes.push({ texte: l.text.trim(), y: (l.bbox.y0 + l.bbox.y1) / 2 });
      }
      listes.push(analyserCapture(lignes));
    }
    return fusionner(listes);
  } catch (e) {
    throw erreurLisible(e);
  } finally {
    if (worker) await worker.terminate().catch(() => {});
  }
}
