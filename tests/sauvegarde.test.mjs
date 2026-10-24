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
  assert.match(texte, /Octobre 2026 : 2 jour\(s\), 0h46 en plus, 1 repos travaillé\(s\)/);
  assert.deepEqual(lireSauvegarde(texte), donnees);
});

test('restauration même si OneNote a coupé la ligne de données', () => {
  const texte = texteSauvegarde(donnees);
  const coupe = texte.replace(/(MSV1:.{20})/, '$1\n   ');
  assert.deepEqual(lireSauvegarde(coupe), donnees);
});

test('fichier JSON accepté, texte quelconque refusé', () => {
  assert.deepEqual(lireSauvegarde(JSON.stringify(donnees)), donnees);
  assert.throws(() => lireSauvegarde('bonjour'), /Aucune donnée/);
});
