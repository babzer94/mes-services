// Règles de calcul des services. Aucune dépendance au navigateur :
// ce fichier est aussi importé par les tests (node --test tests/*.test.mjs).

import { nomFerie, joursFeries } from './feries.js';

// Durée de référence d'un service : 7h22.
export const DUREE_REFERENCE = 7 * 60 + 22;

// Lignes desservies en bus articulé (prime « P articulé »).
export const LIGNES_ARTICULEES = [27, 62, 91, 180];

// Heures de nuit : avant 6h00.
const FIN_NUIT = 6 * 60;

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

// Les parties d'un service, en minutes depuis minuit : [[debut, fin], ...].
function parties(service) {
  const liste = [[service.prise, service.fin]];
  if (service.coupure) liste.push([service.prise2, service.fin2]);
  return liste.map(([p, f]) => {
    const debut = enMinutes(p);
    const duree = dureePartie(p, f);
    return debut === null || duree === null ? null : [debut, debut + duree];
  });
}

// Durée travaillée d'un service, coupure exclue.
export function dureeService(service) {
  const p = parties(service);
  if (p.some((x) => x === null)) return null;
  return p.reduce((total, [d, f]) => total + f - d, 0);
}

// Minutes travaillées avant 6h00 (y compris après minuit).
export function minutesNuit(service) {
  const p = parties(service);
  if (p.some((x) => x === null)) return 0;
  const chevauche = (d, f, a, b) => Math.max(0, Math.min(f, b) - Math.max(d, a));
  return p.reduce((total, [d, f]) => total + chevauche(d, f, 0, FIN_NUIT) + chevauche(d, f, 1440, 1440 + FIN_NUIT), 0);
}

// Un repos travaillé : coché à la main, ou prévu « RH » au planning.
export function estReposTravaille(service, planning = {}) {
  return Boolean(service.reposTravaille) || planning[service.date]?.type === 'repos';
}

// Minutes en plus d'une journée. Jour normal : ce qui dépasse 7h22 sur le total
// de la journée (plusieurs services le même jour s'additionnent, une journée plus
// courte compte 0). Repos travaillé : toute la journée.
export function minutesEnPlusJour(services, planning = {}) {
  const durees = services.map(dureeService).filter((d) => d !== null);
  if (!durees.length) return 0;
  const total = durees.reduce((t, d) => t + d, 0);
  if (services.some((s) => estReposTravaille(s, planning))) return total;
  return Math.max(0, total - DUREE_REFERENCE);
}

// Minutes en plus d'un service seul (aperçu du formulaire).
export function minutesEnPlus(service, planning = {}) {
  return minutesEnPlusJour([service], planning);
}

// Minutes en plus par date : Map { "2026-11-03" => 8, ... }.
export function minutesParJour(services, planning = {}) {
  const parDate = new Map();
  for (const s of services) parDate.set(s.date, [...(parDate.get(s.date) || []), s]);
  return new Map([...parDate].map(([date, liste]) => [date, minutesEnPlusJour(liste, planning)]));
}

// Une durée qui ressemble à une erreur de saisie (0 ou plus de 14h).
export function dureeSuspecte(duree) {
  return duree !== null && (duree === 0 || duree > 14 * 60);
}

// "16_062 101" -> 62. null si le code ne commence pas par numéro_ligne.
export function ligneDuService(code) {
  const m = /^\s*\d+\s*_\s*(\d{2,3})\b/.exec(code || '');
  return m ? Number(m[1]) : null;
}

export function estArticule(code) {
  return LIGNES_ARTICULEES.includes(ligneDuService(code));
}

// 0 = dimanche … 6 = samedi
export function jourSemaine(date) {
  const [a, m, j] = date.split('-').map(Number);
  return new Date(a, m - 1, j).getDay();
}

// Férié qui compte : un jour férié travaillé qui ne tombe pas un dimanche.
export function estFerieTravaille(date) {
  return nomFerie(date) !== null && jourSemaine(date) !== 0;
}

// 437 -> 7.28 (heures en centièmes, arrondies comme sur le décompte).
export function enCentiemes(minutes) {
  return Math.round((minutes / 60) * 100) / 100;
}

// 455 -> "07,58" ; -60 -> "-01,00"
export function formatCentiemes(minutes) {
  const c = enCentiemes(Math.abs(minutes));
  const [ent, dec] = c.toFixed(2).split('.');
  return `${minutes < 0 ? '-' : ''}${ent.padStart(2, '0')},${dec}`;
}

// 487 -> "8h07", 8 -> "0h08", -30 -> "-0h30".
export function formatDuree(minutes) {
  const signe = minutes < 0 ? '-' : '';
  const abs = Math.abs(minutes);
  return `${signe}${Math.floor(abs / 60)}h${String(abs % 60).padStart(2, '0')}`;
}

// "2026-10-24" -> "2026-10"
export function moisDe(date) {
  return date.slice(0, 7);
}

// Services du mois, triés par date puis par heure de prise.
function servicesDuMois(services, mois) {
  return services
    .filter((s) => moisDe(s.date) === mois)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.prise || '').localeCompare(b.prise || ''));
}

