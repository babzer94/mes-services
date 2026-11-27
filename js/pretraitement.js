// Prépare une capture d'écran pour la lecture de texte : agrandit l'image et
// renforce le contraste (les jours « grisés » du planning sont très pâles).
// Fonction pure sur des pixels RGBA : utilisée par le navigateur et par les tests.

// Niveaux : tout ce qui est plus sombre que NOIR devient noir, plus clair que BLANC devient
// blanc, et l'entre-deux est étiré. Le texte gris pâle redevient foncé sans abîmer le reste.
export const NOIR = 150;
export const BLANC = 245;

export function pretraiter(rgba, largeur, hauteur, facteur = 2) {
  const L = Math.round(largeur * facteur);
  const H = Math.round(hauteur * facteur);
  const sortie = new Uint8ClampedArray(L * H * 4);
  for (let y = 0; y < H; y++) {
    const sy = Math.min(hauteur - 1, Math.floor(y / facteur));
    for (let x = 0; x < L; x++) {
      const i = (sy * largeur + Math.min(largeur - 1, Math.floor(x / facteur))) * 4;
      const lum = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
      const v = Math.max(0, Math.min(255, ((lum - NOIR) * 255) / (BLANC - NOIR)));
      const o = (y * L + x) * 4;
      sortie[o] = sortie[o + 1] = sortie[o + 2] = v;
      sortie[o + 3] = 255;
    }
  }
  return { donnees: sortie, largeur: L, hauteur: H };
}

// Agrandissement adapté à la capture : les petites captures (≈ 570 px de large) sont
// doublées ; les grandes (≥ 1150 px) gardées telles quelles ; et l'image traitée ne
// dépasse jamais 12 millions de pixels (limite des téléphones).
export function facteurPour(largeur, hauteur) {
  const facteur = largeur <= 600 ? 2 : Math.max(0.5, Math.min(1, 1150 / largeur));
  const max = Math.sqrt(12e6 / (largeur * hauteur));
  return Math.min(facteur, max);
}
