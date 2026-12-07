# AGENTS.md — Suivi Forme (version locale)

Ce fichier est lu automatiquement par les agents qui ouvrent ce dépôt (Claude Code le charge via `CLAUDE.md`).
Il a deux parties : **(A)** les règles pour travailler sur le code, **(B)** le guide pour passer à la version
serveur. Lis d'abord ce que l'utilisateur demande : n'applique la partie B **que s'il veut passer à la version
serveur** (héberger l'appli, avoir le connecteur MCP, automatiser les pas).

---

# A. Travailler sur ce dépôt

- **Appli 100 % statique** (HTML + JS sans build) : pas de serveur, pas de dépendance à installer.
  Tester avec `python -m http.server 8000` puis http://localhost:8000.
- **`js/store.js` remplace le serveur** : il répond aux mêmes chemins que l'API de la version serveur
  (`api("/api/meals", {method: "PUT", body})`) et stocke tout dans `localStorage` (clé `suivi-forme-v1`).
  Toute nouvelle donnée passe par une route de `route()` ; garder le format compatible avec
  `tools/importer_vers_serveur.py` (sinon la migration vers la version serveur casse).
- **`js/app.js`** : interface (3 onglets : Aujourd'hui, Progrès, Réglages). Même code que la version serveur,
  sans les séances, la salle ni le planning école.
- **Ne jamais casser les données existantes** : un changement de format de `localStorage` doit lire l'ancien
  format (fonction `load()`), et l'import d'une ancienne sauvegarde `.json` doit continuer de marcher.
- **Après chaque modification du code**, incrémenter `VERSION` dans `sw.js` (`v1` → `v2`…), sinon les
  téléphones gardent l'ancienne version en cache.
- Textes de l'interface en français. Le dépôt est public : aucune donnée perso dans le code ni dans les commits
  (les exports `suivi-forme-*.json` sont dans `.gitignore`).

---

# B. Passer à la version serveur (comme William)

> Pour l'utilisateur : ouvre ce dépôt avec Claude Code (ou copie ce fichier dans une conversation avec Claude)
> et dis « je veux passer à la version serveur ». Claude te guidera étape par étape.
> Si tu bloques, **contacte William** : c'est lui qui a créé l'appli et qui a déjà fait tout ce chemin.

## Contexte

Tu aides un ami de William à passer de **Suivi Forme version locale** (ce dépôt : `WiWi955/suivi-forme-local`,
données dans le navigateur du téléphone) à la **version serveur** (`WiWi955/suivi-forme`), que William utilise
sur son NAS. La version serveur apporte trois choses que la version locale ne peut pas faire :

1. **les données sur une machine à lui** (base SQLite), plus seulement sur le téléphone ;
2. **un connecteur MCP** : il peut dire à Claude « ce midi grec frites » et Claude note le repas et les kcal,
   lui donne ses stats, lui rappelle le soir ce qui manque ;
3. **des automatisations** : pas envoyés tout seuls par l'iPhone, rappel du soir.

### Comment l'accompagner

- **Avance une étape à la fois.** Vérifie que chaque étape marche (une commande de test, une capture) avant
  de passer à la suivante. Ne déroule pas tout le tutoriel d'un coup.
- **Explique le pourquoi** de chaque commande en une phrase : il doit comprendre ce qu'il installe sur sa machine.
- **Demande avant d'exécuter** quoi que ce soit sur sa machine, et ne touche jamais à ses données sans
  sauvegarde (export JSON de la version locale, copie de `data/suivi.db` côté serveur).
- **Dis-lui de contacter William** dans ces cas, au lieu d'improviser :
  - pour avoir accès au code de la version serveur (le dépôt `WiWi955/suivi-forme` est **privé**) ;
  - si le connecteur MCP ne s'ajoute pas dans Claude ou refuse le jeton ;
  - si un comportement de l'appli ne correspond pas à ce qui est décrit ici ou dans le README du dépôt serveur ;
  - avant toute modification du code serveur au-delà de la personnalisation listée à l'étape 2.
- Le **README du dépôt `suivi-forme`** est la référence technique (API, MCP, raccourcis iPhone) : lis-le dès
  que tu as le code.

---

## Étape 0 — Il faut une machine allumée en permanence

Le serveur doit tourner 24 h/24 pour que le téléphone et Claude puissent le joindre. Options, de la plus simple
à la plus technique :

| Machine | Coût | Remarque |
|---|---|---|
| Un NAS (Synology, UGREEN…) avec Docker | déjà payé | c'est ce que fait William |
| Un Raspberry Pi 4/5 ou un vieux PC sous Linux | 0 à ~80 € | consommation faible pour un Pi |
| Un petit serveur en ligne (VPS) | 0 à ~5 €/mois | ex. offre gratuite Oracle Cloud ; demande un peu plus d'aise avec Linux |

**S'il n'a aucune de ces machines, il reste sur la version locale** : elle fait déjà tout le suivi, il lui manque
seulement le MCP et les automatisations. Ne le pousse pas à acheter quoi que ce soit.

Les commandes ci-dessous supposent une machine **Debian / Ubuntu / Raspberry Pi OS**. Sur un NAS, Docker et
SSH s'activent depuis son interface d'administration ; adapte les chemins (William utilise `/volume2/docker/`).

## Étape 1 — Récupérer le code

Le dépôt serveur est privé : **il doit demander à William** de l'ajouter comme collaborateur sur GitHub, ou de
lui en faire une copie dans son propre dépôt privé. Ensuite, sur la machine serveur :

```bash
git clone https://github.com/<son-compte>/suivi-forme.git ~/suivi-forme
cd ~/suivi-forme
```

## Étape 2 — Personnaliser (des réglages propres à William sont dans le code)

À faire dans le dépôt, puis commit + push :

| Fichier | Quoi changer | Pourquoi |
|---|---|---|
| `app/main.py` | `SCHOOL_PERIODS = []` (ou son propre planning d'alternance) | ce sont les semaines d'école de William |
| `mcp/server.py` | le texte `instructions=` : remplacer « William » par son prénom, remplacer la liste « Repas habituels » par ses repas à lui (ou la vider) | c'est ce que lit Claude pour noter ses repas |
| `docker-compose.yml` | `TARGET_KCAL`, `TARGET_PULLUPS`, `TARGET_STEPS`, `TARGET_MEALS`, `TARGET_SLEEP` | ses objectifs (l'import de l'étape 5 affiche ceux de sa version locale) |
| `deploy.sh` | `NAS`, `KEY`, `REMOTE_DIR` | adresse SSH et dossier de **sa** machine (ou ne pas l'utiliser : voir étape 8) |

## Étape 3 — Installer Docker et Tailscale

**Docker** fait tourner l'appli et le serveur MCP dans deux conteneurs isolés.
**Tailscale** crée un réseau privé entre son téléphone et sa machine : l'appli n'est jamais ouverte sur Internet.

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER          # puis se déconnecter / reconnecter
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up                       # ouvre un lien pour se connecter à son compte Tailscale
tailscale ip -4                         # note cette adresse 100.x.y.z : c'est l'adresse de l'appli
```

Il installe aussi l'app **Tailscale** sur son téléphone, avec le même compte.

## Étape 4 — Lancer l'appli

```bash
cd ~/suivi-forme
mkdir -p data && chmod 700 .            # data/ = sa base ; dossier privé
umask 077 && echo "MCP_TOKEN=$(openssl rand -hex 32)" > .env   # jeton du MCP, jamais versionné
docker compose up -d --build
curl -s http://localhost:8090/api/dashboard | head -c 200      # doit répondre du JSON
curl -s http://127.0.0.1:8091/health                           # ok
```

Sur le téléphone (Tailscale connecté) : ouvrir `http://100.x.y.z:8090` → Partager → **Sur l'écran d'accueil**.

⚠ L'appli n'a pas de mot de passe : **ne jamais ouvrir le port 8090 sur la box**. L'accès passe par Tailscale uniquement.

## Étape 5 — Récupérer ses données de la version locale

1. Dans la version locale : **Réglages → Exporter mes données** → envoyer le `.json` sur la machine serveur.
2. Avec ce dépôt (`suivi-forme-local`) cloné sur la machine :

```bash
python3 tools/importer_vers_serveur.py suivi-forme-AAAA-MM-JJ.json http://127.0.0.1:8090
```

Le script passe par l'API (la validation reste côté serveur) et peut être relancé sans créer de doublons.
Vérifier ensuite dans l'appli (onglet Progrès) que l'historique est là.

## Étape 6 — Le connecteur MCP (Claude note ses repas)

Le serveur MCP écoute sur `127.0.0.1:8091` : invisible depuis l'extérieur. Pour que claude.ai (web et mobile)
le joigne, on le publie en HTTPS avec **Tailscale Funnel**, sur le seul chemin `/mcp`. Le jeton du `.env` reste
obligatoire : sans lui, le serveur refuse tout.

```bash
sudo tailscale funnel --bg --set-path /mcp http://127.0.0.1:8091/mcp
tailscale funnel status                 # affiche l'adresse https://<machine>.<tailnet>.ts.net/mcp
curl -s -o /dev/null -w "%{http_code}\n" -X POST https://<machine>.<tailnet>.ts.net/mcp   # 401 attendu (pas de jeton)
```

Si Funnel n'est pas autorisé, l'activer dans la console Tailscale (Access controls → attribut `funnel`).

Puis dans Claude : **Paramètres → Connecteurs → ajouter un connecteur personnalisé**, avec l'adresse
`https://…ts.net/mcp` et le jeton (`cat ~/suivi-forme/.env`). **William a fait exactement cette étape** : si le
formulaire ne correspond pas ou que le jeton est refusé, c'est lui qu'il faut contacter.

Test : « note un grec frites ce midi » → le repas doit apparaître dans l'appli.

## Étape 7 — Automatisations

- **Pas depuis l'iPhone** : suivre la section « Pas automatiques depuis l'iPhone » du README de `suivi-forme`.
  Trois automatisations : 23 h (pas du jour), branchement au chargeur (mise à jour), ouverture d'une app du
  matin (total **complet d'hier**, avec le filtre « Date de début est entre » hier 0 h et aujourd'hui 0 h).
  L'appli garde toujours la plus grande valeur reçue pour un jour : plusieurs envois ne posent aucun problème.
- **Rappel du soir** : une tâche planifiée Claude chaque soir (ex. 22 h) qui appelle l'outil `ce_qui_manque`
  du connecteur et lui dit ce qu'il reste à noter.

## Étape 8 — Mettre à jour plus tard

Sur la machine serveur, après un `git push` :

```bash
cd ~/suivi-forme && git pull && docker compose up -d --build
```

`data/` et `.env` ne sont jamais dans Git : une mise à jour ne touche pas à ses données.
Sauvegarde régulière : copier `data/suivi.db` ailleurs (ou `sqlite3 data/suivi.db ".backup 'sauvegarde.db'"`).
