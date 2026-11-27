import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  dureeService, minutesEnPlus, minutesNuit, formatDuree, formatCentiemes, recapMois, soldeHeuresSup, feriesAnnee,
  soldeConges, enMinutes, ligneDuService, estArticule, estFerieTravaille,
} from '../js/calcul.js';
import { nomFerie } from '../js/feries.js';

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

test('repos travaillé : toute la journée compte en plus', () => {
  const s = { date: '2026-09-03', prise: '06:44', fin: '14:20' };
  assert.equal(minutesEnPlus({ ...s, reposTravaille: true }), 456);
  // repéré automatiquement par le planning (RH)
  assert.equal(minutesEnPlus(s, { '2026-09-03': { type: 'repos', code: 'RH 888' } }), 456);
  // repos travaillé court : la journée entière aussi
  assert.equal(minutesEnPlus({ prise: '06:00', fin: '10:00', reposTravaille: true }), 240);
});

test('heures de nuit : avant 6h00', () => {
  assert.equal(minutesNuit({ prise: '05:34', fin: '13:03' }), 26);
  assert.equal(minutesNuit({ prise: '06:03', fin: '13:38' }), 0);
  assert.equal(minutesNuit({ prise: '22:00', fin: '07:00' }), 360);
});

test('heures invalides', () => {
  assert.equal(enMinutes('25:00'), null);
  assert.equal(enMinutes('abc'), null);
  assert.equal(enMinutes('7:05'), 425);
});

test('formats', () => {
  assert.equal(formatDuree(8), '0h08');
  assert.equal(formatDuree(227), '3h47');
  assert.equal(formatDuree(-30), '-0h30');
  assert.equal(formatCentiemes(442), '07,37');
  assert.equal(formatCentiemes(455), '07,58');
  assert.equal(formatCentiemes(13), '00,22');
  assert.equal(formatCentiemes(-60), '-01,00');
});

test('ligne du service et bus articulés (27, 62, 91, 180)', () => {
  assert.equal(ligneDuService('13_062 M01'), 62);
  assert.equal(ligneDuService('RH 888'), null);
  assert.equal(estArticule('30_180 101'), true);
  assert.equal(estArticule('5_083 102'), false);
});

test('jours fériés : fixes et mobiles, dimanche exclu', () => {
  assert.equal(nomFerie('2026-12-25'), 'Noël');
  assert.equal(nomFerie('2026-04-06'), 'Lundi de Pâques');
  assert.equal(nomFerie('2026-05-14'), 'Ascension');
  assert.equal(nomFerie('2026-05-25'), 'Lundi de Pentecôte');
  assert.equal(nomFerie('2026-11-24'), null);
  assert.equal(estFerieTravaille('2026-12-25'), true); // vendredi
  assert.equal(estFerieTravaille('2026-11-01'), false); // Toussaint 2026 : dimanche
});

const donnees = {
  services: [
    { date: '2026-10-01', prise: '06:00', fin: '13:30' },
    { date: '2026-10-02', prise: '06:00', fin: '13:00' },
    { date: '2026-10-05', prise: '05:00', fin: '13:00', reposTravaille: true },
    { date: '2026-11-11', prise: '06:00', fin: '13:22' },
    { date: '2026-11-01', prise: '06:00', fin: '14:00' },
  ],
  ajustements: [
    { id: 'a', date: '2026-10-20', minutes: 60, motif: 'Info syndicale' },
    { id: 'b', date: '2026-10-21', minutes: -30 },
  ],
  conges: { depart: 5, dateDepart: '2026-10-01', jours: [{ id: 'c', date: '2026-10-12' }, { id: 'd', date: '2026-09-30' }] },
};

test('récap du mois : services, repos en entier, ajouts et retraits', () => {
  const r = recapMois(donnees, '2026-10');
  assert.equal(r.joursTravailles, 3);
  assert.equal(r.minutesServices, 8 + 0 + 480);
  assert.equal(r.minutesAjustements, 30);
  assert.equal(r.minutesEnPlus, 518);
  assert.equal(r.reposTravailles.length, 1);
  assert.equal(r.conges.length, 1);
});

test('solde heures sup sans point de départ : tout ce qui est noté', () => {
  assert.equal(soldeHeuresSup(donnees), 518 + 0 + 38);
});

test('un TS posé retire 7h22 du mois et du solde', () => {
  const avecTS = { ...donnees, recups: [{ id: 't', date: '2026-10-15' }] };
  const r = recapMois(avecTS, '2026-10');
  assert.equal(r.ts.length, 1);
  assert.equal(r.minutesTS, -442);
  assert.equal(r.minutesEnPlus, 518 - 442);
  assert.equal(soldeHeuresSup(avecTS), 518 + 38 - 442);
});

test('solde RATP de départ (58h20 le 27/11) : seul ce qui est daté après s\'ajoute', () => {
  const d = {
    services: [
      { date: '2026-11-20', prise: '06:00', fin: '13:30' }, // avant : déjà dans le chiffre RATP
      { date: '2026-11-27', prise: '06:00', fin: '13:30' }, // le jour même : déjà compté
      { date: '2026-11-30', prise: '06:00', fin: '13:30' }, // après : +8
    ],
    ajustements: [{ date: '2026-12-01', minutes: 60 }],
    recups: [{ date: '2026-12-02' }, { date: '2026-11-10' }],
    soldeHS: { minutes: 58 * 60 + 20, date: '2026-11-27' },
  };
  assert.equal(soldeHeuresSup(d), 3500 + 8 + 60 - 442);
  assert.equal(formatDuree(soldeHeuresSup(d)), '52h06');
});

