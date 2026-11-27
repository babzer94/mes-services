// Stockage local sur le téléphone. Toutes les données de l'application vivent
// dans un seul objet versionné ; chaque module (services, et plus tard finances…)
// a sa propre clé à l'intérieur.

const CLE = 'mes-services:donnees';
// Copies de secours : jamais écrasées par une saisie normale.
export const CLE_ILLISIBLE = 'mes-services:donnees:illisible';
export const CLE_AVANT_RESTAURATION = 'mes-services:donnees:avant-restauration';
export const VERSION = 2;

// Vrai si les données enregistrées n'ont pas pu être lues au démarrage.
export let donneesIllisibles = false;

// Version 2 : planning, ajouts/retraits de minutes, congés et notes du mois.
// Une sauvegarde ou des données de la version 1 reçoivent simplement ces clés vides.
function vide() {
  return {
    version: VERSION,
    services: [],
    planning: {},
    ajustements: [],
    conges: { depart: null, dateDepart: null, jours: [] },
    recups: [], // jours de TS posés : −7h22 chacun
    soldeHS: null, // { minutes, date } : chiffre de l'appli RATP à cette date
    notes: {},
  };
}

const estObjet = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const RE_DATE = /^\d{4}-\d{2}-\d{2}$/;

// Remet chaque clé dans la bonne forme (une valeur absente, nulle ou du mauvais
// type devient vide), sans toucher aux services ni aux clés inconnues.
function normaliser(brut) {
  const d = { ...vide(), ...brut, version: VERSION };
  if (!Array.isArray(d.services)) d.services = [];
  if (!estObjet(d.planning)) d.planning = {};
  // Éléments abîmés à l'intérieur des listes : écartés (l'application n'en crée jamais).
  for (const [date, jour] of Object.entries(d.planning)) if (!estObjet(jour)) delete d.planning[date];
  const jourValide = (j) => estObjet(j) && RE_DATE.test(j.date || '');
  if (!Array.isArray(d.ajustements)) d.ajustements = [];
  d.ajustements = d.ajustements.filter((a) => jourValide(a) && Number.isFinite(a.minutes));
  if (!estObjet(d.conges)) d.conges = vide().conges;
  if (!Array.isArray(d.conges.jours)) d.conges.jours = [];
  d.conges.jours = d.conges.jours.filter(jourValide);
  if (!Array.isArray(d.recups)) d.recups = [];
  d.recups = d.recups.filter(jourValide);
  if (!estObjet(d.notes)) d.notes = {};
  if (!estObjet(d.soldeHS) || typeof d.soldeHS.minutes !== 'number' || !RE_DATE.test(d.soldeHS.date)) d.soldeHS = null;
  return d;
}

export function charger() {
  let brut = null;
  try {
    brut = localStorage.getItem(CLE);
  } catch {
    return vide(); // stockage inaccessible : l'application démarre quand même
  }
  if (!brut) return vide();
  try {
    const d = JSON.parse(brut);
    if (!estObjet(d)) throw new Error('forme inattendue');
    return normaliser(d);
  } catch {
    // Données illisibles : on en garde une copie avant toute nouvelle écriture,
    // pour ne jamais les perdre, et l'application prévient l'utilisateur.
    // Une copie déjà gardée n'est jamais écrasée : une nouvelle copie prend une autre clé.
    donneesIllisibles = true;
    try {
      const existante = localStorage.getItem(CLE_ILLISIBLE);
      if (!existante) localStorage.setItem(CLE_ILLISIBLE, brut);
      else if (existante !== brut) localStorage.setItem(`${CLE_ILLISIBLE}:${Date.now()}`, brut);
    } catch {
      // Plus de place pour la copie : on ne pourra pas la garder, l'alerte reste affichée.
    }
    return vide();
  }
}

export function enregistrer(donnees) {
  localStorage.setItem(CLE, JSON.stringify(donnees));
  // Demande au navigateur de ne pas effacer ces données en cas de manque de place.
  navigator.storage?.persist?.().catch(() => {});
}

// Vérifie qu'une sauvegarde a bien la forme attendue avant de remplacer quoi que ce soit.
export function verifierSauvegarde(donnees) {
  const invalide = () => new Error('Ce fichier ne contient pas de sauvegarde valide.');
  if (!estObjet(donnees) || !Array.isArray(donnees.services)) throw invalide();
  for (const s of donnees.services) {
    if (!estObjet(s) || !RE_DATE.test(s.date || '')) throw invalide();
  }
}

// Remplace toutes les données (restauration). Les données actuelles sont d'abord
// copiées à part, pour pouvoir revenir en arrière.
export function remplacer(donnees) {
  verifierSauvegarde(donnees);
  const actuel = localStorage.getItem(CLE);
  if (actuel) localStorage.setItem(CLE_AVANT_RESTAURATION, actuel);
  enregistrer(normaliser(donnees));
  donneesIllisibles = false;
}

export function nouvelId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
