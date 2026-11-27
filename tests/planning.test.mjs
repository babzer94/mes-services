// Texte réellement lu (OCR) sur deux captures de « Mon Planning », erreurs comprises.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyserCapture, fusionner, deduireAnnee } from '../js/planning.js';

const lignes = (txt) =>
  txt.trim().split('\n').map((l) => {
    const [, y, texte] = /^\[(\d+)\] (.*)$/.exec(l.trim());
    return { y: Number(y), texte };
  });

const captureNovembre = lignes(`
[166] = MON PLANNING Q
[376] 4 lundi23
[424] novembre Ÿ 16_062 101 ;
[538] 06:40 — 14:02
[678] mardi 24
[718] novembre 6_027 101
[782] >
[844] 0552 — 13:34
[976] mercredi 25
[1018] novembre @ 10_180 401 ;
[1142] 05:53 — 13:19
[1276] jeudi 26
[1318] novembre @ 12_027 101 ;
[1436] 06:54 — 14:31
[1576] vendredi 27
[1612] novembre 4_091 101
[1668] ‘ >
[1736] 05:18 — 12:13
[1876] samedi 28
[1912] novembre RH 888 >
[2066] dimanche 29
[2104] novembre RH 888 >
[2258] lundi 30
[2294] novembre 27_180 101
[2362] >`);

const captureDecembre = lignes(`
[166] = MON PLANNING Q
[245] _— 5 ge
[342] 05:24 — 12:41
[476] jeudi 24
[512] décembre 8_091 102
[576] >
[642] 05:30 12:18
[770] vendredi 25
[812] décembre 32_091 Yo2
[876] >
[934] 07:08 — 14:35
[1064] samedi26 Z
[1116] décembre M RH888 >
[1260] dimanche 27 |
[1306] décembre Ÿ RH888 >
[1446] lundi28 Æ
[1491] décembre D2 001 >
[1678] mardi 29 |
[1726] décembre DDD 001 >
[1912] mercredi 30 IT
[1958] décembre DDD 001 >
[2154] jeudi 31
[2192] décembre DDD 001 >
[2441] — — ÉS`);

const reference = new Date(2026, 10, 27);

test('capture de novembre : 8 jours, codes et horaires', () => {
  const jours = analyserCapture(captureNovembre, reference);
  assert.equal(jours.length, 8);
  assert.deepEqual(jours[0], { date: '2026-11-23', type: 'service', code: '16_062 101', prise: '06:40', fin: '14:02', alertes: [] });
  assert.equal(jours[1].prise, '05:52'); // « 0552 » lu sans les deux-points
  assert.equal(jours[2].code, '10_180 401');
  assert.deepEqual(jours[5], { date: '2026-11-28', type: 'repos', code: 'RH 888', prise: '', fin: '', alertes: [] });
  // la dernière case est coupée en bas de l'écran : horaires manquants signalés
  assert.equal(jours[7].code, '27_180 101');
  assert.deepEqual(jours[7].alertes, ['Horaires manquants']);
});

test('capture de décembre (jours grisés) : Y02, RH, D2, DDD', () => {
  const jours = analyserCapture(captureDecembre, reference);
  assert.deepEqual(jours.map((j) => j.date), [
    '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31',
  ]);
  assert.equal(jours[0].prise, '05:30'); // tiret manquant entre les heures
  assert.equal(jours[0].fin, '12:18');
  assert.equal(jours[1].code, '32_091 Y02'); // « Yo2 » corrigé
  assert.equal(jours[2].type, 'repos'); // « RH888 »
  assert.deepEqual([jours[4].type, jours[4].code], ['autre', 'D2 001']);
  assert.deepEqual([jours[5].type, jours[5].code], ['autre', 'DDD 001']);
  assert.ok(jours.every((j) => !j.alertes.includes('Jour de la semaine incohérent')));
});

test('année déduite du jour de la semaine', () => {
  assert.equal(deduireAnnee(1, 4, 'lundi', reference).annee, 2027); // lundi 4 janvier 2027
  assert.equal(deduireAnnee(12, 25, 'vendredi', reference).annee, 2026);
  assert.equal(deduireAnnee(12, 25, 'mardi', reference).jourCoherent, false);
});

test('fusion : un jour vu sur deux captures garde la version complète', () => {
  const coupe = { date: '2026-11-30', type: 'service', code: '27_180 101', prise: '', fin: '', alertes: ['Horaires manquants'] };
  const complet = { date: '2026-11-30', type: 'service', code: '27_180 101', prise: '07:35', fin: '15:02', alertes: [] };
  assert.deepEqual(fusionner([[coupe], [complet]]), [complet]);
  assert.deepEqual(fusionner([[complet], [coupe]]), [complet]);
});

test('underscore lu comme un espace (lecture dans le navigateur)', () => {
  const jours = analyserCapture(lignes(`
[1276] Jeudi 26
[1318] novembre Ÿ 12 027101 ;
[1436] 06:54 — 14:31
[1476] jeudi 24
[1516] décembre 8 091 102
[1642] 05:30 12:18`), reference);
  assert.equal(jours[0].code, '12_027 101');
  assert.equal(jours[0].prise, '06:54');
  assert.equal(jours[1].code, '8_091 102');
  assert.equal(jours[1].fin, '12:18');
});

