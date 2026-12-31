#!/usr/bin/env python3
"""
Générateur du site Seconde EMNB.
Lit data/progression.json (séquences), data/activites/*.json (séances en ligne)
et fabrique toutes les pages dans docs/ (publié par GitHub Pages). Usage : python build.py
"""
import json, shutil
from html import escape as e
from pathlib import Path

RACINE = Path(__file__).parent
DATA = json.loads((RACINE / "data" / "progression.json").read_text(encoding="utf-8"))
SITE, COMP = DATA["site"], DATA["competences"]
SORTIE = RACINE / "docs"
ILLUS = {f.stem: f.read_text(encoding="utf-8") for f in (RACINE / "assets" / "illus").glob("*.svg")}

ACTS = {}  # séances en ligne : (séquence, séance) -> définition
for f in sorted((RACINE / "data" / "activites").glob("*.json")):
    a = json.loads(f.read_text(encoding="utf-8"))
    a["_cours"] = {b["id"]: (f.parent / b["fichier"]).read_text(encoding="utf-8") for b in a["blocs"] if b["type"] == "cours"}
    ACTS[(a["sequence"], a["seance"])] = a

# Synthèse de la séance : dernière mission de chaque séance en ligne (10 min, non notée)
SYNTH = json.loads((RACINE / "data" / "syntheses.json").read_text(encoding="utf-8"))
for a in ACTS.values():
    sy = SYNTH.get(a["id"])
    if not sy or any(b["id"] == "synthese" for b in a["blocs"]):
        continue
    a["blocs"].append({
        "id": "synthese", "type": "exercice", "titre": "Synthèse de la séance", "duree": "10 min", "verbe": "Résumer", **({"etape": a["etapes"].index("Synthèse") + 1} if a.get("etapes") and "Synthèse" in a["etapes"] else {}),
        "consigne": "Non notée. Vous construisez vous-même la synthèse de la séance, en 3 temps, au rythme de votre professeur.",
        "parties": [
            {"type": "carte", "titre": "1. Carte mentale · 4 min — Construire la carte mentale de la séance",
             "centre": sy["centre"], "branches": sy["branches"], "intrus": sy.get("intrus", [])},
            {"type": "texte", "html": '<div class="synth-ensemble"><b>2. Tous ensemble · 4 min</b><p>Votre professeur projette la carte. Pour chaque question, la classe propose sa réponse et <b>justifiez</b> son choix. Vous pouvez déplacer vos réponses pendant la mise en commun.</p></div>'},
            {"type": "texte", "html": '<div class="synth-ensemble"><b>3. Validez · 2 min</b><p>Cliquez sur « Valider » : la carte corrigée s\'affiche, c\'est <b>votre synthèse</b>. '
             + ("Comparez-la avec la fiche synthèse que vous donne votre professeur." if sy["fiche"] else "Gardez-la : elle reprend l'essentiel de la séance.") + '</p></div>'},
        ],
    })

# fiches synthèse A4 (PDF dans fiches/) : une par séance
FICHES = {(f.stem.split("-")[0], f.stem.split("-")[1]): f.name for f in (RACINE / "fiches").glob("seq0?-s?.pdf")}

POLICES = ('<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
           '<link href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400&family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&display=swap" rel="stylesheet">')


def comp_pills(codes):
    return "".join(f'<span class="comp" title="{e(COMP.get(c, ""))}">{e(c)}</span>' for c in codes)


def cote(texte, cls=""):
    """Ligne de cote façon plan d'architecte : ├──── texte ────┤"""
    return f'<span class="cote {cls}" aria-hidden="true"><span>{e(texte)}</span></span>'


def bouton_fiche(seq_id, seance_id, base):
    f = FICHES.get((seq_id, seance_id))
    if not f:
        return ""
    return f'<a class="btn-fiche" href="{base}fiches/{f}" download><span class="ico-fiche" aria-hidden="true">📌</span><span><b>Ma fiche synthèse</b><small>PDF à télécharger ou imprimer</small></span></a>'


# ---------- gabarit ----------
def page(titre, contenu, prof=0, fil=None, extra_tete="", extra_pied="", classe=""):
    base = "../" * prof
    nav_seq = "".join(f'<a href="{base}{s["id"]}/index.html">{e(s["numero"])}</a>' for s in DATA["sequences"] if s["statut"] == "en_ligne")
    fil_html = ""
    if fil:
        fil_html = '<nav class="fil" aria-label="Fil d\'Ariane">' + " / ".join(
            f'<a href="{base}{u}">{e(t)}</a>' if u else f'<span aria-current="page">{e(t)}</span>' for t, u in fil) + "</nav>"
    return f"""<!doctype html>
<html lang="fr"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(titre)} · {e(SITE["titre"])}</title>
{POLICES}
<link rel="stylesheet" href="{base}assets/style.css">{extra_tete}
</head><body class="{classe}">
<header class="entete">
  <a class="marque" href="{base}index.html"><span class="logo" aria-hidden="true">2<small>de</small></span>
    <span><strong>{e(SITE["titre"])}</strong><em>{e(SITE["sous_titre"])}</em></span></a>
  <nav class="menu" aria-label="Séquences">{nav_seq}<a href="{base}competences.html">Compétences</a><a class="menu-jeux" href="{base}jeux.html">🎮 Jeux</a></nav>
  <img class="logo-lycee" src="{base}assets/logo-lycee.jpg" alt="Lycée Urbain Vitry" width="72" height="36">
</header>
<main>{fil_html}{contenu}</main>
<footer class="pied"><img class="pied-logo" src="{base}assets/logo-lycee.jpg" alt="Lycée Urbain Vitry" width="96" height="48"><span>{e(SITE["etablissement"])}</span><span>{e(SITE["enseignant"])}</span><span>{e(SITE["annee"])}</span></footer>
<script src="{base}assets/progression.js"></script>{extra_pied}
</body></html>"""


