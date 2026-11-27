// Lignes « format décompte » d'un mois : un jour par ligne, comme le décompte
// des heures de l'entreprise, pour pouvoir comparer les deux documents.

import {
  dureeService, minutesNuit, minutesEnPlusJour, estArticule, estFerieTravaille, jourSemaine,
  DUREE_REFERENCE,
} from './calcul.js';

function joursDuMois(mois) {
  const [a, m] = mois.split('-').map(Number);
  const n = new Date(a, m, 0).getDate();
  return Array.from({ length: n }, (_, i) => `${mois}-${String(i + 1).padStart(2, '0')}`);
}

function codePrevu(p) {
  if (!p) return '';
  return p.code || '';
}

export function lignesDecompte(donnees, mois) {
  const planning = donnees.planning || {};
  const services = donnees.services || [];
  const ajustements = donnees.ajustements || [];
  const conges = new Set((donnees.conges?.jours || []).map((c) => c.date));
  const recups = new Set((donnees.recups || []).map((r) => r.date));

  const lignes = joursDuMois(mois).map((date) => {
    const duJour = services
      .filter((s) => s.date === date)
      .sort((a, b) => (a.prise || '').localeCompare(b.prise || ''));
    const travaille = duJour.some((s) => dureeService(s) !== null);
    const js = jourSemaine(date);
    const derniere = duJour[duJour.length - 1];
    return {
      date,
      effectue:
        duJour.map((s) => s.numeroService).filter(Boolean).join(' + ') ||
        (conges.has(date) ? 'CONGÉ' : recups.has(date) ? 'TS' : ''),
      prevu: codePrevu(planning[date]),
      debut: duJour[0]?.prise || '',
      fin: derniere ? (derniere.coupure ? derniere.fin2 : derniere.fin) || '' : '',
      tte: duJour.reduce((t, s) => t + (dureeService(s) ?? 0), 0),
      nuit: duJour.reduce((t, s) => t + minutesNuit(s), 0),
      deuxFois: duJour.some((s) => s.coupure) ? 1 : 0,
      samedi: travaille && js === 6 ? 1 : 0,
      dimanche: travaille && js === 0 ? 1 : 0,
      articule: travaille && duJour.some((s) => estArticule(s.numeroService)) ? DUREE_REFERENCE : 0,
      ferie: travaille && estFerieTravaille(date) ? 1 : 0,
      ts:
        minutesEnPlusJour(duJour, planning) +
        ajustements.filter((a) => a.date === date).reduce((t, a) => t + a.minutes, 0) -
        (recups.has(date) ? DUREE_REFERENCE : 0),
      jtrav: travaille ? 1 : 0,
    };
  });

  const somme = (cle) => lignes.reduce((t, l) => t + l[cle], 0);
  const totaux = Object.fromEntries(
    ['tte', 'nuit', 'deuxFois', 'samedi', 'dimanche', 'articule', 'ferie', 'ts', 'jtrav'].map((c) => [c, somme(c)])
  );
  return { lignes, totaux };
}
