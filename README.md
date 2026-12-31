# DENJXZ12 BET

Application web full-stack **React 19 + Vite + TypeScript + Tailwind CSS + Express (`server.ts`)**.

## Structure principale

```text
.
├── index.html               # Point d'entrée HTML, SEO, OpenGraph, PWA
├── package.json             # Scripts build / start / lint et dépendances
├── vite.config.ts           # Build Vite + génération de build-meta.json
├── server.ts                # Serveur Express API, sécurité OWNER, SSE, PWA
├── .env.example             # Variables d'environnement serveur (sans secrets)
├── public/
│   ├── manifest.json        # Manifest PWA
│   ├── sw.js                # Service Worker & mise à jour automatique
│   ├── robots.txt           # Directives d'indexation Google / Chrome
│   └── sitemap.xml          # Plan du site
└── src/
    ├── main.tsx             # Montage React
    ├── App.tsx              # Coque principale et navigation
    ├── index.css            # Styles globaux Tailwind CSS
    ├── types.ts             # Types TypeScript partagés
    ├── context/             # AuthContext & gestion de session sécurisée
    ├── components/          # Composants React (Matchs, FIFA, SEGA, Coupons, Admin, etc.)
    ├── utils/               # Utilitaires client (sans clés API)
    └── server/              # Logique backend (Gemini IA, sécurité, messagerie, données)
```

## Sécurité des clés API

Aucune clé secrète n'est exposée côté client (`src/components`, `src/utils`, `vite.config.ts`). Toutes les clés sont lues exclusivement côté serveur via `process.env.*` :

- `GEMINI_API_KEY` (obligatoire pour les fonctionnalités IA)
- `SESSION_SECRET` (recommandé en production pour signer les sessions)
- `OWNER_ACCOUNT_ID` (identifiant immuable du compte propriétaire unique)
- `OWNER_SECURITY_PIN` (code PIN optionnel pour les actions sensibles)
- `APP_URL` (URL publique, ex. `https://denjxz12bet-pronostics.com`)
- Clés optionnelles : `FOOTBALL_DATA_API_KEY`, `API_FOOTBALL_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `MANAGE_BET_CODES_API_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`

Copiez `.env.example` en `.env` en local et configurez ces variables dans les secrets de votre hébergeur en production.

## Démarrage local

```bash
npm install
npm run lint
npm run build
npm start
```

## Mise en ligne via GitHub

```bash
git init
git add .
git commit -m "Production build DENJXZ12 BET"
git branch -M main
git remote add origin https://github.com/VOTRE-COMPTE/denjxz12-bet.git
git push -u origin main
```

## Déploiement : Vercel vs hébergeur Node persistant

### Option A — Hébergement recommandé (backend complet + persistance + tâches de fond)

Ce projet exécute un serveur Node.js persistant (`npm run build && npm start` → `node dist/server.cjs`). Il fonctionne nativement sans modification sur :
- **Google Cloud Run** (via le bouton **Publish** d'AI Studio)
- **Railway / Render / Fly.io** : Build Command `npm run build`, Start Command `npm start`, et configurez toutes les variables de `.env.example`.

### Option B — Vercel

```bash
npm i -g vercel
vercel login
vercel --prod
```

Configurez les variables d'environnement dans **Vercel → Project Settings → Environment Variables** (`GEMINI_API_KEY`, `SESSION_SECRET`, `OWNER_ACCOUNT_ID`, etc.).

> **Remarque importante sur Vercel** : Vercel est conçu pour les frontends statiques (`dist/`) et les fonctions serverless sans état. Les routes API de `server.ts`, la tâche de fond `setInterval` et les fichiers locaux `data/*.json` ne persistent pas sur le disque éphémère de Vercel — pour utiliser Vercel sur le long terme, hébergez `server.ts` sur un service Node persistant (Cloud Run / Railway / Render) ou migrez la persistance vers une base de données distante (PostgreSQL / Firestore).