# ---------- pages ----------

# Compétences communes (CC) de la 2de famille EMNB — vademecum : 4 familles, 14 groupes, 32 compétences.
# Explications « en clair » pour les élèves.
FAMILLES = {
    "CC1": ("S'informer, communiquer", "fam1", "Chercher l'information, savoir qui fait quoi, transmettre au bon interlocuteur."),
    "CC2": ("Analyser", "fam2", "Comprendre un dossier ou une maquette, repérer les données utiles, faire des choix."),
    "CC3": ("Produire", "fam3", "Mesurer, dessiner, modéliser, calculer : fabriquer un document du métier."),
    "CC4": ("Contrôler", "fam4", "Classer, vérifier, s'assurer que le dossier est juste et à jour."),
}
EN_CLAIR = {
    "CC1.1.1": ("Je sais dire quel est mon rôle dans l'équipe et à qui je rends compte.", "SEQ01 : situer l'assistant d'études parmi les acteurs du projet."),
    "CC1.1.3": ("Je sais qui fait quoi sur un projet : maître d'ouvrage, architecte, économiste, bureau d'études, entreprises.", "SEQ01 : relier chaque acteur à sa mission et à sa phase."),
    "CC1.2.1": ("Je sais trouver une information, dire d'où elle vient et si elle est fiable.", "SEQ03 : noter la source de chaque réponse (maquette ou plan)."),
    "CC1.3.2": ("Je sais choisir le bon moyen pour transmettre une information.", "SEQ03 : envoyer un fichier IFC plutôt qu'un fichier Revit."),
    "CC2.1.1": ("Je sais m'y retrouver dans un dossier de plans ou dans une maquette.", "SEQ02 : identifier les pièces du dossier de la Villa Camacho."),
    "CC2.1.2": ("Je sais repérer les ouvrages et les travaux concernés par une demande.", "SEQ02 : repérer murs, cloisons, ouvertures sur les plans de niveaux."),
    "CC2.2.1": ("Je sais de quelles données j'ai besoin pour répondre à une demande.", "SEQ03 : la méthode du ticket (demande → donnée → recherche → source)."),
    "CC2.2.2": ("Je sais classer des critères pour faire un choix, du plus important au moins important.", "SEQ03 : précision, rapidité, lisibilité pour choisir la forme de réponse."),
    "CC2.2.3": ("Je sais choisir entre une réponse en chiffres (tableau) et une réponse en image (capture, plan).", "SEQ03 : tableau pour l'économiste, capture annotée pour le conducteur de travaux."),
    "CC3.2.1": ("Je sais mesurer, utiliser une échelle et vérifier mes mesures.", "SEQ02 : lire une cote et retrouver une dimension réelle avec l'échelle."),
    "CC4.1.1": ("Je sais classer et nommer les documents d'un dossier.", "SEQ02 : ranger les plans du dossier dans le bon ordre."),
    "CC1.1.2": ("Je sais mettre mon travail au service de l'équipe et aider les autres.", ""),
    "CC1.3.1": ("Je sais expliquer ce que j'ai fait, à l'oral ou à l'écrit, avec les mots du métier.", ""),
    "CC2.1.3": ("Je sais repérer les contraintes d'un projet : règles, terrain, budget, accessibilité.", ""),
    "CC3.1.1": ("Je sais repérer ce qu'il faut relever sur place : une pièce, un mur, un ouvrage.", ""),
    "CC3.1.2": ("Je sais faire un croquis à main levée propre et coté.", ""),
    "CC3.2.2": ("Je sais enregistrer mes mesures dans un carnet, un tableur ou un logiciel.", ""),
    "CC3.2.3": ("Je sais reporter sur le terrain des points ou des ouvrages (implantation).", ""),
    "CC3.3.1": ("Je sais vérifier que mes mesures ou mes données sont cohérentes.", ""),
    "CC3.3.2": ("Je sais traiter des mesures pour obtenir un résultat exploitable.", ""),
    "CC3.3.3": ("Je sais contrôler qu'un résultat est juste (ordre de grandeur, unité).", ""),
    "CC3.4.1": ("Je sais rédiger une notice ou remplir un formulaire (CCTP, notice, CERFA).", ""),
    "CC3.5.1": ("Je sais dessiner un détail technique à main levée.", ""),
    "CC3.5.2": ("Je sais modéliser tout ou partie d'un bâtiment dans un logiciel BIM.", ""),
    "CC3.5.3": ("Je sais produire un document de présentation du projet : perspective, plan, image.", ""),
    "CC3.6.1": ("Je sais compter et mesurer les ouvrages pour faire un avant-métré.", ""),
    "CC3.6.2": ("Je sais estimer le coût d'un ouvrage.", ""),
    "CC3.6.3": ("Je sais faire les calculs du métier : surfaces, volumes, pourcentages.", ""),
    "CC3.7.1": ("Je sais lister le matériel et les matériaux nécessaires.", ""),
    "CC4.1.2": ("Je sais vérifier qu'un dossier est à jour (bon indice, bonne version).", ""),
    "CC4.2.1": ("Je sais préparer mon intervention et vérifier que j'ai les bons documents et outils.", ""),
    "CC4.2.2": ("Je sais respecter les procédures qualité du début à la fin d'un projet.", ""),
}
GROUPES = {
    "CC1.1": "Participer à un travail collectif", "CC1.2": "Collecter et gérer les informations", "CC1.3": "Communiquer oralement et par écrit",
    "CC2.1": "Analyser un dossier", "CC2.2": "Proposer des choix techniques, numériques et graphiques",
    "CC3.1": "Effectuer un relevé d'ouvrage", "CC3.2": "Effectuer des mesures, lever et implanter", "CC3.3": "Exploiter des mesures ou données de terrain",
    "CC3.4": "Élaborer un document écrit", "CC3.5": "Traduire graphiquement une solution technique ou architecturale",
    "CC3.6": "Effectuer des estimations, des calculs", "CC3.7": "Prévoir les moyens adaptés aux besoins",
    "CC4.1": "Ordonnancer et actualiser un dossier", "CC4.2": "Vérifier les matériels et la conformité des ouvrages",
}
NIVEAUX = [("< 25 %", "Aucune maîtrise", "Je n'y arrive pas encore : on reprend ensemble.", "na"),
           ("< 50 %", "Peu de maîtrise", "J'y arrive avec de l'aide ou je fais encore beaucoup d'erreurs.", "eca"),
           ("< 75 %", "Maîtrise partielle", "Je le fais seul(e), avec encore quelques erreurs.", "a"),
           ("≥ 75 %", "Maîtrise totale", "Je le fais seul(e), de façon juste et fiable.", "m")]


