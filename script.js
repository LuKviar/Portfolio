/* Portfolio de Lukas Vachet */
(() => {
    'use strict';

    const root = document.documentElement;
    const reduitMouvement = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const stockage = {
        get(cle, type) { try { return window[type].getItem(cle); } catch (e) { return null; } },
        set(cle, valeur, type) { try { window[type].setItem(cle, valeur); } catch (e) { /* navigation privée */ } }
    };

    /* Année du pied de page */
    const annee = document.getElementById('annee');
    if (annee) annee.textContent = new Date().getFullYear();

    /* Démarrage : le logo s'écrit en morse, une seule fois par session */
    const boot = document.getElementById('boot');
    let finBoot = Promise.resolve();
    if (boot) {
        if (reduitMouvement || stockage.get('lv-boot', 'sessionStorage')) {
            boot.remove();
        } else {
            finBoot = new Promise(resolve => {
                requestAnimationFrame(() => boot.classList.add('joue'));
                setTimeout(() => {
                    boot.classList.add('fini');
                    stockage.set('lv-boot', '1', 'sessionStorage');
                    setTimeout(() => boot.remove(), 700);
                    resolve();
                }, 2300);
            });
        }
    }

    /* Thème Nuit / Jour */
    const boutonTheme = document.getElementById('theme-toggle');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    const appliquerTheme = theme => {
        root.setAttribute('data-theme', theme);
        if (boutonTheme) boutonTheme.setAttribute('aria-label', theme === 'nuit' ? 'Passer en thème jour' : 'Passer en thème nuit');
        if (metaTheme) metaTheme.setAttribute('content', theme === 'nuit' ? '#130d0c' : '#f6f0e7');
        circuit.recolorer();
    };
    if (boutonTheme) {
        boutonTheme.addEventListener('click', () => {
            const theme = root.getAttribute('data-theme') === 'nuit' ? 'jour' : 'nuit';
            stockage.set('lv-theme', theme, 'localStorage');
            appliquerTheme(theme);
        });
    }

    /* Menu mobile */
    const nav = document.getElementById('nav');
    const burger = document.getElementById('burger');
    const menu = document.getElementById('menu');
    const basculerMenu = ouvrir => {
        if (!burger || !menu) return;
        burger.setAttribute('aria-expanded', String(ouvrir));
        burger.setAttribute('aria-label', ouvrir ? 'Fermer le menu' : 'Ouvrir le menu');
        menu.classList.toggle('ouvert', ouvrir);
        nav.classList.toggle('menu-ouvert', ouvrir);
        document.body.classList.toggle('menu-ouvert', ouvrir);
    };
    if (burger) burger.addEventListener('click', () => basculerMenu(burger.getAttribute('aria-expanded') !== 'true'));
    if (menu) menu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => basculerMenu(false)));
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && burger && burger.getAttribute('aria-expanded') === 'true') {
            basculerMenu(false);
            burger.focus();
        }
    });
    window.matchMedia('(min-width: 761px)').addEventListener('change', e => { if (e.matches) basculerMenu(false); });

    /* Logo : les initiales en morse, en vibration sur mobile */
    const logo = document.getElementById('logo');
    if (logo) {
        logo.addEventListener('click', () => {
            logo.classList.remove('vibre');
            void logo.offsetWidth;
            logo.classList.add('vibre');
            if (navigator.vibrate) {
                // L : · — · ·   V : · · · —   (unité 90 ms)
                const u = 90;
                navigator.vibrate([u, u, 3 * u, u, u, u, u, 3 * u, u, u, u, u, u, u, 3 * u]);
            }
        });
    }

    /* Barre de défilement et navigation */
    const progression = document.getElementById('scroll-progress');
    let tickDefilement = false;
    const majDefilement = () => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const ratio = max > 0 ? Math.min(window.scrollY / max, 1) : 0;
        if (progression) progression.style.transform = `scaleX(${ratio})`;
        if (nav) nav.classList.toggle('scrolled', window.scrollY > 20);
        tickDefilement = false;
    };
    window.addEventListener('scroll', () => {
        if (!tickDefilement) { tickDefilement = true; requestAnimationFrame(majDefilement); }
    }, { passive: true });
    majDefilement();

    /* Lien actif selon la section visible */
    const liensMenu = menu ? [...menu.querySelectorAll('a')] : [];
    const sections = liensMenu.map(a => document.querySelector(a.getAttribute('href'))).filter(Boolean);
    if ('IntersectionObserver' in window && sections.length) {
        const visibles = new Map();
        const espion = new IntersectionObserver(entrees => {
            entrees.forEach(e => visibles.set(e.target.id, e.isIntersecting ? e.intersectionRatio : 0));
            let actif = null, meilleur = 0;
            visibles.forEach((ratio, id) => { if (ratio > meilleur) { meilleur = ratio; actif = id; } });
            liensMenu.forEach(a => {
                const estActif = actif !== null && a.getAttribute('href') === `#${actif}`;
                a.classList.toggle('actif', estActif);
                if (estActif) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
            });
        }, { rootMargin: '-35% 0px -45% 0px', threshold: [0, .25, .5, .75, 1] });
        sections.forEach(s => espion.observe(s));
    }

    /* Apparition au défilement */
    const reveals = document.querySelectorAll('.reveal');
    if ('IntersectionObserver' in window) {
        const obs = new IntersectionObserver(entrees => {
            entrees.forEach(e => {
                if (e.isIntersecting) { e.target.classList.add('visible'); obs.unobserve(e.target); }
            });
        }, { rootMargin: '0px 0px -10% 0px', threshold: 0.05 });
        reveals.forEach(r => obs.observe(r));
    } else {
        reveals.forEach(r => r.classList.add('visible'));
    }

    /* Terminal de l'accueil : frappe des commandes */
    const terminal = document.getElementById('term-body');
    const script = [
        { cmd: 'whoami' },
        { out: 'lukas.vachet · alternant support IT @ Armosa' },
        { cmd: 'cat', arg: 'parcours.txt' },
        { out: 'Mastère · IPSSI · cybersécurité &amp; cloud', html: true },
        { out: 'Bachelor · IPSSI · <span class="o">diplômé ✓</span>', html: true },
        { cmd: 'ping', arg: 'lukas --motto' },
        { out: '<span class="o">✓</span> Details matter.', html: true }
    ];
    const echapper = t => t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

    if (terminal && !reduitMouvement) {
        const htmlFinal = terminal.innerHTML;
        terminal.innerHTML = '<span class="curseur"></span>';
        const pause = ms => new Promise(r => setTimeout(r, ms));

        const jouer = async () => {
            let rendu = '';
            const afficher = (extra = '') => { terminal.innerHTML = rendu + extra + '<span class="curseur"></span>'; };
            for (const ligne of script) {
                if (ligne.cmd) {
                    const texte = ligne.cmd + (ligne.arg ? ' ' + ligne.arg : '');
                    rendu += '<span class="p">$</span> ';
                    for (let i = 1; i <= texte.length; i++) {
                        const tape = texte.slice(0, i);
                        const cmd = tape.slice(0, ligne.cmd.length);
                        const reste = tape.slice(ligne.cmd.length);
                        afficher(`<span class="k">${echapper(cmd)}</span>${echapper(reste)}`);
                        await pause(45 + Math.random() * 55);
                    }
                    rendu += `<span class="k">${echapper(ligne.cmd)}</span>${ligne.arg ? ' ' + echapper(ligne.arg) : ''}\n`;
                    afficher();
                    await pause(260);
                } else {
                    rendu += (ligne.html ? ligne.out : echapper(ligne.out)) + '\n';
                    afficher();
                    await pause(140);
                }
            }
            rendu += '<span class="p">$</span> ';
            afficher();
        };

        finBoot.then(() => pause(250)).then(jouer).catch(() => { terminal.innerHTML = htmlFinal; });
    }

    /* Filtres des projets */
    const filtres = document.querySelectorAll('.filtre');
    const projets = document.querySelectorAll('.projet');
    filtres.forEach(bouton => {
        bouton.addEventListener('click', () => {
            const filtre = bouton.dataset.filter;
            filtres.forEach(b => b.setAttribute('aria-pressed', String(b === bouton)));
            projets.forEach(p => {
                const cats = (p.dataset.cat || '').split(' ');
                const visible = filtre === 'tous' || cats.includes(filtre);
                p.classList.toggle('cache', !visible);
                p.classList.remove('entre');
                if (visible && !reduitMouvement) { void p.offsetWidth; p.classList.add('entre'); }
            });
        });
    });

    /* Formulaire de contact (Netlify Forms) */
    const formulaire = document.getElementById('contact-form');
    const statut = document.getElementById('form-statut');
    const lienLinkedIn = '<a href="https://www.linkedin.com/in/lukas-vachet-30127b279/" target="_blank" rel="noopener">LinkedIn</a>';
    const afficherStatut = (message, type) => {
        statut.innerHTML = message;
        statut.className = 'form__statut ' + type;
    };

    if (formulaire && statut) {
        formulaire.addEventListener('submit', async e => {
            e.preventDefault();

            let premierInvalide = null;
            formulaire.querySelectorAll('input[required], textarea[required]').forEach(champ => {
                const ok = champ.value.trim() !== '' && champ.checkValidity();
                champ.closest('.champ').classList.toggle('invalide', !ok);
                champ.setAttribute('aria-invalid', String(!ok));
                if (!ok && !premierInvalide) premierInvalide = champ;
            });
            if (premierInvalide) {
                afficherStatut('ERREUR : vérifie les champs en rouge (l\'e-mail doit être valide).', 'erreur');
                premierInvalide.focus();
                return;
            }

            if (location.protocol === 'file:') {
                afficherStatut(`ERREUR : l'envoi fonctionne une fois le site en ligne. En attendant, écris-moi sur ${lienLinkedIn}.`, 'erreur');
                return;
            }

            const bouton = formulaire.querySelector('.form__envoyer');
            bouton.disabled = true;
            bouton.textContent = 'Envoi en cours…';
            afficherStatut('', '');

            try {
                const donnees = new URLSearchParams(new FormData(formulaire)).toString();
                const reponse = await fetch('/', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: donnees
                });
                if (!reponse.ok) throw new Error(String(reponse.status));
                formulaire.reset();
                afficherStatut('✓ Message envoyé. Je te réponds au plus vite.', 'ok');
            } catch (err) {
                afficherStatut(`ERREUR : le message n'est pas parti. Réessaie, ou écris-moi sur ${lienLinkedIn}.`, 'erreur');
            } finally {
                bouton.disabled = false;
                bouton.textContent = 'Envoyer le message';
            }
        });

        formulaire.querySelectorAll('input, textarea').forEach(champ => {
            champ.addEventListener('input', () => {
                const bloc = champ.closest('.champ');
                if (bloc && bloc.classList.contains('invalide') && champ.checkValidity() && champ.value.trim()) {
                    bloc.classList.remove('invalide');
                    champ.setAttribute('aria-invalid', 'false');
                }
            });
        });
    }

    /* Fond : un circuit imprimé dont les pistes transportent des signaux */
    const circuit = (() => {
        const canvas = document.getElementById('circuit');
        const vide = { recolorer() {} };
        if (!canvas || !canvas.getContext) return vide;
        const ctx = canvas.getContext('2d');
        const calque = document.createElement('canvas');
        const cctx = calque.getContext('2d');
        const PAS = 44;
        let largeur = 0, hauteur = 0, dpr = 1;
        let pistes = [];
        let signaux = [];
        let couleurs = {};
        let enCours = false, dernier = 0, prochainSignal = 0;

        const lireCouleurs = () => {
            const s = getComputedStyle(root);
            couleurs = {
                trace: s.getPropertyValue('--circuit-trace').trim(),
                pad: s.getPropertyValue('--circuit-pad').trim(),
                pulse: s.getPropertyValue('--circuit-pulse').trim()
            };
        };

        const genererPistes = () => {
            pistes = [];
            const cols = Math.ceil(largeur / PAS) + 1;
            const lignes = Math.ceil(hauteur / PAS) + 1;
            const nombre = Math.min(70, Math.round((largeur * hauteur) / 26000));
            const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];
            for (let n = 0; n < nombre; n++) {
                let x = Math.floor(Math.random() * cols);
                let y = Math.floor(Math.random() * lignes);
                const pts = [[x * PAS, y * PAS]];
                let [dx, dy] = directions[Math.floor(Math.random() * 4)];
                const segments = 2 + Math.floor(Math.random() * 3);
                for (let s = 0; s < segments; s++) {
                    const long = 1 + Math.floor(Math.random() * 4);
                    x += dx * long; y += dy * long;
                    pts.push([x * PAS, y * PAS]);
                    // virage à 45° puis nouvelle direction
                    const diag = Math.random() < .5 ? 1 : -1;
                    const ddx = dx !== 0 ? dx : diag;
                    const ddy = dy !== 0 ? dy : diag;
                    x += ddx; y += ddy;
                    pts.push([x * PAS, y * PAS]);
                    if (dx !== 0) { dx = 0; dy = ddy; } else { dy = 0; dx = ddx; }
                    if (Math.random() < .5) { dx = ddx; dy = 0; }
                }
                let longueur = 0;
                const cumul = [0];
                for (let i = 1; i < pts.length; i++) {
                    longueur += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
                    cumul.push(longueur);
                }
                pistes.push({ pts, cumul, longueur, plein: Math.random() < .25 });
            }
        };

        const dessinerCalque = () => {
            cctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            cctx.clearRect(0, 0, largeur, hauteur);
            cctx.lineWidth = 1.5;
            cctx.lineJoin = 'round';
            cctx.lineCap = 'round';
            cctx.strokeStyle = couleurs.trace;
            pistes.forEach(p => {
                cctx.beginPath();
                p.pts.forEach(([x, y], i) => (i ? cctx.lineTo(x, y) : cctx.moveTo(x, y)));
                cctx.stroke();
            });
            cctx.lineWidth = 1.6;
            pistes.forEach(p => {
                [p.pts[0], p.pts[p.pts.length - 1]].forEach(([x, y], i) => {
                    cctx.beginPath();
                    cctx.arc(x, y, 3.2, 0, Math.PI * 2);
                    if (p.plein && i === 1) { cctx.fillStyle = couleurs.pad; cctx.fill(); }
                    else { cctx.strokeStyle = couleurs.pad; cctx.stroke(); }
                });
            });
        };

        const pointA = (p, d) => {
            let i = 1;
            while (i < p.cumul.length - 1 && p.cumul[i] < d) i++;
            const a = p.pts[i - 1], b = p.pts[i];
            const seg = p.cumul[i] - p.cumul[i - 1] || 1;
            const t = Math.max(0, Math.min(1, (d - p.cumul[i - 1]) / seg));
            return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        };

        const lancerSignal = piste => {
            if (!pistes.length || signaux.length > 7) return;
            const p = piste || pistes[Math.floor(Math.random() * pistes.length)];
            signaux.push({ p, d: 0, vitesse: 90 + Math.random() * 110 });
        };

        const dessiner = t => {
            if (!enCours) return;
            const dt = Math.min((t - (dernier || t)) / 1000, .05);
            dernier = t;
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(calque, 0, 0);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

            if (t > prochainSignal) { lancerSignal(); prochainSignal = t + 500 + Math.random() * 900; }

            ctx.lineCap = 'round';
            signaux = signaux.filter(s => {
                s.d += s.vitesse * dt;
                const queue = 46;
                const etapes = 8;
                for (let k = 0; k < etapes; k++) {
                    const d1 = s.d - (queue * k) / etapes;
                    const d2 = s.d - (queue * (k + 1)) / etapes;
                    if (d1 < 0 || d2 > s.p.longueur) continue;
                    const [x1, y1] = pointA(s.p, Math.min(d1, s.p.longueur));
                    const [x2, y2] = pointA(s.p, Math.max(d2, 0));
                    ctx.strokeStyle = `rgba(${couleurs.pulse}, ${0.75 * (1 - k / etapes)})`;
                    ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
                }
                if (s.d <= s.p.longueur) {
                    const [x, y] = pointA(s.p, s.d);
                    ctx.fillStyle = `rgba(${couleurs.pulse}, .9)`;
                    ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill();
                }
                return s.d - queue < s.p.longueur;
            });
            requestAnimationFrame(dessiner);
        };

        const redimensionner = () => {
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            largeur = window.innerWidth;
            hauteur = window.innerHeight;
            canvas.width = calque.width = Math.round(largeur * dpr);
            canvas.height = calque.height = Math.round(hauteur * dpr);
            genererPistes();
            signaux = [];
            dessinerCalque();
            if (!enCours) {
                ctx.setTransform(1, 0, 0, 1, 0, 0);
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(calque, 0, 0);
            }
        };

        const demarrer = () => {
            if (enCours || reduitMouvement || document.hidden) return;
            enCours = true; dernier = 0;
            requestAnimationFrame(dessiner);
        };
        const arreter = () => { enCours = false; };

        lireCouleurs();
        redimensionner();
        demarrer();

        let attente;
        let derniereLargeur = window.innerWidth;
        window.addEventListener('resize', () => {
            // ignore les petits redimensionnements verticaux du mobile (barre d'adresse)
            if (window.innerWidth === derniereLargeur && Math.abs(window.innerHeight - hauteur) < 120) return;
            derniereLargeur = window.innerWidth;
            clearTimeout(attente);
            attente = setTimeout(redimensionner, 200);
        });
        document.addEventListener('visibilitychange', () => (document.hidden ? arreter() : demarrer()));

        // Un signal part de la piste la plus proche du pointeur
        let dernierSurvol = 0;
        window.addEventListener('pointermove', e => {
            if (reduitMouvement || e.pointerType !== 'mouse') return;
            const maintenant = performance.now();
            if (maintenant - dernierSurvol < 700) return;
            dernierSurvol = maintenant;
            let proche = null, distMin = 160;
            pistes.forEach(p => {
                const [x, y] = p.pts[0];
                const d = Math.hypot(x - e.clientX, y - e.clientY);
                if (d < distMin) { distMin = d; proche = p; }
            });
            if (proche) lancerSignal(proche);
        }, { passive: true });

        return {
            recolorer() {
                lireCouleurs();
                dessinerCalque();
                if (!enCours) {
                    ctx.setTransform(1, 0, 0, 1, 0, 0);
                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                    ctx.drawImage(calque, 0, 0);
                }
            }
        };
    })();

    if (boutonTheme) boutonTheme.setAttribute('aria-label', root.getAttribute('data-theme') === 'nuit' ? 'Passer en thème jour' : 'Passer en thème nuit');
})();
