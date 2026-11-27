// Le décompte réel de septembre 2026 (édité en octobre) sert de référence :
// l'application doit retrouver exactement les totaux de l'entreprise.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lignesDecompte } from '../js/decompte.js';
import { formatCentiemes } from '../js/calcul.js';

// [jour, service effectué, début, fin, prévu au planning]
const septembre = [
  [1, '13_062 M01', '06:03', '13:38', 'DDD'], [2, '8_180 401', '05:34', '13:03', 'D2'],
  [3, '16_062 M01', '06:44', '14:20', 'RH'], [5, '16_091 S01', '07:23', '13:51', 'DDD'],
  [6, '1_062 D01', '06:18', '13:55', 'DDD'], [7, '2_062 101', '05:14', '11:48', 'DDD'],
  [8, '18_091 101', '06:18', '13:16', 'D1'], [12, '25_062 S01', '08:42', '16:26', 'DDD'],
  [13, '37_180 D01', '13:22', '19:46', 'DDD'], [16, '12_027 101', '06:54', '14:31', 'D4'],
  [17, '3_062 M01', '05:14', '12:34', 'DDD'], [18, '16_062 M01', '06:44', '14:20', 'DDD'],
  [19, '14_091 S01', '06:39', '14:14', 'RH'], [21, '5_083 102', '06:15', '13:44', 'D3'],
  [22, '7_083 102', '06:29', '14:23', 'D3'], [23, '35_091 101', '10:49', '18:12', 'DDD'],
  [24, '11_091 101', '05:36', '12:41', 'DDD'], [25, '8_027 PA5', '05:46', '12:32', 'D2'],
  [28, '30_180 101', '07:52', '15:32', 'DDD'], [29, '27_180 101', '07:35', '15:02', 'DDD'],
  [30, '2_027 101', '05:24', '12:41', 'DDD'],
];
const date = (j) => `2026-09-${String(j).padStart(2, '0')}`;

const donnees = {
  services: septembre.map(([j, code, prise, fin]) => ({ id: String(j), date: date(j), numeroService: code, prise, fin })),
  planning: Object.fromEntries(
    septembre.map(([j, , , , prevu]) => [date(j), prevu === 'RH' ? { type: 'repos', code: 'RH 888' } : { type: 'autre', code: prevu }])
  ),
  // L'heure d'info syndicale du 22/09 (l'étoile du décompte), saisie à la main.
  ajustements: [{ id: 'is', date: '2026-09-22', minutes: 60, motif: 'Info syndicale' }],
};

const { lignes, totaux } = lignesDecompte(donnees, '2026-09');
const ligne = (j) => lignes.find((l) => l.date === date(j));

test('un jour par ligne, 30 jours en septembre', () => {
  assert.equal(lignes.length, 30);
});

test('TS jour par jour comme le décompte', () => {
  assert.equal(formatCentiemes(ligne(1).ts), '00,22');
  assert.equal(formatCentiemes(ligne(2).ts), '00,12');
  assert.equal(formatCentiemes(ligne(3).ts), '07,60'); // repos travaillé : la journée entière
  assert.equal(formatCentiemes(ligne(19).ts), '07,58');
  assert.equal(formatCentiemes(ligne(22).ts), '01,53'); // + heure d'info syndicale
  assert.equal(formatCentiemes(ligne(23).ts), '00,02');
  assert.equal(ligne(17).ts, 0);
});

test('totaux identiques au décompte de l\'entreprise', () => {
  assert.equal(formatCentiemes(totaux.tte), '153,57');
  assert.equal(formatCentiemes(totaux.ts), '18,67');
  assert.equal(formatCentiemes(totaux.nuit), '03,20');
  assert.equal(formatCentiemes(totaux.articule), '139,97');
  assert.equal(totaux.samedi, 3);
  assert.equal(totaux.dimanche, 2);
  assert.equal(totaux.jtrav, 21);
});

test('prime articulé absente sur la ligne 83', () => {
  assert.equal(ligne(21).articule, 0);
  assert.equal(formatCentiemes(ligne(1).articule), '07,37');
});

test('jour de TS : « TS » et -07,37 dans la colonne TS', () => {
  const { lignes: l } = lignesDecompte({ ...donnees, recups: [{ id: 'r', date: '2026-09-09' }] }, '2026-09');
  const jour = l.find((x) => x.date === '2026-09-09');
  assert.equal(jour.effectue, 'TS');
  assert.equal(formatCentiemes(jour.ts), '-07,37');
});
