/* Voyage entre les planètes : une étape par partie de la page.
   Réglages (fractions de l'écran, y vers le bas) : x, y = centre, r = rayon, l = direction de la lumière (droite, haut, vers nous),
   lon/lat = face visible en degrés, dim = luminosité, roulis = inclinaison en degrés, anneau = force de l'anneau, m = réglages pour téléphone [x, y, r, dim]. */
(function () {
  var ETAPES = [
    { sel: '.hero',            tex: 'mars',    lon: -72, lat: -38, l: [.1, .75, .65],  air: [.95, .55, .36], halo: .5, dim: 1, relief: 1.2, teinte: [.66, .82, .74], gris: .42 },
    { sel: '#etape-cale',      tex: 'terre',   x: .36, y: 1.44, r: .56, lon: 12,  lat: -22, l: [-.35, .8, .45],  air: [.35, .62, 1],   halo: 1,  dim: .85, relief: .3, m: [1.0, .10, .28, .6] },
    { sel: '#etape-hikeup',    tex: 'saturne', x: .07, y: 1.13, r: .32, lon: 0,   lat: 14,  roulis: 42, anneau: .5, l: [-.3, .7, .62], air: [1, .84, .5], halo: 0, dim: .72, relief: 0, m: [1.04, .53, .16, .6] },
    { sel: '#etape-portfolio', tex: 'venus',   x: 1.04, y: -.03, r: .25, lon: 60,  lat: 6,   l: [-.55, .3, .5],   air: [1, .78, .42],   halo: 1,  dim: .7, relief: .5, gris: .5, teinte: [1.02, .98, .86], m: [1.02, .06, .30, .5] },
    { sel: '#competences',     tex: 'mercure', x: 1.05, y: .84, r: .38, lon: 10,  lat: 0,   l: [.35, .82, .3],   air: [.8, .75, .7],   halo: 0,  dim: .75, relief: 1.2, m: [1.08, .84, .36, .5] },
    { sel: '#parcours',        tex: 'soleil',  x: .90, y: .20, r: .045, lon: 90,  lat: 0,   l: [0, 0, 1],        air: [1, .55, .2],    halo: 2,  dim: 1, relief: 0, m: [.90, .15, .05, .9] },
    { sel: '#contact',         tex: 'soleil',  x: 1.03, y: -.07, r: .25, lon: 0,   lat: 0,   l: [0, 0, 1],        air: [1, .55, .2],    halo: 2,  dim: 1, relief: 0, m: [1.0, .02, .22, .8] }
  ];
  var DOSSIER = 'planetes/';
  var reduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var cv = document.getElementById('espace'), img = document.querySelector('.mars');
  var gl = cv.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'low-power' });
  var W = 0, H = 0, HC = 0, MARGE = 0, D = 1, qualite = 1.5, bornes = [], suivis = [], pos = null, defile = 0, voyage = 0, avant = 0, sale = true;

  function borne(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function doux(a, b, v) { v = borne((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }
  function mix(a, b, t) { return a + (b - a) * t; }

  /* Où commence et finit chaque trajet, en pixels de défilement */
  function mesurer() {
    W = cv.clientWidth; H = cv.parentNode.clientHeight;
    HC = cv.clientHeight; MARGE = -cv.offsetTop;  // sur téléphone, le dessin dépasse de l'écran pour passer sous les barres du navigateur
    D = Math.min(devicePixelRatio || 1, qualite);
    var w = Math.round(W * D), h = Math.round(HC * D);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    var max = document.documentElement.scrollHeight - innerHeight, fin = 0;
    bornes = ETAPES.slice(1).map(function (e, i) {
      var haut = document.querySelector(e.sel).getBoundingClientRect().top + scrollY;
      var a = haut - H * .98, b = haut - H * .02;
      if (b > max - 20) { b = max - 20; a = Math.min(a, b - H * .4); }
      a = Math.max(a, fin); b = Math.max(b, a + 1); fin = b;
      return [a, b];
    });
    // étape plus haute que l'écran : la planète monte avec le contenu, pour ne pas rester derrière le texte
    suivis = ETAPES.map(function (e) { var b = document.querySelector(e.sel).getBoundingClientRect(); return { haut: b.top + scrollY, reste: Math.max(0, b.height - innerHeight) }; });
    sale = true;
  }
  function progression() {
    var t = 0;
    bornes.forEach(function (b) { t += borne((scrollY - b[0]) / (b[1] - b[0]), 0, 1); });
    return t;
  }

  /* L'image de Mars de l'intro est recadrée comme « cover » : on retrouve le cercle de la planète dessous */
  function cercleMars() {
    var h = img.offsetHeight, w = img.offsetWidth, k = Math.max(w / 1280, h / 720);
    var ox = (w - 1280 * k) * .58, oy = (h - 720 * k) * .5;
    return { x: img.offsetLeft + ox + 560 * k, y: img.offsetTop + oy + (497 + 1225) * k, r: 1225 * k };
  }
  function cadre(i) {
    if (i === 0) return cercleMars();
    var e = ETAPES[i], tel = W < 720, m = e.m;
    var base = Math.min(W * (tel ? 1.05 : .62), H);
    var c = tel ? { x: m[0] * W, y: m[1] * H, r: m[2] * base } : { x: e.x * W, y: e.y * H, r: e.r * base };
    c.y -= borne(defile - suivis[i].haut, 0, suivis[i].reste);
    return c;
  }

  /* ---- Carte graphique ----
     Safari ignore les couleurs plus fortes que leur transparence : l'alpha des halos et des étoiles suit donc leur éclat. */
  var pPlanete, pEtoiles, uni = {}, uniE = {}, tex = [];
  var VS = '#version 300 es\nuniform vec2 uR;uniform vec4 uC;uniform float uM;out vec2 p;void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;p=q*uM;vec2 s=(uC.xy+p*uC.z)/uR*2.-1.;gl_Position=vec4(s,0.,1.);}';
  var FS = '#version 300 es\nprecision highp float;in vec2 p;out vec4 o;uniform sampler2D uT;uniform vec4 uC;uniform vec3 uL,uAir,uTe;uniform mat3 uRot;uniform float uDim,uHalo,uRel,uOk,uGris,uAn;' +
    'vec2 carte(vec3 n){return vec2(atan(n.x,n.z)/6.2831853+.5,.5-asin(clamp(n.y,-1.,1.))/3.14159265);}' +
    'vec3 lire(vec2 u,vec2 a,vec2 b){return textureGrad(uT,u,a,b).rgb;}' +
    // anneau : opacité selon la distance au centre (en rayons de la planète), avec le trou sombre entre les deux grandes bandes
    'float bande(float r,float f){float a=smoothstep(1.24-f,1.24+f,r)*(1.-smoothstep(2.27-f,2.27+f,r));float v=mix(.28,1.,smoothstep(1.48,1.58,r));v*=1.-.88*smoothstep(1.93-f,1.95+f,r)*(1.-smoothstep(2.01-f,2.03+f,r));v*=mix(1.,.68,smoothstep(2.,2.04,r));' +
    'return a*v*(.84+.1*sin(r*61.)+.06*sin(r*149.+1.));}' +
    'void main(){float d=length(p);vec3 L=normalize(uL);float px=1.3/uC.z;vec3 col=vec3(0.);float al=smoothstep(1.,1.-px,d);' +
    'vec3 n=vec3(p,sqrt(max(1.-d*d,0.0004)));vec3 b=uRot*n;vec2 u=carte(b);vec2 dx=dFdx(u),dy=dFdy(u);dx.x-=round(dx.x);dy.x-=round(dy.x);' +
    'if(d<1.+px){vec3 t=mix(vec3(.4),lire(u,dx,dy),uOk);' +
    'if(uHalo>1.5){float limbe=pow(n.z,.45);col=mix(vec3(1.,.38,.08),vec3(1.,.93,.78),limbe*.75+t.g*.35)*(.55+.75*limbe);col*=.75+.5*t.r;}' +
    'else{float nl=dot(n,L);vec3 T=normalize(L-n*nl+1e-4);vec2 u2=carte(normalize(uRot*normalize(n+T*.006)));vec2 du=u2-u;du.x-=round(du.x);' +
    'float r=dot(t-mix(vec3(.4),lire(u+du,dx,dy),uOk),vec3(.33))*uRel*3.;' +
    'float jour=smoothstep(-.06,.95,nl)*1.25;t=mix(t,vec3(dot(t,vec3(.35,.5,.15))),uGris)*uTe;t=t*t*1.35+t*.18;col=t*jour*clamp(1.+r*2.2,.35,1.8)+t*.012;' +
    'float bord=pow(1.-n.z,3.2);col+=uAir*bord*smoothstep(-.25,.7,nl)*.85*min(uHalo,1.);}}' +
    'float ext=0.;if(uHalo>0.){float cote=uHalo>1.5?1.:smoothstep(-.45,.8,dot(normalize(p+1e-5),normalize(L.xy+1e-4))*.75+L.z*.35);' +
    'float e=max(d-1.,0.);ext=(uHalo>1.5?exp(-e*4.2)*.75*smoothstep(1.3,.4,e):exp(-e*26.)*.55*smoothstep(.3,.05,e))*cote*(1.-al);}' +
    'vec3 N=vec3(0.,1.,0.)*uRot;if(uAn>0.&&d<1.){float t=-dot(n,N)/dot(L,N);if(t>0.)col*=1.-.55*bande(length(n+L*t),.02);}' +
    'col=pow(clamp(col*uDim,0.,1.),vec3(.86));vec3 c=min(col*al+uAir*ext*uDim,1.);float a=max(al,max(c.r,max(c.g,c.b)));' +
    // le plan de l'anneau coupe la vue : devant la planète en bas, caché derrière elle en haut, avec l'ombre de la planète dessus
    'if(uAn>0.){vec3 q=vec3(p,-dot(p,N.xy)/N.z);float r=length(q),v=bande(r,max(fwidth(r),.004))*uAn;if(d<1.&&q.z<n.z)v*=1.-al;float t=dot(q,L);if(t<0.)v*=mix(.12,1.,smoothstep(.96,1.04,length(q-L*t)));' +
    'c=c*(1.-v)+uAir*uDim*v*.8;a=a*(1.-v)+v;}o=vec4(c,a)*uC.w;}';
  var VE = '#version 300 es\nuniform vec2 uR;uniform float uZ,uV;out float a;float h(float n){return fract(sin(n*91.17)*47453.5);}' +
    'void main(){float i=float(gl_VertexID>>1),b=float(gl_VertexID&1);vec2 c=vec2(h(i+1.),h(i+7.3))*2.-1.;float z0=fract(h(i+3.7)-uZ);float z=clamp(z0+uV*b,.04,1.2);' +
    'z0=max(z0,.04);vec2 s=c*.55/z;if(b>.5)s+=vec2(1.6,0.)/uR*2.;gl_Position=vec4(s,0.,1.);a=smoothstep(1.,.75,z0)*smoothstep(.04,.2,z0)*(.25+.6*h(i+5.1));}';
  var FE = '#version 300 es\nprecision mediump float;in float a;out vec4 o;void main(){o=vec4(vec3(1.,.95,.9)*a,a);}';

  function programme(v, f, u) {
    var p = gl.createProgram();
    [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(function (s) {
      var o = gl.createShader(s[0]); gl.shaderSource(o, s[1]); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
      gl.attachShader(p, o);
    });
    gl.linkProgram(p);
    var n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    while (n--) { var k = gl.getActiveUniform(p, n).name; u[k] = gl.getUniformLocation(p, k); }
    return p;
  }
  function initGL() {
    pPlanete = programme(VS, FS, uni); pEtoiles = programme(VE, FE, uniE);
    gl.bindVertexArray(gl.createVertexArray());
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    tex = [];
  }
  /* Les textures se chargent une par une, seulement quand on s'approche de l'étape */
  function charger(i) {
    if (!gl || !ETAPES[i] || tex[i]) return;
    for (var k = 0; k < i; k++) if (ETAPES[k].tex === ETAPES[i].tex) { charger(k); tex[i] = tex[k]; return; }  // le Soleil sert deux fois
    var T = tex[i] = { t: gl.createTexture(), ok: 0 };
    gl.bindTexture(gl.TEXTURE_2D, T.t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([90, 80, 75, 255]));
    fetch(DOSSIER + ETAPES[i].tex + '.webp').then(function (r) { if (!r.ok) throw 0; return r.blob(); }).then(function (b) { return createImageBitmap(b); }).catch(function () {
      return new Promise(function (ok, ko) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = ko; im.src = DOSSIER + ETAPES[i].tex + '.webp'; });
    }).then(function (b) {
      gl.bindTexture(gl.TEXTURE_2D, T.t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, b);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      var an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      gl.generateMipmap(gl.TEXTURE_2D); T.ok = 1; sale = true; if (b.close) b.close();
    }).catch(function () {});
  }

  function dessiner(i, c, alpha, dim, temps) {
    var e = ETAPES[i], T = tex[i];
    if (!T || alpha <= 0 || c.r < 1) return;
    var lo = (e.lon + temps * 1.1) * Math.PI / 180, la = e.lat * Math.PI / 180;
    var cl = Math.cos(lo), sl = Math.sin(lo), ca = Math.cos(la), sa = Math.sin(la), ro = (e.roulis || 0) * Math.PI / 180, cr = Math.cos(ro), sr = Math.sin(ro);
    gl.uniform2f(uni.uR, W * D, HC * D);
    gl.uniform4f(uni.uC, c.x * D, (HC - MARGE - c.y) * D, c.r * D, alpha);
    gl.uniform1f(uni.uM, e.halo > 1.5 || e.anneau ? 2.3 : e.halo ? 1.3 : 1.02);
    // repère de l'écran vers repère de la planète : roulis, inclinaison (latitude) puis rotation (longitude)
    gl.uniformMatrix3fv(uni.uRot, false, [cr * cl + sr * sl * sa, -sr * ca, -cr * sl + sr * cl * sa, sr * cl - cr * sl * sa, cr * ca, -sr * sl - cr * cl * sa, sl * ca, sa, cl * ca]);
    gl.uniform3fv(uni.uL, e.l); gl.uniform3fv(uni.uAir, e.air); gl.uniform3fv(uni.uTe, e.teinte || [1, 1, 1]);
    gl.uniform1f(uni.uDim, dim); gl.uniform1f(uni.uGris, e.gris || 0); gl.uniform1f(uni.uHalo, e.halo); gl.uniform1f(uni.uRel, e.relief); gl.uniform1f(uni.uOk, T.ok); gl.uniform1f(uni.uAn, e.anneau || 0);
    gl.bindTexture(gl.TEXTURE_2D, T.t);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function rendre(temps, vitesse) {
    var i = Math.min(Math.floor(pos), ETAPES.length - 1), u = pos - i, tel = W < 720;
    charger(i); charger(i + 1);
    var A = cadre(i), B = i + 1 < ETAPES.length ? cadre(i + 1) : null;
    var fuite = { x: W * .5, y: H * .46 };
    var aA = 1, aB = 0, eA = 0;
    if (reduit) { aA = u < .5 ? 1 : 0; aB = 1 - aA; }
    else {
      // départ : la planète rapetisse vers le centre ; arrivée : la suivante grossit depuis ce même point
      eA = doux(0, .62, u); var eB = doux(.4, 1, u);
      A = { r: A.r * Math.pow(2.5 / A.r, eA), x: A.x, y: A.y, r0: A.r };
      var kA = 1 - (A.r - 2.5) / (A.r0 - 2.5); A.x = mix(A.x, fuite.x, kA); A.y = mix(A.y, fuite.y, kA);
      aA = 1 - doux(.56, .64, u);
      if (B) { var r0 = B.r; B.r = 2.5 * Math.pow(r0 / 2.5, eB); var kB = (B.r - 2.5) / (r0 - 2.5); B.x = mix(fuite.x, B.x, kB); B.y = mix(fuite.y, B.y, kB); aB = doux(.38, .46, u); }
    }
    // image de Mars en haut de page : elle suit exactement la planète 3D, puis lui laisse la place
    var M = cercleMars(), k = i === 0 ? A.r / M.r : 0, op = i === 0 ? (reduit ? aA : gl ? doux(.5, .88, k) : aA * (1 - doux(0, .5, u))) : 0;
    img.style.opacity = op; img.style.visibility = op ? 'visible' : 'hidden';
    if (op) img.style.transform = 'translate(' + (A.x - (M.x - img.offsetLeft) * k - img.offsetLeft) + 'px,' + (A.y - (M.y - img.offsetTop) * k - img.offsetTop) + 'px) scale(' + k + ')';
    if (op) img.style.setProperty('--bord', borne((1 - k) * 150, 0, 22) + '%');  // bords fondus dès que l'image rétrécit
    if (!gl) return;
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(pEtoiles); gl.uniform2f(uniE.uR, cv.width, cv.height); gl.uniform1f(uniE.uZ, voyage); gl.uniform1f(uniE.uV, vitesse);
    gl.drawArrays(gl.LINES, 0, tel ? 360 : 760);
    gl.useProgram(pPlanete);
    function dim(n) { return tel && ETAPES[n].m ? ETAPES[n].m[3] : ETAPES[n].dim; }
    if (B && aB) dessiner(i + 1, B, aB, dim(i + 1), temps);
    if (aA && !(i === 0 && op > .995)) dessiner(i, A, aA, dim(i), temps);
  }

  var dernier = 0, lents = 0;
  function boucle(ms) {
    requestAnimationFrame(boucle);
    if (document.hidden || !W) return;
    var cible = progression(), dt = Math.min((ms - avant) / 1000, .1); avant = ms;
    if (reduit) { defile = scrollY; cible = Math.round(cible); if (cible === pos && !sale) return; pos = cible; sale = false; rendre(0, 0); return; }
    if (pos === null) { pos = cible; defile = scrollY; }
    var ecart = cible - pos, bouge = Math.abs(ecart) > .0004;
    // dans une étape plus haute que l'écran, la planète suit la page en douceur : les crans de la molette ne se voient plus
    var retard = scrollY - defile, suit = Math.abs(retard) > .1; defile = suit ? defile + retard * (1 - Math.exp(-dt * 8)) : scrollY;
    // à l'arrêt : la rotation lente se contente de 20 images par seconde
    if (!bouge && !suit && !sale && ms - dernier < 48) return;
    var pas = ecart * (1 - Math.exp(-dt * 7)); pos = bouge ? pos + pas : cible;
    // les étoiles s'éloignent pendant le dézoom, puis filent vers nous à l'approche
    var u = pos % 1, sens = Math.cos(u * Math.PI); var dv = -pas * sens * 1.1; voyage += dv;
    if (bouge || suit) { lents = dt > .034 ? lents + 1 : Math.max(0, lents - 1); if (lents > 25 && qualite > .8) { qualite -= .35; lents = 0; mesurer(); } }
    sale = false; dernier = ms; rendre(ms / 1000, borne(dv * 5, -.12, .12));
  }

  try { if (gl) initGL(); } catch (e) { console.warn(e); gl = null; }
  if (gl) document.documentElement.classList.add('webgl');  // cache les étoiles de secours
  cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); });
  cv.addEventListener('webglcontextrestored', function () { try { initGL(); sale = true; } catch (e) { gl = null; } });
  mesurer();
  addEventListener('resize', mesurer);
  if (window.ResizeObserver) new ResizeObserver(mesurer).observe(document.querySelector('main'));
  requestAnimationFrame(boucle);
})();