// Compteur jours fériés : chaque jour férié qui ne tombe pas un dimanche rapporte 7h22,
// qu'il soit travaillé ou non. Renvoie les dates des fériés comptés entre deux dates incluses.
export function feriesComptes(debut, fin) {
  const dates = [];
  for (let a = Number(debut.slice(0, 4)); a <= Number(fin.slice(0, 4)); a++) {
    for (const date of Object.keys(joursFeries(a))) {
      if (date >= debut && date <= fin && jourSemaine(date) !== 0) dates.push(date);
    }
  }
  return dates.sort();
}

// Dates (distinctes) de jours fériés travaillés parmi des services.
function datesFeries(services) {
  return [...new Set(services.filter((s) => estFerieTravaille(s.date)).map((s) => s.date))].sort();
}

// Récapitulatif d'un mois ("2026-10") à partir de toutes les données.
export function recapMois(donnees, mois) {
  const planning = donnees.planning || {};
  const services = servicesDuMois(donnees.services || [], mois);
  const ajustements = (donnees.ajustements || [])
    .filter((a) => moisDe(a.date) === mois)
    .sort((a, b) => a.date.localeCompare(b.date));
  const conges = (donnees.conges?.jours || []).filter((c) => moisDe(c.date) === mois);
  const ts = (donnees.recups || []).filter((r) => moisDe(r.date) === mois);
  const parJour = minutesParJour(services, planning);
  const minutesServices = [...parJour.values()].reduce((t, m) => t + m, 0);
  const minutesAjustements = ajustements.reduce((t, a) => t + a.minutes, 0);
  const minutesTS = -ts.length * DUREE_REFERENCE;
  return {
    services,
    parJour,
    ajustements,
    conges,
    ts,
    joursTravailles: new Set(services.map((s) => s.date)).size,
    minutesServices,
    minutesAjustements,
    minutesTS,
    minutesEnPlus: minutesServices + minutesAjustements + minutesTS,
    reposTravailles: services.filter((s) => estReposTravaille(s, planning)),
    feriesTravailles: datesFeries(services),
    feries: feriesComptes(`${mois}-01`, `${mois}-31`),
  };
}

// Tous les mouvements du compteur d'heures sup, datés : services, ajouts/retraits, TS (−7h22).
function mouvementsHeuresSup(donnees) {
  const planning = donnees.planning || {};
  return [
    ...[...minutesParJour(donnees.services || [], planning)].map(([date, minutes]) => ({ date, minutes })),
    ...(donnees.ajustements || []).map((a) => ({ date: a.date, minutes: a.minutes })),
    ...(donnees.recups || []).map((r) => ({ date: r.date, minutes: -DUREE_REFERENCE })),
  ];
}

// Solde du compteur d'heures sup. Avec un point de départ (chiffre de l'appli RATP à une
// date) : ce chiffre + ce qui est daté après. Sans point de départ : tout ce qui est noté.
// Il s'additionne en continu, sans remise à zéro.
export function soldeHeuresSup(donnees) {
  const depart = donnees.soldeHS;
  const mouvements = mouvementsHeuresSup(donnees);
  if (!depart) return mouvements.reduce((t, m) => t + m.minutes, 0);
  return depart.minutes + mouvements.filter((m) => m.date > depart.date).reduce((t, m) => t + m.minutes, 0);
}

// Date du jour en heure locale : "2026-11-27".
export function isoLocal(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Les compteurs (jours fériés, repos travaillés, TS récupérés) démarrent au 1er août 2026
// (début des compteurs à la RATP). Ils s'additionnent ensuite en continu.
export const DEBUT_COMPTEURS = '2026-08-01';
export const DEBUT_COMPTEUR_FERIES = DEBUT_COMPTEURS;

// Repos travaillés (en jours, une date = un jour) et TS récupérés depuis le début des compteurs.
export function cumulsDepuisDebut(donnees) {
  const planning = donnees.planning || {};
  const depuis = (d) => d >= DEBUT_COMPTEURS;
  const repos = new Set(
    (donnees.services || []).filter((s) => depuis(s.date) && estReposTravaille(s, planning)).map((s) => s.date)
  );
  const ts = (donnees.recups || []).filter((r) => depuis(r.date));
  return { reposTravailles: repos.size, ts: ts.length, minutesTS: ts.length * DUREE_REFERENCE };
}

// Jours fériés du compteur : depuis le début du compteur jusqu'à une date (incluse),
// par défaut aujourd'hui.
export function feriesCompteur(jusquau = new Date()) {
  const limite = typeof jusquau === 'string' ? jusquau : isoLocal(jusquau);
  return feriesComptes(DEBUT_COMPTEUR_FERIES, limite);
}

// Jours fériés comptés depuis le 1er janvier de l'année jusqu'à une date (incluse),
// par défaut aujourd'hui. Comparaison en heure locale.
export function feriesAnnee(annee, jusquau = new Date()) {
  const limite = typeof jusquau === 'string' ? jusquau : isoLocal(jusquau);
  return feriesComptes(`${annee}-01-01`, `${annee}-12-31`).filter((d) => d <= limite);
}

// Solde de congés : solde de départ moins les congés posés depuis la date de départ.
export function soldeConges(donnees) {
  const c = donnees.conges || {};
  if (typeof c.depart !== 'number') return null;
  const pris = (c.jours || []).filter((j) => !c.dateDepart || j.date >= c.dateDepart).length;
  return c.depart - pris;
}
