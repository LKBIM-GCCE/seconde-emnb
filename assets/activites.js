/* Moteur d'activités interactives — Seconde EMNB
   Une séance = des blocs (cours ou exercice). Un exercice = des parties réutilisables :
   ordre · indices · associer · grille · vraifaux · qcm · saisie · nombre · redaction · schema · image · texte
   Les réponses restent dans le navigateur (localStorage) ; la fin de séance produit un certificat PNG. */
(function () {
  const A = JSON.parse(document.getElementById("activite-data").textContent);
  const DOSSIER_JS = (document.currentScript && document.currentScript.src || "").replace(/activites\.js.*$/, "");
  const CLE = "emnb-" + A.id;
  const $ = (s, el = document) => el.querySelector(s);
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "html") el.innerHTML = v;
      else el.setAttribute(k, v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(k));
    return el;
  };
  const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’'`\-–—.,;:!?()«»"]/g, " ").replace(/\s+/g, " ").trim();
  const accepte = (rep, v) => Array.isArray(rep) ? rep.includes(v) : rep === v;
  const affiche = rep => Array.isArray(rep) ? rep.join(" ou ") : rep;

  // ---------- état ----------
  let etat = { nom: "", res: {}, essais: {}, prem: {} };
  try { etat = Object.assign(etat, JSON.parse(localStorage.getItem(CLE)) || {}); } catch (e) {}
  // séance modifiée depuis la dernière visite : on oublie les réponses des activités qui n'existent plus
  etat.prem = etat.prem || {};
  { const ids = new Set(A.blocs.map(b => b.id)); for (const k of Object.keys(etat.res)) if (!ids.has(k)) { delete etat.res[k]; delete etat.essais[k]; delete etat.prem[k]; } }
  const sauver = () => { try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch (e) {} };
  function melange(arr, graine) {
    const a = arr.slice(); let s = graine * 7919 + 13;
    for (let i = a.length - 1; i > 0; i--) { s = (s * 9301 + 49297) % 233280; const j = Math.floor(s / 233280 * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const selectListe = (choix, valeur, vide = "— choisir —") => h("select", { class: "sel" },
    h("option", { value: "" }, vide), ...choix.map(p => { const o = h("option", { value: p }, p); if (p === valeur) o.selected = true; return o; }));
  let CORR = false; // A : la bonne réponse n'est montrée qu'à partir du 2e essai
  const cls = (fini, ok) => fini ? (ok ? "juste" : "faux") : "";

  // ======================================================================
  // PARTIES : chacune reçoit (définition, d = réponses mutables, fini, graine)
  // et renvoie { el, manque() -> message|null, score() -> [pts, max] }
  // ======================================================================
  const P = {};

  P.image = (p) => ({
    el: h("figure", { class: "figure" }, h("img", { src: p.src, alt: p.alt || "", loading: "lazy" }), p.legende ? h("figcaption", {}, p.legende) : null,
      h("a", { class: "zoom", href: p.src, target: "_blank", rel: "noopener" }, "🔍 Agrandir")),
    manque: () => null, score: () => [0, 0]
  });

  // projet du groupe : partagé entre les séances (clé emnb-projet)
  const lireProjet = () => { try { return localStorage.getItem("emnb-projet") || ""; } catch (e) { return ""; } };
  P.projet = (p, d, fini) => {
    const choix = p.choix;
    const sel = h("select", { class: "sel sel-projet" }, h("option", { value: "" }, "— choisir le projet de votre groupe —"),
      ...choix.map(c => { const o = h("option", { value: c.id }, c.nom); if (c.id === lireProjet()) o.selected = true; return o; }));
    sel.disabled = fini;
    sel.onchange = () => { try { localStorage.setItem("emnb-projet", sel.value); } catch (e) {} ; ouvrir(courant, false); };
    const c = choix.find(x => x.id === lireProjet());
    return { el: h("div", { class: "choix-projet" }, h("label", {}, h("b", {}, "Projet de votre groupe : "), sel), c && c.desc ? h("p", { class: "aide" }, c.desc) : null),
      manque: () => lireProjet() ? null : "Choisissez d'abord le projet de votre groupe.", score: () => [0, 0] };
  };
  P.visionneuse = (p) => {
    const ids = p.maquettes || [lireProjet()].filter(Boolean);
    if (!ids.length) return { el: h("p", { class: "aide" }, "Choisissez le projet de votre groupe pour afficher sa maquette."), manque: () => null, score: () => [0, 0] };
    const div = h("div", { class: "visionneuse", "data-maquettes": ids.join(","), "data-base": "../" });
    setTimeout(() => window.EMNB_visionneuse && window.EMNB_visionneuse(div), 0);
    const pdf = p.plans !== false && ids.length === 1 && A.plans && A.plans[ids[0]];
    return { el: h("div", {}, div, pdf ? h("a", { class: "lien-plans", href: "../" + pdf, target: "_blank", rel: "noopener" }, "📄 Ouvrir les plans PDF du projet") : null), manque: () => null, score: () => [0, 0] };
  };
  P.jeu = (p) => ({
    el: (() => {
      const fr = h("iframe", { src: p.src, title: p.titreJeu || "Jeu", loading: "lazy", allow: "fullscreen", allowfullscreen: "" });
      const bt = h("button", { type: "button", class: "btn-plein-ecran" }, "⛶ Jouer en plein écran");
      bt.addEventListener("click", () => {
        const f = fr.requestFullscreen || fr.webkitRequestFullscreen;
        if (f) f.call(fr); else fr.scrollIntoView({ behavior: "smooth" });
      });
      return h("div", { class: "jeu" }, h("div", { class: "jeu-barre" }, bt, h("span", { class: "aide" }, "Votre progression est conservée. Touche Échap pour revenir à la page.")), fr);
    })(),
    manque: () => null, score: () => [0, 0]
  });

  P.texte = (p) => ({ el: h("div", { class: "texte-partie", html: p.html }), manque: () => null, score: () => [0, 0] });

  P.ordre = (p, d, fini, g) => {
    const n = p.cartes.length;
    d.place = d.place || Array(n).fill(null);
    const pioche = melange(p.cartes.map((_, i) => i), g);
    const frise = h("ol", { class: "frise-cases" }), zone = h("div", { class: "pioche" }), el = h("div", {}, h("h4", { class: "mini" }, p.titreFrise || "Ma frise"), frise);
    if (!fini) el.append(h("h4", { class: "mini" }, "Les cartes à placer"), zone);
    function dessiner() {
      frise.innerHTML = ""; zone.innerHTML = "";
      d.place.forEach((ci, k) => {
        const c = ci == null ? null : p.cartes[ci];
        frise.append(h("li", { class: "case" + (c ? " pleine " : " ") + cls(fini, ci === k), onclick: () => { if (!fini && c) { d.place[k] = null; dessiner(); } } },
          h("span", { class: "num" }, String(k + 1)), h("b", {}, c ? c.nom : "…"), CORR && ci !== k ? h("small", {}, "Réponse : " + p.cartes[k].nom) : null));
      });
      if (!fini) pioche.filter(ci => !d.place.includes(ci)).forEach(ci => {
        const c = p.cartes[ci];
        zone.append(h("button", { class: "carte-phase", onclick: () => { const k = d.place.indexOf(null); if (k >= 0) { d.place[k] = ci; dessiner(); } } },
          h("b", {}, c.nom), c.texte ? h("span", {}, c.texte) : null, c.acteur ? h("small", {}, "Acteur : " + c.acteur) : null));
      });
    }
    dessiner();
    return { el, manque: () => d.place.includes(null) ? "Placez toutes les cartes." : null, score: () => [d.place.filter((ci, k) => ci === k).length, n] };
  };

  P.indices = (p, d, fini) => {
    d.ph = d.ph || []; d.ind = d.ind || [];
    const el = h("div", { class: "dossiers" });
    p.dossiers.forEach((dos, i) => {
      const sel = selectListe(p.choix, d.ph[i]); sel.disabled = fini; sel.onchange = () => d.ph[i] = sel.value;
      const ul = h("ul", { class: "indices" });
      dos.indices.forEach((t, k) => ul.append(h("li", { class: d.ind[i] === k ? "choisi" : "", onclick: () => { if (fini) return; d.ind[i] = k; [...ul.children].forEach((li, j) => li.classList.toggle("choisi", j === k)); } }, t)));
      el.append(h("div", { class: "dossier " + cls(fini, accepte(dos.reponse, d.ph[i])) }, h("h4", {}, (dos.titre || (p.titreDossier || "Dossier n° ") + (i + 1))), ul,
        h("label", { class: "lab" }, (p.libelle || "Phase") + " : ", sel), CORR && !accepte(dos.reponse, d.ph[i]) ? h("p", { class: "corr" }, "Réponse : " + affiche(dos.reponse)) : null,
        CORR && dos.explication ? h("small", { class: "expl" }, dos.explication) : null));
    });
    return {
      el: h("div", {}, p.surligner === false ? null : h("p", { class: "aide" }, "Cliquez sur l'indice qui vous permet d'être sûr : il sera surligné."), el),
      manque: () => { for (let i = 0; i < p.dossiers.length; i++) if (!d.ph[i] || (p.surligner !== false && d.ind[i] == null)) return `${p.titreDossier || "Dossier n° "}${i + 1} : choisissez la réponse${p.surligner === false ? "" : " et cliquez sur votre indice déterminant"}.`; return null; },
      score: () => [p.dossiers.filter((x, i) => accepte(x.reponse, d.ph[i])).length, p.dossiers.length]
    };
  };

  // associer : liste déroulante (ou boutons si ≤ 3 choix) par élément ; option image + repères numérotés (x, y en %)
  P.associer = (p, d, fini, g) => {
    d.v = d.v || [];
    const choix = p.melanger === false ? p.choix : melange(p.choix, g + 3);
    const pills = p.style === "boutons" || p.choix.length <= 3;
    const ol = h("ol", { class: "assoc-liste" + (pills ? " pills" : "") });
    p.items.forEach((it, i) => {
      const ok = accepte(it.reponse, d.v[i]);
      let ctrl;
      if (pills) {
        ctrl = h("span", { class: "vf-btn" });
        p.choix.forEach(c => ctrl.append(h("button", { class: "pill" + (d.v[i] === c ? " on" : ""), disabled: fini, onclick: () => { d.v[i] = c; [...ctrl.children].forEach(x => x.classList.toggle("on", x.textContent === c)); } }, c)));
      } else {
        ctrl = selectListe(choix, d.v[i], p.vide || "— choisir —"); ctrl.disabled = fini; ctrl.onchange = () => d.v[i] = ctrl.value;
      }
      ol.append(h("li", { class: cls(fini, ok) }, h("span", { class: "it" }, it.texte), ctrl,
        CORR && !ok ? h("small", { class: "corr" }, "→ " + affiche(it.reponse)) : null,
        CORR && it.explication ? h("small", { class: "expl" }, it.explication) : null));
    });
    const el = h("div", {});
    if (p.image) {
      const fig = h("div", { class: "plan-reperes" }, h("img", { src: p.image, alt: p.alt || "" }));
      p.items.forEach((it, i) => it.x != null && fig.append(h("span", { class: "repere " + cls(fini, accepte(it.reponse, d.v[i])), style: `left:${it.x}%;top:${it.y}%` }, String(i + 1))));
      el.append(h("div", { class: "fig-wrap" }, fig, h("a", { class: "zoom", href: p.image, target: "_blank", rel: "noopener" }, "🔍 Agrandir l'image")));
    }
    el.append(ol);
    return {
      el, manque: () => p.items.some((_, i) => !d.v[i]) ? "Répondez à chaque ligne." : null,
      score: () => [p.items.filter((it, i) => accepte(it.reponse, d.v[i])).length, p.items.length]
    };
  };

  P.grille = (p, d, fini) => {
    d.g = d.g || p.lignes.map(l => Array(l.cases.length).fill(false));
    const t = h("table", { class: "grille-ap" });
    t.append(h("thead", {}, h("tr", {}, h("th", {}, p.entete || "Acteur"), ...p.colonnes.map(c => h("th", {}, c)))));
    const tb = h("tbody");
    p.lignes.forEach((l, i) => {
      const tr = h("tr", {}, h("th", {}, l.acteur));
      [...l.cases].forEach((att, k) => {
        const cb = h("input", { type: "checkbox", "aria-label": `${l.acteur} — ${p.colonnes[k]}` });
        cb.checked = d.g[i][k]; cb.disabled = fini; cb.onchange = () => d.g[i][k] = cb.checked;
        tr.append(h("td", { class: fini ? (att === "○" ? "souple" : cls(true, (att === "●") === d.g[i][k])) : "" }, cb));
      });
      tb.append(tr);
    });
    t.append(tb);
    const ligneOk = (l, i) => [...l.cases].every((a, k) => a === "○" || (a === "●") === d.g[i][k]);
    return {
      el: h("div", {}, p.aide ? h("p", { class: "aide" }, p.aide) : null, h("div", { class: "table-scroll" }, t),
        fini ? h("p", { class: "aide" }, "Vert = juste · Rouge = à revoir · Gris = intervention ponctuelle (acceptée).") : null),
      manque: () => null, score: () => [p.lignes.filter(ligneOk).length, p.lignes.length]
    };
  };

  P.vraifaux = (p, d, fini) => {
    d.v = d.v || [];
    const ol = h("ol", { class: "vf" });
    p.items.forEach((it, i) => {
      const g = h("span", { class: "vf-btn" });
      [[true, "Vrai"], [false, "Faux"]].forEach(([v, lib]) => g.append(h("button", { class: "pill" + (d.v[i] === v ? " on" : ""), disabled: fini,
        onclick: () => { d.v[i] = v; [...g.children].forEach(x => x.classList.toggle("on", x.textContent === lib)); } }, lib)));
      ol.append(h("li", { class: cls(fini, d.v[i] === it.reponse) }, h("span", {}, it.texte), g,
        CORR ? h("small", { class: "expl" }, (it.reponse ? "Vrai. " : "Faux. ") + (it.explication || "")) : null));
    });
    return { el: ol, manque: () => p.items.some((_, i) => d.v[i] == null) ? "Répondez Vrai ou Faux à chaque affirmation." : null, score: () => [p.items.filter((x, i) => d.v[i] === x.reponse).length, p.items.length] };
  };

  P.qcm = (p, d, fini, g) => {
    d.v = d.v || [];
    const ol = h("ol", { class: "qcm" });
    p.questions.forEach((q, i) => {
      const opts = h("div", { class: "opts" });
      // B : l'ordre des propositions change à chaque essai (la réponse stockée reste l'indice d'origine)
      const ordre = melange(q.choix.map((_, k) => k), (g || 1) * 101 + i * 17 + q.choix.length);
      ordre.forEach(k => { const c = q.choix[k]; opts.append(h("button", { class: "opt" + (d.v[i] === k ? " on" : "") + (CORR && k === q.r ? " bonne" : ""), disabled: fini, "data-k": String(k),
        onclick: () => { d.v[i] = k; [...opts.children].forEach(x => x.classList.toggle("on", x.dataset.k === String(k))); } }, c)); });
      ol.append(h("li", { class: cls(fini, d.v[i] === q.r) }, q.image ? h("img", { class: "q-img", src: q.image, alt: "" }) : null, h("p", { class: "q" }, q.q), opts,
        CORR && q.explication ? h("small", { class: "expl" }, q.explication) : null));
    });
    return { el: ol, manque: () => { const m = p.questions.findIndex((_, i) => d.v[i] == null); return m >= 0 ? `Répondez à la question ${m + 1}.` : null; }, score: () => [p.questions.filter((q, i) => d.v[i] === q.r).length, p.questions.length] };
  };

  // saisie : texte libre corrigé par mots-clés — motscles = [["maitre"], ["ouvrage"]] : chaque groupe doit être présent
  P.saisie = (p, d, fini) => {
    d.v = d.v || [];
    const ok = i => { const v = " " + norm(d.v[i]) + " "; return p.items[i].motscles.every(gr => gr.some(m => v.includes(norm(m)))); };
    const ol = h("ol", { class: "saisies" });
    p.items.forEach((it, i) => {
      const inp = h("input", { type: "text", class: "champ", value: d.v[i] || "", placeholder: it.aide || "", disabled: fini, autocomplete: "off" });
      inp.oninput = () => d.v[i] = inp.value;
      ol.append(h("li", { class: cls(fini, ok(i)) }, h("label", {}, h("b", {}, it.texte), inp), CORR && !ok(i) ? h("small", { class: "corr" }, "→ " + it.reponse) : null));
    });
    return { el: ol, manque: () => p.items.some((_, i) => !String(d.v[i] || "").trim()) ? "Complétez chaque champ." : null, score: () => [p.items.filter((_, i) => ok(i)).length, p.items.length] };
  };

  // nombre : valeur numérique avec tolérance
  P.nombre = (p, d, fini) => {
    d.v = d.v || [];
    const val = i => parseFloat(String(d.v[i] || "").replace(",", ".").replace(/[\s+]/g, ""));
    const ok = i => Math.abs(val(i) - p.items[i].valeur) <= (p.items[i].tolerance ?? 0.005);
    const ol = h("ol", { class: "saisies" });
    p.items.forEach((it, i) => {
      const inp = h("input", { type: "text", inputmode: "decimal", class: "champ court", value: d.v[i] || "", disabled: fini, autocomplete: "off" });
      inp.oninput = () => d.v[i] = inp.value;
      ol.append(h("li", { class: cls(fini, ok(i)) }, h("label", {}, h("b", {}, it.texte), h("span", { class: "nb" }, inp, it.unite ? h("span", { class: "unite" }, it.unite) : null)),
        CORR && !ok(i) ? h("small", { class: "corr" }, `→ ${String(it.valeur).replace(".", ",")} ${it.unite || ""}`) : null,
        CORR && it.explication ? h("small", { class: "expl" }, it.explication) : null));
    });
    return { el: ol, manque: () => p.items.some((_, i) => isNaN(val(i))) ? "Écrivez un nombre dans chaque case (ex : 2,50)." : null, score: () => [p.items.filter((_, i) => ok(i)).length, p.items.length] };
  };

  // controle : l'élève saisit SES mesures ; le site vérifie leur cohérence (pas de « bonne valeur » imposée).
  // mode somme : cotes partielles = cote totale · diagonale : √(L² + l²) = diagonale · ecart : 2 mesures du même élément · produit : nb × hauteur = total
  const CTRL = {
    somme: p => ({ champs: [...p.parties, p.total], unite: p.unite || "m", tol: p.tol ?? 0.03,
      calc: v => { const s = v.slice(0, -1).reduce((a, b) => a + b, 0); return [s, v.at(-1), `Somme des cotes partielles : ${fr(s)} ${p.unite || "m"} · cote totale : ${fr(v.at(-1))} ${p.unite || "m"}`]; } }),
    diagonale: p => ({ champs: p.champs || ["Longueur", "Largeur", "Diagonale mesurée"], unite: p.unite || "m", tol: p.tol ?? 0.05,
      calc: v => { const dth = Math.sqrt(v[0] * v[0] + v[1] * v[1]); return [dth, v[2], `Diagonale calculée √(L² + l²) : ${fr(dth)} ${p.unite || "m"} · diagonale mesurée : ${fr(v[2])} ${p.unite || "m"}`]; } }),
    ecart: p => ({ champs: p.champs || ["Mesure de l'élève 1", "Mesure de l'élève 2"], unite: p.unite || "m", tol: p.tol ?? 0.02,
      calc: v => [v[0], v[1], `Mesure 1 : ${fr(v[0])} ${p.unite || "m"} · mesure 2 : ${fr(v[1])} ${p.unite || "m"}`] }),
    produit: p => ({ champs: p.champs || ["Nombre de contremarches", "Hauteur d'une marche (cm)", "Hauteur totale mesurée (cm)"], unite: p.unite || "cm", tol: p.tol ?? 3,
      calc: v => [v[0] * v[1], v[2], `Calcul : ${fr(v[0])} × ${fr(v[1])} = ${fr(v[0] * v[1])} ${p.unite || "cm"} · hauteur mesurée : ${fr(v[2])} ${p.unite || "cm"}`] })
  };
  const fr = x => (Math.round(x * 100) / 100).toFixed(Number.isInteger(Math.round(x * 100) / 100) && Math.abs(x) >= 10 ? 0 : 2).replace(".", ",");
  P.controle = (p, d, fini) => {
    d.v = d.v || [];
    const C = CTRL[p.mode](p);
    const val = i => parseFloat(String(d.v[i] || "").replace(",", ".").replace(/[\s+]/g, ""));
    const vals = () => C.champs.map((_, i) => val(i));
    const ok = () => { const v = vals(); if (v.some(isNaN)) return false; const [a, b] = C.calc(v); return Math.abs(a - b) <= C.tol + 1e-9; };
    const ol = h("ol", { class: "saisies" });
    C.champs.forEach((lab, i) => {
      const inp = h("input", { type: "text", inputmode: "decimal", class: "champ court", value: d.v[i] || "", disabled: fini, autocomplete: "off" });
      inp.oninput = () => d.v[i] = inp.value;
      ol.append(h("li", {}, h("label", {}, h("b", {}, lab), h("span", { class: "nb" }, inp, h("span", { class: "unite" }, p.mode === "produit" && i === 0 ? "" : C.unite)))));
    });
    let bilan = null;
    if (fini) {
      const v = vals(), [a, b, txt] = C.calc(v), e = Math.abs(a - b);
      bilan = h("p", { class: "controle-bilan " + (ok() ? "juste" : "faux") }, `${txt} → écart ${fr(C.unite === "m" ? e * 100 : e)} cm ${ok() ? "✓ cohérent" : "✗ trop grand : remesurez"} (écart accepté : ${fr(C.unite === "m" ? C.tol * 100 : C.tol)} cm)`);
    }
    return { el: h("div", {}, p.aide ? h("p", { class: "aide" }, p.aide) : null, ol, bilan),
      manque: () => vals().some(isNaN) ? "Écrivez vos mesures dans chaque case (ex : 4,25)." : null,
      score: () => [ok() ? 1 : 0, 1] };
  };

  // redaction : réponse personnelle, non notée, reprise sur le certificat
  P.redaction = (p, d, fini) => {
    const ta = h("textarea", { class: "champ zone-texte", rows: "4", maxlength: "400", disabled: fini, placeholder: "Rédigez votre réponse en phrases complètes…" });
    ta.value = d.t || ""; ta.oninput = () => d.t = ta.value;
    return {
      el: h("div", {}, h("p", { class: "q" }, p.question), ta, fini && p.exemple ? h("small", { class: "expl" }, "Exemple de réponse : " + p.exemple) : null),
      manque: () => (d.t || "").trim().length < (p.min || 40) ? `Rédigez une réponse d'au moins ${p.min || 40} caractères.` : null,
      score: () => [0, 0], texte: () => (d.t || "").trim()
    };
  };

  // carte : carte mentale de synthèse. On clique une étiquette puis la branche où elle va.
  // Les intrus restent dans la réserve. Non notée ; à la validation, la carte corrigée s'affiche.
  P.carte = (p, d, fini) => {
    d.v = d.v || {};
    const justes = p.branches.flatMap((b, i) => b.etiquettes.map(e => [e, i]));
    const branche = Object.fromEntries(justes);
    const toutes = justes.map(x => x[0]).concat(p.intrus || []);
    if (!d.o || d.o.length !== toutes.length) d.o = toutes.slice().sort(() => Math.random() - .5);
    let actif = null;
    const wrap = h("div", { class: "carte-mentale" });
    const aide = h("p", { class: "aide" });
    const pool = h("div", { class: "etiquettes carte-reserve" });
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg"); svg.setAttribute("class", "carte-liens");
    const centre = h("div", { class: "carte-centre", style: p.branches.length > 5 ? "grid-row:1 / span 3" : "" }, p.centre.replace(/ ([?!:;])/g, "\u00a0$1"));
    const cartes = p.branches.map((b, i) => {
      const pos = (p.branches.length > 5 ? [["1", "1"], ["3", "1"], ["1", "2"], ["3", "2"], ["1", "3"], ["3", "3"]] : [["1", "1"], ["3", "1"], ["1", "2"], ["3", "2"], ["2", "3"]])[i] || ["auto", "auto"];
      return h("div", { class: "carte-branche c" + i, style: `grid-column:${pos[0]};grid-row:${pos[1]}`, role: "button", tabindex: "0" });
    });
    function lier() {
      if (!wrap.isConnected) return;
      const R = wrap.getBoundingClientRect(), c = centre.getBoundingClientRect();
      svg.setAttribute("viewBox", `0 0 ${R.width} ${R.height}`); svg.innerHTML = "";
      const cx = c.left + c.width / 2 - R.left, cy = c.top + c.height / 2 - R.top;
      cartes.forEach((el, i) => {
        const r = el.getBoundingClientRect(), gauche = r.left + r.width / 2 < c.left + c.width / 2;
        const x = (gauche ? r.right : r.left) - R.left, y = r.top + Math.min(28, r.height / 2) - R.top;
        const l = document.createElementNS(svgNS, "path");
        l.setAttribute("d", `M${cx},${cy} C${(cx + x) / 2},${cy} ${(cx + x) / 2},${y} ${x},${y}`);
        l.setAttribute("class", "c" + i); svg.append(l);
      });
    }
    function dessiner() {
      pool.innerHTML = "";
      const restants = d.o.filter(e => d.v[e] == null);
      if (!fini) restants.forEach(e => pool.append(h("button", { class: "pill" + (actif === e ? " on" : ""), onclick: () => { actif = actif === e ? null : e; dessiner(); } }, e)));
      const nIntrus = (p.intrus || []).length;
      aide.textContent = fini ? "Votre synthèse corrigée : ✓ bien placé · ✗ mal placé (la bonne branche est indiquée) · en pointillés : ce qu'il manquait."
        : `Chaque branche pose une question. Cliquez sur une réponse, puis sur la question à laquelle elle répond. Cliquez sur une réponse placée pour la remettre dans la réserve. Attention : ${nIntrus} réponse${nIntrus > 1 ? "s sont des pièges" : " est un piège"} et ${nIntrus > 1 ? "restent" : "reste"} dans la réserve.`;
      p.branches.forEach((b, i) => {
        const el = cartes[i]; el.innerHTML = "";
        el.classList.toggle("cible", !!actif && !fini);
        el.append(h("b", { class: "carte-titre" }, b.titre));
        const ul = h("ul", {});
        d.o.filter(e => d.v[e] === i).forEach(e => {
          const ok = branche[e] === i;
          ul.append(h("li", { class: "carte-etiq " + (fini ? (ok ? "juste" : "faux") : ""), onclick: ev => { if (fini || actif) return; ev.stopPropagation(); delete d.v[e]; dessiner(); } },
            fini ? (ok ? "✓ " : "✗ ") : "", e, fini && !ok ? h("small", { class: "corr" }, branche[e] == null ? " → piège : ne va nulle part" : " → va dans « " + p.branches[branche[e]].titre + " »") : null));
        });
        if (fini) b.etiquettes.filter(e => d.v[e] !== i).forEach(e => ul.append(h("li", { class: "carte-etiq manquante" }, e)));
        el.append(ul);
        el.onclick = () => { if (fini || !actif) return; d.v[actif] = i; actif = null; dessiner(); };
        el.onkeydown = ev => { if (ev.key === "Enter") el.onclick(); };
      });
      requestAnimationFrame(lier);
    }
    wrap.append(svg, centre, ...cartes);
    dessiner();
    if (window.ResizeObserver) new ResizeObserver(() => lier()).observe(wrap);
    const nJustes = () => justes.filter(([e, i]) => d.v[e] === i).length;
    return {
      el: h("div", {}, aide, !fini ? pool : null, wrap, fini ? h("p", { class: "carte-bilan" }, `${nJustes()} réponse(s) bien placée(s) sur ${justes.length}.`) : null),
      manque: () => { const b = p.branches.find((b, i) => d.o.filter(e => d.v[e] === i).length !== b.etiquettes.length);
        return b ? (b.etiquettes.length > 1 ? `Il faut ${b.etiquettes.length} réponses sous « ${b.titre} ».` : `Il faut une seule réponse sous « ${b.titre} ».`) : null; },
      score: () => [0, 0]
    };
  };

  // tableau : production libre en tableau (non noté). p.colonnes = en-têtes, p.lignes = 1re colonne imposée (ou "" pour une ligne libre)
  P.tableau = (p, d, fini) => {
    d.v = d.v || [];
    const nc = p.colonnes.length - 1;
    const t = h("table", { class: "table-cours table-saisie" }, h("thead", {}, h("tr", {}, ...p.colonnes.map(c => h("th", {}, c)))));
    const tb = h("tbody", {});
    // tableau corrigé : p.reponses[i] = { q: quantité, tol, u: unité } → colonnes Quantité et Unité vérifiées
    const R = p.reponses;
    const uNorm = s => String(s || "").toLowerCase().replace(/\s|\./g, "").replace("m2", "m²").replace("m3", "m³").replace(/^(unités?|unite?s?|pièces?|pce?s?|nombre|nb)$/, "u");
    const okCase = (i, k) => { if (!R || !R[i]) return true; const s = (d.v[i] || [])[k];
      return k === 0 ? Math.abs(parseFloat(String(s || "").replace(",", ".").replace(/\s/g, "")) - R[i].q) <= (R[i].tol ?? 0.005) : uNorm(s) === uNorm(R[i].u); };
    p.lignes.forEach((lib, i) => {
      d.v[i] = d.v[i] || [];
      const tr = h("tr", {}, h("th", { scope: "row" }, lib || `Ligne ${i + 1}`));
      for (let k = 0; k < nc; k++) {
        const inp = h("input", { type: "text", class: "champ", value: d.v[i][k] || "", disabled: fini, maxlength: "160", autocomplete: "off", inputmode: R && k === 0 ? "decimal" : "text", "aria-label": `${lib || "Ligne " + (i + 1)} — ${p.colonnes[k + 1]}` });
        inp.oninput = () => d.v[i][k] = inp.value;
        const juste = okCase(i, k);
        tr.append(h("td", { class: R && fini ? cls(true, juste) : "" }, inp,
          R && CORR && !juste ? h("small", { class: "corr" }, "→ " + (k === 0 ? String(R[i].q).replace(".", ",") : R[i].u)) : null));
      }
      tb.append(tr);
    });
    t.append(tb);
    const min = p.min ?? p.lignes.length;
    return { el: h("div", { class: "table-scroll" }, t),
      manque: () => p.lignes.filter((_, i) => (d.v[i] || []).filter(s => String(s || "").trim().length >= 1).length === nc).length < min ? `Complétez le tableau (${min} ligne${min > 1 ? "s" : ""} complète${min > 1 ? "s" : ""}).` : null,
      score: () => R ? [p.lignes.reduce((s, _, i) => s + [0, 1].filter(k => okCase(i, k)).length, 0), p.lignes.length * 2] : [0, 0] };
  };

  // photo : l'élève joint une capture (visionneuse « 📷 Capture », annotée) ; réduite en JPEG et gardée dans le dossier PDF
  P.photo = (p, d, fini) => {
    const apercu = h("div", { class: "photo-apercu" }, d.v ? h("img", { src: d.v, alt: "Capture jointe" }) : h("span", { class: "aide" }, "Aucune image jointe pour l'instant."));
    const inp = h("input", { type: "file", accept: "image/*", disabled: fini });
    inp.onchange = () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => { const im = new Image(); im.onload = () => {
        const k = Math.min(1, 1100 / Math.max(im.width, im.height)), c = document.createElement("canvas");
        c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
        d.v = c.toDataURL("image/jpeg", 0.72); BROUS.forEach(f => f()); apercu.innerHTML = ""; apercu.append(h("img", { src: d.v, alt: "Capture jointe" }));
      }; im.src = r.result; };
      r.readAsDataURL(f);
    };
    return { el: h("div", { class: "photo" }, fini ? null : h("label", { class: "btn sec photo-btn" }, "📎 Joindre l'image", inp), apercu),
      manque: () => d.v ? null : "Joignez votre capture annotée (bouton « 📎 Joindre l'image »).", score: () => [0, 0] };
  };

  // tampon : validation par le professeur (mot de passe donné à l'oral) avant de passer au niveau suivant
  P.tampon = (p, d, fini) => {
    const inp = h("input", { type: "password", class: "champ", value: d.v || "", disabled: fini, autocomplete: "off", placeholder: "code du professeur" });
    inp.oninput = () => d.v = inp.value;
    const ok = () => { try { return btoa(norm(d.v || "").trim()) === p.code; } catch (e) { return false; } };
    return { el: h("div", { class: "tampon" + (fini ? " tampon-ok" : "") }, h("b", {}, fini ? "✅ Validé par le professeur" : "🛂 Appelez votre professeur"),
        fini ? null : h("p", {}, p.texte || "Montrez vos réponses à votre professeur. S'il les valide, il tape son code pour débloquer la suite."), fini ? null : inp),
      manque: () => ok() ? null : "Votre professeur doit valider avant de passer à la suite (code du professeur).", score: () => [0, 0] };
  };

  // retenir : synthèse, 3 champs courts (notion, méthode, vocabulaire), non noté
  P.retenir = (p, d, fini) => {
    d.v = d.v || [];
    const ol = h("ol", { class: "saisies synth-retenir" });
    p.cases.forEach(([lib, aide], i) => {
      const inp = h("input", { type: "text", class: "champ", value: d.v[i] || "", placeholder: aide || "", maxlength: "160", disabled: fini, autocomplete: "off" });
      inp.oninput = () => d.v[i] = inp.value;
      ol.append(h("li", {}, h("label", {}, h("b", {}, lib), inp)));
    });
    return { el: ol, manque: () => p.cases.some((_, i) => String(d.v[i] || "").trim().length < 3) ? "Écrivez quelque chose dans chacune des 3 cases (étape 1)." : null, score: () => [0, 0] };
  };

  // coche : points clés de la fiche synthèse, « je l'avais trouvé » ou non, non noté
  P.coche = (p, d, fini) => {
    d.v = d.v || [];
    const OPTS = [[true, "✓ Je l'avais trouvé"], [false, "Je ne l'avais pas trouvé"]];
    const ol = h("ol", { class: "vf synth-coche" });
    p.items.forEach((t, i) => {
      const g = h("span", { class: "vf-btn" });
      OPTS.forEach(([v, lib]) => g.append(h("button", { class: "pill" + (d.v[i] === v ? " on" : ""), disabled: fini,
        onclick: () => { d.v[i] = v; [...g.children].forEach(x => x.classList.toggle("on", x.textContent === lib)); } }, lib)));
      ol.append(h("li", { class: fini ? (d.v[i] ? "trouve" : "a-revoir") : "" }, h("span", {}, t), g));
    });
    return { el: ol, manque: () => p.items.some((_, i) => d.v[i] == null) ? "Pour chaque point clé de la fiche, indiquez si vous l'aviez trouvé (étape 3)." : null, score: () => [0, 0] };
  };

  // schema : cases positionnées sur une grille ; on clique une étiquette puis une case
  P.schema = (p, d, fini) => {
    d.c = d.c || {};
    let actif = null;
    const sch = h("div", { class: "schema", style: `grid-template-columns:repeat(${p.colonnes || 3},1fr)` });
    const pool = h("div", { class: "etiquettes" });
    const ok = c => c.accepte.includes(d.c[c.id]);
    function dessiner() {
      sch.innerHTML = ""; pool.innerHTML = "";
      (p.decor || []).forEach(x => sch.append(h("div", { class: "decor", style: `grid-column:${x.col};grid-row:${x.lig}` }, x.t)));
      p.cases.forEach(c => sch.append(h("button", { class: "case-sch " + (d.c[c.id] ? "pleine " : "") + cls(fini, ok(c)), style: `grid-column:${c.col};grid-row:${c.lig}`, disabled: fini,
        onclick: () => { if (actif) { for (const k in d.c) if (d.c[k] === actif) delete d.c[k]; d.c[c.id] = actif; actif = null; } else delete d.c[c.id]; dessiner(); } },
        d.c[c.id] || (c.indice || "?"), CORR && !ok(c) ? h("small", {}, c.accepte.join(" / ")) : null)));
      if (!fini) p.etiquettes.filter(e => !Object.values(d.c).includes(e)).forEach(e => pool.append(h("button", { class: "pill" + (actif === e ? " on" : ""), onclick: () => { actif = e; dessiner(); } }, e)));
    }
    dessiner();
    return {
      el: h("div", {}, !fini ? h("p", { class: "aide" }, "Cliquez sur un acteur, puis sur la case où il doit aller. Cliquez sur une case remplie pour la vider.") : null, pool, sch),
      manque: () => p.cases.some(c => !d.c[c.id]) ? "Placez un acteur dans chaque case du schéma." : null,
      score: () => [p.cases.filter(ok).length, p.cases.length]
    };
  };

  // ---------- navigation ----------
  const nav = $("#etapes"), ZONE = $("#zone"); const zone = ZONE;
  // mode « compétences » : la séance est découpée en étapes (6 au plus), sans note, avec un bilan par compétence
  const MODE_CC = Array.isArray(A.etapes) && A.etapes.length > 0;
  const ETAPES = MODE_CC ? A.etapes.concat(["Bilan"]) : [];
  const blocs = A.blocs.concat([{ id: "certificat", type: "certificat", titre: MODE_CC ? "Bilan — Mes compétences" : "Mon certificat", etape: ETAPES.length }]);
  let courant = 0;
  const court = t => t.split(" — ")[0];

  const dansEtape = n => blocs.map((b, i) => [b, i]).filter(([b]) => b.etape === n);
  function majNav() {
    nav.innerHTML = "";
    if (MODE_CC) {
      ETAPES.forEach((t, j) => {
        const L = dansEtape(j + 1); if (!L.length) return;
        const bilan = L[0][0].type === "certificat", fait = !bilan && L.every(([b]) => etat.res[b.id]);
        const cible = (L.find(([b]) => !etat.res[b.id]) || L[0])[1];
        nav.append(h("button", { class: "etape" + (blocs[courant].etape === j + 1 ? " actif" : "") + (fait ? " fait" : ""), onclick: () => ouvrir(cible) },
          h("span", { class: "n" }, bilan ? "★" : String(j + 1)), h("span", { class: "t" }, t), fait ? h("span", { class: "b" }, "✓") : null));
      });
      return;
    }
    blocs.forEach((b, i) => {
      const r = etat.res[b.id];
      const badge = b.type === "cours" ? (r ? "✓" : "") : r ? (r.max ? `${r.pts}/${r.max}` : "✓") : "";
      nav.append(h("button", { class: "etape" + (i === courant ? " actif" : "") + (r ? " fait" : ""), onclick: () => ouvrir(i) },
        h("span", { class: "n" }, b.type === "certificat" ? "★" : String(i + 1)), h("span", { class: "t" }, court(b.titre)), badge ? h("span", { class: "b" }, badge) : null));
    });
  }

  function ouvrir(i, defile = true) {
    BROUS = new Map();
    const b = blocs[i];
    if (MODE_CC && b.type === "exercice" && dansEtape(b.etape).length > 1) return ouvrirEtape(b.etape, defile);
    courant = i; majNav();
    zone.innerHTML = "";
    zone.append(h("header", { class: "bloc-tete" }, h("h2", {}, b.titre), b.duree ? h("span", { class: "duree" }, "⏱ " + b.duree) : null));
    if (b.verbe) zone.append(h("p", { class: "ticket-tete" }, h("span", { class: "verbe" }, "🎯 " + b.verbe), b.demandeur ? h("span", { class: "demandeur" }, "Demandeur : " + b.demandeur) : null));
    if (b.consigne) zone.append(h("p", { class: "consigne" }, b.consigne));
    if (b.type === "cours") cours(b); else if (b.type === "certificat") certificat(); else exercice(b);
    if (defile) window.scrollTo({ top: $("#activite").offsetTop - 70, behavior: "smooth" });
  }

  // une étape à plusieurs parties : présentée comme un TD, les parties à la suite (Partie 1, Partie 2…)
  function ouvrirEtape(n, defile) {
    const L = dansEtape(n);
    courant = L[0][1]; majNav();
    BROUS = new Map(); ZONE.innerHTML = "";
    const titre = A.etapes[n - 1];
    ZONE.append(h("header", { class: "bloc-tete" }, h("h2", {}, `${n}. ${titre}`), h("span", { class: "duree" }, "⏱ " + L.reduce((s, [b]) => s + (parseInt(b.duree) || 0), 0) + " min")));
    const td = A.td && (A.td.etape || 4) === n ? A.td : null;
    const tabEval = h("div");
    const majEval = () => {
      if (!td) return;
      const B = bilanCC(), cases = k => [0, 1, 2, 3].map(j => h("td", { class: "td-case" + (k === j ? " coche" : "") }, k === j ? "☒" : "☐"));
      tabEval.innerHTML = "";
      tabEval.append(h("table", { class: "td-eval" }, h("thead", {}, h("tr", {}, h("th", { colspan: "6", class: "td-titre" }, "ÉVALUATION")),
        h("tr", {}, h("th", {}, "Compétence"), h("th", {}, "Indicateur de réussite"), ...NIV.map((x, j) => h("th", {}, x, h("small", {}, ["< 25 %", "< 50 %", "< 75 %", "≥ 75 %"][j]))))),
        h("tbody", {}, ...B.map(c => h("tr", {}, h("th", {}, h("b", {}, c.code), " ", c.nom), h("td", {}, (td.indicateurs || {})[c.code] || ""), ...cases(c.n))))),
        h("p", { class: "aide" }, "Les cases se cochent au fur et à mesure, d'après votre 1er essai. Pas de note : c'est votre niveau de maîtrise."));
    };
    if (td) {
      const ligne = (lab, val) => h("div", { class: "td-ligne" }, h("div", { class: "td-lab" }, lab), h("div", { class: "td-val" }, val));
      ZONE.append(h("div", { class: "td-fiche" },
        ligne("ACTIVITÉ :", h("b", {}, td.activite)), ligne("SITUATION PROFESSIONNELLE :", td.situation), ligne("PROBLÉMATIQUE :", td.problematique), ligne("OBJECTIF :", td.objectif),
        td.ressources ? h("table", { class: "td-res" }, h("thead", {}, h("tr", {}, h("th", {}, "RESSOURCES — ON VOUS DONNE :"), h("th", {}, "Format"))), h("tbody", {}, ...td.ressources.map(([r, f]) => h("tr", {}, h("td", {}, r), h("td", {}, f))))) : null,
        tabEval));
      majEval();
    }
    // projet + maquette partagés par toutes les parties
    const pProjet = L.map(([b]) => (b.parties || []).find(p => p.type === "projet")).find(Boolean);
    const pVis = L.map(([b]) => (b.parties || []).find(p => p.type === "visionneuse")).find(Boolean);
    if (pProjet) ZONE.append(h("section", { class: "partie" }, P.projet(pProjet, {}, false).el));
    let droite = ZONE;
    if (pVis) {
      const g = h("div", { class: "col-maquette td-collant" }, h("section", { class: "partie partie-maquette" }, P.visionneuse(pVis, {}, false).el));
      droite = h("div", { class: "col-questions" });
      ZONE.append(h("div", { class: "colonnes" }, g, droite));
    }
    L.forEach(([b], k) => {
      const cc = [...new Set([b.cc, ...(b.parties || []).map(p => p.cc)].filter(Boolean))].join(" · ");
      const cont = h("div");
      const refaire = () => { cont.innerHTML = ""; exercice(b, cont, { partage: true, refaire }); majNav(); majEval(); };
      droite.append(h("section", { class: "etude", id: "etude-" + b.id },
        h("div", { class: "etude-tete" }, titre === "Activité complète" ? h("span", { class: "etude-num" }, "PARTIE " + String(k + 1).padStart(2, "0")) : null, h("span", { class: "etude-titre" }, b.titre.split(" — ").slice(1).join(" — ") || b.titre), cc ? h("span", { class: "etude-cc" }, cc) : null),
        b.consigne ? h("div", { class: "etude-bloc" }, h("p", { class: "etude-lab" }, "ON VOUS DEMANDE :"), h("p", {}, b.consigne)) : null,
        b.attendu ? h("div", { class: "etude-bloc etude-attendu" }, h("p", { class: "etude-lab" }, "TRAVAIL ATTENDU :"), h("ul", {}, ...b.attendu.map(x => h("li", {}, x)))) : null,
        cont));
      exercice(b, cont, { partage: true, refaire });
    });
    const apres = blocs.findIndex(x => x.etape === n + 1);
    if (apres >= 0) droite.append(h("div", { class: "pied-bloc" }, h("button", { class: "btn", onclick: () => ouvrir(apres) }, blocs[apres].type === "certificat" ? "Mon bilan →" : "Étape suivante →")));
    if (defile) window.scrollTo({ top: $("#activite").offsetTop - 70, behavior: "smooth" });
  }

  function cours(b) {
    const t = document.getElementById("cours-" + b.id);
    zone.append(h("div", { class: "cours", html: t ? t.innerHTML : "" }));
    const suiv = blocs[courant + 1];
    zone.append(h("div", { class: "pied-bloc" }, h("button", { class: "btn", onclick: () => { etat.res[b.id] = { lu: true }; sauver(); ouvrir(courant + 1); } }, "J'ai lu le cours → " + court(suiv.titre))));
  }

  // brouillon : les réponses en cours sont enregistrées à chaque saisie (pas de perte si la page est rechargée)
  let BROUS = new Map();
  ["input", "change", "click"].forEach(ev => document.addEventListener(ev, () => { if (BROUS.size) setTimeout(() => BROUS.forEach(f => f()), 30); }, true));
  function exercice(b, zone = ZONE, opt = {}) {
    const refaire = opt.refaire || (() => ouvrir(courant, false));
    const res = etat.res[b.id], fini = !!res;
    CORR = fini && (etat.essais[b.id] || 0) >= 2;
    etat.brou = etat.brou || {};
    const det = fini ? res.detail : (etat.brou[b.id] ? JSON.parse(JSON.stringify(etat.brou[b.id])) : b.parties.map(() => ({})));
    const g = 1 + (etat.essais[b.id] || 0);
    const projet = lireProjet();
    let cols = null;
    if (!opt.partage && b.parties.some(p => p.type === "visionneuse")) {
      cols = { gauche: h("div", { class: "col-maquette" }), droite: h("div", { class: "col-questions" }) };
      zone.append(h("div", { class: "colonnes" }, cols.gauche, cols.droite));
    }
    const objs = b.parties.map((p, k) => {
      if (p.pour && !p.pour.includes(projet)) return { manque: () => null, score: () => [0, 0] };
      if (opt.partage && (p.type === "projet" || p.type === "visionneuse")) return { manque: () => p.type === "projet" && !projet ? "Choisissez d'abord le projet de votre groupe (en haut de la page)." : null, score: () => [0, 0] };
      if (p.type !== "projet" && p.pour === undefined && b.parties.some(x => x.type === "projet") && !projet && p.type !== "texte") return { manque: () => null, score: () => [0, 0] };
      const o = P[p.type](p, det[k], fini, g + k);
      const sec = h("section", { class: "partie" + (p.type === "visionneuse" ? " partie-maquette" : "") }, p.titre ? h("h3", { class: "sous" }, p.titre) : null, p.consigne ? h("p", { class: "consigne-p" }, p.consigne) : null, o.el);
      if (cols && p.type === "visionneuse") cols.gauche.append(sec); else (cols ? cols.droite : zone).append(sec);
      return o;
    });
    if (!fini) BROUS.set(b.id, () => { etat.brou = etat.brou || {}; etat.brou[b.id] = det; sauver(); }); else BROUS.delete(b.id);
    const pied = h("div", { class: "pied-bloc" });
    const suivant = () => { const s = blocs[courant + 1]; return !MODE_CC ? (courant + 1 < blocs.length - 1 ? "Activité suivante →" : "Mon certificat →") : s.type === "certificat" ? "Mon bilan →" : s.etape === b.etape ? "Suite de l'étape →" : "Étape suivante →"; };
    if (fini && MODE_CC) {
      if (res.max) pied.append(h("p", { class: "score " + (res.pts === res.max ? "ok" : "ko") }, res.pts === res.max ? "✓ Tout est juste." : "Les réponses en rouge sont à revoir."));
      if (res.max && !CORR && res.pts < res.max) pied.append(h("p", { class: "aide" }, "Corrigez-les : la bonne réponse s'affichera après votre 2e essai. Votre bilan de compétences est calculé sur votre 1er essai."));
      pied.append(h("button", { class: "btn sec", onclick: () => { etat.brou = etat.brou || {}; etat.brou[b.id] = res.detail; delete etat.res[b.id]; sauver(); refaire(); } }, res.max && res.pts < res.max ? "✎ Corriger mes réponses" : "↺ Recommencer"),
        ...(opt.partage ? [] : [h("button", { class: "btn", onclick: () => ouvrir(courant + 1) }, suivant())]));
    } else if (fini) {
      const notees = (res.detailParts || []).map((x, k) => x[1] ? `${b.parties[k].titre ? court(b.parties[k].titre) : "Partie " + (k + 1)} : ${x[0]}/${x[1]}` : null).filter(Boolean);
      if (notees.length > 1) zone.append(h("p", { class: "detail-score" }, notees.join(" · ")));
      if (res.max) pied.append(h("p", { class: "score " + (res.pts / res.max >= .7 ? "ok" : "ko") }, `Résultat : ${res.pts} / ${res.max}`));
      const prem = etat.prem[b.id];
      if (res.max && prem && (etat.essais[b.id] || 1) > 1) pied.append(h("p", { class: "aide" }, `Score retenu (1er essai) : ${prem.pts} / ${prem.max}`));
      if (res.max && !CORR && res.pts < res.max) pied.append(h("p", { class: "aide" }, "Les réponses en rouge sont fausses. Corrigez-les : la bonne réponse s'affichera seulement après votre 2e essai. Seul votre 1er essai compte dans votre certificat."));
      pied.append(h("button", { class: "btn sec", onclick: () => { etat.brou = etat.brou || {}; etat.brou[b.id] = res.detail; delete etat.res[b.id]; sauver(); refaire(); } }, res.max && res.pts < res.max ? "✎ Corriger mes réponses" : "↺ Recommencer"),
        h("button", { class: "btn", onclick: () => ouvrir(courant + 1) }, courant + 1 < blocs.length - 1 ? "Activité suivante →" : "Mon certificat →"));
    } else {
      pied.append(h("button", { class: "btn", onclick: () => {
        for (const o of objs) { const m = o.manque(); if (m) return alerte(m); }
        const parts = objs.map(o => o.score());
        etat.essais[b.id] = (etat.essais[b.id] || 0) + 1;
        etat.res[b.id] = { pts: parts.reduce((s, x) => s + x[0], 0), max: parts.reduce((s, x) => s + x[1], 0), detail: det, detailParts: parts,
          textes: objs.map(o => o.texte ? o.texte() : null).filter(Boolean) };
        if (etat.brou) delete etat.brou[b.id];
        if (!etat.prem[b.id]) etat.prem[b.id] = JSON.parse(JSON.stringify({ pts: etat.res[b.id].pts, max: etat.res[b.id].max, detail: det, detailParts: etat.res[b.id].detailParts, projet: lireProjet() }));
        sauver(); refaire();
      } }, "Valider mes réponses"));
    }
    zone.append(pied);
  }

  // ---------- certificat ----------
  function code(texte) {
    let x = 2166136261;
    for (const ch of texte + "|emnb-urbain-vitry") { x ^= ch.charCodeAt(0); x = Math.imul(x, 16777619) >>> 0; }
    const s = x.toString(36).toUpperCase().padStart(7, "0");
    return s.slice(0, 2) + "-" + s.slice(2, 6);
  }
  function projetNom() {
    const pr = lireProjet(); if (!pr) return "";
    for (const b of A.blocs) for (const p of (b.parties || [])) if (p.type === "projet") { const c = p.choix.find(x => x.id === pr); if (c) return c.nom.split(" — ").pop(); }
    return "";
  }
  const NIV = ["Aucune maîtrise", "Peu de maîtrise", "Maîtrise partielle", "Maîtrise totale"];
  // niveau de maîtrise de chaque compétence, calculé sur le 1er essai : <25 % / <50 % / <75 % / ≥75 %
  function bilanCC() {
    const acc = {};
    for (const b of A.blocs) {
      const res = etat.res[b.id]; if (!res) continue;
      const r1 = etat.prem[b.id] && etat.prem[b.id].detailParts ? etat.prem[b.id] : res;
      (b.parties || []).forEach((p, k) => { const cc = p.cc || b.cc, x = (r1.detailParts || [])[k]; if (!cc || !x || !x[1]) return; const s = acc[cc] = acc[cc] || [0, 0]; s[0] += x[0]; s[1] += x[1]; });
    }
    return (A.competences || []).map(c => { const s = acc[c.code]; const n = s ? (s[0] / s[1] < .25 ? 0 : s[0] / s[1] < .5 ? 1 : s[0] / s[1] < .75 ? 2 : 3) : null; return { ...c, n }; });
  }
  function certificat() {
    const notes = A.blocs.filter(b => b.type !== "cours");
    const faits = notes.filter(b => etat.res[b.id]);
    const champ = h("input", { type: "text", class: "nom", placeholder: "Prénom + initiale du nom (ex : Léa M.)", value: etat.nom, maxlength: "40" });
    champ.oninput = () => { etat.nom = champ.value.trim(); sauver(); };
    zone.append(h("label", { class: "lab-nom" }, "Votre prénom et l'initiale de votre nom : ", champ));
    const cible = h("div", { class: "cible-certif" });
    zone.append(h("div", { class: "pied-bloc" }, h("button", { class: "btn", onclick: () => {
      if (!etat.nom || etat.nom.length < 2) return alerte("Écrivez votre prénom et l'initiale de votre nom.");
      const NT = "Non terminé"; // activité pas encore validée : le certificat reste disponible et l'indique
      if (MODE_CC) return certificatCC(NT);
      const now = new Date(), date = now.toLocaleDateString("fr-FR"), heure = now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
      const notees = faits.filter(b => etat.res[b.id].max);
      const R1 = b => etat.prem[b.id] || etat.res[b.id]; // D : le score retenu est celui du 1er essai
      let tot = notees.reduce((s, b) => s + R1(b).pts, 0), max = notees.reduce((s, b) => s + R1(b).max, 0);
      const V = A.verif || notees.map(b => b.id);
      let c = code(`${A.id}|${etat.nom}|${V.map(id => { const r = etat.res[id]; return `${id}:${r && r.max ? `${R1({ id }).pts}/${R1({ id }).max}` : "-"}`; }).join(";")}|${date}`);
      let lignes = notes.map(b => { const r = etat.res[b.id]; if (!r) return [b.titre, "—", NT, "nt"]; const pr = etat.prem[b.id] || r, n = etat.essais[b.id] || 1; return [b.titre, r.max ? `${pr.pts} / ${pr.max}` : "fait ✓", n > 1 && r.max ? `${n} essais (final ${r.pts}/${r.max})` : `${n} essai(s)`]; });
      if (A.grille) {
        // une ligne par critère de la grille d'évaluation
        const parCrit = {}, essaisCrit = {};
        for (const b of A.blocs) (b.parties || []).forEach((p, k) => {
          if (!p.critere || !etat.res[b.id]) return;
          const r1 = etat.prem[b.id] && etat.prem[b.id].detailParts ? etat.prem[b.id] : etat.res[b.id]; // 1er essai retenu
          const x = (r1.detailParts || [])[k] || [0, 0];
          const s = parCrit[p.critere] = parCrit[p.critere] || [0, 0]; s[0] += x[0]; s[1] += x[1];
          essaisCrit[p.critere] = etat.essais[b.id] || 1;
        });
        lignes = []; const auto = []; tot = 0; max = 0;
        for (const g of A.grille) {
          lignes.push([`${g.code} · ${g.nom}`, "", "", "h"]);
          for (const cr of g.criteres) {
            const s = parCrit[cr.id] || [0, 0];
            const fait = cr.id in essaisCrit;
            if (s[1]) { tot += s[0]; max += s[1]; }
            const val = s[1] ? `${s[0]} / ${s[1]}` + (cr.prof ? " + prof" : "") : fait || cr.prof ? "Évalué par le prof" : "—";
            lignes.push(fait || !A.blocs.some(b => (b.parties || []).some(p => p.critere === cr.id)) ? [cr.nom, val, s[1] ? `${essaisCrit[cr.id]} essai(s)` : ""] : [cr.nom, "—", NT, "nt"]);
          }
        }
        c = code(`${A.id}|${etat.nom}|${V.map(id => { const s = parCrit[id]; return `${id}:${s && s[1] ? `${s[0]}/${s[1]}` : "-"}`; }).join(";")}|${date}`);
      }
      const textes = faits.flatMap(b => etat.res[b.id].textes || []);
      const reste = notes.length - faits.length;
      const total = (max ? (A.grille ? `Réponses corrigées automatiquement : ${tot} / ${max}` : `Total au 1er essai : ${tot} / ${max}  (${Math.round(tot / max * 100)} %)`) : "")
        + (reste ? `${max ? " · " : ""}${reste} activité${reste > 1 ? "s" : ""} non terminée${reste > 1 ? "s" : ""}` : "");
      cible.innerHTML = "";
      cible.append(h("div", { class: "certif" },
        h("p", { class: "certif-sur" }, "Seconde EMNB · Lycée des métiers Urbain Vitry"), h("h3", {}, "Certificat de séance"),
        h("p", { class: "certif-seance" }, A.titre + (projetNom() ? " — " + projetNom() : "")), h("p", { class: "certif-nom" }, etat.nom),
        h("table", {}, ...lignes.map(([t, s, e, hd]) => hd === "h" ? h("tr", { class: "certif-comp" }, h("td", { colspan: "3" }, t)) : h("tr", { class: hd === "nt" ? "certif-nt" : "" }, h("td", {}, t), h("td", { class: "sc" }, s), h("td", { class: "ess" }, e)))),
        textes.length ? h("div", { class: "certif-textes" }, ...textes.map(t => h("p", {}, "« " + t + " »"))) : null,
        total ? h("p", { class: "certif-total" }, total) : null,
        h("p", { class: "certif-pied" }, `${date} à ${heure} · Code de contrôle : `, h("b", {}, c))),
        h("div", { class: "pied-bloc" }, h("button", { class: "btn", onclick: ev => dossierPDF({ lignes, textes, total, pied: `${date} à ${heure}`, code: c }, ev.currentTarget) }, "⬇ Télécharger mon dossier de séance (PDF)"),
          h("button", { class: "btn sec", onclick: () => imageCertificat({ lignes, textes, total, pied: `${date} à ${heure}`, code: c }) }, "Certificat seul (image)"),
          h("span", { class: "aide" }, "Gardez-le : votre professeur vous dira comment le lui transmettre.")));
    } }, MODE_CC ? "Afficher mon bilan" : "Afficher mon certificat")), cible);
  }

  function certificatCC(NT) {
    const now = new Date(), date = now.toLocaleDateString("fr-FR"), heure = now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    const B = bilanCC();
    const c = code(`${A.id}|${etat.nom}|${B.map(x => `${x.code}:${x.n == null ? "-" : x.n}`).join(";")}|${date}`);
    const echelle = n => n == null ? "" : "●".repeat(n + 1) + "○".repeat(3 - n);
    const lignes = [["Compétences visées", "", "", "h"]];
    B.forEach(x => lignes.push([`${x.code} — ${x.nom}`, x.n == null ? "Non évaluée" : NIV[x.n], echelle(x.n), x.n == null ? "nt" : "n" + x.n]));
    lignes.push(["Étapes de la séance", "", "", "h"]);
    ETAPES.slice(0, -1).forEach((t, j) => { const L = dansEtape(j + 1); if (!L.length) return; const fait = L.every(([b]) => etat.res[b.id]);
      lignes.push([`${j + 1}. ${t}`, fait ? "fait ✓" : "—", fait ? "" : NT, fait ? "" : "nt"]); });
    const notes = A.blocs.filter(b => b.type !== "cours"), faits = notes.filter(b => etat.res[b.id]);
    const textes = faits.flatMap(b => etat.res[b.id].textes || []);
    const reste = notes.length - faits.length;
    const nonCorr = [...new Set(A.blocs.flatMap(b => (b.parties || []).map(p => p.type === "tableau" && !p.reponses ? "tableau" : p.type === "photo" ? "capture" : p.type === "redaction" ? "rédaction" : null)).filter(Boolean))];
    const total = (nonCorr.length ? `Productions à rendre (${nonCorr.join(", ")}) : évaluées par le professeur.` : "")
      + (reste ? ` ${reste} activité${reste > 1 ? "s" : ""} non terminée${reste > 1 ? "s" : ""}.` : "");
    const cible = zone.querySelector(".cible-certif"); cible.innerHTML = "";
    const d = { lignes, textes, total: total.trim(), pied: `${date} à ${heure}`, code: c };
    cible.append(h("div", { class: "certif" },
      h("p", { class: "certif-sur" }, "Seconde EMNB · Lycée des métiers Urbain Vitry"), h("h3", {}, "Bilan de compétences"),
      h("p", { class: "certif-seance" }, A.titre + (projetNom() ? " — " + projetNom() : "")), h("p", { class: "certif-nom" }, etat.nom),
      h("table", {}, ...lignes.map(([t, s, e, hd]) => hd === "h" ? h("tr", { class: "certif-comp" }, h("td", { colspan: "3" }, t)) : h("tr", { class: hd === "nt" ? "certif-nt" : hd ? "certif-" + hd : "" }, h("td", {}, t), h("td", { class: "sc" }, s), h("td", { class: "ess" }, e)))),
      textes.length ? h("div", { class: "certif-textes" }, ...textes.map(t => h("p", {}, "« " + t + " »"))) : null,
      d.total ? h("p", { class: "certif-total" }, d.total) : null,
      h("p", { class: "certif-pied" }, `${date} à ${heure} · Code de contrôle : `, h("b", {}, c))),
      h("div", { class: "pied-bloc" }, h("button", { class: "btn", onclick: ev => dossierPDF(d, ev.currentTarget) }, "⬇ Télécharger mon dossier de séance (PDF)"),
        h("button", { class: "btn sec", onclick: () => imageCertificat(d) }, "Bilan seul (image)"),
        h("span", { class: "aide" }, "Gardez-le : votre professeur vous dira comment le lui transmettre.")));
  }

  function imageCertificat(d, retour) {
    const W = 1200, F = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
    const tmp = document.createElement("canvas").getContext("2d");
    const couper = (t, px, larg) => { tmp.font = `400 ${px}px ${F}`; const out = []; let l = "";
      const mots = [];
      for (const m of t.split(" ")) { let r = m; while (tmp.measureText(r).width > larg && r.length > 1) { let n = r.length - 1; while (n > 1 && tmp.measureText(r.slice(0, n)).width > larg) n--; mots.push(r.slice(0, n)); r = r.slice(n); } mots.push(r); }
      for (const m of mots) { const e = l ? l + " " + m : m; if (tmp.measureText(e).width > larg && l) { out.push(l); l = m; } else l = e; } if (l) out.push(l); return out; };
    const blocsTxt = d.textes.map(t => couper("« " + t + " »", 20, W - 300));
    const H = 700 + d.lignes.length * 56 + blocsTxt.reduce((s, b) => s + b.length * 28 + 14, 0);
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const x = cv.getContext("2d");
    const txt = (t, px, y, o = {}) => { x.font = `${o.p || 400} ${px}px ${F}`; x.fillStyle = o.c || "#1c2228"; x.textAlign = o.a || "center"; x.fillText(t, o.x ?? W / 2, y); };
    x.fillStyle = "#f4f2ec"; x.fillRect(0, 0, W, H);
    x.strokeStyle = "#c4521f"; x.lineWidth = 6; x.strokeRect(30, 30, W - 60, H - 60); x.lineWidth = 2; x.strokeRect(44, 44, W - 88, H - 88);
    x.fillStyle = "#c4521f"; x.beginPath(); x.roundRect ? x.roundRect(W / 2 - 34, 78, 68, 68, 12) : x.rect(W / 2 - 34, 78, 68, 68); x.fill();
    txt("2de", 30, 124, { p: 800, c: "#fff" });
    txt("SECONDE EMNB · LYCÉE DES MÉTIERS URBAIN VITRY", 20, 186, { p: 600, c: "#5d6670" });
    txt(MODE_CC ? "Bilan de compétences" : "Certificat de séance", 52, 252, { p: 800, c: "#c4521f" });
    txt(A.titre + (projetNom() ? " — " + projetNom() : ""), 28, 298, { p: 600 });
    txt(etat.nom, 60, 388, { p: 800 });
    let y = 460; x.strokeStyle = "#dedad0"; x.lineWidth = 1.5;
    d.lignes.forEach(([t, s, e, hd]) => { if (hd === "h") { x.fillStyle = "#e6ecf7"; x.fillRect(130, y - 34, W - 260, 46); txt(t.length > 70 ? t.slice(0, 68) + "…" : t, 22, y, { a: "left", x: 140, p: 800, c: "#1f3a68" }); y += 56; return; }
      { const lim = MODE_CC ? 44 : 52; txt(t.length > lim ? t.slice(0, lim - 2) + "…" : t, 24, y, { a: "left", x: 140 }); } txt(s, 26, y, { a: "right", x: 900, p: 700 }); txt(e, 18, y, { a: "right", x: W - 140, c: hd === "nt" ? "#b3261e" : "#5d6670", p: hd === "nt" ? 700 : 400 });
      x.beginPath(); x.moveTo(140, y + 20); x.lineTo(W - 140, y + 20); x.stroke(); y += 56; });
    blocsTxt.forEach(b => { y += 14; b.forEach(l => { txt(l, 20, y + 10, { c: "#24527a" }); y += 28; }); });
    if (d.total) { const tl = couper(d.total, MODE_CC ? 22 : 34, W - 280); tl.forEach((l, k) => txt(l, MODE_CC ? 22 : 34, y + 46 + k * (MODE_CC ? 30 : 42), { p: MODE_CC ? 600 : 800 })); y += (tl.length - 1) * (MODE_CC ? 30 : 42); }
    txt(`${d.pied}  ·  Code de contrôle : ${d.code}`, 22, y + 100, { c: "#5d6670" });
    if (retour) return cv;
    const fichier = `certificat_${A.id}_${norm(etat.nom).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.png`;
    cv.toBlob(blob => { const a = h("a", { href: URL.createObjectURL(blob), download: fichier }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }, "image/png");
  }


  // ---------- dossier de séance (PDF) : certificat + toutes les réponses (1er essai et réponse finale) ----------
  const vu = (v, vide = "—") => (v == null || v === "" ? vide : String(v));
  function resume(p, d) {
    d = d || {};
    const L = [];
    const ligne = (q, r, ok, corr) => L.push({ q, r, ok, corr: ok === false ? corr : "" });
    switch (p.type) {
      case "ordre": p.cartes.forEach((c, k) => ligne("Case " + (k + 1), (d.place || [])[k] != null ? p.cartes[d.place[k]].nom : "—", (d.place || [])[k] === k, c.nom)); break;
      case "indices": p.dossiers.forEach((x, i) => ligne(x.titre || (p.titreDossier || "Dossier n° ") + (i + 1), vu((d.ph || [])[i]) + ((d.ind || [])[i] != null ? "  (indice : " + x.indices[d.ind[i]] + ")" : ""), accepte(x.reponse, (d.ph || [])[i]), affiche(x.reponse))); break;
      case "associer": p.items.forEach((it, i) => ligne(it.texte, vu((d.v || [])[i]), accepte(it.reponse, (d.v || [])[i]), affiche(it.reponse))); break;
      case "grille": p.lignes.forEach((l, i) => { const g = (d.g || [])[i] || []; const coche = p.colonnes.filter((_, k) => g[k]); const att = p.colonnes.filter((_, k) => l.cases[k] === "●");
        ligne(l.acteur, coche.join(", ") || "rien coché", [...l.cases].every((a, k) => a === "○" || (a === "●") === !!g[k]), att.join(", ")); }); break;
      case "vraifaux": p.items.forEach((it, i) => { const v = (d.v || [])[i]; ligne(it.texte, v == null ? "—" : v ? "Vrai" : "Faux", v === it.reponse, it.reponse ? "Vrai" : "Faux"); }); break;
      case "qcm": p.questions.forEach((q, i) => { const v = (d.v || [])[i]; ligne(q.q, v == null ? "—" : q.choix[v], v === q.r, q.choix[q.r]); }); break;
      case "saisie": p.items.forEach((it, i) => { const v = " " + norm((d.v || [])[i]) + " "; ligne(it.texte, vu((d.v || [])[i]), it.motscles.every(gr => gr.some(m => v.includes(norm(m)))), it.reponse); }); break;
      case "controle": { const C = CTRL[p.mode](p), v = C.champs.map((_, i) => parseFloat(String((d.v || [])[i] || "").replace(",", ".")));
        const [x, y, txt] = v.some(isNaN) ? [0, 1, ""] : C.calc(v); C.champs.forEach((lab, i) => ligne(lab, vu((d.v || [])[i]) + " " + C.unite, null, ""));
        ligne("Contrôle de cohérence", txt || "—", !v.some(isNaN) && Math.abs(x - y) <= C.tol + 1e-9, "écart accepté : " + C.tol + " " + C.unite); break; }
      case "nombre": p.items.forEach((it, i) => { const s = (d.v || [])[i]; const n = parseFloat(String(s || "").replace(",", ".").replace(/[\s+]/g, ""));
        ligne(it.texte, vu(s) + (s ? " " + (it.unite || "") : ""), Math.abs(n - it.valeur) <= (it.tolerance ?? 0.005), String(it.valeur).replace(".", ",") + " " + (it.unite || "")); }); break;
      case "redaction": ligne(p.question, vu((d.t || "").trim()), null, ""); break;
      case "carte": p.branches.forEach((b, i) => {
        const mis = (d.o || []).filter(e => (d.v || {})[e] === i);
        ligne(b.titre, mis.length ? mis.join(" · ") : "—", mis.length === b.etiquettes.length && mis.every(e => b.etiquettes.includes(e)), b.etiquettes.join(" · "));
      }); break;
      case "retenir": p.cases.forEach(([lib], i) => ligne(lib, vu(String((d.v || [])[i] || "").trim()), null, "")); break;
      case "tableau": p.lignes.forEach((lib, i) => { const v = (d.v || [])[i] || [], R = (p.reponses || [])[i];
        const ok = R ? Math.abs(parseFloat(String(v[0] || "").replace(",", ".").replace(/\s/g, "")) - R.q) <= (R.tol ?? 0.005) && String(v[1] || "").toLowerCase().replace(/\s|\./g, "").replace("m2", "m²").replace("m3", "m³").replace(/^(unités?|unite?s?|pièces?|pce?s?|nombre|nb)$/, "u") === String(R.u).toLowerCase() : null;
        ligne(lib || "Ligne " + (i + 1), p.colonnes.slice(1).map((c, k) => c + " : " + vu(String(v[k] || "").trim())).join("  ·  "), ok, R ? String(R.q).replace(".", ",") + " " + R.u : ""); }); break;
      case "photo": L.push({ q: p.consigne || "Capture jointe", r: d.v ? "image jointe ci-dessous" : "—", ok: null, corr: "", img: d.v || null }); break;
      case "tampon": ligne("Validation du professeur", "validé ✓", null, ""); break;
      case "coche": p.items.forEach((t, i) => { const v = (d.v || [])[i]; ligne(t, v == null ? "—" : v ? "Je l'avais trouvé" : "Je ne l'avais pas trouvé (à revoir)", null, ""); }); break;
      case "schema": p.cases.forEach(c => ligne("Case " + (c.indice || c.id), vu((d.c || {})[c.id]), c.accepte.includes((d.c || {})[c.id]), c.accepte.join(" / "))); break;
    }
    return L;
  }

  const IMGS = new Map();
  function pagesReponses(info, logo, cert) {
    const W = 1240, H = 1754, M = 70, F = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
    const BLEU = "#0f2c6e", PLAN = "#1f55d6", ORANGE = "#f2600f", JAUNE = "#ffc52e", DOUX = "#55637e", VERT = "#1f7a4a", ROUGE = "#b3261e";
    const S = A._seq || {};
    const pages = []; let cv, x, y;
    const mesure = document.createElement("canvas").getContext("2d");
    const couper = (t, px, larg, p = 400) => { mesure.font = `${p} ${px}px ${F}`; const out = []; let l = "";
      for (let m of String(t).split(/\s+/)) { while (mesure.measureText(m).width > larg && m.length > 1) { let n = m.length - 1; while (n > 1 && mesure.measureText(m.slice(0, n)).width > larg) n--; if (l) { out.push(l); l = ""; } out.push(m.slice(0, n)); m = m.slice(n); }
        const e = l ? l + " " + m : m; if (mesure.measureText(e).width > larg && l) { out.push(l); l = m; } else l = e; } if (l) out.push(l); return out.length ? out : [""]; };
    const ecrire = (t, px, xx, yy, o = {}) => { x.font = `${o.p || 400} ${px}px ${F}`; x.fillStyle = o.c || "#1c2228"; x.textAlign = o.a || "left"; x.fillText(t, xx, yy); };
    const rect = (xx, yy, w, hh, fond, trait, ep = 2) => { if (fond) { x.fillStyle = fond; x.fillRect(xx, yy, w, hh); } if (trait) { x.strokeStyle = trait; x.lineWidth = ep; x.strokeRect(xx, yy, w, hh); } };
    const pastille = (t, xx, yy, fond, coul, px = 16) => { x.font = `700 ${px}px ${F}`; const w = x.measureText(t).width + 22; x.fillStyle = fond;
      x.beginPath(); x.roundRect ? x.roundRect(xx - w, yy - px - 6, w, px + 14, 12) : x.rect(xx - w, yy - px - 6, w, px + 14); x.fill(); ecrire(t, px, xx - w + 11, yy, { p: 700, c: coul }); return w; };
    // ---- en-tête « cartouche » et pied de page
    const HT = 190;
    const nouvelle = () => {
      cv = document.createElement("canvas"); cv.width = W; cv.height = H; x = cv.getContext("2d");
      x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
      const y0 = 50, wl = 230, wr = 300, xm = M + wl, xr = W - M - wr;
      rect(M, y0, W - 2 * M, HT, null, BLEU, 3);
      x.strokeStyle = BLEU; x.lineWidth = 2; x.beginPath(); x.moveTo(xm, y0); x.lineTo(xm, y0 + HT); x.moveTo(xr, y0); x.lineTo(xr, y0 + HT); x.stroke();
      if (logo) { const lh = 100, lw = lh * logo.width / logo.height; x.drawImage(logo, M + (wl - lw) / 2, y0 + (HT - lh) / 2 - 10, lw, lh); }
      ecrire("2de EMNB", 16, M + wl / 2, y0 + HT - 18, { a: "center", p: 700, c: DOUX });
      ecrire("DOSSIER DE SÉANCE", 40, xm + 24, y0 + 56, { p: 800, c: ORANGE });
      ecrire(`${S.numero || ""} · ${S.titre || ""}`.toUpperCase(), 19, xm + 24, y0 + 96, { p: 700, c: BLEU });
      couper(`${S.seance || ""} · ${A.titre}${projetNom() ? " — " + projetNom() : ""}`, 19, xr - xm - 48, 600).slice(0, 2).forEach((l, k) => ecrire(l, 19, xm + 24, y0 + 128 + k * 26, { p: 600 }));
      const cases = [["ÉLÈVE", etat.nom], ["DATE", info.date], ["CODE DE CONTRÔLE", info.code]];
      cases.forEach(([lab, val], k) => { const yy = y0 + k * HT / 3; if (k) { x.strokeStyle = BLEU; x.lineWidth = 1.5; x.beginPath(); x.moveTo(xr, yy); x.lineTo(W - M, yy); x.stroke(); }
        ecrire(lab, 13, xr + 16, yy + 22, { p: 700, c: DOUX }); ecrire(couper(val, 20, wr - 30, 700)[0], 20, xr + 16, yy + 50, { p: 700, c: k === 2 ? ORANGE : "#1c2228" }); });
      // ligne de cote sous le cartouche
      const yc = y0 + HT + 26; x.strokeStyle = ORANGE; x.lineWidth = 2;
      x.beginPath(); x.moveTo(M, yc); x.lineTo(W - M, yc); x.moveTo(M, yc - 9); x.lineTo(M, yc + 9); x.moveTo(W - M, yc - 9); x.lineTo(W - M, yc + 9); x.stroke();
      const lib = "  " + (S.annee ? S.annee + " · " : "") + "ÉTUDES ET MODÉLISATION NUMÉRIQUE DU BÂTIMENT  "; x.font = `700 14px ${F}`; const lw2 = x.measureText(lib).width;
      x.fillStyle = "#fff"; x.fillRect(W / 2 - lw2 / 2, yc - 10, lw2, 20); ecrire(lib, 14, W / 2, yc + 5, { a: "center", p: 700, c: ORANGE });
      pages.push(cv); y = yc + 40; yTop = y;
    };
    let yTop = 0;
    const place = hauteur => { if (y + hauteur > H - 90) nouvelle(); };
    // garder un bloc (ou une partie) entier sur la même page s'il tient sur une page vierge
    const garder = hauteur => { if (y + hauteur > H - 90 && hauteur <= H - 90 - yTop) nouvelle(); };
    const lignesPartie = (p, k, res, pr, multi) => {
      const fin = resume(p, (res.detail || [])[k]), deb = resume(p, (pr.detail || [])[k]);
      const larg = multi ? [C[1] - C[0] - 26, C[3] - C[1] - 20, C[4] - C[3] - 10] : [C[1] - C[0] - 26, C[4] - C[1] - 10];
      const sym = ok => ok == null ? "" : ok ? "✓ " : "✗ ";
      return fin.map((l, i) => {
        const d0 = deb[i] || l;
        const lq = couper(l.q, 17, larg[0]);
        const l1 = couper(sym(d0.ok) + d0.r + (d0.ok === false && !multi ? "  → " + d0.corr : ""), 17, larg[1], 600);
        const l2 = multi ? couper(sym(l.ok) + l.r + (l.ok === false ? "  → " + l.corr : ""), 17, larg[2], 600) : [];
        const im = l.img && IMGS.get(l.img);
        let ih = 0, iw = 0;
        if (im) { const lw = Math.min(W - 2 * M - 20, im.width); ih = Math.min(620, lw * im.height / im.width); iw = ih * im.width / im.height; }
        return { l, d0, lq, l1, l2, hh: Math.max(lq.length, l1.length, l2.length) * 23 + 16, im, ih, iw };
      });
    };
    const hPartie = (p, k, res, pr, multi) => {
      if (p.pour && !p.pour.includes(pr.projet || lireProjet())) return 0;
      const L = lignesPartie(p, k, res, pr, multi); if (!L.length) return 0;
      return (p.titre ? 38 : 0) + 34 + L.reduce((s, o) => s + o.hh + (o.im ? o.ih + 20 : 0), 0) + 16;
    };
    // ---- page 1 : le certificat
    nouvelle();
    { const lw = W - 2 * M, lh = Math.min(H - y - 110, lw * cert.height / cert.width), lw2 = lh * cert.width / cert.height;
      x.drawImage(cert, (W - lw2) / 2, y, lw2, lh); }
    // ---- pages suivantes : les réponses
    nouvelle();
    ecrire("MES RÉPONSES, ACTIVITÉ PAR ACTIVITÉ", 22, M, y + 6, { p: 800, c: BLEU });
    ecrire("✓ juste   ✗ à revoir   → bonne réponse attendue", 16, W - M, y + 6, { a: "right", c: DOUX });
    y += 34;
    const C = [M, 0, 0, M + 760, W - M];
    let num = 0;
    for (const b of A.blocs) {
      if (b.type === "cours" || !etat.res[b.id]) continue;
      const res = etat.res[b.id], pr = etat.prem[b.id] || res, n = etat.essais[b.id] || 1, multi = n > 1;
      C[1] = multi ? M + 330 : M + 560;
      num++;
      const hParts = b.parties.map((p, k) => hPartie(p, k, res, pr, multi));
      { const hb = 76 + hParts.reduce((s, v) => s + v, 0) + 14;
        // bloc trop long pour une page : il commence en haut d'une page si la page en cours est déjà à moitié remplie
        if (y + hb > H - 90 && (hb <= H - 90 - yTop || y > yTop + (H - 90 - yTop) / 2)) nouvelle(); }
      place(130);
      rect(M, y, W - 2 * M, 58, BLEU);
      x.fillStyle = JAUNE; x.fillRect(M, y, 58, 58); ecrire(String(num), 28, M + 29, y + 39, { a: "center", p: 800, c: BLEU });
      ecrire(couper(b.titre, 23, W - 2 * M - 470, 800)[0], 23, M + 76, y + 38, { p: 800, c: "#fff" });
      let xp = W - M - 14;
      xp -= pastille(`${n} essai${n > 1 ? "s" : ""}`, xp, y + 37, "#2c4a85", "#fff", 15) + 8;
      if (res.max && !MODE_CC) { xp -= pastille(`Final ${res.pts}/${res.max}`, xp, y + 37, res.pts === res.max ? "#ddf3e8" : "#fde9dc", res.pts === res.max ? VERT : ORANGE, 15) + 8;
        if (multi) pastille(`1er essai ${pr.pts}/${pr.max}`, xp, y + 37, "#e9edf5", BLEU, 15); }
      y += 76;
      b.parties.forEach((p, k) => {
        if (p.pour && !p.pour.includes(pr.projet || lireProjet())) return;
        const LP = lignesPartie(p, k, res, pr, multi);
        if (!LP.length) return;
        garder(hParts[k]);
        if (p.titre) { place(44); x.fillStyle = ORANGE; x.fillRect(M, y + 4, 5, 22); ecrire(p.titre, 18, M + 14, y + 22, { p: 700, c: PLAN }); y += 38; }
        place(34);
        rect(M, y, W - 2 * M, 30, "#eef3f9");
        ecrire("QUESTION", 13, C[0] + 10, y + 20, { p: 700, c: DOUX });
        ecrire(multi ? "1ER ESSAI" : "MA RÉPONSE", 13, C[1], y + 20, { p: 700, c: DOUX });
        if (multi) ecrire("RÉPONSE FINALE", 13, C[3], y + 20, { p: 700, c: DOUX });
        y += 34;
        LP.forEach(({ l, d0, lq, l1, l2, hh, im, ih, iw }, i) => {
          const coul = ok => ok == null ? "#1c2228" : ok ? VERT : ROUGE;
          place(hh);
          if (i % 2) rect(M, y, W - 2 * M, hh, "#f7f9fc");
          lq.forEach((s, j) => ecrire(s, 17, C[0] + 10, y + 21 + j * 23));
          l1.forEach((s, j) => ecrire(s, 17, C[1], y + 21 + j * 23, { p: 600, c: coul(d0.ok) }));
          l2.forEach((s, j) => ecrire(s, 17, C[3], y + 21 + j * 23, { p: 600, c: coul(l.ok) }));
          y += hh;
          if (im) { place(ih + 20); x.drawImage(im, M + 10, y + 6, iw, ih); rect(M + 10, y + 6, iw, ih, null, "#cfd9e8", 1); y += ih + 20; }
        });
        x.strokeStyle = "#d8dee8"; x.lineWidth = 1; x.beginPath(); x.moveTo(M, y); x.lineTo(W - M, y); x.stroke();
        y += 16;
      });
      y += 14;
    }
    // ---- pieds de page (numérotation sur le total)
    pages.forEach((c, k) => { x = c.getContext("2d");
      x.strokeStyle = BLEU; x.lineWidth = 1.5; x.beginPath(); x.moveTo(M, H - 62); x.lineTo(W - M, H - 62); x.stroke();
      ecrire(["2DE EMNB", S.etab, S.prof].filter(Boolean).join(" · ").toUpperCase(), 14, M, H - 36, { p: 700, c: DOUX });
      ecrire(`Page ${k + 1} / ${pages.length}`, 14, W - M, H - 36, { a: "right", p: 700, c: BLEU }); });
    return pages;
  }

  function chargerJsPDF() {
    if (window.jspdf) return Promise.resolve(window.jspdf);
    return new Promise((ok, ko) => { const s = document.createElement("script"); s.src = DOSSIER_JS + "vendor/jspdf.umd.min.js";
      s.onload = () => ok(window.jspdf); s.onerror = () => ko(new Error("jsPDF")); document.head.append(s); });
  }

  async function dossierPDF(d, bouton) {
    const lib = bouton.textContent; bouton.disabled = true; bouton.textContent = "Préparation du PDF…";
    try {
      const { jsPDF } = await chargerJsPDF();
      const logo = await new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = DOSSIER_JS + "logo-lycee.jpg"; });
      IMGS.clear();
      for (const u of new Set(JSON.stringify(etat.res).match(/data:image\/jpeg;base64,[A-Za-z0-9+/=]+/g) || []))
        IMGS.set(u, await new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = u; }));
      const pages = pagesReponses({ date: d.pied, code: d.code }, logo, imageCertificat(d, true));
      const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
      pages.forEach((pg, k) => { if (k) pdf.addPage(); pdf.addImage(pg.toDataURL("image/jpeg", 0.9), "JPEG", 0, 0, 210, 297); });
      pdf.save(`dossier_${A.id}_${norm(etat.nom).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.pdf`);
    } catch (e) { console.error(e); alerte("Le PDF n'a pas pu être créé. Téléchargez le certificat (image) à la place."); }
    bouton.disabled = false; bouton.textContent = lib;
  }

  function alerte(msg) {
    let a = $("#alerte"); if (!a) { a = h("div", { id: "alerte", role: "status" }); document.body.append(a); }
    a.textContent = msg; a.classList.add("vu"); clearTimeout(a._t); a._t = setTimeout(() => a.classList.remove("vu"), 3500);
  }

  $("#raz").onclick = () => { if (confirm("Effacer toutes vos réponses de cette séance ?")) { etat = { nom: "", res: {}, essais: {}, prem: {} }; sauver(); ouvrir(0); } };
  ouvrir(0, false);
})();
