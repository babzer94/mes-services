# Mes services

Application web installable (PWA) pour suivre des services de conducteur de bus :
horaires (avec coupure), heures au-delà de 7h22, total par mois, repos travaillés.

- Aucune dépendance, aucune étape de compilation : HTML, CSS et JavaScript.
- Données stockées uniquement sur le téléphone (`localStorage`), sauvegarde par le
  menu de partage Android (OneNote) et restauration en recollant la note.

## Lancer en local

```bash
python3 -m http.server 8765
```

Puis ouvrir http://localhost:8765.

## Tests

```bash
node --test tests/*.test.mjs
```

## Organisation

- `js/calcul.js` : règles de calcul (7h22, coupure, minuit, repos travaillé en entier,
  nuit avant 6h, bus articulés, récap du mois, cumul de l'année, solde de congés)
- `js/feries.js` : jours fériés français (compteur : 7h22 par férié hors dimanche)
- `js/decompte.js` : lignes « format décompte » (centièmes), testées sur le décompte réel de septembre 2026
- `js/planning.js`, `js/pretraitement.js`, `js/ocr.js` : import du planning par captures (lecture sur le téléphone)
- `js/pdf.js` : PDF du mois (relevé personnel + format décompte)
- `js/stockage.js` : données locales. Un seul objet versionné, une clé par module
  (`services` ; les futurs modules, par exemple finances, ajoutent leur propre clé)
- `js/sauvegarde.js` : texte de sauvegarde OneNote et restauration
- `js/app.js` : interface
- `sw.js` : fonctionnement hors ligne. **Changer `VERSION` à chaque mise en ligne.**
- `outils/generer_icones.py` : régénère les icônes
- `vendor/` : jsPDF 2.5.2, jspdf-autotable 3.8.4, Tesseract.js 5.1.1 (+ données « fra »), licences incluses
