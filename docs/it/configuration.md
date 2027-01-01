# Configurazione

[← Indice della documentazione](README.md)

## Variabili d'ambiente {#environment-variables}

Imposta le variabili in `.env` nella radice del progetto. Per applicare le modifiche riavvia il container.

| Variabile | Valore predefinito | Descrizione |
|---|---|---|
| `JWT_SECRET` | *generato e salvato automaticamente* | Firma i token di sessione. Puoi scegliere un valore personalizzato. |
| `ENCRYPTION_KEY` | *generata e salvata automaticamente* | Cifra le password dei dispositivi archiviate. Puoi scegliere una chiave personalizzata. |
| `CORS_ORIGIN` | *localhost* | Origini autorizzate a chiamare l'API dal browser, separate da virgole. **Obbligatoria in produzione.** |
| `DB_PASSWORD` | `mikrotik_secure_pw` | Password di PostgreSQL |
| `INFLUXDB_TOKEN` | `mytoken123456789` | Token amministratore di InfluxDB |
| `INFLUXDB_ORG` | `mikrotik-control-center` | Organizzazione InfluxDB. Prima di aggiornare un'installazione esistente, imposta il nome già in uso. |
| `INFLUXDB_BUCKET` | `metrics` | Bucket InfluxDB per le serie temporali |
| `INFLUXDB_ADMIN_PASSWORD` | `admin_password_123` | Password dell'interfaccia di amministrazione di InfluxDB |
| `REDIS_PASSWORD` | *nessuna* | Richiede una password per Redis. Puoi impostarla o cambiarla in qualsiasi momento. |
| `PASSWORD_LOGIN` | `true` | Con `false` è consentito solo l'accesso SSO. Vedi [Accesso solo tramite SSO](sso-oidc.md#behaviour-and-safety). |
| `HTTP_PORT` | `80` | Porta dell'host per HTTP. Reindirizza a HTTPS oppure serve l'app con `TLS_MODE=proxy`. |
| `HTTPS_PORT` | `443` | Porta dell'host per HTTPS |
| `HTTPS_PROXY` | *non impostato* | URL facoltativo del proxy per `npm` e `apk` durante la compilazione delle immagini dai sorgenti |
| `ACME_DOMAIN` | *non impostato* | Nome DNS per un certificato Let's Encrypt. Vedi [Let's Encrypt](#lets-encrypt-acme). |
| `ACME_EMAIL` | *non impostato* | Indirizzo email per gli avvisi di scadenza di Let's Encrypt |
| `ACME_SERVER` | Let's Encrypt | URL di una directory ACME alternativa, ad esempio un ambiente di prova o una CA privata |
| `BIND_ADDRESS` | *tutte le interfacce* | Indirizzo dell'host su cui è esposta l'interfaccia web. Vedi [Esposizione in rete](#network-exposure). |
| `NETFLOW_BIND_ADDRESS` | *tutte le interfacce* | Indirizzo dell'host su cui è esposto il collettore NetFlow (UDP 2055) |
| `TLS_MODE` | `https` | Usa `proxy` se il tuo proxy inverso termina TLS. Vedi [Dietro un proxy inverso](#behind-a-reverse-proxy). |
| `TRUSTED_PROXIES` | *nessuno* | Indirizzo o intervallo del proxy inverso autorizzato a inoltrare l'indirizzo del client |

> Non includere mai `.env` nei commit. È già elencato in `.gitignore`.

In produzione l'unica variabile obbligatoria è `CORS_ORIGIN`. Entrambi i segreti vengono generati automaticamente in modo sicuro.

Per compilare dai sorgenti dietro un proxy di rete, imposta `HTTPS_PROXY` in `.env` (ad esempio `HTTPS_PROXY=http://proxy.example.com:3128`) ed esegui `docker compose build`. Docker passa il proxy come argomento di compilazione nei formati accettati da `npm` e `apk`. La variabile non viene impostata nei container in esecuzione. Le immagini precompilate di GHCR non richiedono questa impostazione.


## Password dei servizi interni {#internal-service-passwords}

`DB_PASSWORD`, `INFLUXDB_TOKEN`, `INFLUXDB_ADMIN_PASSWORD` e `REDIS_PASSWORD` proteggono i database. I loro di default sono pubblici, quindi imposta il tuo. Postgres, InfluxDB e Redis siedono su una rete di loro che solo il backend si unisce, senza alcuna via d'uscita, quindi niente altro può raggiungerli. Le password sono un secondo strato.

**Su una nuova installazione**, impostali in `.env` prima della prima `docker compose up -d`. I valori dell'esa sono i più facili, poiché non hanno bisogno di citare da nessuna parte:

```
openssl rand -hex 24
```

**Su un'installazione esistente**, Postgres e InfluxDB mantengono la password con cui sono stati avviati per la prima volta: leggono queste variabili solo quando il loro volume di dati è vuoto. Cambiando `.env` da solo, lascia il backend incapace di accedere. Modificare prima la password all'interno del database, poi in `.env`:

- **Postgres**:

  ```
  docker compose exec postgres psql -U mikrotik -d postgres \
    -c "ALTER USER mikrotik WITH PASSWORD 'new-password'"
  ```

  Quindi impostare `DB_PASSWORD=new-password` in `.env` ed eseguire `docker compose up -d`.

- **InfluxDB token**: creare un nuovo token all-access, metterlo in `INFLUXDB_TOKEN`, eseguire `docker compose up -d`, quindi eliminare il vecchio token:

  ```
  docker compose exec influxdb influx auth create --all-access --org mikrotik-control-center
  ```

  `influx auth list` mostra l'ID del vecchio token, e `influx auth delete --id <id>` lo rimuove.

- **Redisponibile** non memorizza alcuna password, quindi `REDIS_PASSWORD` può essere impostato o modificato in qualsiasi momento; eseguire `docker compose up -d` dopo.

Prima di 0.24.51 la password del database faceva parte di una connessione URL, quindi una password contenente `/`, `@` o `:` ha interrotto il backend dall'inizio. Ora è passato da solo.

## Primo accesso {#first-login}

Una nuova installazione ha un account, **admin** con la password **admin**. L'accesso con esso va direttamente a una pagina che chiede una nuova password (almeno 10 caratteri e al massimo 72 byte, con una lettera e un numero); nient'altro funziona fino a quando non è impostato. Il limite di 72 byte è di bcrypt: ignora tutto più a lungo, quindi una password più lunga cambiata solo alla fine accetterebbe ancora quella vecchia. La pagina di login mostra le credenziali di default solo fino ad allora. Un'installazione esistente ancora utilizzando admin/admin ottiene lo stesso prompt al suo prossimo login.

## App desktop (BETA) {#desktop-app}

**MikroTik Control Center - Companion** permette di consultare in sola lettura i dati di un server già attivo. Nelle
[release su GitHub](https://github.com/Alexmen97/mikrotik-control-center/releases) scegli la
versione del tuo server. In **Assets** scarica lo ZIP per il tuo computer e il file che
termina in `-SHA256SUMS.txt`. Gli archivi **Source code** e lo ZIP dei sorgenti servono
per compilare il software.

| Suffisso dello ZIP | Requisiti | Dopo la verifica dello ZIP |
|---|---|---|
| `-Windows-x64.zip` | Windows x64 con [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/#download) | Estrai lo ZIP e apri `MikroTik Control Center - Companion.exe`. |
| `-macOS-Universal.zip` | macOS 13 o successivo su Intel o Apple Silicon | Estrai lo ZIP sul Mac, trascina `MikroTik Control Center - Companion.app` in **Applicazioni** e aprila. |

Prima di estrarre lo ZIP, esegui `Get-FileHash .\app.zip -Algorithm SHA256` in PowerShell
o `shasum -a 256 app.zip` nel Terminale dalla cartella dei download. Sostituisci `app.zip`
con il nome del file scaricato. **Fermati se l'hash è diverso** da quello indicato per lo
stesso ZIP nel file di testo.

L'hash verifica l'integrità del file. Da solo non identifica l'autore. L'app per Windows è
priva di firma digitale. L'app per Mac ha solo una firma ad hoc. Manca la firma Developer ID
e Apple non ha notarizzato l'app. Se il sistema blocca l'apertura, lascia attive le
protezioni e usa la console web.

Scegli **Esplora la demo offline** per provare l'app senza credenziali. Per collegarti,
inserisci l'indirizzo HTTPS del server e usa il tuo account della console. Per un certificato
autofirmato, seleziona **Usa certificato locale** e verifica l'intera impronta SHA-256
con l'amministratore del server prima di scegliere **Fidati e accedi**.

## Visualizzazione del tempo {#time-display}

I tempi mostrano in formato 24 ore a meno che non si sceglie altrimenti, in **Impostazioni → Generale → Formato del tempo**.

- **Predefinizione del sistema**, per gli amministratori dei dispositivi: **24 ore su 24** (il default), **12 ore (AM/PM)**, o **Di default del browser**, che segue le impostazioni della lingua di ogni browser.
- **Il mio formato di tempo**, per ogni account, compresi quelli con il sito-scoped e SSO: segui il default del sistema, o scegli uno dei tre per te. È salvato sul tuo account, quindi ti segue ad altri browser, e cambiare il default del sistema non lo sovrascrive.

Il formato delle date segue la lingua del browser, ad esempio `Nov 1, 14:30` in inglese e `1. Nov., 14:30` in tedesco.

Questo cambia solo come vengono mostrati i tempi. Gli orari funzionano ancora nella zona temporale impostata sotto **Impostazioni → Generale**, API I tempi sono invariati, e i data del browser e i time picker mantengono il loro formato regionale.

## Aspetto {#appearance}

**Impostazioni → General → Aspetto** imposta come la console ti guarda, dalla proposta di [@kraken-XIV](https://github.com/kraken-XIV) in #329. È tenuto in questo browser, così ogni persona, e ogni browser, può avere il proprio.

- **Tema:** Light, Dark, o **Sistema**, che segue l'impostazione luminosa o scura del computer e cambia con esso. La luna e il sole nella barra superiore passano tra la luce e il buio.
- **Colore accento:** blu (di default), indigo, viola, smeraldo, teal, ambra, rosa, o il tuo colore dall'orologio arcobaleno. Pulsanti, collegamenti, schede, selezioni e highlights lo prendono. Dove un colore è troppo leggero per portare il testo bianco, la console ne usa un'ombra più scura, quindi i pulsanti rimangono leggibili. Serie di grafici, perni di mappa e colori di stato (verde, ambra, rosso) non cambiano.
- **Superfici scure:** **Slate.**, come prima, o **mezzanotte**, vicino-nero per le camere scure e gli schermi OLED.
- **Porte frontali:**   **Porte** (il default) estrae ogni porta sulla scheda Ports di un dispositivo come l'hardware guarda: RJ45 Jacks, SFP gabbie, QSFP28 e QSFP - Gabbia DDD, e gabbie rotte come le loro viuzze all'interno di un contorno di gabbia. Sui porti prendere il colore accento, con una luce di collegamento verde. **Mattonelle** riporta i quadrati verdi e rossi.
- **Grafici di traffico:** **Volume** (il default) traccia ciò che ogni punto di un grafico del traffico aggiunge, in byte e pacchetti: 4.2 GB a 19:45 è il traffico dei 15 minuti fino a 19:45 su un grafico di 24 ore. **Tasso** traccia lo stesso traffico al secondo, il modo in cui i collegamenti sono valutati: bit al secondo (Kbps, Mbps, Gbps) e pacchetti secondo (pacche). Questo vale per la pagina Traffico e l'uso del cliente e i grafici del traffico app. Il punto più recente, ancora riempiendo, è diviso per il tempo che ha coperto finora, quindi non si immerge. I totali rimangono in byte. I grafici di interfaccia erano
  già al secondo.

## Sessioni {#sessions}

Un accesso dura fino a 24 ore, ma ogni richiesta controlla l'account così com'è ora, quindi una sessione termina subito quando:

- l'utente **estrae** (solo quella sessione);
- un admin **cambia il ruolo dell'utente** o **reimposta la password** (tutte le sessioni di quell'utente, in ogni browser);
- l'utente **cambia la propria password** (tutte le altre sessioni; il browser lo hanno cambiato in soggiorni firmati);
- il conto è **cancellato**.

Il ruolo in vigore è sempre quello attuale dell'account. Le connessioni aperte in tempo reale e terminali vengono ricontrollate ogni minuto e chiuse quando la sessione è terminata, e un terminale ricontrolla l'account prima di aprire una shell. Prima di 0.24.46 una sessione ha mantenuto il suo ruolo originale e l'accesso per le sue 24 ore complete, qualsiasi cosa sia accaduto al conto.

Un amministratore che reimposta la password *proprio* da **Impostazioni → Utenti e ruoli** è firmato e si firma di nuovo con il nuovo. I gettoni API sono separati e non colpiti: revocare quelli sotto **Impostazioni → Automazione → API Token**.

## Gestione dei segreti e ripristino automatico {#secret-management-self-healing}

`JWT_SECRET` e `ENCRYPTION_KEY` vengono gestiti automaticamente in modo che una nuova installazione sia sicura per impostazione predefinita e un aggiornamento non incalli mai i dati esistenti.

- **Impostare un valore forte nell'ambiente** — questo valore viene utilizzato, e si rimane in controllo.
- **Unset, o lasciato a un valore da un file di esempio** (per `JWT_SECRET`X, qualsiasi cosa a partire `changeme`) — il backend genera un segreto forte una volta, persiste al volume `app_data`X (`SECRETS_DIR`, predefinito `/app/data`X), e lo riutilizza su ogni boot.

I segreti vivono fuori dal database deliberatamente: una discarica di database da sola non può rivelare la chiave che protegge le credenziali memorizzate all'interno di esso.

### L'aggiornamento non è innovativo {#upgrading-is-non-breaking}

L'esistente testo cifrato viene decifrato attraverso una **Rimonto chiave legacy** — compresi i precedenti di default spediti — e trasparentemente ri-critto sotto la chiave corrente da una scansione di sfondo. Non c'e' bisogno di essere reintegrati.

Ruotando il segreto JWT su una sessione di invalidità pubblica firmata con esso. Gli utenti semplicemente accedere di nuovo una volta.

### Modifica di JWT_SECRET {#changing-jwt_secret}

Impostare `JWT_SECRET` in `.env` (o cambiarlo) è trattato come una rotazione. Il segreto che la console stava usando prima, e tutti i più vecchi, continuano a lavorare per 24 ore dal primo inizio con il nuovo valore, così gli utenti firmati non sono tagliati fuori metà sessione, e poi si fermano. Vengono anche rimossi da `secrets.json`, quindi scollegati `JWT_SECRET` poi non riporta mai indietro un segreto in pensione (la console genera invece una fresca). Questo è il passo da fare se `secrets.json` può essere trapelato; prima 0.24.50 il segreto trapelato è rimasto valido. Se il vecchio segreto deve fermarsi
lavorare subito piuttosto che dopo 24 ore, anche eliminare la `retiringJwtSecrets` entrata da `secrets.json` nel volume `app_data` e riavviare il backend; tutti poi si firma di nuovo.

### Rotazione delle chiavi {#key-rotation}

**Impostazioni → Generale → Chiave di crittografia** mostra da dove proviene la chiave, un breve ID chiave (un'impronta digitale, non la chiave), e quanti valori memorizzati sono sotto la chiave corrente, sotto una chiave più vecchia, o sotto nessuna chiave la console ha.

Tutto ciò che la chiave protegge è coperto: dispositivo API e SSH password, credenziali preset, SSH chiavi private, il segreto client SSO, avvisi canali segreti (SMTP password, Telegram bot token, ntfy e Gotify gettoni, Slack e Discord webhook URLs), webhook segreti di firma e backup che contengono segreti. In ogni inizio, qualsiasi cosa ancora sotto una chiave più vecchia è ri-crittografata con quella attuale.

**Una chiave che la console ha generato** (il default, mantenuto in `app_data/secrets.json`):

1. Fare clic su **Ruotare la chiave...** e confermare. Una nuova chiave è scritta a `secrets.json` con il vecchio tenuto accanto a esso, e solo allora la console commuta. Tutto è ri-crittografato subito.
2. Quando la scheda non mostra nulla sotto una chiave precedente, fare clic su **Ritirare le chiavi più vecchie**.

**Una chiave impostata in `.env`:**

1. Mettere la nuova chiave in `ENCRYPTION_KEY` e quella vecchia in `ENCRYPTION_KEY_PREVIOUS`, quindi riavviare (`docker compose up -d`). La console ri-encrypts tutto con la nuova chiave come si inizia.
2. Quando la scheda non mostra nulla sotto una chiave più vecchia, rimuovere `ENCRYPTION_KEY_PREVIOUS` e riavviare di nuovo.

`ENCRYPTION_KEY_PREVIOUS` prende un elenco separato da virgola se si dispone di più di una vecchia chiave.

!!! danger "Modifica `ENCRYPTION_KEY` senza `ENCRYPTION_KEY_PREVIOUS`"
    Prima di 0.24.46 questo silenziosamente ha reso ogni credenziali memorizzate illeggibile. Ora la console nota all'avvio: mostra **Chiave di crittografia mancante** ad amministratori, lo registra, e rifiuta di salvare nuove credenziali, quindi nulla è scritto sotto la chiave sbagliata. Metti la chiave originale indietro (in `ENCRYPTION_KEY`X, o in `ENCRYPTION_KEY_PREVIOUS`) e riavvia, e tutto rilegge. Non rientri prima le password del dispositivo.

Lo stesso accade se la chiave viene persa con il volume `app_data`, ad esempio dopo aver spostato la console in un nuovo host con solo una discarica del database: ripristinare `secrets.json` e riavviare.

## Backup della console {#backing-up-the-manager}

**Impostazioni → Backup & Ripristino** fa i backup crittografati della console, su un programma se ti piace, e li copia a S3, SFTP o e-mail. Inoltre li ripristina, anche su un nuovo server. Vedere [Backup del MikroTik Control Center](platform-backup.md), che elenca anche cosa tenere se si preferisce eseguire il backup a mano.

## Impostazioni memorizzate nel database {#settings-stored-in-the-database}

Queste sono modificate nell'interfaccia utente Impostazioni e hanno effetto senza riavviare:

| Ambito | Impostazioni impostazioni | Documentato in |
|---|---|---|
| Cambia la guardia | `change_guard_enabled`, `change_guard_mode`, `change_guard_timeout_sec` | [Cambia la guardia](change-guard.md) |
| Integrità della configurazione | `config_health_enabled`, `config_health_interval_min` | [Cambia la guardia](change-guard.md) |
| Polling | intervallo veloce / lento / log, scansione MAC, cadenza di scansione spettrale e AP | Impostazioni → Polling |
| Configurare le snapshot | `config_snapshot_enabled`, `config_snapshot_interval_min`, `config_snapshot_retention` | Impostazioni → Generale |
| NetFlow | indirizzo collettore e porta, versione, ritenzione, client top-N | Servizi di rete → NetFlow |
| Avvisi | regole, soglie, raffreddimenti, canali | [Avvisi](alerting.md) |

### Chi vede Impostazioni {#who-sees-settings}

- **Amministrazioni** (larghezza dei dispositivi) vedere e cambiare tutto.
- **Operatori** (larghezza dei dispositivi) vedere ogni impostazione, in sola lettura, a parte lo strumento SSH Keys. Questo include avvisi, webhook e reportage, che gli operatori potrebbero cambiare prima 1.1. I segreti rimangono mascherati.
- **Osservatori**, e qualsiasi account limitato a siti particolari, vedere solo il proprio account: formato di tempo e password.

## Esposizione in rete {#network-exposure}

La console detiene le credenziali di amministratore per ogni dispositivo che gestisce, quindi tienilo lontano da internet: raggiungerlo sopra la LAN o una VPN.

Per impostazione predefinita Docker pubblica il web UI (80, 443) e il NetFlow collezionista ( UDP 2055) su **ogni** interfaccia host. **Un firewall host come ufw o firewalld non li chiude** : Docker aggiunge le proprie regole per i porti pubblicati, e il traffico a loro non raggiunge mai le catene che questi strumenti gestiscono. Su un host con un'interfaccia pubblica o DMZ, la console è raggiungibile da internet anche se ufw dice che la porta è chiuso.

Scegli uno di questi:

- **Pubblica su un indirizzo.** Set `BIND_ADDRESS` (e `NETFLOW_BIND_ADDRESS`) in `.env` all'indirizzo LAN o VPN dell'host, quindi `docker compose up -d`:

  ```
  BIND_ADDRESS=192.168.1.10
  NETFLOW_BIND_ADDRESS=192.168.1.10
  ```

  Solo quell'indirizzo ascolta. Per raggiungerlo anche su IPv6, lasciarlo unset e utilizzare l'opzione successiva invece.

- **Filtra nella catena `DOCKER-USER`.** Docker controlla questa catena prima delle proprie regole, quindi si applica ai porti pubblicati. Ad esempio, per consentire l'interfaccia utente solo da 192.168.1.0/24 e NetFlow solo dalla sottorete di gestione dei router, dove `eth0` è l'interfaccia pubblica:

  ```
  iptables -I DOCKER-USER -i eth0 -p tcp -m conntrack --ctorigdstport 443 ! -s 192.168.1.0/24 -j DROP
  iptables -I DOCKER-USER -i eth0 -p tcp -m conntrack --ctorigdstport 80 ! -s 192.168.1.0/24 -j DROP
  iptables -I DOCKER-USER -i eth0 -p udp -m conntrack --ctorigdstport 2055 ! -s 10.10.0.0/24 -j DROP
  ```

  Queste regole non sopravvivono a un riavvio da soli; salvateli come fa la vostra distribuzione (ad esempio `netfilter-persistent save`).

- **Metti l'host dietro un firewall che non controlla**, come il router di fronte a esso o un gruppo di sicurezza cloud.

NetFlow non ha alcuna autenticazione propria, in modo che qualsiasi cosa possa raggiungere UDP 2055 può inviare flussi. Il collettore accetta solo i flussi da dispositivi gestiti a meno che non si accende **Accetti i flussi da esportatori sconosciuti** (vedi [Traffico](traffic.md)), ma limitando chi può raggiungere la porta è ancora la vera protezione.

Prima di 0.24.47 non c'era alcuna impostazione di legame, e le porte sono state sempre pubblicate su ogni interfaccia.

## Indurimento del contenitore {#container-hardening}

Da 0.24.51 i contenitori funzionano con meno:

- **back-end**: ogni funzionalità Linux è calata tranne `NET_RAW` (scoperta del server ARP), un filesystem root di sola lettura e un utente non-root che possiede solo le sue directory di dati. Può scrivere i suoi volumi e `/tmp`, e nient'altro.
- **Nginx**: solo le capacità che utilizza, e un filesystem root di sola lettura.
- **Postgres, Redis, InfluxDB**: solo sulla rete interna.
- **Logs** da ogni contenitore ruotare a 10 MB, cinque file ciascuno.

I contenitori non impostano `no-new-privileges`. Su Ubuntu con AppArmor li ferma a partire da tutti: il primo comando nel contenitore non riesce a "operazione non consentita". 0.24.51 lo imposta, e su tali host l'aggiornamento ha lasciato i database di riavvio; 0.24.52 lo rimuove.

## TLS {#tls}

Un certificato autofirmato viene generato in prima esecuzione. Sostituiscilo sotto **Impostazioni → Certificato** caricando un certificato e una chiave privata, o rigenera l'auto-firmato; nginx termina TLS, raccoglie il nuovo certificato entro pochi secondi, e reindirizza HTTP a HTTPS.

Prima che 0.24.37 sia fallito con "permesso negato": il volume del certificato era di proprietà della radice e il backend funziona come utente normale. Il contenitore nginx ora consegna il volume all'utente backend (uid 100, gid 101) ad ogni inizio, che fissa anche le installazioni esistenti.

### Crittografia (ACME) {#lets-encrypt-acme}

Con un nome pubblico DNS, la console può ottenere e rinnovare il proprio certificato da Let's Encrypt (#420, contribuito da eskyuu). Indicare il nome all'host, assicurarsi che la porta 80 sia raggiungibile da internet, mantenere `TLS_MODE=https`, e inserire il nome sotto **→ Certificato → Certificato automatico HTTPS (ACME)**. L'e-mail è facoltativa, ma senza uno non si ottiene alcuna notifica di scadenza.

- Comincia in pochi secondi a risparmiare, senza riavviare. Il certificato sostituisce quello in uso, tra cui uno caricato e nginx ricarica.
- Il rinnovo viene controllato ogni 12 ore. Una richiesta fallita viene riattivata dopo un'ora, e il certificato in uso rimane fino a quando non arriva una nuova.
- **Ultimo Certbot Attempt** sulla stessa scheda mostra il risultato e l'output di Certbot, che è il posto dove guardare quando fallisce. `docker compose logs nginx` ha anche esso.
- Per spegnerlo, premere **Utilizzare i valori.env** senza `ACME_DOMAIN` in `.env`. Il certificato che ha ottenuto rimane in vigore.
- Non può funzionare con `TLS_MODE=proxy`; lì, utilizzare i certificati propri del proxy.

Le stesse impostazioni possono provenire da `.env`: `ACME_DOMAIN`, `ACME_EMAIL` e `ACME_SERVER` (lavello significa Let's Encrypt). Le impostazioni salvate nella pagina vincono su `.env`, e **Utilizzare i valori.env** li rilascia. Quando tutti e tre sono impostati in `.env`, si vince e la pagina è in sola lettura.

**Staging o un server privato ACME.** Imposta la sua directory URL. Se il proprio certificato HTTPS viene da una CA privata, incollare che CA sotto **ACME Server CA Bundle**. Il bundle sostituisce il solito negozio di fiducia di Certbot, quindi includere ogni CA di cui il server ha bisogno; rimuoverlo torna al solito. I controlli dei certificati rimangono in entrambi i modi.

## Dietro un proxy inverso {#behind-a-reverse-proxy}

Se si esegue un proxy inverso (Nginx Proxy Manager, Traefik, Caddy, HAProxy) che tiene i certificati, lasciare terminare TLS e la mano normale HTTP alla console (#256). Set in `.env`:

```
TLS_MODE=proxy
TRUSTED_PROXIES=10.0.0.5
CORS_ORIGIN=https://mtm.example.com
```

Poi `docker compose up -d`.

| Variabile | Predefinito | Che cosa fa |
|---|---|---|
| `TLS_MODE` | `https` | `proxy` serve l'applicazione sopra la piana HTTP su `HTTP_PORT` invece di reindirizzarlo a HTTPS. HTTPS su `HTTPS_PORT` continua a lavorare con il proprio certificato della console. |
| `TRUSTED_PROXIES` | *Nessuno* | L'indirizzo o l'intervallo del proxy (CIDR), separato da virgola, IPv4 o IPv6. Solo le richieste di questi indirizzi possono dire chi è il client (`X-Forwarded-For`) e che il browser utilizzato HTTPS (`X-Forwarded-Proto`). |
| `CORS_ORIGIN` | | L'indirizzo che la gente digita nel browser, come il proxy lo serve. Il browser lo invia con ogni richiesta, e l'API rifiuta le origini non nella lista. |

Puntare il proxy a `http://<manager host>:<HTTP_PORT>` e attivare il supporto WebSocket: aggiornamenti dal vivo e il terminale del dispositivo viene eseguito su `/socket.io/`.

Dare al proxy un timeout di lettura di almeno 300 secondi (lo stesso della console). Molti proxy di default a 60, e un cambiamento protetto su un dispositivo lento può richiedere più tempo: su una CRS112 una mossa di bridge ha richiesto circa un minuto e mezzo di fine alla fine.

Alcuni proxy non possono aspettare così a lungo. Cloudflare si arrende dopo 100 secondi e mostra la propria pagina 502. Passare un dispositivo a API-SSL o WebFig a HTTPS può richiedere diversi minuti mentre un router più vecchio firma un certificato, quindi da 1.0.14 questi interruttori continuano sullo sfondo quando prendono più di 25 secondi, e la pagina recide il risultato quando è pronto. Altre lunghe richieste, come un cambiamento protetto su un dispositivo lento o un grande backup, hanno ancora bisogno del proxy di aspettare; dietro Cloudflare, fare quelle da un indirizzo che raggiunge la console direttamente.

**Mantenere la semplice porta HTTP solo per il proxy.** Chiunque altro che può raggiungerlo parla con la console non crittografato. Se il proxy viene eseguito sullo stesso host, `BIND_ADDRESS=127.0.0.1` mantiene entrambe le porte fuori dalla rete; altrimenti utilizzare una delle opzioni in [Esposizione della rete](#network-exposure).

**Perché `TRUSTED_PROXIES` conta.** Senza di esso ogni richiesta sembra provenire dal proxy: il registro di audit mostra l'indirizzo del proxy, e il limite di indirizzo sui tentativi di accesso conta tutti gli utenti come uno, quindi una mattina occupata o alcuni tipi possono fermare tutti a firmare per un po'. Gli intestazioni di chiunque altro sono ignorati, quindi un cliente non può pretendere di essere altrove inviando la propria `X-Forwarded-For`. Il contenitore nginx registra un avviso all'inizio se `TLS_MODE=proxy` è impostato senza di esso.

Non so da quale indirizzo arrivi il proxy? Lasciare `TRUSTED_PROXIES` unset, accedi una volta attraverso il proxy, e guardare la colonna **IP** della nuova voce sotto **Impostazioni → Log Audit**. Un proxy sullo stesso host di solito arriva dal gateway della rete Docker (come `172.18.0.1`), non `127.0.0.1`.

**Un proxy a Docker** può aderire alla rete della console invece di passare attraverso una porta pubblicato. Il suo a monte è poi `http://nginx:80`, e `TRUSTED_PROXIES` è l'indirizzo del contenitore proxy, o la gamma della rete come `172.18.0.0/16`.

**SSO** costruisce il suo indirizzo di reindirizzamento dall'host e schema il proxy forwards, quindi funziona fino a quando `TRUSTED_PROXIES` ha ragione. Se il tuo provider rifiuta ancora il callback, imposta **Base pubblica URL** nelle impostazioni SSO (vedere [SSO](sso-oidc.md)).

### Esempi {#examples}

Nginx Proxy Manager: un host proxy con lo schema `http`, l'indirizzo della console e `HTTP_PORT`, **Supporto di Websockets** su, e il certificato sulla scheda SSL.

Caddy:

```
mtm.example.com {
    reverse_proxy 10.0.0.20:80
}
```

Traefik, con il servizio nginx della console sulla rete di Traefik:

```yaml
labels:
  - traefik.enable=true
  - traefik.http.routers.mtm.rule=Host(`mtm.example.com`)
  - traefik.http.routers.mtm.entrypoints=websecure
  - traefik.http.routers.mtm.tls=true
  - traefik.http.services.mtm.loadbalancer.server.port=80
```

Caddy e Traefik inviano `X-Forwarded-For` e `X-Forwarded-Proto` e passano WebSockets per impostazione predefinita.

HAProxy:

```
frontend https-in
    bind :443 ssl crt /etc/haproxy/certs/mtm.pem
    option forwardfor
    http-request set-header X-Forwarded-Proto https
    default_backend mtm

backend mtm
    timeout server 300s
    timeout tunnel 1h
    server mtm 10.0.0.20:80
```

`option forwardfor` aggiunge `X-Forwarded-For`. HAProxy passa gli aggiornamenti WebSocket attraverso di sé; `timeout tunnel` mantiene un terminale aperto da essere tagliato dopo il timeout del server.

NetScaler (Citrix ADC): un server virtuale di bilanciamento del carico di tipo SSL con il tuo certificato, e un servizio HTTP al `HTTP_PORT` della console. I pezzi che contano qui:

```
add ns httpProfile mtm_http -webSocket ENABLED
add service mtm_svc 10.0.0.20 HTTP 80 -cip ENABLED X-Forwarded-For -svrTimeout 300
add lb vserver mtm_vs SSL 203.0.113.10 443 -httpProfileName mtm_http -cltTimeout 300
bind lb vserver mtm_vs mtm_svc
bind ssl vserver mtm_vs -certkeyName mtm_cert
add rewrite action mtm_xfp insert_http_header X-Forwarded-Proto "\"https\""
add rewrite policy mtm_xfp_pol true mtm_xfp
bind lb vserver mtm_vs -policyName mtm_xfp_pol -priority 100 -type REQUEST
```

NetScaler si connette alla console dal suo IP subnet (SNIP), non all'indirizzo del server virtuale, quindi questo è l'indirizzo per `TRUSTED_PROXIES`.

## Aggiornamenti e versioni delle immagini {#updating-and-image-versions}

Le immagini sono pubblicate a GHCR solo dopo che CI ha passato su quella commit: `ghcr.io/alexmen97/mikrotik-control-center-backend` e `…-nginx`. Ognuno è contrassegnato con la sua versione (ad esempio `1.0.0`) e `sha-<commit>`, e la più recente costruzione di ogni canale porta anche `latest` (stabile) o `beta` (vedi [Canali di rilascio](#release-channels)). Il file di composizione GHCR utilizza `MTM_TAG` da `.env`, `latest` quando non è impostato: impostalo su un tag di versione per rimanere su quella versione, o `beta` per il canale beta.

**Aggiornare il file di composizione anche, non solo le immagini.** `docker compose pull` fetches nuove immagini, ma lascia il tuo file di composizione così com'era, e alcune release aggiungono impostazioni che funzionano solo se il file di composizione li passa ai contenitori. Un'impostazione in `.env` che il file di composizione non menziona mai raggiunge il contenitore, silenziosamente. Ad esempio, `TLS_MODE` e `TRUSTED_PROXIES` ([Dietro un proxy inverso](#behind-a-reverse-proxy)) hanno bisogno del file di composizione da 0.46.0 o più tardi; con uno più vecchio, la console rimane in modalità HTTPS e un proxy di fronte a esso loops su
reindirizza. Così quando si aggiorna:

- da un checkout git: `git pull && docker compose up -d --build backend nginx`. Il file di composizione nel checkout costruisce backend e nginx stesso, quindi `docker compose pull` li salta ("Nessuna immagine da tirare") e rimangono sulla vecchia versione;
- con solo il GHCR comporre file: scaricare di nuovo `docker-compose.ghcr.yml` (mantenere la `.env`), poi `docker compose -f docker-compose.ghcr.yml pull && docker compose -f docker-compose.ghcr.yml up -d`. Senza `-f`, Docker Compose cerca invece `docker-compose.yml`.

Per verificare che sia arrivata una impostazione, chiedere al contenitore: `docker compose exec nginx printenv TLS_MODE`.

### I database durante un aggiornamento {#the-databases-during-an-update}

Un aggiornamento che cambia l'immagine Postgres, Redis o InfluxDB riavvia quel contenitore, e le note di rilascio lo dicono quando lo fa. Ognuno ottiene 60 secondi per spegnere in modo pulito prima che Docker lo fermi (il proprio default di Docker è 10), quindi un aggiornamento non taglia mai uno fuori mid-write.

Redis detiene solo la coda di lavoro della console, che si ricarica. Se il suo file di sola applicazione è danneggiato (ad esempio, il disco ha perso una scrittura in un taglio di potenza o un reset rigido), Redis si rifiuta di iniziare, e il resto della pila lo aspetta. Quindi prima che Redis cominci, il file viene controllato e se è danneggiato viene riparato con la propria `redis-check-aof --fix` di Redis, che lo taglia all'ultimo buon record. Al massimo, i lavori in coda dopo che quel punto sono persi, e sono in coda di nuovo. Il registro di Redis dice quando questo accade:

```
[mtm] Redis's append-only file was damaged. It was repaired by cutting it at the last good record; ...
```

Una copia dei file danneggiati viene conservata nel volume Redis come `appendonlydir.damaged-<time>`, i più recenti due. Una volta che tutto è bene è possibile rimuoverli: `docker compose exec redis sh -c 'rm -rf /data/appendonlydir.damaged-*'`.

### Canali di rilascio {#release-channels}

Da 1.0 ci sono due linee, e si sceglie quale si segue:

| Canale | Branch Git | Tag dell'immagine | Che cosa si ottiene |
|---|---|---|---|
| **Stabile** (default) | `main` | `:latest` | 1.1.x: solo correzioni, comprese le correzioni di sicurezza |
| **Beta** | `dev` | `:beta` | La prossima versione minore come betas (1.2.0-beta.1,...), con nuove caratteristiche come atterrare, poi i suoi candidati di rilascio (1.2.0-rc.1,...) |

Stabile è quello che si ottiene a meno che non si cambia qualcosa, e che cosa le flotte di produzione dovrebbero funzionare. Le nuove caratteristiche sono costruite su `dev` e raggiungono stabile nella prossima versione minore; le correzioni vanno a entrambi. Solo la nuova linea stabile ottiene correzioni: 1.0 finito con 1.0.46 quando 1.1.0 è stato rilasciato.

Per seguire il canale beta:

- da un checkout git: `git checkout dev`, quindi aggiornare come sopra (`git pull && docker compose up -d --build backend nginx`);
- con il GHCR comporre file: aggiungere `MTM_TAG=beta` al `.env`, quindi tirare e iniziare come sopra.

Per tornare alla stalla, `git checkout main` (o rimuovere `MTM_TAG`) e l'aggiornamento. Tornare indietro funziona solo una volta stabile ha raggiunto con la versione che si era in, perché il database è migrato in avanti, non indietro; fino ad allora, rimanere su beta o ripristinare un backup della piattaforma preso su stabile.

L'avviso di aggiornamento nell'app segue il vostro canale: un'installazione stabile viene detto circa le versioni stabili, un beta o il candidato di rilascio installa circa il prossimo su `dev`. Una versione specifica può essere pinned con il suo tag immagine (`MTM_TAG=1.1.0`, o `MTM_TAG=1.2.0-beta.1`).

Da 0.24.51 ogni immagine porta una SBOM e costruisce la provenienza, ed è firmata con [Cosegno](https://docs.sigstore.dev/) dal flusso di lavoro che l'ha costruita. Per controllare un'immagine prima di eseguirla:

```
cosign verify ghcr.io/alexmen97/mikrotik-control-center-backend:latest \
  --certificate-identity-regexp 'https://github.com/Alexmen97/mikrotik-control-center/' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

Le immagini di base e le immagini del database sono bloccate da digest, quindi un tag spostato a monte non può cambiare ciò che è costruito o eseguito fino a quando un aggiornamento non viene rivisto.


## Modalità sito web scuro {#dark-site-mode}

**Impostazioni → Modalità Dark Site** elenca ogni caratteristica che fa una richiesta a internet da solo, con dove ognuno va e che cosa smette di lavorare senza di essa. Ognuno può essere spento singolarmente. Tutti sono **su** per impostazione predefinita.

| Caratteristica | Destinazione | Quando è spento |
|---|---|---|
| Mappa e ricerca indirizzo | `*.tile.openstreetmap.org`, `nominatim.openstreetmap.org` | Nessuna mappa della posizione; gli indirizzi sono mantenuti come testo |
| Controllo aggiornamento piattaforma | `raw.githubusercontent.com` | Il cruscotto non segnala le versioni più recenti |
| Controllo aggiornamento giornaliero RouterOS | server di aggiornamento di MikroTik, contattato **da ogni dispositivo** | I dispositivi non vengono richiesti ogni giorno; il pulsante on-demand funziona ancora |
| RouterOS changelogs | `download.mikrotik.com` | Le note di rilascio non sono visualizzate |
| Scarica il database del fornitore MAC | `standards-oui.ieee.org` | L'elenco dei fornitori non è aggiornato; una copia esistente è ancora utilizzata |
| Scarica il database del proprietario IP | `iptoasn.com` | Le destinazioni di traffico sono chiamate dalla copia integrata nel rilascio, che matura fino al prossimo aggiornamento |
| Elenco delle vulnerabilità RouterOS | `services.nvd.nist.gov`, `www.cisa.gov` | La pagina Sicurezza non elenca CVE conosciuto per le versioni dei dispositivi |
| Collegamento di documentazione | `github.com` | Il pulsante di documentazione della barra superiore è nascosto |

I canali di allarme (Slack, Discord, Telegram, ntfy, webhook) e AdGuard Home non sono elencati. Essi inviano solo quando una destinazione è stata configurata, quindi lasciandoli non configurati è già l'interruttore di spegnimento.

Il controllo RouterOS giornaliero è quello che è facile da perdere quando si verifica un firewall: la richiesta viene da ogni dispositivo MikroTik, non dall'host della console.

Il database del fornitore MAC viene scaricato all'avvio quando la copia cache è più vecchia del suo intervallo di aggiornamento. Con il download off, la copia memorizzata nella cache viene utilizzata comunque vecchia. Prima di v0.24.24 un download fallito ha scartato la cache e ha lasciato le ricerche del fornitore vuoto; ora si rientra a esso.

## Aggiornamento PostgreSQL dalla v1.0.2 {#postgres-upgrade}

Dalla v1.0.4 puoi mantenere il file `docker-compose.ghcr.yml` standard della v1.0.2. Con `MTM_TAG=latest` o senza una versione fissata, bastano `pull` e `up -d`. Se hai fissato una versione precedente, imposta prima `MTM_TAG=1.0.4` in `.env`. Il backend rinomina il database in `mikrotik_control_center` sullo stesso volume. Anche i worker usano il nuovo nome ai riavvii.

1. Scarica un [backup completo](platform-backup.md) **Configurazione + database** e verifica di avere la passphrase. Conserva le chiavi, `.env` e il file Compose. Annota il nome effettivo del database prima di aggiornare. Se sei ancora sulla v1.0.2 standard, coincide con `POSTGRES_DB` del servizio PostgreSQL.
2. Mantieni la stessa cartella, lo stesso progetto Compose e i volumi originali, in particolare `postgres_data` e `app_data`. Non usare `down -v`.
3. Prevedi una breve interruzione. Chiudi i client SQL esterni. Se hai attivato i worker aggiuntivi, fermali prima con `docker compose -f docker-compose.ghcr.yml --profile workers stop poller`.
4. Per il server standard esegui questi comandi dalla cartella dell'installazione.

```bash
docker compose -f docker-compose.ghcr.yml pull
docker compose -f docker-compose.ghcr.yml up -d
```

Verifica che il backend sia attivo con `docker compose -f docker-compose.ghcr.yml ps`. Accedi e controlla siti, dispositivi e cronologia. Riavvia gli eventuali worker con il profilo e il numero di repliche precedenti. Per i sorgenti aggiornati usa `docker compose up -d --build`.

**Come viene riconosciuta l'installazione.** La procedura automatica verifica gli indirizzi standard di PostgreSQL, Redis e InfluxDB, la modalità di produzione, la password separata, il proprietario e la struttura del database. Se il database è già stato rinominato, viene riutilizzato. Per un database esterno imposta `MCC_MANAGED_DATABASE: "false"` nell'ambiente condiviso di backend e worker e mantieni il tuo `DATABASE_URL`. Per una nuova installazione usa il Compose corrente.

**Con il vecchio Compose.** Il file e la variabile `POSTGRES_DB` rimangono invariati. Il controllo `pg_isready` può registrare tentativi di connessione al vecchio nome. Il Compose corrente elimina questi messaggi. Per i [backup manuali](platform-backup.md#backing-up-by-hand) e i client esterni usa esplicitamente `mikrotik_control_center`.

**Se l'avvio si interrompe.** Controlla i log del backend e verifica i nomi con `docker compose -f docker-compose.ghcr.yml exec postgres psql -U mikrotik -d postgres -c '\l'`. Se entrambi i nomi sono presenti, se mancano entrambi o se il database precedente non è riconosciuto, controlla il volume senza cancellare nulla. Se è in uso, chiudi le connessioni residue e riavvia il backend.

**Ritorno alla v1.0.2.** Ferma backend, worker e client SQL. Se la rinomina è riuscita e il nome precedente è libero, collegati al database di manutenzione `postgres` e usa il comando seguente sostituendo `PREVIOUS_NAME` con il nome annotato. Se la rinomina non è avvenuta, salta il comando. Ripristina il vecchio Compose e la versione 1.0.2 sullo stesso volume. Verifica i dati prima di riattivare i worker.

```sql
ALTER DATABASE mikrotik_control_center RENAME TO "PREVIOUS_NAME";
```

## Correggere il controllo PostgreSQL del vecchio Compose {#postgres-healthcheck}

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

Il comando verifica lo SHA-256 dello [script](downloads/fix-postgres-healthcheck.py) e confronta le configurazioni risolte da Compose, inclusi i profili. Conserva commenti, porte e variabili. Non cambia `POSTGRES_DB`, il file `.env` o i dati. Se usi più file Compose o opzioni di progetto personalizzate, controlla prima la configurazione complessiva.

- `Backup:` indica il percorso della copia originale. Conservala in un luogo protetto.
- `Already updated` indica che il file contiene già il nuovo controllo. Se il container è ancora quello precedente, applica la modifica come descritto sotto.
- Se il comando fallisce, fermati e controlla il messaggio. Un test personalizzato, disabilitato o ambiguo richiede una verifica manuale.

Se compare `Updated services.postgres.healthcheck.test`, applica la modifica in una finestra di manutenzione. La ricreazione del container PostgreSQL può interrompere brevemente il servizio.

```bash
docker compose -f docker-compose.ghcr.yml up -d --no-deps --pull never postgres
```

Il comando usa l'immagine locale. Verifica prima di riutilizzare lo stesso progetto, lo stesso volume e lo stesso file `.env`. Compose applica anche eventuali altre modifiche in sospeso al servizio `postgres`. Non usare `down -v`.

Attendi che il servizio sia `healthy`, poi lascia passare almeno 30 secondi e controlla i nuovi log.

```bash
docker compose -f docker-compose.ghcr.yml ps postgres
docker compose -f docker-compose.ghcr.yml logs --since 30s postgres
```

Il nuovo test esegue `pg_isready -h 127.0.0.1 -U mikrotik -d postgres`. Verifica anche l'accesso alla console. Per annullare solo questa correzione, confronta la copia indicata da `Backup:` con il file attuale, ripristinala se non hai altre modifiche da conservare e ripeti il comando `up` sopra. La copia del file Compose non contiene i dati PostgreSQL.
