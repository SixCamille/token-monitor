# Codex Token Overlay - Roadmap

## Etat actuel

Statut au 2026-06-29 : Phase 1 terminee, Phase 2 terminee, Phase 3 terminee, Phase 4 terminee. Le prochain jalon est la Phase 5 : watcher live.

Le projet contient deja une base exploitable :

- parser JSONL Codex dans `src/core/parseCodexLog.ts`
- scan par jour et par mois
- aggregation des tokens par session
- calcul d'un etat UI compact dans `src/core/liveTokenStats.ts`
- page web locale de preview dans `src/web/devServer.ts`
- endpoints HTTP de preview :
  - `GET /api/live`
  - `GET /api/day?date=YYYY-MM-DD`
  - `GET /api/month?month=YYYY-MM`
- mode compact proche overlay
- dashboard simple par jour/mois et par projet
- etats vides et erreurs de lecture visibles dans l'UI
- squelette Electron + React + Vite dans `src/electron/` et `src/renderer/`
- IPC entre Electron et React pour les stats live
- build desktop local via `npm run build`

La page web actuelle reste un banc d'essai. Elle sert a valider les donnees et le display avant de brancher Electron.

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

Statut : terminee.

Objectif : figer une sortie propre pour toutes les interfaces.

- [x] finaliser le type `LiveTokenStats`
- [x] separer clairement :
  - session active
  - conversation agregee
  - quota courant
  - projet courant
- [x] ajouter les champs utiles au futur overlay :
  - `activeSessionId`
  - `conversationId`
  - `projectPath`
  - `sessionTokens`
  - `conversationTokens`
  - `lastCallTokens`
  - `quota5hPercent`
  - `quota7dPercent`
  - `updatedAt`
- [x] ajouter tests unitaires sur les regroupements `parentThreadId`

## Phase 2 - Preview navigateur

Statut : terminee.

Objectif : valider l'UI sans Electron.

- [x] garder `npm.cmd run dev:web`
- [x] ameliorer la page actuelle :
  - mode compact proche overlay
  - mode dashboard simple
  - indication "aucune session aujourd'hui"
  - affichage des erreurs de lecture
- [x] ajouter un endpoint :
  - `GET /api/live`
  - `GET /api/day?date=YYYY-MM-DD`
  - `GET /api/month?month=YYYY-MM`

## Phase 3 - Squelette Electron + React + TypeScript

Statut : terminee.

Objectif : creer la vraie app desktop.

- [x] installer Electron, React, Vite et TypeScript
- [x] creer la structure :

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

- [x] creer une fenetre Electron simple
- [x] charger React dans la fenetre
- [x] garder `core/` independant d'Electron

## Phase 4 - IPC entre Electron et React

Statut : terminee.

Objectif : remplacer l'API HTTP par IPC.

- [x] exposer dans `preload.ts` :

```ts
window.codexTokens.getLiveStats()
window.codexTokens.onLiveStatsUpdated(callback)
```

- [x] dans `main.ts` :
  - [x] appeler `getLiveTokenStats()`
  - [x] envoyer les updates au renderer
  - [x] gerer les erreurs proprement

Le renderer ne doit jamais lire directement le filesystem.

## Phase 5 - Watcher live

Statut : a faire.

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

Statut : a faire.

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

Statut : a faire.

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

Statut : a faire.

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

Statut : a faire.

Objectif : rendre l'app configurable.

- chemin Codex custom
- demarrage automatique
- position overlay
- opacite
- taille compact/detaille
- seuils d'alerte
- choix du raccourci clavier

## Phase 10 - Packaging

Statut : a faire.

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

1. Ajouter le watcher live
2. Creer l'overlay always-on-top
3. Enrichir le dashboard renderer
4. Ajouter settings et stockage local
5. Preparer le packaging desktop
