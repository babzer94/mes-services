// Jours fériés français (les 11 jours légaux, dont ceux qui dépendent de Pâques).

// Dimanche de Pâques (algorithme de Meeus/Jones/Butcher).
function paques(annee) {
  const a = annee % 19;
  const b = Math.floor(annee / 100);
  const c = annee % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31);
  const jour = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(annee, mois - 1, jour);
}

function iso(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function plusJours(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

const cache = new Map();

// { "2026-12-25": "Noël", ... } pour une année.
export function joursFeries(annee) {
  if (cache.has(annee)) return cache.get(annee);
  const p = paques(annee);
  const liste = {
    [`${annee}-01-01`]: "Jour de l'an",
    [iso(plusJours(p, 1))]: 'Lundi de Pâques',
    [`${annee}-05-01`]: 'Fête du Travail',
    [`${annee}-05-08`]: 'Victoire 1945',
    [iso(plusJours(p, 39))]: 'Ascension',
    [iso(plusJours(p, 50))]: 'Lundi de Pentecôte',
    [`${annee}-07-14`]: 'Fête nationale',
    [`${annee}-08-15`]: 'Assomption',
    [`${annee}-11-01`]: 'Toussaint',
    [`${annee}-11-11`]: 'Armistice 1918',
    [`${annee}-12-25`]: 'Noël',
  };
  cache.set(annee, liste);
  return liste;
}

// Nom du jour férié, ou null.
export function nomFerie(date) {
  return joursFeries(Number(date.slice(0, 4)))[date] ?? null;
}
