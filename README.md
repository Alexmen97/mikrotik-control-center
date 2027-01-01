<p align="center"><img src="frontend/public/control-center.svg" width="88" height="88" alt=""></p>
<h1 align="center">MikroTik Control Center</h1>

<p align="center">
  <strong>Monitora router, switch e access point MikroTik dalla console web sul tuo server o con Companion per Windows e macOS.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/versione-1.0.3-2563eb" alt="Versione 1.0.3">
  <img src="https://img.shields.io/badge/RouterOS-6%20%7C%207-0f766e" alt="RouterOS 6 e 7">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licenza-AGPLv3-475569" alt="Licenza AGPLv3"></a>
</p>

<p align="center">
  <a href="#installazione">Installazione</a> ·
  <a href="#installation-and-upgrades">English setup</a> ·
  <a href="#novità-della-v103">Novità</a> ·
  <a href="#schermate">Schermate</a> ·
  <a href="#companion">Companion</a> ·
  Documentazione <a href="https://alexmen97.github.io/mikrotik-control-center/latest/it/">Italiano</a> / <a href="https://alexmen97.github.io/mikrotik-control-center/latest/">English</a> ·
  <a href="https://github.com/Alexmen97/mikrotik-control-center/issues">Segnalazioni</a>
</p>

![Accesso a MikroTik Control Center v1.0.0](.github/images/Control-Center-Login.png)

## Novità della v1.0.3

Il nuovo Compose usa `mikrotik_control_center`. Al primo avvio, il backend rinomina il database PostgreSQL esistente sullo stesso volume. Se aggiorni solo le immagini, il vecchio Compose continua a funzionare con il nome precedente.

Prima di aggiornare, scarica un backup **Configurazione + database**, conserva `.env`, le chiavi e il file Compose in uso. Prevedi una breve interruzione e ferma anche i worker. [Procedura di aggiornamento e ripristino](docs/it/configuration.md#postgres-upgrade).

[Note di rilascio in italiano](docs/it/release-notes.md#v103)

### What's new in v1.0.3

The new Compose files use `mikrotik_control_center`. On first startup the backend renames the existing PostgreSQL database on the same volume. Updating only the images leaves the old Compose configuration and database name in use.

Before upgrading, download a **Configuration + database** backup and save your `.env`, keys and current Compose file. Allow a short outage and stop the workers too. [Upgrade and rollback instructions](docs/configuration.md#postgres-upgrade).

[Release notes in English](docs/release-notes.md#v103)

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

Per installare la v1.0.3 su Linux AMD64 o ARM64, esegui questi comandi in una cartella vuota.

```bash
curl -fLO https://raw.githubusercontent.com/Alexmen97/mikrotik-control-center/v1.0.3/docker-compose.ghcr.yml
curl -fLo .env https://raw.githubusercontent.com/Alexmen97/mikrotik-control-center/v1.0.3/.env.example
```

Personalizza le password e il token come indicato al punto 2 qui sotto e aggiungi `MTM_TAG=1.0.3` al file `.env`. Per seguire la versione stabile più recente usa `MTM_TAG=latest`.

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

Per adottare il nuovo nome segui la [guida PostgreSQL](docs/it/configuration.md#postgres-upgrade) prima dei comandi qui sotto. Aggiorna insieme il file Compose e le immagini. Usa `MTM_TAG=1.0.3` in `.env` per fissare la versione. Non abbinare il nuovo Compose a immagini precedenti alla v1.0.3.

```bash
docker compose -f docker-compose.ghcr.yml pull
docker compose -f docker-compose.ghcr.yml up -d
docker compose -f docker-compose.ghcr.yml ps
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

**New installation.** Use Docker Compose v2 on Linux AMD64 or ARM64. From an empty directory, download the [Compose file](https://raw.githubusercontent.com/Alexmen97/mikrotik-control-center/v1.0.3/docker-compose.ghcr.yml) and save the [environment template](https://raw.githubusercontent.com/Alexmen97/mikrotik-control-center/v1.0.3/.env.example) as `.env`. Set unique values for `DB_PASSWORD`, `INFLUXDB_TOKEN` and `INFLUXDB_ADMIN_PASSWORD`. Set `MTM_TAG=1.0.3` and configure `CORS_ORIGIN` for remote access.

```bash
docker compose -f docker-compose.ghcr.yml pull
docker compose -f docker-compose.ghcr.yml up -d
docker compose -f docker-compose.ghcr.yml ps
```

Open the server's HTTPS address, sign in with `admin` for both username and password, then set a new password. Select English on the sign-in page or in the top bar.

**Existing installation.** Keep the same Compose project, volumes, keys and `.env`. Follow the [PostgreSQL upgrade and rollback guide](docs/configuration.md#postgres-upgrade) before replacing the Compose file. Using the v1.0.3 Compose file with older images can prevent the backend from connecting.

## Licenza

Edizione modificata il 29 dicembre 2026 da **Alessandro Striano**, distribuita con [licenza GNU AGPL v3](LICENSE). MikroTik e RouterOS sono marchi di SIA MikroTīkls. Questo progetto è indipendente da MikroTik.