def puce_fam(code):
    nom, cls, _ = FAMILLES[code[:3]]
    return f'<span class="fam {cls}">{e(code[:3])} · {e(nom)}</span>'


def accueil():
    etapes = ""
    for k, s in enumerate(DATA["sequences"], 1):
        illu = ILLUS.get(s["id"], "")
        cartouche = f'<table class="cartouche"><tr><td>Séquence</td><td>{e(s["numero"])}</td></tr><tr><td>Période</td><td>{e(s["periode"])}</td></tr>' + \
                    (f'<tr><td>Durée</td><td>{e(s["duree"])}</td></tr>' if s["duree"] else "") + "</table>"
        if s["statut"] == "en_ligne":
            etapes += f'''<li class="etape-seq"><a class="feuille" href="{s["id"]}/index.html">
<div class="illu">{illu}</div><h2>{e(s["titre"])}</h2><p>{e(s["problematique"])}</p>{cartouche}
<span class="avance" data-acts="{" ".join(ACTS[(s["id"], x["id"])]["id"] + ":" + str(sum(1 for b in ACTS[(s["id"], x["id"])]["blocs"] if b["type"] != "cours")) for x in s["seances"] if (s["id"], x["id"]) in ACTS)}"></span></a></li>'''
        else:
            etapes += f'''<li class="etape-seq bientot"><div class="feuille"><div class="illu">{illu}</div><h2>{e(s["titre"])}</h2>
<p>Cette séquence arrive plus tard dans l'année.</p>{cartouche}</div></li>'''
    fam_html = "".join(f'<li class="{c}"><b>{k}</b><span>{e(n)}</span><small>{e(d)}</small></li>' for k, (n, c, d) in FAMILLES.items())
    return page("Accueil", f'''
<section class="hero">
  <div class="hero-texte">
    <h1>Lire un plan, modéliser un bâtiment, le chiffrer.</h1>
    <p>Bienvenue en Seconde EMNB. Ici vous retrouvez toutes les séances de l'année : vous pouvez les faire en ligne, vérifier vos réponses et télécharger votre fiche synthèse.</p>
    <a class="btn-grand" href="seq01/index.html">Commencer par la séquence 1</a>
  </div>
  <figure class="hero-photo">
    <img src="media/projet/villa-livree.jpg" alt="La Villa Camacho terminée : maison à étage avec bardage bois et toiture en tuiles">
    <svg class="hero-cotes" viewBox="0 0 100 66" preserveAspectRatio="none" aria-hidden="true">
      <path d="M6 61 H94 M6 58 V64 M94 58 V64" /><path d="M97 8 V56 M94 8 H100 M94 56 H100" />
    </svg>
    <span class="hero-cote-h">18,10 m</span><span class="hero-cote-v">+6,30</span>
    <figcaption>La Villa Camacho, maison réelle étudiée en séquence 2.</figcaption>
  </figure>
</section>
<section class="parcours">
  <h2 class="titre-section">Votre parcours de l'année {cote("5 séquences")}</h2>
  <ol class="route">{etapes}</ol>
</section>
<section class="projets-annee">
  <h2 class="titre-section">Les projets que vous allez étudier {cote("des bâtiments réels")}</h2>
  <p class="chapo">Toute l'année, vous travaillez sur de vrais projets, comme dans un bureau d'études.</p>
  <article class="projet-carte">
    <header><span class="projet-seq">SEQ02 · La lecture de plans</span><h3>La Villa Camacho</h3>
      <p>Une maison individuelle réelle, suivie de la maquette à la livraison.</p></header>
    <div class="trois-temps">
      <figure><img src="media/projet/villa-maquette.jpg" alt="Maquette 3D de la Villa Camacho" loading="lazy"><figcaption><b>1. La maquette</b> Le projet est dessiné et modélisé au bureau d'études.</figcaption></figure>
      <figure><img src="media/projet/villa-chantier.jpg" alt="Chantier de la Villa Camacho : murs en briques montés" loading="lazy"><figcaption><b>2. Le chantier</b> Les entreprises construisent à partir des plans.</figcaption></figure>
      <figure><img src="media/projet/villa-livree.jpg" alt="Villa Camacho livrée" loading="lazy"><figcaption><b>3. La livraison</b> Le client prend possession de sa maison.</figcaption></figure>
    </div>
  </article>
  <article class="projet-carte">
    <header><span class="projet-seq">SEQ03 · La maquette numérique IFC</span><h3>Les projets de l'agence Atelier Équerre</h3>
      <p>Chaque groupe explore une maquette IFC dans la visionneuse du site. L'évaluation porte sur les futurs bureaux de l'agence.</p></header>
    <div class="cinq-maquettes">
      <figure><img src="media/projet/maquette-villa-sabonnere.jpg" alt="Maquette de la villa Sabonnère" loading="lazy"><figcaption><b>Groupe 1</b> Villa Sabonnère</figcaption></figure>
      <figure><img src="media/projet/maquette-villa-goyrans.jpg" alt="Maquette de la villa Goyrans" loading="lazy"><figcaption><b>Groupe 2</b> Villa Goyrans</figcaption></figure>
      <figure><img src="media/projet/maquette-maison-quartier.jpg" alt="Maquette de la maison de quartier" loading="lazy"><figcaption><b>Groupe 3</b> Maison de quartier</figcaption></figure>
      <figure><img src="media/projet/maquette-siege-social.jpg" alt="Maquette du siège social de l'entreprise" loading="lazy"><figcaption><b>Groupe 4</b> Siège social</figcaption></figure>
      <figure class="eval"><img src="media/projet/maquette-agence-architecte.jpg" alt="Maquette des futurs bureaux de l'agence" loading="lazy"><figcaption><b>Évaluation</b> Futurs bureaux de l'agence</figcaption></figure>
    </div>
  </article>
</section>
<section class="comp-minute">
  <h2 class="titre-section">Les compétences en 1 minute {cote("ce qu'on évalue")}</h2>
  <p class="chapo">Une compétence, c'est un savoir-faire du métier que vous montrez en situation. Les 32 compétences communes (CC) de la Seconde sont rangées en 4 familles :</p>
  <ul class="familles">{fam_html}</ul>
  <a class="btn-lien" href="competences.html">Comprendre les compétences →</a>
</section>
<section>
  <a class="accueil-jeux" href="jeux.html"><span class="aj-emo" aria-hidden="true">🏠</span><div><b>La maison des jeux</b><span>Explorez une maison et découvrez les métiers du bâtiment en jouant. Libre, sans note.</span></div><span class="aj-go">Entrer →</span></a>
</section>''', classe="p-accueil")


