// Règles de calcul des services. Aucune dépendance au navigateur :
// ce fichier est aussi importé par les tests (node tests/calcul.test.mjs).

// Durée de référence d'un service : 7h22.
export const DUREE_REFERENCE = 7 * 60 + 22;

// "06:05" -> 365. Renvoie null si l'heure est vide ou invalide.
export function enMinutes(heure) {
  if (typeof heure !== 'string') return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(heure.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

// Durée d'une partie de service. Une fin plus petite que la prise veut dire
// que le service s'est terminé après minuit.
export function dureePartie(prise, fin) {
  const debut = enMinutes(prise);
  const arret = enMinutes(fin);
  if (debut === null || arret === null) return null;
  let duree = arret - debut;
  if (duree < 0) duree += 24 * 60;
  return duree;
}

// Durée travaillée d'un service, coupure exclue.
export function dureeService(service) {
  const premiere = dureePartie(service.prise, service.fin);
  if (premiere === null) return null;
  if (!service.coupure) return premiere;
  const seconde = dureePartie(service.prise2, service.fin2);
  if (seconde === null) return null;
  return premiere + seconde;
}

// Minutes au-delà de 7h22. Une journée plus courte compte comme 7h22 : 0, jamais négatif.
export function minutesEnPlus(service) {
  const duree = dureeService(service);
  if (duree === null) return 0;
  return Math.max(0, duree - DUREE_REFERENCE);
}

// 487 -> "8h07", 8 -> "0h08".
export function formatDuree(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h${String(m).padStart(2, '0')}`;
}

// "2026-10-24" -> "2026-10"
export function moisDe(date) {
  return date.slice(0, 7);
}

// Récapitulatif d'un mois ("2026-10") à partir de la liste complète des services.
export function recapMois(services, mois) {
  const duMois = services
    .filter((s) => moisDe(s.date) === mois)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.prise || '').localeCompare(b.prise || ''));
  const jours = new Set(duMois.map((s) => s.date));
  const repos = duMois.filter((s) => s.reposTravaille);
  return {
    services: duMois,
    joursTravailles: jours.size,
    minutesEnPlus: duMois.reduce((total, s) => total + minutesEnPlus(s), 0),
    reposTravailles: repos,
  };
}
