// Affichage des dates en français.

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
  'septembre', 'octobre', 'novembre', 'décembre'];
const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];

function versDate(iso) {
  const [a, m, j] = iso.split('-').map(Number);
  return new Date(a, m - 1, j);
}

// "2026-10" -> "Octobre 2026"
export function nomMois(mois) {
  const [a, m] = mois.split('-').map(Number);
  const nom = MOIS[m - 1];
  return `${nom[0].toUpperCase()}${nom.slice(1)} ${a}`;
}

// "2026-10-24" -> "24/10"
export function dateCourte(iso) {
  const [, m, j] = iso.split('-');
  return `${j}/${m}`;
}

// "2026-10-24" -> { jour: "sam.", numero: "24" }
export function dateCarte(iso) {
  const d = versDate(iso);
  return { jour: JOURS[d.getDay()], numero: String(d.getDate()) };
}

// "2026-10-24" -> "samedi 24 octobre 2026"
export function dateLongue(iso) {
  return versDate(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export function aujourdhui() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// "2026-10" + 1 -> "2026-11"
export function decalerMois(mois, delta) {
  const [a, m] = mois.split('-').map(Number);
  const d = new Date(a, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
