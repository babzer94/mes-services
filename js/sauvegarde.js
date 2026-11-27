// Sauvegarde : un texte lisible (récap par mois) suivi d'un bloc de données
// encodé, qui permet de tout restaurer en recollant la note OneNote.

import { recapMois, formatDuree, moisDe } from './calcul.js';
import { nomMois, dateCourte } from './format.js';

// MSV2 : le bloc est précédé d'une empreinte, pour refuser une note abîmée
// (un seul caractère changé) au lieu de restaurer des données faussées.
// MSV1 (anciennes sauvegardes, sans empreinte) reste accepté.
const MARQUEUR = 'MSV2:';
const ANCIEN_MARQUEUR = 'MSV1:';

// Empreinte FNV-1a 32 bits + longueur, en hexadécimal.
function empreinte(texte) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i++) {
    h ^= texte.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${texte.length.toString(16)}${h.toString(16).padStart(8, '0')}`;
}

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
  const dates = [
    ...donnees.services.map((s) => s.date),
    ...(donnees.ajustements || []).map((a) => a.date),
    ...(donnees.conges?.jours || []).map((c) => c.date),
    ...(donnees.recups || []).map((r) => r.date),
  ];
  const mois = [...new Set(dates.map(moisDe))].sort().reverse();
  for (const m of mois) {
    const r = recapMois(donnees, m);
    lignes.push(
      `${nomMois(m)} : ${r.joursTravailles} jour(s), ${formatDuree(r.minutesEnPlus)} en plus, ` +
        `${r.reposTravailles.length} repos travaillé(s)` +
        (r.conges.length ? `, ${r.conges.length} CA` : '') +
        (r.ts.length ? `, ${r.ts.length} TS` : '')
    );
    if (r.reposTravailles.length) {
      lignes.push(`  Repos travaillés : ${r.reposTravailles.map((s) => dateCourte(s.date)).join(', ')}`);
    }
  }
  if (!mois.length) lignes.push('Aucun service enregistré.');
  const bloc = encoder(donnees);
  lignes.push('', '--- Données de restauration (ne pas modifier) ---', `${MARQUEUR}${empreinte(bloc)}:${bloc}`, '--- Fin ---');
  return lignes.join('\n');
}

// Accepte le texte d'une note OneNote recollé, ou le contenu d'un fichier de sauvegarde.
export function lireSauvegarde(texte) {
  const trimmed = texte.trim();
  if (trimmed.startsWith('{')) return JSON.parse(trimmed);
  const abime = () => new Error('Les données de restauration sont abîmées ou incomplètes. Recopie toute la note depuis OneNote.');
  // On retire d'abord tous les espaces et retours à la ligne (OneNote peut couper n'importe où,
  // même au milieu du marqueur), ainsi que les caractères invisibles.
  const compact = texte.replace(/[\s\u200B-\u200D\u2060\uFEFF]+/g, '');
  const marqueur = compact.includes(MARQUEUR) ? MARQUEUR : ANCIEN_MARQUEUR;
  const debut = compact.indexOf(marqueur);
  if (debut === -1) throw new Error('Aucune donnée de restauration trouvée dans ce texte.');
  const reste = compact.slice(debut + marqueur.length);
  const fin = reste.indexOf('---');
  let base64 = fin === -1 ? reste : reste.slice(0, fin);
  if (marqueur === MARQUEUR) {
    const sep = base64.indexOf(':');
    if (sep === -1) throw abime();
    const attendue = base64.slice(0, sep);
    base64 = base64.slice(sep + 1);
    if (empreinte(base64) !== attendue) throw abime();
  }
  try {
    return decoder(base64);
  } catch {
    throw abime();
  }
}
