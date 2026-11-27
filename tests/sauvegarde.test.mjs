import { test } from 'node:test';
import assert from 'node:assert/strict';
import { texteSauvegarde, lireSauvegarde } from '../js/sauvegarde.js';

const donnees = {
  version: 1,
  services: [
    { id: 'a', date: '2026-10-05', prise: '05:00', fin: '13:00', reposTravaille: true, coquille: '8421' },
    { id: 'b', date: '2026-10-06', prise: '06:00', fin: '13:30', numeroService: 'Réf. é' },
  ],
};

test('la note OneNote contient le récap et se restaure à l\'identique', () => {
  const texte = texteSauvegarde(donnees, new Date(2026, 9, 24));
  assert.match(texte, /Octobre 2026 : 2 jour\(s\), 8h08 en plus, 1 repos travaillé\(s\)/);
  assert.deepEqual(lireSauvegarde(texte), donnees);
});

test('restauration même si OneNote a coupé la ligne de données', () => {
  const texte = texteSauvegarde(donnees);
  const coupe = texte.replace(/(MSV2:.{20})/, '$1\n   ');
  assert.deepEqual(lireSauvegarde(coupe), donnees);
});

test('fichier JSON accepté, texte quelconque refusé', () => {
  assert.deepEqual(lireSauvegarde(JSON.stringify(donnees)), donnees);
  assert.throws(() => lireSauvegarde('bonjour'), /Aucune donnée/);
});

test('note abîmée (un caractère changé) : refusée au lieu de restaurer des données faussées', () => {
  const texte = texteSauvegarde(donnees);
  const i = texte.indexOf('MSV2:') + 40;
  const abimee = texte.slice(0, i) + (texte[i] === 'A' ? 'B' : 'A') + texte.slice(i + 1);
  assert.throws(() => lireSauvegarde(abimee), /abîmées/);
});

test('ancienne sauvegarde MSV1 (version en ligne) toujours acceptée', () => {
  const b64 = Buffer.from(JSON.stringify(donnees)).toString('base64');
  const ancienne = `Mes services — sauvegarde\n\n--- Données de restauration (ne pas modifier) ---\nMSV1:${b64}\n--- Fin ---`;
  assert.deepEqual(lireSauvegarde(ancienne), donnees);
});

test('marqueur coupé par OneNote et caractères invisibles : toujours restaurable', () => {
  const texte = texteSauvegarde(donnees).replace('MSV2:', 'MSV2\n:').replace(/(MSV2\n:.{10})/, '$1​');
  assert.deepEqual(lireSauvegarde(texte), donnees);
});
