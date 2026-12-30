<p align="center"><img src="frontend/public/control-center.svg" width="88" height="88" alt=""></p>
<h1 align="center">MikroTik Control Center</h1>

<p align="center">
  <strong>Monitora router, switch e access point MikroTik dalla console web sul tuo server o con Companion per Windows e macOS.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/versione-1.0.1-2563eb" alt="Versione 1.0.1">
  <img src="https://img.shields.io/badge/RouterOS-6%20%7C%207-0f766e" alt="RouterOS 6 e 7">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licenza-AGPLv3-475569" alt="Licenza AGPLv3"></a>
</p>

<p align="center">
  <a href="#installazione">Installazione</a> ·
  <a href="#novità-della-v101">Novità</a> ·
  <a href="#companion">Companion</a> ·
  <a href="#schermate">Schermate</a> ·
  Documentazione <a href="https://alexmen97.github.io/mikrotik-control-center/latest/it/">Italiano</a> / <a href="https://alexmen97.github.io/mikrotik-control-center/latest/">English</a> ·
  <a href="https://github.com/Alexmen97/mikrotik-control-center/issues">Segnalazioni</a>
</p>

![Accesso a MikroTik Control Center v1.0.0](.github/images/Control-Center-Login.png)

## Novità della v1.0.1

Se chiudi la scheda durante una modifica, Change Guard mantiene il blocco del dispositivo fino al termine dell'operazione. Le richieste di modifica senza un limite specifico attendono fino a quattro minuti. Se il monitoraggio del firewall non riceve risposta, la console ti invita a verificare lo stato prima di riprovare.

[Note di rilascio in italiano](docs/it/release-notes.md#v101)

### What's new in v1.0.1

If you close the tab during a change, Change Guard keeps the device locked until the operation finishes. Write requests now wait up to four minutes by default. If firewall monitoring receives no response, the console asks you to check the rule before retrying.

[Release notes in English](docs/release-notes.md#v101)

## Funzioni principali

- **Monitoraggio** — Controlla lo stato dei dispositivi, il traffico sulle porte e i client collegati. Apri la mappa per seguire i collegamenti tra apparati.
- **Configurazione** — Gestisci VLAN, bridge, Wi-Fi, DHCP, DNS, firewall e WireGuard. Rivedi le modifiche prima di applicarle.
- **Change Guard** — Per le operazioni protette, il router programma il ripristino della configurazione. Il sistema annulla il ripristino quando verifica di potersi riconnettere. [Come funziona](docs/change-guard.md)
- **Backup** — Pianifica i salvataggi dei dispositivi, confronta le configurazioni e salva anche le impostazioni della console. [Backup della piattaforma](docs/platform-backup.md)
- **Avvisi** — Ricevi notifiche via email, Telegram, Slack, Discord, ntfy o Gotify.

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

## Installazione

Servono Docker con Compose v2 e un server che possa raggiungere l’API RouterOS sulla porta configurata, di solito 8728 per API o 8729 per API-SSL.

### Immagini Docker precompilate

Per installare la v1.0.1 su Linux AMD64 o ARM64, esegui questi comandi in una cartella vuota.

```bash
curl -fLO https://raw.githubusercontent.com/Alexmen97/mikrotik-control-center/v1.0.1/docker-compose.ghcr.yml
curl -fLo .env https://raw.githubusercontent.com/Alexmen97/mikrotik-control-center/v1.0.1/.env.example
```

Personalizza le password e il token come indicato al punto 2 qui sotto e aggiungi `MTM_TAG=1.0.1` al file `.env`. Per seguire la versione stabile più recente usa `MTM_TAG=latest`.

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

2. Apri `.env` e imposta valori personali per `DB_PASSWORD`, `INFLUXDB_TOKEN` e `INFLUXDB_ADMIN_PASSWORD`. Se accedi da un altro computer, imposta anche `CORS_ORIGIN` con l’indirizzo HTTPS della console. [Guida alla configurazione](docs/configuration.md)

3. Compila e avvia i servizi dai sorgenti locali.

   ```bash
   docker compose -f docker-compose.yml up -d --build
   docker compose -f docker-compose.yml ps
   ```

4. Apri **https://localhost** o l’indirizzo HTTPS del server. Al primo accesso usa `admin` come nome utente e password, poi scegli una nuova password e aggiungi il primo dispositivo.

## Aggiornamenti

Prima di aggiornare, fai un backup dei dati e conserva il file `.env`. Usa la stessa cartella e lo stesso nome di progetto Compose per riutilizzare i volumi esistenti. Se usi InfluxDB, mantieni in `INFLUXDB_ORG` il nome dell’organizzazione già configurata.

### Immagini precompilate

Se usi le immagini `ghcr.io/alexmen97/mikrotik-control-center-*`, la nuova cronologia Git non richiede alcuna migrazione. Nel file `.env`, usa `MTM_TAG=latest` per scaricare la versione stabile più recente oppure indica una versione precisa, come `MTM_TAG=1.0.0`. Per passare a una versione diversa con un tag fisso, aggiorna prima il valore. Consulta le [note della release](https://github.com/Alexmen97/mikrotik-control-center/releases) per eventuali modifiche alla configurazione.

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

## Licenza

Edizione modificata il 29 dicembre 2026 da **Alessandro Striano**, distribuita con [licenza GNU AGPL v3](LICENSE). MikroTik e RouterOS sono marchi di SIA MikroTīkls. Questo progetto è indipendente da MikroTik.