def page_sequence(s):
    lignes = ""
    for i, x in enumerate(s["seances"], 1):
        act = ACTS.get((s["id"], x["id"]))
        lignes += f'''<li class="pas"><a href="{x["id"]}.html"><span class="borne">S{i}</span>
<span class="pas-txt"><b>{e(x["titre"])}</b><small>{e(x["duree"])} — {e(x["evaluation"])}</small></span>
<span class="pas-etat" {f'data-act="{act["id"]}" data-nb="{sum(1 for b in act["blocs"] if b["type"] != "cours")}"' if act else ""}></span></a></li>'''
    return page(s["numero"], f'''
<section class="bandeau-seq">
  <div><p class="numero-seq">{e(s["numero"])}</p><h1>{e(s["titre"])}</h1>{cote(f'{s["periode"]} — {s["duree"]}')}</div>
  <div class="illu grande">{ILLUS.get(s["id"], "")}</div>
</section>
<section class="bulle"><h2>Problématique liée au métier :</h2><p>{e(s["problematique"])}</p></section>
<section class="mission"><h2>Votre mission</h2><p>{e(s["contexte"])}</p></section>
<section><h2 class="titre-section">Les séances {cote(f'{len(s["seances"])} × 110 min')}</h2><ol class="chemin">{lignes}</ol></section>
''', prof=1, fil=[("Accueil", "index.html"), (s["numero"], None)])



def bloc_grille(s, x):
    f = RACINE / "data" / "grilles" / f'{s["id"]}-{x["id"]}.json'
    if not f.exists():
        return ""
    g = json.loads(f.read_text(encoding="utf-8"))
    pts = lambda v: str(v).replace(".", ",").removesuffix(",0")
    if g.get("mode") == "points":
        # modèle « Grille de Notation » : Critère | Indicateur de réussite | Barème | Note | Commentaires (points entiers)
        lignes, total = "", 0
        for gr in g["groupes"]:
            lignes += f'<tr class="g-comp"><th colspan="5"><b>{e(gr["code"])}</b> {e(gr["nom"])} <span>→ /{pts(gr["points"])}</span></th></tr>'
            lignes += "".join(f'<tr><th scope="row">{e(c)}</th><td>{e(ind)}</td><td class="g-bar">{p} pt{"s" if p > 1 else ""}</td><td class="g-note">… / {p}</td><td></td></tr>' for c, ind, p, *_ in gr["criteres"])
            total += gr["points"]
        lignes += f'<tr class="g-total"><th colspan="2">Total</th><td class="g-bar">{total} pts</td><td class="g-note">… / {total}</td><td></td></tr>'
        return f'''<section class="bloc grille-eval" id="grille"><h2>📋 {e(g["titre"])}</h2><p>{e(g["intro"])}</p>
<div class="tableau"><table><thead><tr><th>Critère</th><th>Indicateur de réussite</th><th>Barème</th><th>Note</th><th>Commentaires</th></tr></thead><tbody>{lignes}</tbody></table></div>
<p class="aide"><b>{e(g["note"])}</b></p>
<button class="btn-imprimer" type="button" onclick="window.print()">🖨 Imprimer la grille</button></section>'''
    ech = g.get("echelle", [])
    tete_niv = "".join(f'<th class="g-niv" title="{e(n)}">{e(c)}<small>{e(n)} ({v})</small></th>' for c, n, v in ech)
    ncol = 3 + len(ech)
    lignes = ""
    for gr in g["groupes"]:
        lignes += f'<tr class="g-comp"><th colspan="{ncol}"><b>{e(gr["code"])}</b> {e(gr["nom"])} <span>→ note /{pts(gr["points"])}</span></th></tr>'
        lignes += "".join(f'<tr><th scope="row">{e(c)}</th><td>{e(ind)}</td>' + "".join('<td class="g-case" aria-hidden="true">○</td>' for _ in ech)
                          + f'<td>/{pts(p)}</td></tr>' for c, ind, p, *_ in gr["criteres"])
    conv = ""
    if g.get("conversion"):
        conv = ('<h3>De mes niveaux à ma note</h3><div class="tableau"><table class="g-conv"><thead><tr><th>Compétence</th><th>Points des critères</th><th>Note</th></tr></thead><tbody>'
                + "".join(f'<tr{" class=\"g-total\"" if c == "Total" else ""}><th>{e(c)}</th><td>{e(a)}</td><td>{e(n)}</td></tr>' for c, a, n in g["conversion"])
                + "</tbody></table></div>")
    return f'''<section class="bloc grille-eval" id="grille"><h2>📋 {e(g["titre"])}</h2><p>{e(g["intro"])}</p>
<div class="tableau"><table><thead><tr><th>Critère</th><th>Ce qu'on attend de moi</th>{tete_niv}<th>Points</th></tr></thead><tbody>{lignes}</tbody></table></div>
{conv}<p class="aide">{e(g["niveaux"])}</p><p class="aide"><b>{e(g["note"])}</b></p>
<button class="btn-imprimer" type="button" onclick="window.print()">🖨 Imprimer la grille</button></section>'''


