/* Défilement par étapes : un geste = la partie suivante, calée en haut de l'écran.
   Une partie plus haute que l'écran défile normalement ; on change d'étape seulement une fois arrivé au bord.
   Marche au doigt, à la souris, au pavé tactile et au clavier. */
(function () {
  var DUREE = 1000;  // durée du passage d'une étape à l'autre, en millisecondes
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var racine = document.documentElement, etapes = [].slice.call(document.querySelectorAll('.etape'));
  var anim = 0, dernierEvt = 0, dernierDelta = 0, finAnim = 0, attente = false, cumul = 0, repos, doigt = null, vol = null;  // vol = trajet en cours { dep, arr, debut }

  /* Téléphone et tablette : Safari coupe net les éléments fixes au bord de ses barres. Le fond devient donc un élément
     normal de la page (il passe sous les barres) et c'est ce script qui le garde en face de l'écran. */
  var tactile = matchMedia('(pointer: coarse)').matches, fonds = document.querySelectorAll('.bg, .voile div');
  function caler() { if (tactile) fonds.forEach(function (f) { f.style.transform = 'translateY(' + scrollY + 'px)'; }); }
  function defiler(y) { scrollTo({ top: y, behavior: 'instant' }); caler(); }
  if (tactile) { racine.classList.add('fond-long'); caler(); addEventListener('scroll', caler, { passive: true }); addEventListener('resize', caler); }

  function libre() { return !document.querySelector('#intro:not(.out), dialog[open]'); }
  function hautMax() { return racine.scrollHeight - innerHeight; }

  /* Défilement dans une partie haute : la page suit la molette ou le pavé en douceur et s'arrête pile au bord */
  var glisse = null, tBord = 0;
  function arreter() { if (glisse) { cancelAnimationFrame(glisse.id); glisse = null; } }
  function glisser(but, frein) {  // frein : temps d'amortissement en millisecondes
    if (glisse) { glisse.but = but; return; }
    var g = glisse = { but: but, y: scrollY, t: performance.now() };
    g.id = requestAnimationFrame(function pas(t) {
      g.y += (g.but - g.y) * (1 - Math.exp(-Math.max(0, t - g.t) / (frein || 50))); g.t = Math.max(g.t, t);
      var fini = Math.abs(g.but - g.y) < .6;
      defiler(fini ? g.but : g.y);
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
    var y = scrollY, r = etapes.map(function (e) { var b = e.getBoundingClientRect(); return { haut: Math.round(b.top + y), h: b.height - innerHeight < 36 ? Math.min(b.height, innerHeight) : b.height }; });  // moins de 36 px qui dépassent : c'est la marge du bas, on l'ignore
    var k = 0; r.forEach(function (e, i) { if (e.haut <= y + 3) k = i; });
    return { r: r, k: k, y: y, bas: Math.min(Math.max(r[k].haut, r[k].haut + r[k].h - innerHeight), hautMax()) };
  }
  function aller(cible, depart, vif) {  // vif : part tout de suite, pour prolonger le mouvement du doigt
    cible = Math.max(0, Math.min(cible, hautMax()));
    var coupe = !!vol || vif; cancelAnimationFrame(anim);
    var de = scrollY, t0 = performance.now(), ecart = cible - de, duree = (vif ? 850 : DUREE) * Math.min(1, .45 + Math.abs(ecart) / innerHeight * .55);
    attente = true; cumul = 0; neuf = false; arreter();
    vol = { dep: depart === undefined ? de : depart, arr: cible, debut: t0 };
    (function pas(t) {
      var u = Math.min(1, Math.max(0, (t - t0) / duree)), e = coupe ? 1 - Math.pow(1 - u, 3) : u < .5 ? 4 * u * u * u : 1 - Math.pow(2 - 2 * u, 3) / 2;
      defiler(de + ecart * e);
      if (u < 1) anim = requestAnimationFrame(pas);
      else { anim = 0; vol = null; finAnim = performance.now(); }
    })(t0);
  }
  /* Geste pendant un trajet : dans l'autre sens on fait demi-tour tout de suite, dans le même sens on enchaîne sur l'étape d'après */
  function couper(sens, vif) {
    var v = vol; if (!v) return;
    if (sens !== (v.arr > v.dep ? 1 : -1)) return aller(v.dep, v.arr, vif);
    var r = lire().r, k = 0; r.forEach(function (e, i) { if (e.haut <= v.arr + 3) k = i; });
    var n = r[k + sens];
    if (n) aller(sens > 0 ? n.haut : Math.max(n.haut, n.haut + n.h - innerHeight), v.arr, vif);
  }
  /* Renvoie vrai si le geste a été pris en charge */
  function changer(sens, s, vif) {
    if (sens > 0) {
      if (s.y < s.bas - 3) return false;
      if (s.k + 1 < s.r.length) aller(s.r[s.k + 1].haut, s.y, vif);
      return s.k + 1 < s.r.length;
    }
    if (s.y > s.r[s.k].haut + 3) return false;
    if (s.k === 0) return false;
    var p = s.r[s.k - 1]; aller(Math.max(p.haut, p.haut + p.h - innerHeight), s.y, vif);  // on revient par le bas de la partie précédente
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

  /* Doigt : le script pilote tout le défilement vertical (voir touch-action dans index.html), sinon l'élan du navigateur
     continue sous nos animations : étapes sautées ou page figée entre deux.
     Au bord d'une partie, la page suit un peu le doigt puis part vers la partie suivante. */
  function zoome() { return window.visualViewport && visualViewport.scale > 1.02; }
  function main() { racine.classList.toggle('geste', !zoome()); }  // page zoomée : on rend la main au navigateur
  main(); if (window.visualViewport) visualViewport.addEventListener('resize', main);

  function reprendre() { doigt = null; if (vol && !anim) aller(vol.arr, vol.dep, true); }
  addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1 || !libre() || zoome()) return reprendre();
    var t = e.touches[0], mobile = !!(anim || glisse);
    arreter();
    doigt = { x: t.clientX, y: t.clientY, s: lire(), mode: '', d: 0, mobile: mobile, traces: [], temps: vol ? performance.now() - vol.debut : 0 };
    if (anim) { cancelAnimationFrame(anim); anim = 0; doigt.mode = 'vol'; }  // le doigt attrape la page en plein trajet
  }, { passive: true });
  addEventListener('touchmove', function (e) {
    if (!doigt) return;
    if (e.touches.length > 1) return reprendre();
    var t = e.touches[0], d = doigt.y - t.clientY, s = doigt.s, haut = s.r[s.k].haut;
    if (!doigt.mode) {
      if (Math.abs(t.clientX - doigt.x) > Math.abs(d)) doigt.mode = 'cote';
      else if (d) doigt.mode = 'page';
    }
    if (doigt.mode === 'cote') return;
    if (e.cancelable) e.preventDefault();
    doigt.d = d; doigt.traces.push([e.timeStamp, t.clientY]); if (doigt.traces.length > 6) doigt.traces.shift();
    if (doigt.mode === 'vol') return defiler(s.y + d * .4);
    var y = s.y + d, c = Math.max(haut, Math.min(s.bas, y));
    if (doigt.mode) defiler(c + (y - c) * .35);
  }, { passive: false });
  function vitesse(g, fin) {  // en pixels par milliseconde, vers le bas de la page
    var a = g.traces[0], b = g.traces[g.traces.length - 1];
    return !a || b[0] === a[0] || fin - b[0] > 70 ? 0 : (a[1] - b[1]) / (b[0] - a[0]);
  }
  function lache(e) {
    if (!doigt) return;
    var g = doigt, s = g.s, v = vitesse(g, e.timeStamp); doigt = null;
    if (g.mobile && Math.abs(g.d) < 8 && e.cancelable) e.preventDefault();  // arrêter la page du doigt n'ouvre pas un lien
    if (g.mode === 'vol') {
      var sens = g.d > 0 ? 1 : -1, sv = vol.arr > vol.dep ? 1 : -1;
      // même sens : on n'enchaîne que si l'étape est presque atteinte, sinon on finit le trajet en cours
      if (Math.abs(g.d) < 20 || (sens === sv && g.temps < 450)) return aller(vol.arr, vol.dep, true);
      return couper(sens, true);
    }
    if (g.mode !== 'page') return;
    var haut = s.r[s.k].haut, y = scrollY, dir = g.d > 0 ? 1 : -1, bord = dir > 0 ? s.bas : haut;
    if (Math.abs(bord - s.y) <= 40 && (y - bord) * dir > -1) {  // le geste est parti du bord
      if (v * dir > -.1 && (Math.abs(g.d) > 60 || v * dir > .25)) { s.y = bord; if (changer(dir, s, true)) return; }
      return glisser(bord, 90);
    }
    var but = y + v * 325, c = Math.max(haut, Math.min(s.bas, but));  // élan, freiné comme sur iOS, arrêté au bord
    if (Math.abs(c - y) > 1) glisser(c, (c - y) * v > 0 ? Math.max(90, Math.min(325, (c - y) / v)) : 90);
  }
  addEventListener('touchend', lache, { passive: false }); addEventListener('touchcancel', lache);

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
