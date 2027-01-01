# Architettura {#architecture}

[← Indice della documentazione](README.md)

Per i contributori, e per chiunque voglia sapere cosa succede tra l'interfaccia utente e un dispositivo.

## Panoramica {#the-shape-of-it}

```
Browser ──► nginx ──► Express API ──► RouterOS API / SSH ──► devices
                          │
                          ├──► PostgreSQL   current state, config, users, audit
                          ├──► InfluxDB     time-series metrics
                          └──► Redis        job queue and locks
```

Tre data stores, perché rispondono a diverse domande:

| Negozio | Regime | Perché non gli altri |
|---|---|---|
| **PostgreSQL** | Dispositivi, interfacce, VLAN, client, utenti, log di audit, risultati | Relazionale, le esigenze si uniscono e vincola |
| **InfluxDB** | CPU, memoria, traffico, conteggi dei client, qualità RF | Serie di tempo a cadenza di sonda; sarebbe bloat Postgres |
| **Redisponibile** | Coda di lavoro BullMQ, serrature per dispositivo, gating del sondaggio | Effimero, ha bisogno di operazioni atomiche |

## Polling {#polling}

Un programmatore prevede di lavorare per dispositivo su cadenze separate, quindi un'operazione lenta non ritarda mai una veloce:

| Ciclo | Predefinito | Collezioni |
|---|---|---|
| Veloce. | 30 | Reachability, CPU, memoria, contatori del traffico, client |
| Piano. | 5. | Interfacce, VLAN, indirizzi, vicini, STP, wireless, CAPsMAN |
| Logs | 60 | Entrate di registro del dispositivo, avvisi di registro di alimentazione |
| Istantanee di conflitto | 60 min | `/export`, deduplicato dal contenuto hash |
| Integrità della configurazione | 60 min | Audit di configurazione di sola lettura |
| MAC / scansione spettrale / AP | configurabile | Interruttore tabelle MAC, sondaggi RF |

I dispositivi sono probed una volta per la capacità wireless e il risultato registrato, quindi i dispositivi non-wireless sono saltati a buon mercato su ogni sondaggio successivo.

## Comunicazione del dispositivo {#device-communication}

`RouterOSClient` parla il RouterOS **binario API** (8728, o 8729 con TLS). Viene utilizzato essenzialmente per tutto, compresi i macchinari di sicurezza, perché molte distribuzioni non configurano mai SSH.

SSH è utilizzato solo dove RouterOS non offre un equivalente API — `/export` per le istantanee di configurazione, il recupero di backup binario, il download di cattura dei pacchetti e il terminale in-browser.

## Dove vive la logica interessante {#where-the-interesting-logic-lives}

```
backend/src/services/
├── mikrotik/
│   ├── RouterOSClient.ts     binary protocol client
│   ├── DeviceCollector.ts    all collection and device mutation
│   └── capsman.ts            role detection, radio matching  (pure)
├── changeGuard/
│   ├── ChangeGuard.ts        restore point, scheduler, verify, commit
│   ├── pathModel.ts          live snapshot, management-path resolution  (pure)
│   ├── invariants.ts         what must hold for management to survive  (pure)
│   ├── analyzeChange.ts      simulate a change, diff the invariants  (pure)
│   └── configHealth.ts       standing audit rules  (pure)
├── topology/
│   └── buildTopology.ts      neighbour graph construction  (pure)
├── netflow/                  NetFlow v9 / IPFIX collector and aggregator
└── PollerService.ts          scheduling and workers
```

Tutto ciò che è contrassegnato *puro* è una funzione su un'istantanea senza I/O. Questo è deliberato: questa logica è sottile, la sua modalità di guasto è una risposta sbagliata plausibile piuttosto che un crash, e deve essere testabile senza l'hardware che le ragioni. Quei moduli portano la maggior parte della suite di prova.

## Disposizione del repository {#repository-layout}

```
mikrotik-control-center/
├── frontend/               # React + TypeScript (Vite)
│   └── src/
│       ├── pages/          # One component per route
│       ├── components/     # Shared UI
│       ├── services/       # API client (Axios)
│       ├── hooks/          # Custom React hooks
│       └── types/          # TypeScript definitions
│
├── backend/                # Node.js + Express + TypeScript
│   └── src/
│       ├── routes/         # REST API handlers
│       ├── services/       # See above
│       ├── db/             # Schema and migrations
│       ├── config/         # Database, InfluxDB, Redis connections
│       ├── middleware/     # Auth, audit logging, error handling
│       └── utils/          # Crypto, OUI lookup, VLAN parsing
│
├── docs/                   # This documentation
├── nginx/                  # Reverse proxy config and Dockerfile
├── scripts/                # CI preflight and tooling
├── docker-compose.yml      # Build from source
├── docker-compose.ghcr.yml # Pre-built images — GENERATED, do not edit by hand
└── .env.example
```

## Migrazioni del database {#database-migrations}

Un singolo script idempotent SQL in `backend/src/db/migrate.ts` viene eseguito su ogni backend start. Le dichiarazioni sono scritte per essere sicuro di ri-correre — `CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, e gli swap di vincolo sorvegliati — così l'aggiornamento è solo l'avvio della nuova immagine.

## Sviluppare contro l'hardware che non hai {#developing-against-hardware-you-do-not-have}

Due bug spediti in v0. 23.5 e v0. 23.6 perché CAPsMAN codice è stato scritto e "verificato" contro una rete che non contiene CAPsMAN. Né è stato catturabile da test di unità: entrambi vivevano in SQL - un'unione che non poteva mai corrispondere, e una clausola `WHERE` che filtrava ogni radio gestita prima che l'analisi corresse.

`scripts/seed-capsman-fixture.sql` riproduce la forma di un vero e proprio dispiegamento in modo che questi percorsi possano essere esercitati localmente contro gli endpoint effettivi:

```bash
docker compose exec -T postgres psql -U mikrotik -d mikrotik_control_center -q -f - < scripts/seed-capsman-fixture.sql

# ... work, hit /api/wireless/rf/channels, /api/wireless/capsman ...

docker compose exec -T postgres psql -U mikrotik -d mikrotik_control_center -q -f - < scripts/seed-capsman-fixture-clean.sql
```

L'apparecchio è deliberatamente imbarazzante nei modi in cui le implementazioni reali sono:

- il controller è un **router** senza radio proprie, quindi qualsiasi cosa chiave su `device_type = 'wireless_ap'` manca
- Le interfacce CAP trasportano **NULL frequenza, SSID e banda**, perché il controller possiede la configurazione — il codice che richiede una frequenza silenziosamente li abbassa
- il controller **specchi ogni interfaccia CAP localmente** # Cosi' # CAP - La radio. MAC appare legittimamente su due dispositivi
- i canali appaiono solo nella forma `<freq>/<phy>/<control-positions>` di RouterOS, mai come numero normale
- le radio sono disposti a produrre una sovrapposizione parziale e una coppia co-canale, quindi la classificazione delle interferenze ha qualcosa di reale per sbagliare

Tutto ciò che crea è prefisso `fixture-`. Aggiungerlo piuttosto che lavorare da assunzioni ogni volta che un rapporto arriva con l'output del dispositivo allegato — che l'output è la cosa più preziosa nel problema.

## Prima di inviare {#before-you-push}

`scripts/ci-preflight.sh` gestisce le stesse porte di CI — lint, type-check, build, testing e audit di produzione per entrambi i pacchetti — in circa 35 secondi. L'esecuzione localmente è più veloce che scoprire da un distintivo rosso.