def bloc_prerequis(x):
    if not x.get("prerequis"):
        return ""
    items = "".join(f"<li>{e(p)}</li>" for p in x["prerequis"])
    return f'''<section class="bloc prerequis"><h2>🧰 Liste des prérequis</h2><ul>{items}</ul></section>'''


def page_seance(s, i):
    x = s["seances"][i]
    act = ACTS.get((s["id"], x["id"]))
    objectifs = "".join(f"<li>{e(o)}</li>" for o in x["objectifs"])
    comps = "".join(f"<li><b>{e(c)}</b> {e(COMP.get(c, ''))}</li>" for c in x["competences"])
    deroule = "".join(f'''<li><span class="temps">{e(d["temps"])}</span><div><h3>{e(d["etape"])}</h3>
<ul>{"".join(f"<li>{e(a)}</li>" for a in d["eleves"])}</ul></div></li>''' for d in x["deroule"])
    cta = ""
    if act:
        nb = sum(1 for b in act["blocs"] if b["type"] != "cours")
        cta = f'''<a class="cta-seance" href="{x["id"]}-en-ligne.html"><span class="cta-play" aria-hidden="true">▶</span>
<span><b>Faire la séance en ligne</b><small>{len(act.get("etapes") or []) or nb} étapes corrigées tout de suite (sans note), puis votre bilan de compétences</small></span>
<span class="pas-etat" data-act="{act["id"]}" data-nb="{nb}"></span></a>'''
    prec = s["seances"][i - 1] if i > 0 else None
    suiv = s["seances"][i + 1] if i + 1 < len(s["seances"]) else None
    nav = '<nav class="pagination">' + (f'<a href="{prec["id"]}.html">S{i} · {e(prec["titre"])}</a>' if prec else "<span></span>") \
        + (f'<a class="suiv" href="{suiv["id"]}.html">S{i+2} · {e(suiv["titre"])}</a>' if suiv else "<span></span>") + "</nav>"
    return page(f'{s["numero"]} S{i+1}', f'''
<section class="titre-seance"><p class="numero-seq">{e(s["numero"])} · séance {i+1}</p><h1>{e(x["titre"])}</h1>{cote(x["duree"])}</section>
<div class="actions">{cta}{bouton_fiche(s["id"], x["id"], "../")}</div>
<div class="deux-col">
<section class="bloc"><h2>À la fin de la séance, je sais…</h2><ul class="coche">{objectifs}</ul></section>
<section class="bloc"><h2>Compétences travaillées</h2><ul class="liste-comp">{comps}</ul><p class="eval">Évaluation : {e(x["evaluation"])}</p></section>
</div>
{bloc_prerequis(x)}
{bloc_grille(s, x)}
<details class="bloc deroule"><summary>Voir le déroulé de la séance</summary><ol class="frise">{deroule}</ol></details>
{nav}''', prof=1, fil=[("Accueil", "index.html"), (s["numero"], f'{s["id"]}/index.html'), (f"Séance {i+1}", None)])


