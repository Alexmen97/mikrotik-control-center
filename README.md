<p align="center"><img src="frontend/public/control-center.svg" width="88" height="88" alt=""></p>
<h1 align="center">MikroTik Control Center</h1>

<p align="center">
  <strong>Monitora router, switch e access point MikroTik dalla console web sul tuo server o con Companion per Windows e macOS.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/versione-1.0.4-2563eb" alt="Versione 1.0.4">
  <img src="https://img.shields.io/badge/RouterOS-6%20%7C%207-0f766e" alt="RouterOS 6 e 7">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licenza-AGPLv3-475569" alt="Licenza AGPLv3"></a>
</p>

<p align="center">
  <a href="#installazione">Installazione</a> ·
  <a href="#installation-and-upgrades">English setup</a> ·
  <a href="#novità-della-v104">Novità</a> ·
  <a href="#schermate">Schermate</a> ·
  <a href="#companion">Companion</a> ·
  Documentazione <a href="https://alexmen97.github.io/mikrotik-control-center/latest/it/">Italiano</a> / <a href="https://alexmen97.github.io/mikrotik-control-center/latest/">English</a> ·
  <a href="https://github.com/Alexmen97/mikrotik-control-center/issues">Segnalazioni</a>
</p>

![Accesso a MikroTik Control Center v1.0.0](.github/images/Control-Center-Login.png)

## Novità della v1.0.4

Dalla v1.0.4 puoi mantenere il file `docker-compose.ghcr.yml` standard della v1.0.2. Con `MTM_TAG=latest` o senza una versione fissata, bastano `pull` e `up -d`. Se hai fissato una versione precedente, imposta prima `MTM_TAG=1.0.4` in `.env`. Il backend rinomina il database in `mikrotik_control_center` sullo stesso volume. Anche i worker usano il nuovo nome ai riavvii.

