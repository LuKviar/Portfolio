/*
 * Valentine's Pirate Casino : API du jeu (Netlify Function)
 *
 * Le serveur est la seule source de vérité : c'est lui qui mélange les cartes,
 * fait tourner la roulette, calcule les gains et tient le trésor de chaque joueur.
 * Le navigateur ne fait qu'afficher ce que le serveur lui renvoie.
 *
 * Variable d'environnement requise : DATABASE_URL (chaîne de connexion Neon / PostgreSQL)
 */

const crypto = require('crypto');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const cookie = require('cookie');

/* Réglages */
const COOKIE_NAME = 'pirate_session';
const SESSION_DAYS = 30;
const START_WALLET = 1000;
const LOAN_AMOUNT = 500;
const MAX_BET = 1000000000;
const MAX_BODY = 4096;

const LOGIN_MAX_FAILS = 5;          // essais ratés par pseudo...
const LOGIN_LOCK_MINUTES = 15;      // ...avant blocage de 15 minutes
const IP_MAX_FAILS = 30;            // essais ratés par adresse IP sur 15 minutes
const REGISTER_MAX_PER_HOUR = 10;   // créations de compte par adresse IP et par heure

/* Connexion à la base : certificat SSL vérifié */
let pool = null;
let schemaPret = null;

function getPool() {
    if (pool) return pool;
    const url = new URL(process.env.DATABASE_URL);
    // Le SSL est réglé ci-dessous ; on retire les options SSL de l'URL pour qu'elles ne l'écrasent pas.
    ['sslmode', 'sslrootcert', 'sslcert', 'sslkey', 'channel_binding'].forEach(p => url.searchParams.delete(p));
    pool = new Pool({
        connectionString: url.toString(),
        ssl: { rejectUnauthorized: true },
        max: 1,
        idleTimeoutMillis: 10000,
        connectionTimeoutMillis: 8000
    });
    return pool;
}

