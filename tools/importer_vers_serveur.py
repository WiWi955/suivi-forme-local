"""Copie une sauvegarde de la version locale (fichier .json exporté depuis Réglages) vers la version serveur
(dépôt WiWi955/suivi-forme, hébergée en Docker).

Usage :
    python tools/importer_vers_serveur.py suivi-forme-2026-12-07.json http://127.0.0.1:8090

- Passe uniquement par l'API de l'appli (comme le navigateur) : la validation reste côté serveur.
- Rejouable sans risque : chaque saisie remplace celle du même jour (les tractions d'un jour sont remplacées en bloc).
- Aucune dépendance : Python 3.8+ standard.
"""
import json
import sys
import urllib.error
import urllib.request


def call(base, method, path, body):
    req = urllib.request.Request(base.rstrip("/") + path, method=method, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        raise SystemExit(f"Refusé par le serveur ({e.code}) sur {method} {path} {body} : {e.read().decode()[:200]}")
    except urllib.error.URLError as e:
        raise SystemExit(f"Serveur injoignable ({base}) : {e.reason}")


def main():
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    path, base = sys.argv[1], sys.argv[2]
    with open(path, encoding="utf-8") as f:
        db = json.load(f)
    if not isinstance(db, dict) or "weights" not in db or "meals" not in db:
        raise SystemExit("Ce fichier n'est pas une sauvegarde de Suivi Forme (version locale).")

    n = {}
    def count(k):
        n[k] = n.get(k, 0) + 1

    for d, kg in db.get("weights", {}).items():
        call(base, "PUT", "/api/weights", {"date": d, "kg": kg}); count("pesées")
    for d, s in db.get("sleep", {}).items():
        body = {"date": d, "bedtime": s["bedtime"], "waketime": s["waketime"]} if s.get("bedtime") and s.get("waketime") \
            else {"date": d, "hours": s["hours"]}
        call(base, "PUT", "/api/sleep", body); count("nuits")
    for d, cm in db.get("waist", {}).items():
        call(base, "PUT", "/api/waist", {"date": d, "cm": cm}); count("tours de taille")
    for d, slots in db.get("meals", {}).items():
        for slot, m in slots.items():
            body = {"date": d, "slot": slot, "rating": m["rating"]}
            if m.get("kcal") is not None:
                body["kcal"] = m["kcal"]
            call(base, "PUT", "/api/meals", body); count("repas")
    for d, score in db.get("feel", {}).items():
        call(base, "PUT", "/api/feel", {"date": d, "score": score}); count("bilans de journée")
    for d, level in db.get("snack", {}).items():
        call(base, "PUT", "/api/snack", {"date": d, "level": level}); count("grignotages")
    for d, c in db.get("steps", {}).items():
        if c:
            call(base, "PUT", "/api/steps", {"date": d, "count": c, "replace": True}); count("jours de pas")
    by_day = {}
    for p in db.get("pullups", []):
        by_day.setdefault(p["date"], []).append(p["reps"])
    for d, sets in by_day.items():
        call(base, "PUT", "/api/pullups/day", {"date": d, "sets": sets}); count("jours de tractions")

    print("Import terminé :", ", ".join(f"{v} {k}" for k, v in n.items()) or "rien à importer")
    t = db.get("settings", {}).get("targets")
    if t:
        print("Objectifs de la version locale (à reporter dans docker-compose.yml) :",
              f"TARGET_KCAL={t.get('kcal')} TARGET_MEALS={t.get('meals')} TARGET_PULLUPS={t.get('pullups')}",
              f"TARGET_STEPS={t.get('steps')} TARGET_SLEEP={t.get('sleep')}")


if __name__ == "__main__":
    main()
