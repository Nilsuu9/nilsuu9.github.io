/* Défilement par étapes : un geste = la partie suivante, calée en haut de l'écran.
   Une partie plus haute que l'écran défile normalement ; on change d'étape seulement une fois arrivé au bord.
   Marche au doigt, à la souris, au pavé tactile et au clavier. */
(function () {
  var DUREE = 1000;  // durée du passage d'une étape à l'autre, en millisecondes
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var racine = document.documentElement, etapes = [].slice.call(document.querySelectorAll('.etape'));
  var anim = 0, dernierEvt = 0, dernierDelta = 0, finAnim = 0, attente = false, cumul = 0, repos, limite = null, doigt = null, vol = null;  // vol = trajet en cours { dep, arr, debut }

  function libre() { return !document.querySelector('#intro:not(.out), dialog[open]'); }
  function hautMax() { return racine.scrollHeight - innerHeight; }

  /* Défilement dans une partie haute : la page suit la molette ou le pavé en douceur et s'arrête pile au bord */
  var glisse = null, tBord = 0;
  function arreter() { if (glisse) { cancelAnimationFrame(glisse.id); glisse = null; } }
  function glisser(but) {
    if (glisse) { glisse.but = but; return; }
    var g = glisse = { but: but, y: scrollY, t: performance.now() };
    g.id = requestAnimationFrame(function pas(t) {
      g.y += (g.but - g.y) * (1 - Math.exp(-Math.max(0, t - g.t) / 50)); g.t = Math.max(g.t, t);
      var fini = Math.abs(g.but - g.y) < .6;
      scrollTo({ top: fini ? g.but : g.y, behavior: 'instant' });
      if (fini) glisse = null; else g.id = requestAnimationFrame(pas);
    });
  }

  /* Reconnaître un nouveau geste : l'élan du pavé tactile ne fait que ralentir, donc une pause, un demi-tour
     ou une vraie reprise de vitesse (deux mesures de suite) vient forcément des doigts */
  var pic = 0, creux = 0, monte = 0, sensAvant = 0, neuf = false;
  function nouveauGeste(a, sens, pause) {
    monte = creux < pic * .6 && a > creux * 1.6 + 4 ? monte + 1 : 0;
    var oui = pause > 200 || sens !== sensAvant || monte > 1;
    sensAvant = sens;
    if (oui) { pic = creux = a; monte = 0; }
    else if (a > pic) pic = creux = a;
    else if (!monte) creux = Math.min(creux, a);
    return oui;
  }

  function lire() {
    var y = scrollY, r = etapes.map(function (e) { var b = e.getBoundingClientRect(); return { haut: Math.round(b.top + y), h: b.height - innerHeight < 44 ? Math.min(b.height, innerHeight) : b.height }; });  // moins de 44 px qui dépassent : c'est la marge du bas, on l'ignore
    var k = 0; r.forEach(function (e, i) { if (e.haut <= y + 3) k = i; });
    return { r: r, k: k, y: y, bas: Math.min(Math.max(r[k].haut, r[k].haut + r[k].h - innerHeight), hautMax()) };
  }
  function aller(cible, depart) {
    cible = Math.max(0, Math.min(cible, hautMax()));
    var coupe = !!vol; cancelAnimationFrame(anim);
    var de = scrollY, t0 = performance.now(), ecart = cible - de, duree = DUREE * Math.min(1, .45 + Math.abs(ecart) / innerHeight * .55);
    attente = true; cumul = 0; neuf = false; limite = null; arreter();
    vol = { dep: depart === undefined ? de : depart, arr: cible, debut: t0 };
    (function pas(t) {
      var u = Math.min(1, Math.max(0, (t - t0) / duree)), e = coupe ? 1 - Math.pow(1 - u, 3) : u < .5 ? 4 * u * u * u : 1 - Math.pow(2 - 2 * u, 3) / 2;
      scrollTo({ top: de + ecart * e, behavior: 'instant' });
      if (u < 1) anim = requestAnimationFrame(pas);
      else { anim = 0; vol = null; finAnim = performance.now(); }
    })(t0);
  }
  /* Geste pendant un trajet : dans l'autre sens on fait demi-tour tout de suite, dans le même sens on enchaîne sur l'étape d'après */
  function couper(sens) {
    var v = vol; if (!v) return;
    if (sens !== (v.arr > v.dep ? 1 : -1)) return aller(v.dep, v.arr);
    var r = lire().r, k = 0; r.forEach(function (e, i) { if (e.haut <= v.arr + 3) k = i; });
    var n = r[k + sens];
    if (n) aller(sens > 0 ? n.haut : Math.max(n.haut, n.haut + n.h - innerHeight), v.arr);
  }
  /* Renvoie vrai si le geste a été pris en charge */
  function changer(sens, s) {
    if (sens > 0) {
      if (s.y < s.bas - 3) return false;
      if (s.k + 1 < s.r.length) aller(s.r[s.k + 1].haut, s.y);
      return s.k + 1 < s.r.length;
    }
    if (s.y > s.r[s.k].haut + 3) return false;
    if (s.k === 0) return false;
    var p = s.r[s.k - 1]; aller(Math.max(p.haut, p.haut + p.h - innerHeight), s.y);  // on revient par le bas de la partie précédente
    return true;
  }

  addEventListener('wheel', function (e) {
    if (e.ctrlKey || !libre() || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    e.preventDefault();  // toujours : sinon le navigateur garde la main jusqu'à la fin de l'élan et dépasse le bord
    var t = e.timeStamp, d = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1), a = Math.abs(d), sens = d > 0 ? 1 : -1;
    if (!d) return;
    var pause = t - dernierEvt, avant = dernierDelta, frais = nouveauGeste(a, sens, pause);
    dernierEvt = t; dernierDelta = a;
    if (anim) {
      var sv = vol.arr > vol.dep ? 1 : -1;
      if (sens !== sv) { if (a >= 4) couper(sens); }
      else if (t - vol.debut > 320) {
        if (a > avant * 1.5 + 12 || (a >= 90 && pause > 110)) couper(sens);
        else if (frais) neuf = true;
      }
      return;
    }
    if (frais) neuf = true;
    if (t - finAnim < 90) return;
    var s = lire(), haut = s.r[s.k].haut, y = glisse ? glisse.but : s.y, bord = sens > 0 ? s.bas : haut, reste = (bord - y) * sens;
    if (reste > (frais ? 40 : 3)) {  // il reste à lire dans cette partie
      if (attente) { cumul += a; if (!neuf && cumul < 100) return; attente = false; }  // petit reste d'élan après une transition
      var but = Math.max(haut, Math.min(s.bas, y + d));
      glisser(but);
      if (but === bord) { neuf = false; tBord = t; }
      return;
    }
    if (!neuf && !(a >= 90 && a === avant && t - Math.max(finAnim, tBord) > 300)) return;  // au bord : il faut un nouveau geste (ou un cran de molette)
    s.y = bord; changer(sens, s);
  }, { passive: false });

  addEventListener('keydown', function (e) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !libre()) return;
    var sens = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[e.key];
    if (e.key === ' ' && !e.target.closest('a, button, summary, input')) sens = e.shiftKey ? -1 : 1;
    if (!sens) return;
    if (anim) { e.preventDefault(); if (!e.repeat) couper(sens); }
    else {
      var s = lire(), bord = sens > 0 ? s.bas : s.r[s.k].haut, y = glisse ? glisse.but : s.y;
      e.preventDefault();
      if ((bord - y) * sens > 3) {
        var saut = y + sens * (e.key.indexOf('Arrow') === 0 ? 110 : innerHeight * .8);
        glisser(sens > 0 ? Math.min(bord, saut) : Math.max(bord, saut));
      } else if (!e.repeat) { s.y = bord; changer(sens, s); }
    }
  });

  /* Doigt : au bord d'une partie, la page suit un peu le doigt puis part toute seule vers la partie suivante */
  function zoome() { return window.visualViewport && visualViewport.scale > 1.02; }
  addEventListener('touchstart', function (e) {
    limite = null; arreter();
    if (e.touches.length !== 1 || !libre() || zoome()) { doigt = null; if (vol && !anim) aller(vol.arr, vol.dep); return; }
    var t = e.touches[0];
    doigt = { x: t.clientX, y: t.clientY, s: lire(), mode: '', d: 0 };
    if (anim) { cancelAnimationFrame(anim); anim = 0; doigt.mode = 'vol'; }  // le doigt attrape la page en plein trajet
  }, { passive: true });
  addEventListener('touchmove', function (e) {
    if (!doigt) return;
    if (e.touches.length > 1) { doigt = null; if (vol && !anim) aller(vol.arr, vol.dep); return; }
    var t = e.touches[0], d = doigt.y - t.clientY, s = doigt.s; doigt.d = d;
    if (!doigt.mode && d) {
      if (Math.abs(t.clientX - doigt.x) > Math.abs(d)) doigt.mode = 'natif';
      else doigt.mode = (d > 0 ? s.y >= s.bas - 3 && s.k + 1 < s.r.length : s.y <= s.r[s.k].haut + 3 && s.k > 0) ? 'etape' : 'natif';
    }
    if (doigt.mode === 'natif') return;
    if (e.cancelable) e.preventDefault();
    if (doigt.mode === 'etape' || doigt.mode === 'vol') scrollTo({ top: s.y + d * .4, behavior: 'instant' });
  }, { passive: false });
  function lache() {
    if (!doigt) return;
    var g = doigt, s = g.s; doigt = null;
    if (g.mode === 'vol') { if (Math.abs(g.d) < 20) aller(vol.arr, vol.dep); else couper(g.d > 0 ? 1 : -1); return; }
    if (g.mode === 'etape') {
      if (Math.abs(g.d) < 36) return aller(s.y);
      return changer(g.d > 0 ? 1 : -1, s) || aller(s.y);
    }
    if (g.mode !== 'natif') return;
    // défilement libre dans une partie haute : l'élan s'arrête à son bord
    var haut = s.r[s.k].haut, y = scrollY;
    if (y > s.bas + 2 && s.k + 1 < s.r.length) aller(y - s.bas > 70 ? s.r[s.k + 1].haut : s.bas);
    else if (y < haut - 2) aller(haut);
    else limite = [haut, s.bas];
  }
  addEventListener('touchend', lache); addEventListener('touchcancel', lache);
  addEventListener('scroll', function () {
    if (!limite || anim) return;
    var y = scrollY, c = Math.max(limite[0], Math.min(limite[1], y));
    if (Math.abs(c - y) > 1) scrollTo({ top: c, behavior: 'instant' });
  }, { passive: true });

  /* Barre de défilement ou autre : si on s'arrête entre deux parties, on se cale sur la plus proche */
  addEventListener('scroll', function () {
    clearTimeout(repos); if (anim || doigt || glisse) return;
    repos = setTimeout(function () {
      if (anim || doigt || glisse || !libre()) return;
      var s = lire(), n = s.r[s.k + 1];
      if (n && s.y > s.bas + 4 && s.y < n.haut - 4) aller(s.y - s.bas < n.haut - s.y ? s.bas : n.haut);
    }, 220);
  }, { passive: true });

  /* Menus (index.html) : même mouvement que le défilement */
  window.allerEtape = function (y) { aller(y); };
})();