def page_competences():
    seqs = [s for s in DATA["sequences"] if s["statut"] == "en_ligne"]
    tete = "".join(f"<th>{e(s['numero'])}</th>" for s in seqs)
    lignes, fam_prec, grp_prec = "", None, None
    for code, lib in COMP.items():
        if code[:3] != fam_prec:
            fam_prec = code[:3]
            nom, cls, _ = FAMILLES[fam_prec]
            lignes += f'<tr class="ligne-fam {cls}"><th colspan="{len(seqs) + 1}" scope="rowgroup">{e(fam_prec)} · {e(nom)}</th></tr>'
        if code[:5] != grp_prec:
            grp_prec = code[:5]
            lignes += f'<tr class="ligne-grp"><th colspan="{len(seqs) + 1}" scope="rowgroup">{e(grp_prec)} · {e(GROUPES.get(grp_prec, ""))}</th></tr>'
        cases = ""
        for s in seqs:
            liens = [f'<a href="{s["id"]}/{x["id"]}.html">S{k}</a>' for k, x in enumerate(s["seances"], 1) if code in x["competences"]]
            cases += f'<td>{" ".join(liens)}</td>'
        clair, ex = EN_CLAIR.get(code, ("", ""))
        lignes += (f"<tr><th scope='row'><b>{e(code)}</b><small>{e(lib)}</small>"
                   + (f"<span class='clair'>{e(clair)}</span>" if clair else "") + (f"<span class='exemple'>Exemple — {e(ex)}</span>" if ex else "")
                   + f"</th>{cases}</tr>")
    familles = "".join(f'<li class="{c}"><b>{k}</b><span>{e(n)}</span><small>{e(d)}</small></li>' for k, (n, c, d) in FAMILLES.items())
    niveaux = "".join(f'<li class="niv-{c}"><b>{e(a)}</b><span>{e(n)}</span><small>{e(d)}</small></li>' for a, n, d, c in NIVEAUX)
    return page("Compétences", f"""
<section class="titre-seance"><h1>Les compétences de l'année</h1>
<p class="chapo">Les 32 compétences communes (CC) de la Seconde EMNB : ce que vous apprenez à faire, comme un professionnel des études du bâtiment.</p></section>

<section class="bloc comp-intro">
  <h2>C'est quoi une compétence ?</h2>
  <div class="trois-cartes">
    <div><b>🛠 Un savoir-faire du métier</b><p>Pas seulement « savoir », mais <b>savoir faire</b> : lire un plan, trouver une donnée dans une maquette, choisir comment répondre.</p></div>
    <div><b>🎯 Montrée en situation</b><p>Vous la montrez pendant une mission : un ticket à traiter, un dossier à analyser, une présentation au client.</p></div>
    <div><b>📈 Elle progresse</b><p>La même compétence revient dans plusieurs séquences : à chaque fois, vous allez un peu plus loin.</p></div>
  </div>
</section>

<section class="bloc">
  <h2>Comment lire un code de compétence ?</h2>
  <p>En Seconde EMNB, on travaille les <b>32 compétences communes (CC)</b> du vademecum de la famille des métiers. Leur code commence toujours par <b>CC</b>.</p>
  <div class="decode">
    <span class="d-code"><i class="d0">CC</i><i class="d1">2</i><i class="d2">.2</i><i class="d3">.3</i></span>
    <ul>
      <li><i class="d0">CC</i> <b>Compétence commune</b> : elle est commune aux 3 bacs pro de la famille (TEB-EE, TEB-AA, TGT)</li>
      <li><i class="d1">2</i> la famille : <b>Analyser</b></li>
      <li><i class="d2">.2</i> le groupe : <b>Proposer des choix techniques, numériques et graphiques</b></li>
      <li><i class="d3">.3</i> la compétence : <b>Choisir les données numériques ou graphiques</b></li>
    </ul>
  </div>
</section>

<section class="bloc">
  <h2>Les 4 familles</h2>
  <ul class="familles">{familles}</ul>
</section>

<section class="bloc">
  <h2>Comment je suis évalué(e) ?</h2>
  <p>Pas de note sur les activités en ligne : chaque question est rattachée à une compétence. À la fin de chaque séance, votre <b>bilan</b> indique votre niveau de maîtrise de chaque compétence, d'après votre 1er essai :</p>
  <ul class="niveaux">{niveaux}</ul>
  <p class="aide">Les productions à rendre (captures, rédactions, oral) sont évaluées par votre professeur. Pour une évaluation sommative, la note vient de sa grille.</p>
</section>

<section class="bloc tableau">
  <h2>Où chaque compétence est travaillée</h2>
  <p class="aide">Les 32 compétences communes du vademecum. Chaque case renvoie à la séance où la compétence est travaillée ; une ligne vide = compétence travaillée plus tard dans l'année.</p>
  <table class="table-comp"><thead><tr><th>Compétence</th>{tete}</tr></thead><tbody>{lignes}</tbody></table>
</section>""", fil=[("Accueil", "index.html"), ("Compétences", None)])


def VIS(a):
    return any(p["type"] == "visionneuse" for bl in a["blocs"] if bl["type"] != "cours" for p in bl["parties"])


NOTES = ("ordre", "indices", "associer", "grille", "vraifaux", "qcm", "saisie", "nombre", "schema", "controle")
def competences_seance(a):
    """Compétences rattachées aux questions de la séance (champ cc du bloc ou de la partie), dans l'ordre du référentiel."""
    COMP = json.loads((RACINE / "data" / "progression.json").read_text(encoding="utf-8"))["competences"]
    vus = {p.get("cc") or b.get("cc") for b in a["blocs"] for p in b.get("parties", []) if p["type"] in NOTES or (p["type"] == "tableau" and p.get("reponses"))} - {None}
    lib = lambda c: COMP[c]["libelle"] if isinstance(COMP.get(c), dict) else COMP.get(c, c)
    cle = lambda c: [int(x) for x in c[2:].split(".")]
    return [{"code": c, "nom": lib(c)} for c in sorted(vus, key=cle)]


def ids_verif(a):
    """Ordre des scores contrôlés par le code du certificat (même liste côté page et côté vérification)."""
    if a.get("etapes"):
        return {"cc": [c["code"] for c in competences_seance(a)]}
    if a.get("grille"):
        auto = {p["critere"] for b in a["blocs"] for p in b.get("parties", []) if p.get("critere") and p["type"] in NOTES}
        return [c["id"] for g in a["grille"] for c in g["criteres"] if c["id"] in auto]
    return [b["id"] for b in a["blocs"] if b["type"] != "cours" and any(x["type"] in NOTES for x in b["parties"])]


def page_en_ligne(s, i, a):
    x = s["seances"][i]
    meta = {"_seq": {"numero": s["numero"], "titre": s["titre"], "seance": f"S{i+1:02d}", "seanceTitre": x["titre"], "annee": SITE.get("annee", ""), "etab": SITE.get("etablissement", ""), "prof": SITE.get("enseignant", "")}}
    donnees = json.dumps({**{k: v for k, v in a.items() if k != "_cours"}, **meta, "verif": ids_verif(a), **({"competences": competences_seance(a)} if a.get("etapes") else {})}, ensure_ascii=False).replace("</", "<\\/")
    contenu = f'''
<section class="titre-seance en-ligne"><p class="numero-seq">{e(s["numero"])} · séance {i+1} en ligne</p><h1>{e(x["titre"])}</h1>
<p class="chapo">{e(a["intro"])}</p>{(f'<p><a class="lien-grille" href="{x["id"]}.html#grille">📋 Lire la grille d\'évaluation avant de commencer</a></p>' if bloc_grille(s, x) else "")}</section>
<div id="activite"><nav id="etapes" aria-label="Étapes de la séance"></nav><section id="zone" aria-live="polite"></section></div>
<div class="bas-seance">{bouton_fiche(s["id"], x["id"], "../")}<button class="lien-raz" id="raz">Effacer mes réponses et tout recommencer</button></div>
<script type="application/json" id="activite-data">{donnees}</script>
{"".join(f'<template id="cours-{k}">{v}</template>' for k, v in a["_cours"].items())}'''
    return page(f'{s["numero"]} S{i+1} en ligne', contenu, prof=1,
        fil=[("Accueil", "index.html"), (s["numero"], f'{s["id"]}/index.html'), (f"Séance {i+1}", f'{s["id"]}/{x["id"]}.html'), ("En ligne", None)],
        extra_tete='<link rel="stylesheet" href="../assets/activites.css">' + ('<link rel="stylesheet" href="../assets/visionneuse.css">' if VIS(a) else ""), classe="large" if VIS(a) else "",
        extra_pied=('<script src="../assets/vendor/three.min.js"></script><script src="../assets/vendor/OrbitControls.js"></script><script src="../assets/vendor/GLTFLoader.js"></script><script src="../assets/visionneuse.js"></script>' if VIS(a) else "") + '<script src="../assets/activites.js"></script>')


