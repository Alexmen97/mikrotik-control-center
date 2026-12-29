# Polling e scalabilità {#polling-and-scaling}

[← Indice della documentazione](README.md)

Come funziona il poller, come dire se sta mantenendo in alto, e cosa cambiare quando non è.

## Il modello {#the-model}

Ogni dispositivo è inquinato su tre cadenze, spedito attraverso code di backup Redis:

| Polloncino | Predefinito | Collezioni |
|---|---|---|
| Veloce. | 30. | Traffico di interfaccia, risorse, client, stato |
| Logs | 60 | Eventi di log del dispositivo |
| Piano. | 5 min | Interfacce, VLAN, informazioni di sistema, wireless, STP |

Gli intervalli sono impostati in **Impostazioni → Polling** (le impostazioni predefinite sopra), e un sito o un singolo dispositivo possono sovrascriverli, insieme alla scansione MAC, alle istantanee di configurazione e se i backup includono password e chiavi (#261). Le vincite più specifiche: l'impostazione di un dispositivo, poi il suo sito, poi quello globale. Un sito dietro un link lento o misurato può essere inquinato delicatamente senza rallentare il resto.

- **Un sito:** Siti → il pulsante di modifica del sito → **Polling e backup**. Questo è il solito posto: i dispositivi dietro lo stesso link lento sono normalmente nello stesso sito.
- **Un dispositivo:** per la strana uscita (un'unità su un link di backup LTE, ad esempio), **Modifica dispositivo → Avanzato: inquinamento e backup**, che mostra ogni valore in vigore e da dove viene. Le stesse impostazioni sono nella scheda Panoramica del dispositivo, in una scheda **Polling e backup** che elenca ogni valore e se proviene da questo dispositivo, il suo sito o l'impostazione globale. **Modifica** funziona come dettagli fisici: tick **set per questo dispositivo** su quelli da cambiare, quindi **Salva** o **Annullamento**.

Gli override prendono un amministratore dei dispositivi o l'amministratore del sito. Prima di 0.51.0 gli intervalli globali in Impostazioni sono stati salvati ma mai utilizzati: i sondaggi hanno eseguito ogni 30 secondi, 5 minuti e 1 minuto qualsiasi cosa abbiano detto.

Tutto ciò che dipende dalla cadenza segue il proprio dispositivo: un dispositivo conta come stantio dopo tre sondaggi rapidi mancati (almeno 3 minuti), i collegamenti topologici sono calati dopo quattro sondaggi lenti mancati (almeno 20 minuti), e la headroom aggiunge il proprio tasso veloce-poll di ogni dispositivo.

Il tasso di incidenza non è il tasso di connessione. I lavoratori elaborano lavori con una limitata convalutazione, quindi ciò che conta è se si drenano più velocemente di quanto il programma si riempia.

## Dove va il tempo di un sondaggio {#where-a-polls-time-goes}

**Impostazioni → Polling → Dove va il tempo di un sondaggio veloce** divide un sondaggio veloce in tre parti (#301):

- **Collegamento**: il handshake TCP, il handshake TLS (una firma RSA sulla CPU del router) e il login. Alcuni viaggi rotondi, quindi su un link lento questo è spesso la maggior parte del sondaggio.
- **Attendere sul dispositivo**: i viaggi rotondi per le letture, e il router rispondendoli.
- **Database e elaborazione**: tutto su questo server.

Mostra le medie dei dispositivi, e sotto di loro la **sondaggi veloci più lenti**, ogni dispositivo con la propria divisione e una barra, quindi un sito lento può essere pinned sul suo collegamento (collegamento e attesa lungo), il suo router (aspettando lungo su un collegamento veloce) o questo server (la parte grigia). Hover un sondaggio fallito per il suo errore.

Sotto di loro, **Questo server, dura 15 secondi** dice quanto tempo il ciclo dell'evento è stato bloccato al massimo, e quante domande sono state tenute in attesa di una connessione del database in una sola volta (#442). Si gira ambra da 2 secondi bloccati o 10 domande in attesa: ogni sondaggio in esecuzione allora è più lento del suo dispositivo, e una lunga stalla spinge sondaggi oltre il loro limite di tempo. La stessa lettura è registrata come una linea `[Load]` nel registro di backend quando attraversa quei segni, quindi una stalla in un dato momento può essere abbinata a ciò che altro stava correndo.

## Sessioni tenute aperte tra sondaggi {#sessions-kept-open-between-polls}

Misurata sulla rete di riferimento, il collegamento ha richiesto 150 a 300 ms per sondaggio su una LAN, contro 3 a 25 ms per i comandi, e oltre una WAN ciascuna delle sue escursioni rotonde aggiunge la latenza del link. Un dispositivo lo paga su ogni sondaggio veloce, log e lento.

**Impostazioni → Polling → Tenere le sessioni aperte tra sondaggi** mantiene una sessione API aperta per dispositivo e lo riutilizza. È **off by default**: sessioni di lunga durata ad ogni dispositivo sono un cambiamento nel modo in cui la console si comporta sulla rete, quindi è per voi di accendere. Quando è su:

- un dispositivo ha fino a tre sessioni, una per i sondaggi veloci, log e lenti (corrono su code separate e spesso allo stesso momento);
- una sessione viene riutilizzata solo mentre è sana e l'indirizzo del dispositivo, la porta, il login e TLS l'impostazione sono invariate; qualsiasi errore o timeout lo chiude piuttosto che consegnarlo, e un sondaggio che trova la sua sessione occupato si collega da solo;
- il numero di serie viene ricontrollato ogni dieci minuti su una sessione riutilizzata;
- sessioni inattivo per undici minuti sono chiuse, e il mangime TCP li tiene aperti attraverso NAT e firewall tra sondaggi;
- spegnerlo chiude le sessioni aperte al prossimo sondaggio di ogni dispositivo.

Sulla rete di riferimento ha preso sondaggi veloci da circa 800 ms a 100 a 400 ms; ciò che rimane è la raccolta stessa.

I sondaggi lenti non aspettano più la scansione della console ARP (si riempie di indirizzi per i vicini che non pubblicizzano nessuno). Una volta scadeva sul programma del sondaggio lento, quindi ogni sondaggio lento di ogni dispositivo ha aspettato fino a 12 secondi per una scansione fresca; dove la scansione non può essere eseguita (Docker Desktop, o no NET_RAW) che era tutto 12. I sondaggi ora utilizzano l'ultima scansione finita mentre il prossimo corre in background. Sulla rete di riferimento un sondaggio lento è passato da 12.5 s a ben sotto un secondo.

## Reads inviate insieme {#reads-sent-together}

Un sondaggio veloce fa circa dieci letti (interfacce e i loro contatori, risorse, ARP, DHCP, il tavolo host bridge, registrazioni wireless, PoE). Una volta andavano uno dopo l'altro, ciascuno in attesa dell'ultimo a rispondere: dieci viaggi rotondi. Ora vengono inviate insieme, ognuna con il proprio tag, e le risposte vengono riordinate quando arrivano (#301). Più di una WAN che è un viaggio rotondo al posto di dieci, circa 450 ms salvati per sondaggio su un link di 50 ms. Su una LAN, dove domina il proprio lavoro del router, i dispositivi di riferimento hanno guadagnato 10 al 25%.

Solo le letture vengono inviate in questo modo, e solo all'interno di un sondaggio; una lettura che fallisce (un menu che il dispositivo non ha) fallisce da solo, come ha fatto prima, e qualsiasi risposta che non si adatta a cadere la connessione. **Impostazioni → Polling → Invia le letture insieme** lo spegne.

## Pagine che mostrano qualcosa da ogni dispositivo {#pages-that-show-something-from-every-device}

Alcune pagine mostrano ciò che solo il dispositivo può dire (server DHCP, impostazioni del flusso di traffico, partiture di sicurezza del cruscotto). Hanno usato per contattare ogni dispositivo su ogni carico. Ora mostrano l'ultima lettura da ogni dispositivo, con quando, e aggiorna le voci di età superiore a 10-15 minuti in background, otto dispositivi alla volta. Una piccola rete si accorge a malapena: la pagina aspetta un momento per quei rinfreschi. Una grande riceve subito l'ultima vista conosciuta, e si riempie come la pagina ricontrolla ogni pochi secondi mentre si aggiorna. **Rifiuti** legge di nuovo ogni dispositivo (ancora otto alla volta), e una modifica effettuata sulla pagina scende la voce cache del dispositivo
così si mostra subito (#302).

Azioni Bulk che contattano ogni dispositivo ("Controllare tutti gli aggiornamenti", "Sync all", implementando un SSID a diversi punti di accesso) anche eseguire otto dispositivi alla volta.

## Pagine su una grande rete {#pages-on-a-large-fleet}

- **Scegliere un dispositivo.** Ogni drop-down che elenca i dispositivi (Eventi, Backup, Client, le pagine dei Servizi di rete, la scheda Strumenti del dispositivo, Copia VLAN, Ospite WiFi e altri) può essere digitato in: ogni parola digitata deve apparire nel nome del dispositivo, indirizzo, sito, modello o identità, quindi "amsterdam crs" si restringe direttamente agli switch di quel sito. Freccia chiavi e Invio scegliere, Escape si chiude, e digitando sul drop-down chiuso inizia una ricerca (#304).
- **Carte da pesca** elencare i dispositivi che necessitano di attenzione prima (offline, poi altri problemi, poi aggiornamenti in sospeso) e fermarsi a dieci, con un link al resto. La striscia dei dispositivi si ferma a due file di piastrelle. Il banner di aggiornamento nomina sei dispositivi per linea e conta il resto. Le liste che possono eseguire a lungo (le cose da gestire, la capacità quando espanso, i dispositivi non inquinati di recente) tengono un'altezza fissa e una pergamena (#303).
- **Topologia** chiede un sito su una grande rete, e una pagina del dispositivo apre la sua parte della mappa ([Topologia](topology.md#one-site-or-one-device-at-a-time), #305).

## Sta tenendo il passo? {#is-it-keeping-up}

**Impostazioni → Polling**, o `GET /api/system/poller`.

Il numero da leggere è **camera da letto** — capacità di servizio divisa per richiesta:

```
arrival   sum over devices of 1 / that device's fast-poll interval
service   worker concurrency / mean poll duration
headroom  service / arrival
```

Sotto **1.0** il backlog cresce ogni ciclo e i dispositivi vanno stanti. Consolatamente al di sopra di esso, la rete è inquinata in orario.

**La camera da letto da solo non è sufficiente**, motivo per cui il backlog e la stima dello scarico si siedono accanto a esso. Descrive il flusso — se i lavoratori possono mantenere la *da qui* — ed è cieco lavorare già in coda. Un headroom sano accanto a un grande backlog significa capacità è eccellente, ma si sta ancora lavorando attraverso una coda.

Un singolo `status` riassume tutto: `ok`, `draining`, o `saturated`.

## Quali dispositivi sono mancati {#which-devices-are-being-missed}

La stessa pagina elenca i dispositivi non inquinati di recente, e distingue due stati che sembrano identici dall'esterno:

- **non tentato di recente** — il poller non l'ha raggiunto
- **ha risposto con...** — è stato raggiunto e non ha risposto

`device_poll_stats` registra il tentativo e il successo separatamente per dispositivo e per tipo, con durata e ultimo errore. La loro differenza è quella distinzione.

## Tuning {#tuning}

Tutte queste sono variabili di ambiente e hanno bisogno di un riavvio del contenitore.

| Variabile | Predefinito | Effetti |
|---|---|---|
| `POLLER_CONCURRENCY` | 12 | Lavoratori per coda. La prima leva quando la testata è bassa |
| `POLLER_INTERVAL_MS` | 10000 | Tempo di pianificazione: quanto spesso controlla ciò che è dovuto. I sondaggi funzionano a intervalli propri; questo deve essere breve quanto il più breve di loro (10 s è il più breve sondaggio veloce) |
| `POLLER_JOB_TIMEOUT_MS` | 45000 | Il soffitto su un sondaggio, quindi un dispositivo morto non può contenere un lavoratore. Un sondaggio che passa oltre è annullato e la sua connessione chiusa |
| `POLLER_JOB_RETENTION_SEC` | 3600 | Quanto tempo sono i lavori finiti |
| `POLLER_JOB_RETENTION_COUNT` | 5000 | Quanti posti di lavoro finiti vengono mantenuti |
| `REDIS_MAXMEMORY` | 512. | Ceiling su Redis |

Alzi la concurrenza prima. Lunghezza gli intervalli di sondaggio secondo (in Impostazioni, o per i siti che ne hanno bisogno) — riduce la freschezza, che è la cosa che stai pagando per.

**Quando un sondaggio colpisce il limite di tempo.** Un sondaggio veloce che esegue fuori tempo conta come un sondaggio fallito (il dispositivo va offline se continua a succedere). Un sondaggio lento che esce dal tempo è semplicemente annullato; non dice nulla se il dispositivo è in su, quindi non segna mai il dispositivo offline. Qualsiasi outage aperto è chiuso dal prossimo sondaggio di successo. Prima di 0.24.37 un sondaggio che ha colpito il limite mantenuto in esecuzione dopo che era stato considerato come fallito, e quando ha finito ha segnato il dispositivo online senza chiudere l'outage che aveva aperto, in modo che il tempo di up del dispositivo continuava a cadere mentre era in su.

## Altri lavoratori {#more-workers}

Un backend esegue i sondaggi `POLLER_CONCURRENCY` alla volta. Quando la testata rimane bassa dopo l'aumento, eseguire lavoratori extra sondaggio accanto a esso (#301):

```bash
docker compose --profile workers up -d --scale poller=3
```

Ogni contenitore `poller` esegue i sondaggi `POLLER_CONCURRENCY` contemporaneamente contro gli stessi Redis e Postgres, e nient'altro: no API, nessun programma, nessun rollout firmware, report o backup, che rimangono con il backend. I loro aggiornamenti dal vivo raggiungono il browser attraverso il backend. **Impostazioni → Polling** conta tutti i lavoratori del processo (*Lavoratori: 36, in 3 processi*), e la headroom utilizza il totale. Per lasciare tutti i polling ai lavoratori, impostare `POLLER_ROLE=api` sul backend in `.env`.

| `POLLER_ROLE` | Corri |
|---|---|
| `all` (default) | La API, il programma e i lavoratori del sondaggio |
| `api` | Il API e il programma; i sondaggi vanno ai contenitori `poller` |
| `worker` | Sondaggi solo lavoratori (quali i set di servizi `poller`) |

Vale la pena sapere:

- Con le sessioni tenute aperte, sono tenute per processo, e i sondaggi di un dispositivo vanno a qualsiasi lavoratore è libero, così con diversi lavoratori meno sondaggi trovano la loro sessione aperta, e un dispositivo può tenere fino a tre sessioni per lavoratore. Un sacco di lavoratori è ancora il modo più veloce attraverso una grande rete; un dispositivo che può prendere solo alcune sessioni API è il caso di guardare.
- I lavoratori leggono i segreti del backend dal volume `app_data` (solo per leggere), e iniziano una volta che il backend è sano, quindi le sue migrazioni sono in esecuzione.
- Il pre-costruito `docker-compose.ghcr.yml` ha lo stesso servizio `poller`.

## Ridurre il lavoro stesso {#reducing-the-work-itself}

Aumentare la convalutazione cambia quanto può essere fatto in una sola volta. Spegnere un collettore cambia quanto c'è da fare, che è la leva più grande su una grande rete: ogni collettore è un giro per dispositivo per ciclo.

**Impostazioni → Polling → Collezionisti.**

| Collezionista | Cadence | Il costo di spegnerlo |
|---|---|---|
| Client collegati | rapido sondaggio | Nessun elenco client, traffico per cliente o impronte digitali |
| La scoperta del vicino | sondaggio lento | La topologia smette di aggiornarsi; nessuna scoperta automatica |
| Tronchi dei dispositivi | proprio 60s sondaggio | Nessun evento; gli avvisi di registro vanno in silenzio. La sessione è saltata completamente |
| Certificati | sondaggio lento | Nessun inventario del certificato o avvertenze di scadenza |
| DNS cache di risoluzione dei router | sondaggio veloce, router che rispondono a DNS solo | Le destinazioni, i registri del firewall e le sessioni non sono nominati dalle cache dei router |

Misurata sulla rete di riferimento, disattivando i client e i registri:

```
logs   694 ms  ->    1 ms     (returns before connecting)
fast   562 ms  ->  211 ms     (-62%)
```

Ognuno costa la funzione che alimenta, e i dati già raccolti si ferma essere rinfrescati piuttosto che scomparire — le pagine mostreranno figure che tranquillamente età. Questo è il commercio.

## Volume degli eventi {#event-volume}

Gli eventi sono linee di registro del dispositivo, e sono la tabella più grande da un ampio margine sulla maggior parte delle installazioni.

`retention_events_days` (default 30) viene applicato orariamente, eliminando in lotti in modo che una prima esecuzione su un'installazione a lungo termine non tiene serrature per la durata.

Fino a v0.24.19 che l'impostazione esisteva e non era letto da nulla, così gli eventi sono cresciuti senza limite. Se si sta aggiornando da una vecchia costruzione, aspettarsi un grande one-off eliminare sul primo ciclo di sondaggio dopo l'aggiornamento — 109,649 righe su una rete di cinque dispositivi che era in esecuzione per 36 giorni.

## Il comportamento vale la pena sapere {#behaviour-worth-knowing}

**Un dispositivo già in coda non è nuovamente inciso.** Deduplication è per lavoro id, quindi un backlog non può mescolare: un sondaggio eccezionale per dispositivo e tipo, comunque a lungo aspetta.

**I sondaggi periodici non sono ricuciti nel lavoro.** Il programma *è* la retry — un dispositivo che non ha risposto è improbabile rispondere un secondo più tardi, e una retry occupa un lavoratore il resto dei dispositivi ha bisogno.

**I sondaggi in coda di Stale vengono scartati**, all'avvio e ogni cinque minuti. Un sondaggio periodico che ha atteso più a lungo della propria cadenza non vale nulla: in esecuzione produce una lettura del ciclo successivo sarebbe comunque necessario. Lo scarto è sicuro proprio perché il lavoro è periodico — il programma riemerge entro un intervallo.

**La storia del lavoro è legata.** Redis funziona con `noeviction`X piuttosto che una politica LRU di proposito: le serrature di lavoro di BullMQ e le chiavi di controllo bloccate portano TTL, e sfrattando una causa di elaborazione duplicata o una tempesta di lavoro stallato. Un soffitto di memoria protegge l'host; la ritenzione mantiene l'utilizzo molto sotto di esso.

## Cancellare un backlog {#clearing-a-backlog}

**Impostazioni → Inquinamento → Cancella coda**, o `POST /api/system/poller/drain`.

Niente e' perso. Il programmatore ri-enqueues tutto ciò che è ancora dovuto sulla sua prossima zecca, quindi il costo è al massimo un intervallo di freschezza.

## Lavoro programmato e fusi orari {#scheduled-work-and-timezones}

Le attività programmate vengono valutate nella zona temporale impostata sotto **Impostazioni → Generale**, non nel contenitore. Il contenitore corre UTC, quindi senza questo non impostato di backup per 02:00 avrebbe fuoco alle 02:00 UTC ovunque tu sia — e il giorno sbagliato abbastanza a est.
