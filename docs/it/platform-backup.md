# Backup di MikroTik Control Center {#backing-up-mikrotik-control-center}

**Impostazioni → Backup & Ripristino** (fleet admins; gli operatori dei dispositivi lo vedono in sola lettura) MikroTik Control Center stesso, in modo da poterlo ripristinare dopo un errore o spostarlo in un nuovo server. Questo è separato da [backup del dispositivo](backups.md), che supporta i router e gli switch.

## Che cosa contiene un backup {#what-a-backup-holds}

Scegli uno dei due tipi ogni volta, e per il programma:

| Tipo... | Regime | Dimensione |
|---|---|---|
| **Configurazione** | Dispositivi e loro memorizzati login, siti, utenti e ruoli, gettoni API, impostazioni, regole di avviso e canali, webhook, reportage, finestre di manutenzione, modelli di comando e configurazione, programmi di comando, segreti, tag, mirror firmware, risultati respinti, [certificato del dispositivo](certificates.md) CA e iscrizioni, layout topologia, zone firewall e sorgenti DNS | Piccolo |
| **Configurazione + database** | Tutto nel database, storia inclusa: eventi, client, storia del cambiamento, outages, registro di audit e così via | Più grande, a seconda della ritenzione |

Una configurazione + backup del database può ancora essere ripristinata solo come configurazione.

Né il tipo include:

- **Configurare i backup dei dispositivi.** I file vivono sul volume `backups_data` e renderebbero ogni backup della piattaforma grande come tutti loro insieme. Un backup di configurazione + database contiene l'elenco di essi, quindi copiare quel volume anche quando si spostano i server e ritornano come erano.
- **Metrica.** La serie temporale di InfluxDB (grafi di interfaccia, cronologia delle risorse) non sono incluse. Si ricostruiscono mentre il poller corre.
- **Il certificato TLS.** E' sul volume `certs_data`; installarlo di nuovo su un nuovo server.

## Crittografia e passphrase {#encryption-and-the-passphrase}

Ogni backup viene crittografato con una passphrase di almeno 12 caratteri ( AES -256- GCM, con la chiave derivata da scrypt). Il backup detiene anche la chiave di crittografia della console, quindi i login del dispositivo memorizzati, le password SMTP e altri segreti ripristinano su qualsiasi server, non solo quello che l'ha fatto.

Questo rende la passphrase l'unica cosa che protegge quei login. Scegli una lunga e tienila da qualche parte diversa dal server: **un backup non può essere aperto senza di esso, e non c'è recupero.**

Una passphrase sbagliata viene rifiutata subito. Un file danneggiato o alterato non riesce a ripristinare con nulla cambiato.

## Indietro ora {#backing-up-now}

Scegliere il tipo, dare un passphrase (o utilizzare il programma salvato uno), spuntare qualsiasi destinazione per copiarlo a, e fare clic **Indietro ora**. Il backup viene eseguito in background e viene visualizzato nell'elenco quando è finito. Scaricalo dall'elenco con il pulsante download.

## Il programma {#the-schedule}

Accendere **Indietro automaticamente** e scegliere:

- **Quanto spesso**: ogni giorno, settimanale (su un giorno scelto) o mensile (su un giorno da 1 a 28).
- **Tempo**: nel fuso orario dell'app (Impostazioni → Generali).
- **Cosa?**: configurazione, o configurazione + database.
- **Continua**: quanti backup rimangono su questo server. Quelli più vecchi vengono eliminati dopo ogni backup. Questo conta backup manuali e programmati insieme.
- **Invia a**: le destinazioni per copiare ogni backup.
- **Passphrase** : salvato crittografato sul server in modo che il programma possa funzionare incustodito.

Se un backup programmato non riesce, o una destinazione lo rifiuta, gli incendi di avviso **Il backup della piattaforma è fallito** (su di default; vedi [Avvisi](alerting.md)).

## Destinazioni {#destinations}

Ogni backup viene mantenuto su questo server, nel volume `backups_data`. Un backup sullo stesso server non sopravvive a perdere il server, quindi aggiungi almeno una destinazione che è da qualche altra parte. Ognuno ha il proprio numero **Continua**, e **Test test** scrive e rimuove un piccolo file per dimostrare il funzionamento delle impostazioni.

| Tipologia | Impostazioni impostazioni | Osservazioni |
|---|---|---|
| **S3 compatibile** | Endpoint, regione, bucket, cartella opzionale, chiave di accesso, chiave segreta | AWS S3, Backblaze B2, Wasabi, Cloudflare R2, MinIO. Accendere **percorso-stile indirizzamento** per MinIO e la maggior parte dell'immagazzinamento self-hosting |
| **SFTP** | Host, porta, nome utente, cartella, password o chiave privata | La chiave host del server viene salvata la prima volta che si collega, e i caricamenti vengono rifiutati se cambia. Se il server è davvero cambiato, modifica la destinazione, fai clic su **Lascia perdere.** accanto alla chiave salvata, inserisci nuovamente la password o la chiave privata e prova |
| **Email** | Un canale di avviso e-mail per inviare con, e destinatari | Utilizza il server SMTP di quel canale, con i certificati TLS controllati. I backup oltre 20 MB sono rifiutati, quindi usa e-mail per i backup di configurazione e S3 o SFTP per il database |