def page_verifier():
    contenu = '''
<section class="titre-seance"><h1>Vérifier un bilan</h1><p class="chapo">Page réservée à l'enseignant : recopiez les informations lues sur le bilan de l'élève (ou son certificat).</p></section>
<section class="bloc"><form id="v" class="verif">
<label>Séance <select name="act">ACTS_OPTIONS</select></label>
<label>Nom tel qu'écrit <input name="nom" required></label>
<label>Date (jj/mm/aaaa) <input name="date" required placeholder="29/10/2026"></label>
<label id="l-sc">Scores dans l'ordre, séparés par des espaces <input name="sc" placeholder="7/8 15/16 - 11/12"> <small>(tapez « - » pour une activité non terminée)</small></label>
<div id="l-cc"></div>
<label>Code lu sur le certificat <input name="code" required placeholder="AB-12CD"></label>
<button class="btn">Vérifier</button></form><p id="vr" class="score"></p></section>
<script>
const IDS = ACTS_IDS;
function code(t){let x=2166136261;for(const ch of t+"|emnb-urbain-vitry"){x^=ch.charCodeAt(0);x=Math.imul(x,16777619)>>>0;}const s=x.toString(36).toUpperCase().padStart(7,"0");return s.slice(0,2)+"-"+s.slice(2,6);}
const NIV=["Aucune maîtrise","Peu de maîtrise","Maîtrise partielle","Maîtrise totale"];
const sel=document.querySelector("[name=act]");
function champs(){const L=IDS[sel.value],cc=!Array.isArray(L);document.getElementById("l-sc").hidden=cc;
document.getElementById("l-cc").innerHTML=cc?L.cc.map(c=>`<label>${c} — niveau lu sur le bilan <select name="cc-${c}"><option value="-">Non évaluée</option>${NIV.map((n,k)=>`<option value="${k}">${n}</option>`).join("")}</select></label>`).join(""):"";}
sel.onchange=champs;champs();
document.getElementById("v").onsubmit=ev=>{ev.preventDefault();const f=new FormData(ev.target);const act=f.get("act");const L=IDS[act];
const sc=(f.get("sc")||"").trim().split(/\\s+/);const ligne=Array.isArray(L)?L.map((id,k)=>id+":"+(sc[k]||"")).join(";"):L.cc.map(c=>c+":"+f.get("cc-"+c)).join(";");
const ok=code(act+"|"+f.get("nom").trim()+"|"+ligne+"|"+f.get("date").trim())===f.get("code").trim().toUpperCase();
const r=document.getElementById("vr");r.textContent=ok?"✔ Bilan authentique":"✘ Le code ne correspond pas : bilan modifié ou mal recopié";r.className="score "+(ok?"ok":"ko");};
</script>'''
    opts = "".join(f'<option value="{e(a["id"])}">{e(a["id"])} — {e(a["titre"])}</option>' for a in ACTS.values())
    ids = {a["id"]: ids_verif(a) for a in ACTS.values()}
    contenu = contenu.replace("ACTS_OPTIONS", opts).replace("ACTS_IDS", json.dumps(ids))
    return page("Vérifier un certificat", contenu, extra_tete='<link rel="stylesheet" href="assets/activites.css"><meta name="robots" content="noindex">')


