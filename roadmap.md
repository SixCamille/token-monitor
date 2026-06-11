# Codex Token Overlay - Roadmap

## Etat actuel

Le projet contient deja une base exploitable :

- parser JSONL Codex dans `src/core/parseCodexLog.ts`
- scan par jour et par mois
- aggregation des tokens par session
- calcul d'un etat UI compact dans `src/core/liveTokenStats.ts`
- page web locale de preview dans `src/web/devServer.ts`

La page web actuelle est un banc d'essai. Elle sert a valider les donnees et le display avant de brancher Electron.

## Architecture cible

```txt
Electron app
├── Main process
│   ├── lit ~/.codex/sessions
│   ├── parse les JSONL
│   ├── calcule LiveTokenStats
│   ├── watch les fichiers Codex
│   ├── gere settings et stockage local
│   └── expose les donnees via IPC
│
├── Renderer React
│   ├── overlay compact
│   ├── dashboard stats
│   └── settings
│
└── Core partage
    ├── parseCodexLog.ts
    └── liveTokenStats.ts
```

Le `.exe` final ne doit pas dependre d'un serveur web separe. Electron embarque Chromium et Node : le main process remplace le backend local, et React consomme les donnees via IPC.

## Phase 1 - Stabiliser le contrat data

Objectif : figer une sortie propre pour toutes les interfaces.

- finaliser le type `LiveTokenStats`
- separer clairement :
  - session active
  - conversation agregee
  - quota courant
  - projet courant
- ajouter les champs utiles au futur overlay :
  - `activeSessionId`
  - `conversationId`
  - `projectPath`
  - `sessionTokens`
  - `conversationTokens`
  - `lastCallTokens`
  - `quota5hPercent`
  - `quota7dPercent`
  - `updatedAt`
- ajouter tests unitaires sur les regroupements `parentThreadId`

## Phase 2 - Preview navigateur

Objectif : valider l'UI sans Electron.

- garder `npm.cmd run dev:web`
- ameliorer la page actuelle :
  - mode compact proche overlay
  - mode dashboard simple
  - indication "aucune session aujourd'hui"
  - affichage des erreurs de lecture
- ajouter un endpoint :
  - `GET /api/live`
  - `GET /api/day?date=YYYY-MM-DD`
  - `GET /api/month?month=YYYY-MM`

## Phase 3 - Squelette Electron + React + TypeScript

Objectif : creer la vraie app desktop.

- installer Electron, React, Vite et TypeScript
- creer la structure :

```txt
src/
├── core/
├── electron/
│   ├── main.ts
│   └── preload.ts
├── renderer/
│   ├── App.tsx
│   ├── overlay/
│   └── dashboard/
└── web/
```

- creer une fenetre Electron simple
- charger React dans la fenetre
- garder `core/` independant d'Electron

## Phase 4 - IPC entre Electron et React

Objectif : remplacer l'API HTTP par IPC.

- exposer dans `preload.ts` :

```ts
window.codexTokens.getLiveStats()
window.codexTokens.onLiveStatsUpdated(callback)
```

- dans `main.ts` :
  - appeler `getLiveTokenStats()`
  - envoyer les updates au renderer
  - gerer les erreurs proprement

Le renderer ne doit jamais lire directement le filesystem.

## Phase 5 - Watcher live

Objectif : supprimer le polling et reagir aux changements.

- ajouter `chokidar`
- watch principal :

```txt
~/.codex/sessions/YYYY/MM/DD/*.jsonl
```

- sur ajout ou modification :
  - reparsing de la session active
  - recalcul `LiveTokenStats`
  - emission IPC vers React

En V1, un reparsing complet du jour est acceptable. On optimisera ensuite avec lecture incrementale.

## Phase 6 - Overlay Electron

Objectif : afficher une fenetre overlay utilisable au-dessus de Codex.

- creer une fenetre :

```ts
new BrowserWindow({
  width: 280,
  height: 140,
  frame: false,
  transparent: true,
  alwaysOnTop: true,
  resizable: false,
  skipTaskbar: true
});
```

- afficher :
  - tokens conversation
  - tokens session
  - dernier appel
  - quota 5h
  - quota 7j
- ajouter :
  - drag
  - opacite reglable
  - compact / detaille
  - raccourci afficher / masquer

## Phase 7 - Dashboard

Objectif : ajouter une vue stats complete.

- stats aujourd'hui
- stats semaine
- stats mois
- repartition par projet
- repartition par conversation
- sessions les plus lourdes
- cache input vs input total
- reasoning output

Le dashboard peut reutiliser les scans jour/mois deja presents.

## Phase 8 - Stockage local

Objectif : accelerer les stats et conserver l'historique.

- ajouter SQLite
- tables :

```sql
sessions
token_snapshots
daily_usage
settings
```

- regle :

```txt
JSONL = source de verite
SQLite = cache + historique + stats rapides
```

## Phase 9 - Settings

Objectif : rendre l'app configurable.

- chemin Codex custom
- demarrage automatique
- position overlay
- opacite
- taille compact/detaille
- seuils d'alerte
- choix du raccourci clavier

## Phase 10 - Packaging

Objectif : produire les builds desktop.

- ajouter `electron-builder`
- configurer :
  - Windows `.exe`
  - macOS `.app`
  - Linux `AppImage`
- ajouter icone app
- verifier les chemins filesystem en production
- verifier permissions macOS si necessaire

## Ordre recommande immediat

1. Stabiliser `LiveTokenStats`
2. Ameliorer la preview navigateur avec mode compact
3. Creer le squelette Electron/Vite/React
4. Brancher IPC `getLiveStats`
5. Creer l'overlay always-on-top
6. Ajouter le watcher live