Prima di aggiornare, scarica un backup **Configurazione + database** e conserva le chiavi. Chiudi i client SQL e ferma gli eventuali worker aggiuntivi. Aggiorna gli script di backup esterni che usano il vecchio nome. [Guida alla migrazione e al ripristino](docs/it/configuration.md#postgres-upgrade).

[Note di rilascio in italiano](docs/it/release-notes.md#v104)

### What's new in v1.0.4

From v1.0.4 you can keep the standard v1.0.2 `docker-compose.ghcr.yml`. With `MTM_TAG=latest` or no version pinned, just run `pull` and `up -d`. If you pinned an older image, first set `MTM_TAG=1.0.4` in `.env`. The backend renames the database to `mikrotik_control_center` on the same volume. Workers also use the new name after restarts.

Download a **Configuration + database** backup and save your keys first. Close SQL clients and stop any additional workers. Update external backup scripts that use the old name. [Upgrade and rollback guide](docs/configuration.md#postgres-upgrade).

[Release notes in English](docs/release-notes.md#v104)

## Funzioni principali

- **Monitoraggio** — Controlla lo stato dei dispositivi, il traffico sulle porte e i client collegati. Apri la mappa per seguire i collegamenti tra apparati.
- **Configurazione** — Gestisci VLAN, bridge, Wi-Fi, DHCP, DNS, firewall e WireGuard. Rivedi le modifiche prima di applicarle.
- **Change Guard** — Per le operazioni protette, il router programma il ripristino della configurazione. Il sistema annulla il ripristino quando verifica di potersi riconnettere. [Come funziona](docs/it/change-guard.md)
- **Backup** — Pianifica i salvataggi dei dispositivi, confronta le configurazioni e salva anche le impostazioni della console. [Backup della piattaforma](docs/it/platform-backup.md)
- **Avvisi** — Ricevi notifiche via email, Telegram, Slack, Discord, ntfy o Gotify.

## Schermate

Le schermate della console web mostrano MikroTik Control Center v1.0.0 in italiano con dati dimostrativi. Puoi scegliere italiano o inglese dalla pagina di accesso e dalla barra superiore. Il browser ricorda la lingua scelta.

![Dashboard con stato della rete e dei dispositivi](.github/images/Dashboard.png)

| Topologia della rete | Stato delle porte |
|:---:|:---:|
| ![Mappa di rete](.github/images/Topology.png) | ![Porte dello switch](.github/images/Device%20Ports.png) |
| **Client collegati** | **Dettaglio dispositivo** |
| ![Elenco client](.github/images/Clients.png) | ![Panoramica del dispositivo](.github/images/Device%20Overview.png) |
| **Backup** | **Eventi** |
| ![Backup dei dispositivi](.github/images/Backups.png) | ![Registro eventi](.github/images/Events.png) |

## Companion

**MikroTik Control Center - Companion** è l’app desktop in **BETA** per **Windows x64** e **macOS Universal** (Apple Silicon e Intel). Si collega in sola lettura al tuo server tramite HTTPS. Panoramica e Traffico si aggiornano automaticamente ogni 10 secondi. Dalla mappa animata puoi seguire i collegamenti e aprire i dettagli dei dispositivi.

**[Scarica Companion e il server dalla stessa release](https://github.com/Alexmen97/mikrotik-control-center/releases)** · [Guida in italiano](https://alexmen97.github.io/mikrotik-control-center/latest/it/configuration/#desktop-app) · [Sorgenti](desktop/)

Scegli la versione del tuo server e scarica lo ZIP per il tuo computer dalla sezione **Assets**. Per provare l’app senza server o credenziali, scegli **Esplora la demo offline**. Puoi cambiare lingua e scegliere il tema chiaro, scuro o di sistema.

**English** — Companion is a read-only desktop app for Windows x64 and macOS Universal. Select your server version on the [releases page](https://github.com/Alexmen97/mikrotik-control-center/releases) and download the ZIP for your computer. Choose **English** on the sign-in screen, then **Explore the offline demo** to try the app without a server. [Getting started](https://alexmen97.github.io/mikrotik-control-center/latest/configuration/#desktop-app)

Le schermate mostrano Companion v1.0.1 BETA su Windows con dati simulati. Apri un’immagine per vederla a dimensione intera.

| Accesso e demo offline | Panoramica della rete |
|:---:|:---:|
| ![Accesso a Companion e scelta della lingua](.github/images/Companion-Login.png) | ![Panoramica di Companion in tema scuro con stato della rete e traffico WAN](.github/images/Companion-Overview.png) |
| **Topologia della rete** | **Traffico WAN** |
| ![Mappa di Companion con gateway, switch e access point](.github/images/Companion-Topology.png) | ![Grafico di download e upload con medie, picchi e latenza in Companion](.github/images/Companion-Traffic.png) |

## Installazione

Servono Docker con Compose v2 e un server che possa raggiungere l’API RouterOS sulla porta configurata, di solito 8728 per API o 8729 per API-SSL.

### Immagini Docker precompilate

Per installare la v1.0.4 su Linux AMD64 o ARM64, esegui questi comandi in una cartella vuota.

```bash
curl -fLO https://raw.githubusercontent.com/Alexmen97/mikrotik-control-center/v1.0.4/docker-compose.ghcr.yml
curl -fLo .env https://raw.githubusercontent.com/Alexmen97/mikrotik-control-center/v1.0.4/.env.example
```

Personalizza le password e il token come indicato al punto 2 qui sotto e aggiungi `MTM_TAG=1.0.4` al file `.env`. Per seguire la versione stabile più recente usa `MTM_TAG=latest`.

```bash
docker compose -f docker-compose.ghcr.yml pull
docker compose -f docker-compose.ghcr.yml up -d
```

Il servizio Nginx include l’interfaccia web. Per il primo accesso segui il punto 4.

### Compilazione dai sorgenti

1. Scarica il progetto con Git e prepara il file di configurazione.

   ```bash
   git clone https://github.com/Alexmen97/mikrotik-control-center.git
   cd mikrotik-control-center
   cp -n .env.example .env
   ```

2. Apri `.env` e imposta valori personali per `DB_PASSWORD`, `INFLUXDB_TOKEN` e `INFLUXDB_ADMIN_PASSWORD`. Se accedi da un altro computer, imposta anche `CORS_ORIGIN` con l’indirizzo HTTPS della console. [Guida alla configurazione](docs/it/configuration.md)

3. Compila e avvia i servizi dai sorgenti locali.

   ```bash
   docker compose -f docker-compose.yml up -d --build
   docker compose -f docker-compose.yml ps
   ```

4. Apri **https://localhost** o l’indirizzo HTTPS del server. Al primo accesso usa `admin` come nome utente e password, poi scegli una nuova password e aggiungi il primo dispositivo.

## Aggiornamenti

Prima di aggiornare, fai un backup dei dati e conserva il file `.env`. Usa la stessa cartella e lo stesso nome di progetto Compose per riutilizzare i volumi esistenti. Se usi InfluxDB, mantieni in `INFLUXDB_ORG` il nome dell’organizzazione già configurata.

### Immagini precompilate

Puoi lasciare invariato il Compose standard della v1.0.2. Se usi una versione fissa, imposta `MTM_TAG=1.0.4` in `.env`. Leggi la [guida PostgreSQL](docs/it/configuration.md#postgres-upgrade) per le configurazioni personalizzate, i worker e il ritorno alla versione precedente.

```bash
docker compose -f docker-compose.ghcr.yml pull
docker compose -f docker-compose.ghcr.yml up -d
docker compose -f docker-compose.ghcr.yml ps
```

### Correggere il controllo PostgreSQL del vecchio Compose

Dopo la rinomina del database, il controllo della v1.0.2 può generare errori nei log ogni 10 secondi. Dalla cartella dell'installazione, con Bash, curl, sha256sum, Python 3 e Docker Compose v2, esegui il blocco seguente. Salva una copia `.bak` e corregge solo il test standard di PostgreSQL. Lascia invariati i controlli personalizzati.

```bash
(
  set -e
  tool=$(mktemp)
  trap 'rm -f -- "$tool"' EXIT
  curl -fsSL https://raw.githubusercontent.com/Alexmen97/mikrotik-control-center/main/docs/downloads/fix-postgres-healthcheck.py -o "$tool"
  echo "bc6c901f275df11eda78549dc1f1de7968a6504dafb61d6d6f7d5931a380dff2  $tool" | sha256sum -c -
  python3 -I "$tool"
)
```

Se compare `Updated services.postgres.healthcheck.test`, applica la modifica in una finestra di manutenzione. La ricreazione del container PostgreSQL può interrompere brevemente il servizio. [Verifica e ripristino](docs/it/configuration.md#postgres-healthcheck).

```bash
docker compose -f docker-compose.ghcr.yml up -d --no-deps --pull never postgres
```

### Compilazione dai sorgenti con Git

**Solo per i cloni precedenti alla sostituzione della cronologia di `main` nella v1.0.0**, riallinea il ramo una volta. Controlla con `git status` che il ramo attivo sia `main` e la cartella di lavoro sia pulita. Verifica con `git remote get-url origin` che il repository sia `Alexmen97/mikrotik-control-center`. Salva prima eventuali modifiche locali.

```bash
git fetch --no-tags origin +refs/heads/main:refs/remotes/origin/main &&
git branch -m main main-prima-del-riallineamento &&
git switch -c main --track origin/main
```

Il vecchio ramo resta disponibile in locale. Prima di ricompilare, verifica le personalizzazioni con `git diff main-prima-del-riallineamento main` e riporta quelle necessarie. Se uno dei comandi fallisce, fermati e controlla `git status`.

Per i nuovi cloni e per tutti gli aggiornamenti successivi usa questi comandi dalla cartella del progetto.

```bash
git pull --ff-only
docker compose -f docker-compose.yml up -d --build
```

## Installation and upgrades

MikroTik Control Center monitors routers, switches and access points. Use the web console to manage devices, review changes and schedule backups. Companion provides read-only access on Windows and macOS. See the [English documentation](docs/README.md) for the full guide.

**New installation.** Use Docker Compose v2 on Linux AMD64 or ARM64. From an empty directory, download the [Compose file](https://raw.githubusercontent.com/Alexmen97/mikrotik-control-center/v1.0.4/docker-compose.ghcr.yml) and save the [environment template](https://raw.githubusercontent.com/Alexmen97/mikrotik-control-center/v1.0.4/.env.example) as `.env`. Set unique values for `DB_PASSWORD`, `INFLUXDB_TOKEN` and `INFLUXDB_ADMIN_PASSWORD`. Set `MTM_TAG=1.0.4` and configure `CORS_ORIGIN` for remote access.

```bash
docker compose -f docker-compose.ghcr.yml pull
docker compose -f docker-compose.ghcr.yml up -d
docker compose -f docker-compose.ghcr.yml ps
```

Open the server's HTTPS address, sign in with `admin` for both username and password, then set a new password. Select English on the sign-in page or in the top bar.

**Existing installation.** Keep your Compose file, project, volumes, keys and `.env`. With the standard v1.0.2 Compose file, follow the [backup and upgrade steps](docs/configuration.md#postgres-upgrade), then use the commands above. If you have a pinned tag, change it to `1.0.4` first. Use `mikrotik_control_center` in external backup scripts after the upgrade.

### Fix the previous Compose file's PostgreSQL health check

After the database rename, the v1.0.2 probe can produce log errors every 10 seconds. Run this block in the installation directory with Bash, curl, sha256sum, Python 3 and Docker Compose v2. It creates a unique `.bak` copy and updates only the stock PostgreSQL probe. Custom checks are left untouched.

```bash
(
  set -e
  tool=$(mktemp)
  trap 'rm -f -- "$tool"' EXIT
  curl -fsSL https://raw.githubusercontent.com/Alexmen97/mikrotik-control-center/main/docs/downloads/fix-postgres-healthcheck.py -o "$tool"
  echo "bc6c901f275df11eda78549dc1f1de7968a6504dafb61d6d6f7d5931a380dff2  $tool" | sha256sum -c -
  python3 -I "$tool"
)
```

If you see `Updated services.postgres.healthcheck.test`, apply the change during a maintenance window. Recreating the PostgreSQL container can briefly interrupt the service. [Verification and rollback](docs/configuration.md#postgres-healthcheck).

```bash
docker compose -f docker-compose.ghcr.yml up -d --no-deps --pull never postgres
```

## Licenza

Edizione modificata il 29 dicembre 2026 da **Alessandro Striano**, distribuita con [licenza GNU AGPL v3](LICENSE). MikroTik e RouterOS sono marchi di SIA MikroTīkls. Questo progetto è indipendente da MikroTik.
