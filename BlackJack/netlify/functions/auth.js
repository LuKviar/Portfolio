const { Client } = require('pg');
const bcrypt = require('bcryptjs');
const cookie = require('cookie');

exports.handler = async (event, context) => {
    // 1. VÉRIFICATION DE LA VARIABLE
    if (!process.env.DATABASE_URL) {
        console.error("ERREUR FATALE : La variable DATABASE_URL est introuvable sur Netlify !");
        return { statusCode: 500, body: JSON.stringify({ error: "Configuration serveur manquante (DATABASE_URL)." }) };
    }

    // 2. CONFIGURATION SSL CORRIGÉE (Pour enlever le Warning)
    const client = new Client({
        connectionString: process.env.DATABASE_URL,
        ssl: { rejectUnauthorized: false } // Nécessaire pour Neon
    });

    try {
        await client.connect();
        
        // Parsing des données
        const data = event.body ? JSON.parse(event.body) : {};
        const action = data.action;
        const cookies = event.headers.cookie ? cookie.parse(event.headers.cookie) : {};
        const token = cookies.auth_token;

        // --- INSCRIPTION ---
        if (action === 'register') {
            const hash = await bcrypt.hash(data.password, 10);
            try {
                await client.query(
                    'INSERT INTO users (username, password_hash, wallet) VALUES ($1, $2, 1000)',
                    [data.username, hash]
                );
                return { statusCode: 200, body: JSON.stringify({ success: true, message: "Compte créé !" }) };
            } catch (err) {
                console.error("Erreur Inscription SQL:", err); // Log l'erreur SQL
                return { statusCode: 400, body: JSON.stringify({ success: false, message: "Ce pseudo est déjà pris." }) };
            }
        }

        // --- CONNEXION ---
        if (action === 'login') {
            const result = await client.query('SELECT * FROM users WHERE username = $1', [data.username]);
            const user = result.rows[0];

            if (user && await bcrypt.compare(data.password, user.password_hash)) {
                const newToken = Math.random().toString(36).substring(2) + Date.now().toString(36);
                await client.query('UPDATE users SET session_token = $1 WHERE id = $2', [newToken, user.id]);

                const myCookie = cookie.serialize('auth_token', newToken, {
                    httpOnly: true, secure: true, path: '/', maxAge: 86400 * 30
                });

                return {
                    statusCode: 200,
                    headers: { 'Set-Cookie': myCookie },
                    body: JSON.stringify({ success: true, wallet: user.wallet }) 
                };
            }
            return { statusCode: 401, body: JSON.stringify({ success: false, message: "Mauvais identifiants." }) };
        }

        // --- CHECK SESSION ---
        if (action === 'check_session') {
            if (!token) return { statusCode: 200, body: JSON.stringify({ logged_in: false }) };
            const result = await client.query('SELECT * FROM users WHERE session_token = $1', [token]);
            if (result.rows.length > 0) {
                return { statusCode: 200, body: JSON.stringify({ logged_in: true, wallet: result.rows[0].wallet }) };
            }
            return { statusCode: 200, body: JSON.stringify({ logged_in: false }) };
        }

        // --- UPDATE WALLET ---
        if (action === 'update_wallet') {
            if (!token) return { statusCode: 401, body: JSON.stringify({ success: false }) };
            await client.query('UPDATE users SET wallet = $1 WHERE session_token = $2', [parseInt(data.amount), token]);
            return { statusCode: 200, body: JSON.stringify({ success: true }) };
        }

        return { statusCode: 400, body: JSON.stringify({ message: "Action inconnue" }) };

    } catch (error) {
        // C'EST ICI QUE L'ERREUR 500 EST GÉNÉRÉE
        console.error("ERREUR SERVEUR DÉTAILLÉE :", error); // Affiche l'erreur dans les logs Netlify
        return { statusCode: 500, body: JSON.stringify({ error: error.message }) };
    } finally {
        await client.end();
    }
};