const alertes = (j) => j.alertes.join(' | ');

test('date mal lue : année éloignée signalée', () => {
  const [j] = analyserCapture(lignes(`
[100] mardi 23
[140] décembre 16_062 101
[200] 06:40 — 14:02`), reference); // le mardi 23 décembre n'existe qu'en 2025
  assert.match(alertes(j), /éloignée|incohérent/);
});

test('date impossible (31 novembre) : signalée comme grave', () => {
  const [j] = analyserCapture(lignes(`
[100] mardi 31
[140] novembre RH 888`), reference);
  assert.match(alertes(j), /Date impossible/);
});

test('« rnardi » et « dècembre » sont relus, aucun jour perdu', () => {
  const jours = analyserCapture(lignes(`
[100] lundi 28
[140] décembre D2 001
[300] rnardi 29
[340] dècembre DDD 001`), reference);
  assert.deepEqual(jours.map((j) => j.date), ['2026-12-28', '2026-12-29']);
});

test('jour non lu : signalé au lieu de disparaître en silence', () => {
  const jours = analyserCapture(lignes(`
[100] lundi 23
[140] novembre 16_062 101
[200] 06:40 — 14:02
[300] xxxxx 24
[340] novembre 6_027 101
[400] 05:52 — 13:34
[500] mercredi 25
[540] novembre 10_180 401
[600] 05:53 — 13:19`), reference);
  assert.match(alertes(jours[0]), /Deux contenus/);
  assert.match(alertes(jours[1]), /manquant/);
  assert.equal(jours[0].prise, '06:40'); // les horaires du jour suivant ne sont pas pris
});

test('« 027 101 » n\'est jamais lu comme des horaires', () => {
  const [j] = analyserCapture(lignes(`
[100] lundi 23
[140] novembre 16_062 101
[300] xxxx
[340] novembre 6_027 101`), reference);
  assert.equal(j.prise, '');
});

test('tolérances : RH 88B, Yo2z, 16_O62, horaires d\'un jour DDD', () => {
  const jours = analyserCapture(lignes(`
[100] samedi 28
[140] novembre RH 88B
[300] dimanche 29
[340] novembre 16_O62 Yo2z
[380] 06:40 — 14:02
[500] lundi 30
[540] novembre DDD 001
[580] 05:00 — 12:00`), reference);
  assert.equal(jours[0].type, 'repos');
  assert.equal(jours[1].code, '16_062 Y02');
  assert.equal(jours[2].prise, '05:00');
});

test('fusion : deux lectures différentes du même jour sont signalées', () => {
  const a = { date: '2026-11-24', type: 'service', code: '6_027 101', prise: '05:52', fin: '13:34', alertes: [] };
  const b = { date: '2026-11-24', type: 'repos', code: 'RH 888', prise: '', fin: '', alertes: [] };
  const [j] = fusionner([[a], [b]]);
  assert.match(alertes(j), /différemment/);
  const c = { ...a, prise: '05:25' };
  assert.match(alertes(fusionner([[a], [c]])[0]), /différemment/);
  assert.deepEqual(fusionner([[a], [{ ...a }]])[0].alertes, []); // même lecture : pas d'alerte
});

test('29 février 2027 : jamais une date qui n\'existe pas', () => {
  const [j] = analyserCapture(lignes(`
[100] lundi 29
[140] février RH 888`), new Date(2027, 1, 10));
  assert.notEqual(j.date, '2027-02-29');
  assert.ok(j.alertes.length > 0);
});

test('mois illisible sur plusieurs jours : aucun jour perdu', () => {
  const jours = analyserCapture(lignes(`
[100] lundi 23
[140] xxxx 16_062 101
[300] mardi 24
[340] yyyy 6_027 101
[500] mercredi 25
[540] novembre RH 888`), reference);
  assert.deepEqual(jours.map((j) => j.date), ['2026-11-23', '2026-11-24', '2026-11-25']);
  assert.match(alertes(jours[0]), /Mois mal lu/);
});

test('mois emprunté au jour suivant : bon mois', () => {
  const jours = analyserCapture(lignes(`
[100] lundi 30
[140] xxxx RH 888
[300] mardi 1
[340] décembre DDD 001`), reference);
  assert.deepEqual(jours.map((j) => j.date), ['2026-11-30', '2026-12-01']);
  assert.ok(!alertes(jours[1]).includes('Ne suit pas'));
});

test('capture sans aucun mois lisible : jour gardé avec alerte grave', () => {
  const [j] = analyserCapture(lignes(`
[100] lundi 23
[140] xxxx 16_062 101`), reference);
  assert.match(alertes(j), /Mois illisible/);
});

test('« lundi2s » : le s collé est un 8', () => {
  const [j] = analyserCapture(lignes(`
[100] lundi2s
[140] décembre D2 001`), reference);
  assert.equal(j.date, '2026-12-28');
});

test('3 captures qui se recoupent : le désaccord reste signalé', () => {
  const a = { date: '2026-11-24', type: 'service', code: '6_027 101', prise: '05:52', fin: '13:34', alertes: [] };
  const b = { ...a, fin: '13:38' };
  assert.match(alertes(fusionner([[a], [b], [{ ...a }]])[0]), /différemment/);
  assert.match(alertes(fusionner([[b], [a], [{ ...a }]])[0]), /différemment/);
});
