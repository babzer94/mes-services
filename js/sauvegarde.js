// Sauvegarde : un texte lisible (récap par mois) suivi d'un bloc de données
// encodé, qui permet de tout restaurer en recollant la note OneNote.

import { recapMois, formatDuree, moisDe } from './calcul.js';
import { nomMois, dateCourte } from './format.js';

const MARQUEUR = 'MSV1:';

function encoder(donnees) {
  const octets = new TextEncoder().encode(JSON.stringify(donnees));
  let binaire = '';
  octets.forEach((o) => (binaire += String.fromCharCode(o)));
  return btoa(binaire);
}

function decoder(base64) {
  const binaire = atob(base64);
  const octets = Uint8Array.from(binaire, (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(octets));
}

export function texteSauvegarde(donnees, maintenant = new Date()) {
  const lignes = [`Mes services — sauvegarde du ${maintenant.toLocaleDateString('fr-FR')}`, ''];
  const mois = [...new Set(donnees.services.map((s) => moisDe(s.date)))].sort().reverse();
  for (const m of mois) {
    const r = recapMois(donnees.services, m);
    lignes.push(
      `${nomMois(m)} : ${r.joursTravailles} jour(s), ${formatDuree(r.minutesEnPlus)} en plus, ` +
        `${r.reposTravailles.length} repos travaillé(s)`
    );
    if (r.reposTravailles.length) {
      lignes.push(`  Repos travaillés : ${r.reposTravailles.map((s) => dateCourte(s.date)).join(', ')}`);
    }
  }
  if (!mois.length) lignes.push('Aucun service enregistré.');
  lignes.push('', '--- Données de restauration (ne pas modifier) ---', MARQUEUR + encoder(donnees), '--- Fin ---');
  return lignes.join('\n');
}

// Accepte le texte d'une note OneNote recollé, ou le contenu d'un fichier de sauvegarde.
export function lireSauvegarde(texte) {
  const trimmed = texte.trim();
  if (trimmed.startsWith('{')) return JSON.parse(trimmed);
  const debut = texte.indexOf(MARQUEUR);
  if (debut === -1) throw new Error('Aucune donnée de restauration trouvée dans ce texte.');
  // OneNote peut couper la ligne : on récupère tout jusqu'au marqueur de fin, sans les espaces.
  const reste = texte.slice(debut + MARQUEUR.length);
  const fin = reste.indexOf('---');
  const base64 = (fin === -1 ? reste : reste.slice(0, fin)).replace(/\s+/g, '');
  try {
    return decoder(base64);
  } catch {
    throw new Error('Les données de restauration sont abîmées ou incomplètes.');
  }
}