Per S3, la chiave di accesso ha bisogno di permesso di mettere, elencare ed eliminare oggetti nel bucket. I vecchi backup vengono rimossi solo dai file di nome `mtm-backup-…`, quindi un bucket condiviso o una cartella è sicuro.

Un login salvato appartiene al server per cui è stato inserito. Modificare il punto finale, host, porta o chiave host salvata chiede di nuovo la password o la chiave.

## Restauro {#restoring}

Ripristinare un backup dall'elenco o fare clic su **Ripristinare da un file...** per caricarne uno (ad esempio su un nuovo server). Inserire la passphrase, fare clic su **Controllare il passphrase**, scegliere cosa ripristinare, e digitare `RESTORE` per confermare.

| Modalità | Cosa succede? |
|---|---|
| **Solo configurazione** | I dispositivi, gli utenti, le impostazioni e il resto della configurazione vengono sostituiti con il backup. La cronologia viene mantenuta per i dispositivi che sono nel backup. I dispositivi che non sono nel backup vengono rimossi, con la loro storia |
| **Tutto** | L'intero database viene sostituito con il backup, la cronologia inclusa. Solo per la configurazione + backup del database. MikroTik Centro di controllo a un nuovo server |

### Vedere che cosa cambierebbe un ripristino {#seeing-what-a-restore-would-change}

Dopo **Controllare il passphrase**, **Confronta con questo server** legge il backup e elenca ciò che il ripristino cambierebbe qui, senza cambiare nulla:

- per ogni tipo di configurazione (dispositivi, utenti, impostazioni, regole di avviso e così via), quante voci il ripristino sarebbe **Aggiungi**, **rimuovere** e **cambiamento**, e che; fare clic su una linea per vederle, con i campi che differiscono;
- per un restauro **Tutto**, che i tavoli di storia cambierebbero la dimensione (eventi, client...).

Solo quello che qualcuno ha configurato conta. I timestamp, e il polling di stato continua fino ad oggi (stato di un dispositivo, versione RouterOS, salute, vista ultima), sono lasciati fuori, o ogni dispositivo sarebbe sempre diverso. Le password e altri segreti vengono confrontati dopo la decrittazione e segnalati come "(secret)", mai mostrato.

E 'anche un modo per controllare un backup è completo: confrontare uno fatto un momento fa e dovrebbe corrispondere. Ogni spinta esegue lo stesso controllo in CI: un backup di un database di test viene confrontato, ripristinato entrambi i modi, e ripristinato sotto una chiave di crittografia diversa, e deve tornare identico.

Allora:

1. Lo stato attuale è sostenuto prima, con la passphrase è entrato, in modo da poter tornare indietro. Questi mostrano come **Ripristino pre** nella lista; gli ultimi tre sono tenuti.
2. MikroTik Control Center si ferma: l'API risponde a "ristorazione" e soste di polling.
3. Il backup viene ripristinato in una transazione del database. Se qualcosa va storto, niente è cambiato.
4. I segreti archiviati vengono ri-crittografati con la chiave di questo server.
5. MikroTik Centro di controllo riavvia e tutti si firmano di nuovo.

Un ripristino li lascia come sono su questo server: il programma di backup della piattaforma, le destinazioni e l'elenco di backup, i file di backup di configurazione del dispositivo e le metriche.

Un backup realizzato da una versione più recente di MikroTik Control Center non può essere ripristinato. Aggiornamento prima. Un backup da una versione precedente ripristina bene.

### Trasferirsi a un nuovo server {#moving-to-a-new-server}

1. Sul vecchio server, fare un backup **Configurazione + database** e scaricarlo.
2. Installa il MikroTik Control Center sul nuovo server, accedi con l'account di amministratore di prima corsa e modifica la password quando richiesto. Il ripristino sostituisce comunque quel conto.
3. Vai a **Impostazioni → Backup & Ripristino**, fare clic su **Ripristinare da un file...**, e ripristinare con **Tutto**.
4. Accedi con il tuo solito account. Gli utenti, i dispositivi e le impostazioni sono come erano.
5. Copiare il volume `backups_data` anche se si desidera che il dispositivo configura i backup, e installare il certificato TLS se si utilizza il proprio.

Il nuovo server può mantenere la propria chiave di crittografia; i segreti ripristinati sono ri-crittografati con esso.

## Backup manuale {#backing-up-by-hand}

Dopo la [migrazione](configuration.md#postgres-upgrade) usa il nome effettivo del database. Con il Compose della v1.0.2 la variabile `POSTGRES_DB` conserva il valore precedente. Prima della migrazione usa il nome originale. Per le installazioni dai sorgenti sostituisci `docker-compose.ghcr.yml` con `docker-compose.yml`.

| Cosa salvare | Dove trovarlo |
|---|---|
| Database dopo la migrazione | `docker compose -f docker-compose.ghcr.yml exec -T postgres pg_dump -U mikrotik mikrotik_control_center > backup.sql` |
| Chiave di cifratura | Volume `app_data` (`secrets.json`) oppure `ENCRYPTION_KEY` |
| Backup dei dispositivi | Volume `backups_data` |
| Certificato TLS | Volume `certs_data` |

Conserva la chiave **separatamente** dal file SQL. Chi possiede entrambi può leggere le credenziali dei dispositivi gestiti. Per il ripristino recupera tutti e quattro gli elementi e rendi disponibile la chiave prima di avviare la console.