# ------------------------------------------------------------------ La maison des jeux
def page_jeux():
    import sys
    sys.path.insert(0, str(RACINE / "outils"))
    from maison_jeux import ZONES, DECOR
    cat_f = RACINE / "jeux" / "decouverte" / "catalogue.json"
    cat = json.loads(cat_f.read_text(encoding="utf-8")) if cat_f.exists() else []
    entrees = [(c["slug"], c["nom"], *ZONES[c["slug"]], c["etapes"]) for c in cat if c["slug"] in ZONES]
    zones = ""
    for slug, nom, emo, desc, x, y, forme, etapes in entrees:
        larg = int(len(nom) * 8.2 + 26)
        ex = max(10, min(990 - larg, x - larg // 2))
        ey = y + 28 if y < 560 else y - 64
        zones += (f'<a class="mj-zone" href="{etapes[0]["href"]}" data-slug="{slug}" aria-label="{e(nom)} : {e(desc)}">'
                  f'<g class="mj-surv">{forme}</g>'
                  f'<g class="mj-pin" transform="translate({x} {y})"><circle r="21"/><text y="8" text-anchor="middle">{emo}</text>'
                  f'<g class="mj-ok"><circle cx="17" cy="-17" r="9"/><path d="M12.5 -17l3 3 6-6"/></g></g>'
                  f'<g class="mj-etiq"><rect x="{ex}" y="{ey}" width="{larg}" height="30" rx="15"/><text x="{ex + larg / 2}" y="{ey + 20}" text-anchor="middle">{e(nom)}</text></g></a>')
    cartes = ""
    for slug, nom, emo, desc, x, y, forme, etapes in entrees:
        boutons = "".join(f'<a class="mj-etape" data-cle="{slug}/{s["cle"]}" href="{s["href"]}">{e(s["lib"])}</a>' for s in etapes)
        cartes += (f'<li class="mj-carte" id="jeu-{slug}" data-slug="{slug}"><span class="mj-emo" aria-hidden="true">{emo}</span>'
                   f'<h3>{e(nom)}</h3><p>{e(desc)}</p><div class="mj-etapes">{boutons}</div></li>')
    script = """<script>
(function(){var v=[];try{v=JSON.parse(localStorage.getItem('emnb-jeux-vus')||'[]')}catch(e){}
var faits=new Set(v.map(function(x){return x.split('/')[0]}));
document.querySelectorAll('[data-slug]').forEach(function(el){if(faits.has(el.dataset.slug))el.classList.add('vu')});
document.querySelectorAll('.mj-etape').forEach(function(a){if(v.indexOf(a.dataset.cle)>=0)a.classList.add('vu')});
var n=document.querySelectorAll('.mj-carte').length,f=faits.size;
var c=document.querySelector('.mj-compteur');if(c){c.querySelector('b').textContent=f+' / '+n;c.querySelector('i').style.width=(100*f/n)+'%'}})();
</script>"""
    return page("La maison des jeux", f"""
<section class="titre-seance mj-tete"><h1>La maison des jeux</h1>
<p class="chapo">Explorez la maison : cliquez sur une partie du bâtiment pour découvrir le métier qui la construit. Pas de note, pas de stress : vous jouez autant que vous voulez, dans l'ordre que vous voulez.</p>
<div class="mj-compteur" aria-live="polite"><span>Pièces explorées : <b>0 / 11</b></span><span class="mj-jauge"><i></i></span></div></section>
<figure class="mj-maison"><svg viewBox="0 0 1000 640" role="img" aria-labelledby="mj-titre"><title id="mj-titre">Coupe d'une maison : chaque partie ouvre un jeu</title>{DECOR}{zones}</svg>
<figcaption><span class="mj-maison-hint">👆 Touche une pastille jaune, ou choisissez un jeu dans la liste plus bas.</span>Astuce : chaque jeu a jusqu'à 3 étapes — <b>Découvrir</b> (explorer les planches), <b>S'entraîner</b> (questions qui changent à chaque partie), <b>Se défier</b> (un défi pour aller plus loin).</figcaption></figure>
<section><h2 class="titre-section">Tous les jeux {cote(f"{len(entrees)} thèmes")}</h2><ul class="mj-cartes">{cartes}</ul></section>
<section class="mj-bonus"><h2 class="titre-section">En plus : préparez votre stage {cote("soutien au parcours")}</h2>
<div class="mj-bonus-liste"><a class="mj-bonus-carte" href="jeux/orientation/cible-ton-stage.html" ><span class="mj-emo" aria-hidden="true">🎯</span>
<div><h3>1. Ciblez votre stage</h3><p>Où travaille un technicien d'études du bâtiment ? Triez les structures, conseillez des élèves, puis trouvez les 3 types d'entreprises à démarcher pour votre PFMP.</p>
<span class="mj-etape">▶ Jouer · 3 planches</span></div></a>
<a class="mj-bonus-carte" href="jeux/orientation/decroche-ton-stage.html"><span class="mj-emo" aria-hidden="true">📞</span>
<div><h3>2. Décrochez votre stage</h3><p>Appels, répondeur, visite à l'accueil, mail de relance, mini-entretien : entraînez-vous à convaincre une entreprise, puis générez votre propre script de présentation.</p>
<span class="mj-etape">▶ Jouer · 6 missions + mon script</span></div></a></div></section>
{script}""", fil=[("Accueil", "index.html"), ("Jeux", None)], classe="p-accueil")


# ---------- construction ----------
def main():
    if SORTIE.exists():
        shutil.rmtree(SORTIE)
    SORTIE.mkdir()
    for d in ("assets", "media", "fiches", "jeux", "plans", "bts-mec"):
        if (RACINE / d).exists():
            shutil.copytree(RACINE / d, SORTIE / d, dirs_exist_ok=True)
    (SORTIE / ".nojekyll").touch()
    pages = {"index.html": accueil(), "competences.html": page_competences(), "verifier.html": page_verifier(), "jeux.html": page_jeux()}
    for s in DATA["sequences"]:
        if s["statut"] != "en_ligne": continue
        pages[f'{s["id"]}/index.html'] = page_sequence(s)
        for i, x in enumerate(s["seances"]):
            pages[f'{s["id"]}/{x["id"]}.html'] = page_seance(s, i)
            if (s["id"], x["id"]) in ACTS:
                pages[f'{s["id"]}/{x["id"]}-en-ligne.html'] = page_en_ligne(s, i, ACTS[(s["id"], x["id"])])
    # Anti-cache : chaque CSS / JS du site reçoit ?v=<empreinte>, le navigateur recharge dès qu'il change
    import hashlib, re as _re
    def version(m):
        fichier = RACINE / "assets" / m.group(2)
        v = hashlib.md5(fichier.read_bytes()).hexdigest()[:8] if fichier.exists() else ""
        return m.group(1) + m.group(2) + (f"?v={v}" if v else "") + m.group(3)
    pages = {c: _re.sub(r'(assets/)([\w./-]+\.(?:css|js))(")', version, h) for c, h in pages.items()}
    for chemin, html in pages.items():
        (SORTIE / chemin).parent.mkdir(parents=True, exist_ok=True)
        (SORTIE / chemin).write_text(html, encoding="utf-8")
    print(f"✔ {len(pages)} pages · {len(ACTS)} séances en ligne · {len(FICHES)} fiches synthèse")


if __name__ == "__main__":
    main()
