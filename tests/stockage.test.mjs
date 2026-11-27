import { test } from 'node:test';
import assert from 'node:assert/strict';

// localStorage minimal pour les tests
const memoire = new Map();
globalThis.localStorage = {
  getItem: (k) => (memoire.has(k) ? memoire.get(k) : null),
  setItem: (k, v) => memoire.set(k, String(v)),
};
const { charger, remplacer } = await import('../js/stockage.js');

test('les données de la version 1 sont reprises telles quelles', () => {
  const v1 = { version: 1, services: [{ id: 'x', date: '2026-11-02', prise: '06:00', fin: '13:30' }], derniereSauvegarde: '2026-11-20T10:00:00Z' };
  memoire.set('mes-services:donnees', JSON.stringify(v1));
  const d = charger();
  assert.deepEqual(d.services, v1.services);
  assert.equal(d.derniereSauvegarde, v1.derniereSauvegarde);
  assert.deepEqual(d.ajustements, []);
  assert.deepEqual(d.planning, {});
  assert.deepEqual(d.conges.jours, []);
  assert.equal(d.version, 2);
});

test('restaurer une ancienne sauvegarde fonctionne', () => {
  remplacer({ version: 1, services: [] });
  assert.equal(charger().version, 2);
});

test('données illisibles : une copie est gardée avant toute nouvelle écriture', async () => {
  const m = await import('../js/stockage.js?illisible');
  memoire.clear();
  memoire.set('mes-services:donnees', '{"services":[{"date":"2026-11-0');
  const d = m.charger();
  assert.equal(m.donneesIllisibles, true);
  assert.equal(d.services.length, 0);
  m.enregistrer({ ...d, services: [{ date: '2026-11-30' }] });
  assert.equal(memoire.get('mes-services:donnees:illisible'), '{"services":[{"date":"2026-11-0');
});

test('sauvegarde incomplète ou abîmée : remise en forme, pas de plantage', () => {
  remplacer({ services: [], planning: null, conges: { depart: 5 }, notes: 'x', recups: {} });
  const d = charger();
  assert.deepEqual(d.planning, {});
  assert.deepEqual(d.conges.jours, []);
  assert.equal(d.conges.depart, 5);
  assert.deepEqual(d.notes, {});
  assert.deepEqual(d.recups, []);
  assert.throws(() => remplacer({ services: [{ date: 'n\'importe quoi' }] }), /valide/);
});

test('restaurer garde une copie des données d\'avant', () => {
  memoire.set('mes-services:donnees', JSON.stringify({ version: 2, services: [{ date: '2026-11-03' }] }));
  remplacer({ services: [] });
  assert.match(memoire.get('mes-services:donnees:avant-restauration'), /2026-11-03/);
});

test('éléments abîmés dans les listes : écartés, l\'application démarre', () => {
  memoire.set('mes-services:donnees', JSON.stringify({ version: 2, services: [], planning: { '2026-11-04': null, '2026-11-05': { type: 'repos' } }, conges: { jours: [{}] }, recups: [null, { date: '2026-11-10' }], ajustements: [{ date: '2026-11-01', minutes: 'x' }] }));
  const d = charger();
  assert.deepEqual(Object.keys(d.planning), ['2026-11-05']);
  assert.deepEqual(d.conges.jours, []);
  assert.deepEqual(d.recups, [{ date: '2026-11-10' }]);
  assert.deepEqual(d.ajustements, []);
});
