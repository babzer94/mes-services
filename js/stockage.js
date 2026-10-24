// Stockage local sur le téléphone. Toutes les données de l'application vivent
// dans un seul objet versionné ; chaque module (services, et plus tard finances…)
// a sa propre clé à l'intérieur.

const CLE = 'mes-services:donnees';
export const VERSION = 1;

function vide() {
  return { version: VERSION, services: [] };
}

export function charger() {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return vide();
    return { ...vide(), ...JSON.parse(brut) };
  } catch {
    return vide();
  }
}

export function enregistrer(donnees) {
  localStorage.setItem(CLE, JSON.stringify(donnees));
  // Demande au navigateur de ne pas effacer ces données en cas de manque de place.
  navigator.storage?.persist?.().catch(() => {});
}

// Remplace toutes les données (restauration). Vérifie la forme avant d'écraser.
export function remplacer(donnees) {
  if (!donnees || typeof donnees !== 'object' || !Array.isArray(donnees.services)) {
    throw new Error('Ce fichier ne contient pas de sauvegarde valide.');
  }
  enregistrer({ ...vide(), ...donnees, version: VERSION });
}

export function nouvelId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