/* Mise à niveau automatique de la base (sans effet si elle est déjà faite) */
function preparerSchema(db) {
    if (!schemaPret) {
        schemaPret = (async () => {
            await db.query(`
                CREATE TABLE IF NOT EXISTS users (
                    id SERIAL PRIMARY KEY,
                    username TEXT UNIQUE NOT NULL,
                    password_hash TEXT NOT NULL,
                    wallet BIGINT NOT NULL DEFAULT ${START_WALLET}
                )`);
            // Trésor en BIGINT : les gains de la roulette (x36) peuvent dépasser la limite d'un INTEGER
            await db.query(`
                DO $$ BEGIN
                    IF (SELECT data_type FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'wallet') <> 'bigint' THEN
                        ALTER TABLE users ALTER COLUMN wallet TYPE BIGINT;
                    END IF;
                END $$`);
            await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS session_hash TEXT`);
            await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS session_expires TIMESTAMPTZ`);
            await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS bj_state JSONB`);
            await db.query(`CREATE UNIQUE INDEX IF NOT EXISTS users_session_hash_idx ON users (session_hash)`);
            // Les anciens jetons étaient stockés en clair : on les efface (chaque joueur se reconnecte une fois).
            await db.query(`
                DO $$ BEGIN
                    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'session_token') THEN
                        UPDATE users SET session_token = NULL WHERE session_token IS NOT NULL;
                    END IF;
                END $$`);
            await db.query(`
                CREATE TABLE IF NOT EXISTS rate_limits (
                    key TEXT PRIMARY KEY,
                    count INTEGER NOT NULL DEFAULT 0,
                    window_start TIMESTAMPTZ NOT NULL DEFAULT now(),
                    locked_until TIMESTAMPTZ
                )`);
        })().catch(err => { schemaPret = null; throw err; });
    }
    return schemaPret;
}

/* Outils */
const hash = valeur => crypto.createHash('sha256').update(valeur).digest('hex');
const nouveauJeton = () => crypto.randomBytes(32).toString('base64url');

// Hash bcrypt factice : la vérification d'un pseudo inconnu prend le même temps qu'un vrai
const HASH_FACTICE = bcrypt.hashSync('pirate-factice-' + crypto.randomBytes(8).toString('hex'), 10);

function reponse(statusCode, corps, enTetes = {}) {
    return {
        statusCode,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            ...enTetes
        },
        body: JSON.stringify(corps)
    };
}

const erreur = (statusCode, message) => reponse(statusCode, { success: false, message });

class ErreurJeu extends Error {
    constructor(message, statusCode = 400) { super(message); this.statusCode = statusCode; }
}

function cookieSession(jeton, maxAge) {
    return cookie.serialize(COOKIE_NAME, jeton, {
        httpOnly: true,
        secure: true,
        sameSite: 'strict',
        path: '/',
        maxAge
    });
}

function ipClient(event) {
    const h = event.headers || {};
    return h['x-nf-client-connection-ip'] || (h['x-forwarded-for'] || '').split(',')[0].trim() || 'inconnue';
}

function entierPositif(valeur) {
    const n = typeof valeur === 'string' && /^\d+$/.test(valeur.trim()) ? Number(valeur) : valeur;
    return Number.isSafeInteger(n) && n > 0 ? n : null;
}

/* Limitation des essais */
async function estBloque(db, cle) {
    const { rows } = await db.query('SELECT locked_until FROM rate_limits WHERE key = $1', [cle]);
    return rows[0] && rows[0].locked_until && new Date(rows[0].locked_until) > new Date();
}

// Compte un événement dans une fenêtre de temps ; bloque la clé si le maximum est dépassé.
async function compter(db, cle, maximum, fenetreMinutes, blocageMinutes) {
    const { rows } = await db.query(`
        INSERT INTO rate_limits (key, count, window_start) VALUES ($1, 1, now())
        ON CONFLICT (key) DO UPDATE SET
            count = CASE WHEN rate_limits.window_start < now() - make_interval(mins => $2) THEN 1 ELSE rate_limits.count + 1 END,
            window_start = CASE WHEN rate_limits.window_start < now() - make_interval(mins => $2) THEN now() ELSE rate_limits.window_start END
        RETURNING count`, [cle, fenetreMinutes]);
    if (rows[0].count >= maximum) {
        await db.query('UPDATE rate_limits SET locked_until = now() + make_interval(mins => $2), count = 0, window_start = now() WHERE key = $1', [cle, blocageMinutes]);
    }
}

const effacer = (db, cle) => db.query('DELETE FROM rate_limits WHERE key = $1', [cle]);

/* Cartes et roulette (tirages cryptographiques) */
const COULEURS = ['♠', '♥', '♦', '♣'];
const VALEURS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const ROUE = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const ROUGES = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

function nouveauPaquet() {
    const paquet = [];
    for (const suit of COULEURS) for (const value of VALEURS) paquet.push({ suit, value });
    for (let i = paquet.length - 1; i > 0; i--) {
        const j = crypto.randomInt(i + 1);
        [paquet[i], paquet[j]] = [paquet[j], paquet[i]];
    }
    return paquet;
}

function valeurCarte(c) {
    if (['J', 'Q', 'K'].includes(c.value)) return 10;
    if (c.value === 'A') return 11;
    return parseInt(c.value, 10);
}

function score(main) {
    let total = 0, as = 0;
    for (const c of main) { total += valeurCarte(c); if (c.value === 'A') as++; }
    while (total > 21 && as > 0) { total -= 10; as--; }
    return total;
}

/* Vue envoyée au navigateur : la carte cachée du croupier n'en sort jamais pendant la partie */
function vuePartie(etat, wallet) {
    const fini = etat.finished;
    const main = etat.hands[etat.active];
    return {
        finished: fini,
        active: etat.active,
        split: etat.hands.length > 1,
        hands: etat.hands.map(h => ({ cards: h.cards, score: score(h.cards), bet: h.bet, done: h.done, result: h.result || null })),
        dealer: fini
            ? { cards: etat.dealer, score: score(etat.dealer), initial: 2 }
            : { cards: [null, etat.dealer[1]], score: null, initial: 2 },
        canDouble: !fini && main.cards.length === 2 && wallet >= main.bet,
        canSplit: !fini && etat.hands.length === 1 && main.cards.length === 2
            && valeurCarte(main.cards[0]) === valeurCarte(main.cards[1]) && wallet >= main.bet,
        totalBet: etat.hands.reduce((s, h) => s + h.bet, 0),
        totalWin: fini ? etat.totalWin : null
    };
}

// Passe à la main suivante ou termine la partie (le croupier tire jusqu'à 17)
function avancer(etat) {
    const suivante = etat.hands.findIndex(h => !h.done);
    if (suivante !== -1) { etat.active = suivante; return 0; }

    const toutesSautees = etat.hands.every(h => score(h.cards) > 21);
    if (!toutesSautees) {
        while (score(etat.dealer) < 17) etat.dealer.push(etat.deck.pop());
    }
    const d = score(etat.dealer);
    let gain = 0;
    for (const h of etat.hands) {
        const p = score(h.cards);
        let g = 0;
        if (p > 21) { g = 0; h.result = 'bust'; }
        else if (d > 21 || p > d) { g = h.bet * 2; h.result = 'win'; }
        else if (p === d) { g = h.bet; h.result = 'push'; }
        else { h.result = 'lose'; }
        gain += g;
    }
    etat.finished = true;
    etat.totalWin = gain;
    return gain;
}

/* Actions de jeu, exécutées dans une transaction avec le joueur verrouillé */
async function actionJeu(db, userId, action, data) {
    await db.query('BEGIN');
    try {
        const { rows } = await db.query('SELECT wallet, bj_state FROM users WHERE id = $1 FOR UPDATE', [userId]);
        if (!rows[0]) throw new ErreurJeu('Session expirée, reconnecte-toi.', 401);
        let wallet = Number(rows[0].wallet);
        let etat = rows[0].bj_state;
        let resultat;

        switch (action) {
            case 'loan': {
                if (etat) throw new ErreurJeu('Termine d\'abord ta partie en cours.');
                if (wallet > 0) throw new ErreurJeu('Ton trésor n\'est pas vide, moussaillon !');
                wallet = LOAN_AMOUNT;
                resultat = { success: true, wallet };
                break;
            }

            case 'roulette': {
                if (etat) throw new ErreurJeu('Termine d\'abord ta main de BlackJack.');
                const mise = entierPositif(data.bet);
                const type = data.type;
                if (!mise || mise > MAX_BET) throw new ErreurJeu('Mise incorrecte !');
                if (mise > wallet) throw new ErreurJeu('Pas assez d\'or !');
                if (!['red', 'black', 'green', 'number'].includes(type)) throw new ErreurJeu('Pari inconnu.');
                let numero = null;
                if (type === 'number') {
                    numero = Number(data.number);
                    if (!Number.isInteger(numero) || numero < 0 || numero > 36) throw new ErreurJeu('Choisis un chiffre entre 0 et 36');
                }
                const index = crypto.randomInt(ROUE.length);
                const gagnant = ROUE[index];
                const rouge = ROUGES.has(gagnant);
                let gain = 0;
                if (type === 'red' && rouge) gain = mise * 2;
                else if (type === 'black' && !rouge && gagnant !== 0) gain = mise * 2;
                else if (type === 'green' && gagnant === 0) gain = mise * 14;
                else if (type === 'number' && gagnant === numero) gain = mise * 36;
                wallet = wallet - mise + gain;
                resultat = { success: true, index, number: gagnant, color: gagnant === 0 ? 'green' : (rouge ? 'red' : 'black'), win: gain, wallet };
                break;
            }

            case 'bj_deal': {
                if (etat) throw new ErreurJeu('Une partie est déjà en cours.');
                const mise = entierPositif(data.bet);
                if (!mise || mise > MAX_BET) throw new ErreurJeu('Mise une vraie somme !');
                if (mise > wallet) throw new ErreurJeu('Pas assez d\'or !');
                wallet -= mise;
                const deck = nouveauPaquet();
                const joueur = [deck.pop()];
                const croupier = [deck.pop()];
                joueur.push(deck.pop());
                croupier.push(deck.pop());
                etat = { deck, dealer: croupier, hands: [{ cards: joueur, bet: mise, done: false }], active: 0, finished: false };
                if (score(joueur) === 21) { etat.hands[0].done = true; wallet += avancer(etat); }
                break;
            }

            case 'bj_hit': {
                if (!etat) throw new ErreurJeu('Aucune partie en cours.');
                const main = etat.hands[etat.active];
                main.cards.push(etat.deck.pop());
                if (score(main.cards) > 21) { main.done = true; wallet += avancer(etat); }
                break;
            }

            case 'bj_stand': {
                if (!etat) throw new ErreurJeu('Aucune partie en cours.');
                etat.hands[etat.active].done = true;
                wallet += avancer(etat);
                break;
            }

            case 'bj_double': {
                if (!etat) throw new ErreurJeu('Aucune partie en cours.');
                const main = etat.hands[etat.active];
                if (main.cards.length !== 2) throw new ErreurJeu('On ne double qu\'avec deux cartes.');
                if (wallet < main.bet) throw new ErreurJeu('Pas assez d\'or pour doubler !');
                wallet -= main.bet;
                main.bet *= 2;
                main.cards.push(etat.deck.pop());
                main.done = true;
                wallet += avancer(etat);
                break;
            }

            case 'bj_split': {
                if (!etat) throw new ErreurJeu('Aucune partie en cours.');
                const main = etat.hands[0];
                const possible = etat.hands.length === 1 && main.cards.length === 2
                    && valeurCarte(main.cards[0]) === valeurCarte(main.cards[1]);
                if (!possible) throw new ErreurJeu('Impossible de séparer cette main.');
                if (wallet < main.bet) throw new ErreurJeu('Pas assez d\'or pour séparer !');
                wallet -= main.bet;
                const seconde = main.cards.pop();
                main.cards.push(etat.deck.pop());
                etat.hands.push({ cards: [seconde, etat.deck.pop()], bet: main.bet, done: false });
                etat.active = 0;
                break;
            }

            case 'bj_state': {
                break;
            }

            default:
                throw new ErreurJeu('Action inconnue');
        }

        if (action.startsWith('bj_')) {
            const vue = etat ? vuePartie(etat, wallet) : null;
            resultat = { success: true, wallet, game: vue };
            if (etat && etat.finished) etat = null;
        }

        await db.query('UPDATE users SET wallet = $1, bj_state = $2 WHERE id = $3', [wallet, etat ? JSON.stringify(etat) : null, userId]);
        await db.query('COMMIT');
        return reponse(200, resultat);
    } catch (err) {
        await db.query('ROLLBACK').catch(() => {});
        throw err;
    }
}

/* Point d'entrée */
exports.handler = async (event) => {
    if (event.httpMethod !== 'POST') return erreur(405, 'Méthode non autorisée');

    const h = event.headers || {};
    // Requêtes venant d'un autre site refusées (protection CSRF, en plus du cookie SameSite=Strict)
    const hote = h['x-forwarded-host'] || h.host;
    if (h.origin && hote) {
        try { if (new URL(h.origin).host !== hote) return erreur(403, 'Origine refusée'); }
        catch (e) { return erreur(403, 'Origine refusée'); }
    }
    if (!(h['content-type'] || '').toLowerCase().startsWith('application/json')) return erreur(415, 'Format non pris en charge');
    if (!event.body || event.body.length > MAX_BODY) return erreur(413, 'Requête invalide');

    let data;
    try {
        data = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body);
    } catch (e) { return erreur(400, 'Requête invalide'); }
    if (!data || typeof data !== 'object') return erreur(400, 'Requête invalide');

    if (!process.env.DATABASE_URL) {
        console.error('DATABASE_URL absente des variables d\'environnement Netlify');
        return erreur(500, 'Le serveur n\'est pas configuré.');
    }

    const action = String(data.action || '');
    const ip = ipClient(event);
    let db;

    try {
        db = await getPool().connect();
        await preparerSchema(db);

        /* Inscription */
        if (action === 'register') {
            const pseudo = typeof data.username === 'string' ? data.username.trim() : '';
            const mdp = typeof data.password === 'string' ? data.password : '';
            if (!/^[\p{L}\p{N}_.-]{3,20}$/u.test(pseudo)) return erreur(400, 'Pseudo : 3 à 20 caractères (lettres, chiffres, . _ -).');
            if (mdp.length < 8 || mdp.length > 72) return erreur(400, 'Mot de passe : 8 caractères minimum.');
            if (await estBloque(db, 'register:' + ip)) return erreur(429, 'Trop de comptes créés, réessaie plus tard.');
            await compter(db, 'register:' + ip, REGISTER_MAX_PER_HOUR, 60, 60);

            const existe = await db.query('SELECT 1 FROM users WHERE lower(username) = lower($1)', [pseudo]);
            if (existe.rowCount > 0) return erreur(409, 'Ce pseudo est déjà pris.');
            const hashMdp = await bcrypt.hash(mdp, 12);
            try {
                await db.query('INSERT INTO users (username, password_hash, wallet) VALUES ($1, $2, $3)', [pseudo, hashMdp, START_WALLET]);
            } catch (e) {
                if (e.code === '23505') return erreur(409, 'Ce pseudo est déjà pris.');
                throw e;
            }
            return reponse(200, { success: true, message: 'Compte créé ! Tu peux entrer.' });
        }

        /* Connexion */
        if (action === 'login') {
            const pseudo = typeof data.username === 'string' ? data.username.trim() : '';
            const mdp = typeof data.password === 'string' ? data.password : '';
            if (!pseudo || !mdp || pseudo.length > 50 || mdp.length > 200) return erreur(400, 'Mauvais identifiants.');

            const clePseudo = 'login:' + pseudo.toLowerCase();
            const cleIp = 'login-ip:' + ip;
            if (await estBloque(db, clePseudo) || await estBloque(db, cleIp)) {
                return erreur(429, `Trop d'essais. Réessaie dans ${LOGIN_LOCK_MINUTES} minutes.`);
            }

            const { rows } = await db.query('SELECT id, password_hash, wallet FROM users WHERE username = $1', [pseudo]);
            const user = rows[0];
            const ok = await bcrypt.compare(mdp, user ? user.password_hash : HASH_FACTICE);

            if (!user || !ok) {
                await compter(db, clePseudo, LOGIN_MAX_FAILS, LOGIN_LOCK_MINUTES, LOGIN_LOCK_MINUTES);
                await compter(db, cleIp, IP_MAX_FAILS, 15, 15);
                return erreur(401, 'Mauvais identifiants.');
            }

            await effacer(db, clePseudo);
            const jeton = nouveauJeton();
            await db.query(
                `UPDATE users SET session_hash = $1, session_expires = now() + make_interval(days => $2) WHERE id = $3`,
                [hash(jeton), SESSION_DAYS, user.id]);
            return reponse(200, { success: true, wallet: Number(user.wallet) },
                { 'Set-Cookie': cookieSession(jeton, SESSION_DAYS * 86400) });
        }

        /* Actions qui demandent d'être connecté */
        const jeton = cookie.parse(h.cookie || '')[COOKIE_NAME];
        let user = null;
        if (jeton && jeton.length <= 100) {
            const { rows } = await db.query(
                'SELECT id, wallet, bj_state FROM users WHERE session_hash = $1 AND session_expires > now()', [hash(jeton)]);
            user = rows[0] || null;
        }

        if (action === 'check_session') {
            if (!user) return reponse(200, { logged_in: false });
            const etat = user.bj_state;
            const wallet = Number(user.wallet);
            return reponse(200, { logged_in: true, wallet, game: etat ? vuePartie(etat, wallet) : null });
        }

        if (action === 'logout') {
            if (user) await db.query('UPDATE users SET session_hash = NULL, session_expires = NULL WHERE id = $1', [user.id]);
            return reponse(200, { success: true }, { 'Set-Cookie': cookieSession('', 0) });
        }

        if (!user) return erreur(401, 'Session expirée, reconnecte-toi.');

        if (['loan', 'roulette', 'bj_deal', 'bj_hit', 'bj_stand', 'bj_double', 'bj_split', 'bj_state'].includes(action)) {
            return await actionJeu(db, user.id, action, data);
        }

        return erreur(400, 'Action inconnue');

    } catch (err) {
        if (err instanceof ErreurJeu) return erreur(err.statusCode, err.message);
        // Le détail reste dans les logs Netlify, le joueur reçoit un message neutre
        console.error('Erreur serveur :', err);
        return erreur(500, 'Le serveur a rencontré un problème. Réessaie dans un instant.');
    } finally {
        if (db) db.release();
    }
};