test('compteur jours fériés : chaque férié hors dimanche, travaillé ou non', () => {
  // Novembre 2026 : Toussaint (dimanche, ne compte pas) et 11 novembre (mercredi).
  assert.deepEqual(recapMois(donnees, '2026-11').feries, ['2026-11-11']);
  assert.deepEqual(recapMois({ services: [] }, '2026-11').feries, ['2026-11-11']); // même sans service
  // Septembre : aucun férié. Août : le 15 août 2026 est un samedi, il compte (SOLDE CCF 07,37).
  assert.deepEqual(recapMois({}, '2026-09').feries, []);
  assert.deepEqual(recapMois({}, '2026-08').feries, ['2026-08-15']);
  // Cumul de l'année arrêté à la date du jour : 9 fériés hors dimanche du 1er janvier au 27 novembre 2026.
  const f = feriesAnnee(2026, new Date(2026, 10, 27));
  assert.equal(f.length, 9);
  assert.ok(!f.includes('2026-11-01'));
  assert.ok(!f.includes('2026-12-25'));
  assert.equal(feriesAnnee(2027, new Date(2027, 0, 2)).length, 1); // 2027 : ses propres fériés
});

test('solde de congés : seuls les congés depuis la date de départ comptent', () => {
  assert.equal(soldeConges(donnees), 4);
  assert.equal(soldeConges({}), null);
});

test('deux services le même jour : le total de la journée face à 7h22', async () => {
  const { minutesParJour } = await import('../js/calcul.js');
  const d = {
    services: [
      { date: '2026-10-05', prise: '06:00', fin: '10:00' },
      { date: '2026-10-05', prise: '14:00', fin: '18:00' },
      { date: '2026-10-06', prise: '06:00', fin: '14:00' },
      { date: '2026-10-06', prise: '15:00', fin: '23:00' },
    ],
  };
  assert.equal(minutesParJour(d.services).get('2026-10-05'), 38);
  assert.equal(minutesParJour(d.services).get('2026-10-06'), 16 * 60 - 442);
  assert.equal(recapMois(d, '2026-10').minutesServices, 38 + 518);
  assert.equal(soldeHeuresSup(d), 38 + 518);
});

test('fériés : comptés dès minuit en heure locale', () => {
  assert.ok(feriesAnnee(2026, new Date(2026, 10, 11, 0, 30)).includes('2026-11-11'));
  assert.ok(feriesAnnee(2026, '2026-12-31').includes('2026-12-25'));
});

test('ligne du service : uniquement au début du code', () => {
  assert.equal(ligneDuService('1_0621'), null);
  assert.equal(ligneDuService('100_1800'), null);
  assert.equal(ligneDuService('13_062 M01'), 62);
});

test('durée suspecte : 0 ou plus de 14h', async () => {
  const { dureeSuspecte } = await import('../js/calcul.js');
  assert.equal(dureeSuspecte(0), true);
  assert.equal(dureeSuspecte(23 * 60), true);
  assert.equal(dureeSuspecte(450), false);
  assert.equal(dureeSuspecte(null), false);
});

test('compteur jours fériés : seulement à partir du 1er août 2026', async () => {
  const { feriesCompteur } = await import('../js/calcul.js');
  // Au 27/11/2026 : 15 août (samedi) et 11 novembre. Le 1er novembre est un dimanche.
  assert.deepEqual(feriesCompteur(new Date(2026, 10, 27)), ['2026-08-15', '2026-11-11']);
  assert.equal(formatDuree(2 * 442), '14h44');
  // Il continue au-delà du 31 décembre (pas de remise à zéro).
  assert.deepEqual(feriesCompteur('2027-01-01'), ['2026-08-15', '2026-11-11', '2026-12-25', '2027-01-01']);
  assert.deepEqual(feriesCompteur('2026-07-31'), []);
});

test('cumuls repos travaillés (en jours) et TS récupérés depuis le 1er août 2026', async () => {
  const { cumulsDepuisDebut } = await import('../js/calcul.js');
  const d = {
    services: [
      { date: '2026-07-20', prise: '06:00', fin: '13:00', reposTravaille: true }, // avant le 1er août : exclu
      { date: '2026-09-03', prise: '06:44', fin: '14:20' },
      { date: '2026-09-19', prise: '06:39', fin: '14:14', reposTravaille: true },
      { date: '2026-09-19', prise: '15:00', fin: '16:00', reposTravaille: true }, // même jour : 1 seul jour
      { date: '2026-10-01', prise: '06:00', fin: '13:00' },
    ],
    planning: { '2026-09-03': { type: 'repos', code: 'RH 888' } },
    recups: [{ date: '2026-07-31' }, { date: '2026-08-01' }, { date: '2026-11-30' }],
  };
  assert.deepEqual(cumulsDepuisDebut(d), { reposTravailles: 2, ts: 2, minutesTS: 884 });
});
