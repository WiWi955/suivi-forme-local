# Suivi Forme — version locale

Suivi de forme et de perte de poids **100 % sur le téléphone** : pas de serveur, pas de compte, pas de PC.
Version allégée de [suivi-forme](https://github.com/WiWi955/suivi-forme) (celle-ci tourne sur un NAS).

## Ce qu'on suit

- **Aujourd'hui** : poids et sommeil (enregistrés tout seuls), repas midi / soir (correct, moyen, fast-food,
  sauté) avec les kcal estimées, grignotage, bilan de la journée (1 à 5), tractions (slider), pas.
  Les flèches ‹ › permettent de remplir un jour passé.
- **Progrès** : grille des repas sur 6 mois (toucher une case ouvre le jour), résumé de la semaine,
  graphes poids / kcal / tractions / sommeil.
- **Réglages** : objectifs personnels, sauvegarde (export / import JSON), tour de taille.

## Où sont les données ?

Dans le **stockage du navigateur** du téléphone (`localStorage`), sous la clé `suivi-forme-v1`.
Une page web n'a pas le droit d'écrire directement dans les fichiers du téléphone, donc :

- **Réglages → Exporter** télécharge un fichier `suivi-forme-AAAA-MM-JJ.json` (à ranger dans Fichiers / iCloud Drive) ;
- **Réglages → Importer** recharge ce fichier (nouveau téléphone, données effacées…).

⚠ Sans export, perdre le téléphone = perdre les données. L'appli affiche un rappel si la dernière sauvegarde
a plus de 7 jours. Safari peut aussi effacer les données d'un site pas ouvert depuis longtemps : **installer
l'appli sur l'écran d'accueil** limite fortement ce risque.

## Mise en ligne (GitHub Pages, gratuit)

1. Sur GitHub : dépôt → **Settings** → **Pages**.
2. **Source** : *Deploy from a branch* → branche `main`, dossier `/ (root)` → **Save**.
3. Après 1 à 2 minutes, l'appli est sur `https://wiwi955.github.io/suivi-forme-local/`.

Chacun qui ouvre ce lien a **ses propres données**, sur son propre téléphone : rien n'est partagé ni envoyé.

## Installer sur le téléphone

- **iPhone** : ouvrir le lien dans **Safari** → bouton **Partager** → **Sur l'écran d'accueil**.
- **Android** : ouvrir le lien dans **Chrome** → menu **⋮** → **Installer l'application**.

Une fois installée, elle s'ouvre comme une appli et fonctionne sans connexion.

## Mettre à jour le code

Après une modification, changer `VERSION` dans `sw.js` (ex. `v2`) pour que les téléphones récupèrent
les nouveaux fichiers au lieu de garder l'ancienne version en cache.

## Aller plus loin : la version serveur (comme William)

Pour avoir ses données sur sa propre machine, **dicter ses repas à Claude** (connecteur MCP) et recevoir les
pas de l'iPhone automatiquement : ouvrir ce dépôt avec Claude Code (qui lit [`AGENTS.md`](AGENTS.md) tout seul) et lui dire
« je veux passer à la version serveur » ; il guide étape par étape. Il faut une machine allumée en permanence (NAS, Raspberry Pi, vieux PC
ou petit serveur en ligne). Les données de la version locale se récupèrent avec
`tools/importer_vers_serveur.py`. En cas de blocage : contacter William.

## Tester sur un PC

```bash
python -m http.server 8000
```
puis ouvrir http://localhost:8000.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | page unique |
| `js/store.js` | stockage + calculs (moyennes, tendance du poids, kcal…) : remplace le serveur |
| `js/app.js` | interface |
| `js/chart.umd.min.js` | Chart.js (graphes) |
| `sw.js`, `manifest.webmanifest` | installation et mode hors connexion |
| `style.css` | thème |
| `AGENTS.md` | règles pour les agents (Claude Code…) + guide de passage à la version serveur |
| `tools/importer_vers_serveur.py` | copie une sauvegarde `.json` vers la version serveur |
