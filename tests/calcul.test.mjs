import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dureeService, minutesEnPlus, formatDuree, recapMois, enMinutes } from '../js/calcul.js';

test('service continu de 7h30 : 8 minutes en plus', () => {
  const s = { prise: '06:00', fin: '13:30' };
  assert.equal(dureeService(s), 450);
  assert.equal(minutesEnPlus(s), 8);
});

test('service de moins de 7h22 : rien en plus, rien de retiré', () => {
  assert.equal(minutesEnPlus({ prise: '06:00', fin: '13:10' }), 0);
});

test('service avec coupure : la coupure ne compte pas', () => {
  const s = { prise: '06:00', fin: '10:00', coupure: true, prise2: '15:00', fin2: '18:30' };
  assert.equal(dureeService(s), 450);
  assert.equal(minutesEnPlus(s), 8);
});

test('coupure cochée mais 2e partie vide : durée inconnue', () => {
  const s = { prise: '06:00', fin: '10:00', coupure: true, prise2: '', fin2: '' };
  assert.equal(dureeService(s), null);
  assert.equal(minutesEnPlus(s), 0);
});

test('service qui finit après minuit', () => {
  assert.equal(dureeService({ prise: '18:00', fin: '01:30' }), 450);
});

test('heures invalides', () => {
  assert.equal(enMinutes('25:00'), null);
  assert.equal(enMinutes('abc'), null);
  assert.equal(enMinutes('7:05'), 425);
});

test('formatDuree', () => {
  assert.equal(formatDuree(8), '0h08');
  assert.equal(formatDuree(227), '3h47');
});

test('récap du mois : surplus additionnés, repos travaillés à part', () => {
  const services = [
    { date: '2026-10-01', prise: '06:00', fin: '13:30' },
    { date: '2026-10-02', prise: '06:00', fin: '13:00' },
    { date: '2026-10-05', prise: '05:00', fin: '13:00', reposTravaille: true },
    { date: '2026-11-01', prise: '06:00', fin: '14:00' },
  ];
  const r = recapMois(services, '2026-10');
  assert.equal(r.joursTravailles, 3);
  assert.equal(r.minutesEnPlus, 8 + 0 + 38);
  assert.equal(r.reposTravailles.length, 1);
  assert.equal(r.reposTravailles[0].date, '2026-10-05');
});
