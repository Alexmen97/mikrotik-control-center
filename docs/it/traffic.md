# Analisi del traffico {#traffic-analytics}

Traffico per-cliente e per-applicazione, da un collezionista NetFlow costruito nella piattaforma.

## Il collezionista {#the-collector}

La piattaforma ascolta per **NetFlow v9 e IPFIX su UDP 2055**. Non c'è nessun collettore esterno da eseguire. Indicare l'esportatore di un dispositivo all'indirizzo della piattaforma e i flussi iniziano ad arrivare. Accetta gli esportatori IPv4 e IPv6 sulla stessa porta in cui il kernel dell'host ha IPv6, e IPv4 solo dove non lo fa. Un dispositivo che esporta su IPv6 è riconosciuto dal suo indirizzo IPv6, tuttavia l'indirizzo è stato scritto quando il dispositivo è stato aggiunto.

Come vengono contati i flussi:

- **Deduplicazione.** Un flusso che attraversa due router gestiti viene esportato due volte. È contato una volta.
- **Gli esportatori sono identificati dall'indirizzo sorgente.** A flusso viene preso come proveniente dal dispositivo gestito che possiede il suo indirizzo sorgente (il suo indirizzo di gestione o qualsiasi indirizzo su di esso).
- Gli indirizzi di flusso **I client sono abbinati all'interno del sito dell'esportatore.** A sono abbinati ai client visti nello stesso sito del dispositivo di esportazione, e il traffico viene memorizzato con quel sito. Due client che utilizzano 192.168.88.0/24 non hanno mai mescolato il loro traffico.

### Flussi da esportatori non identificati {#flows-from-unidentified-exporters}

Se NAT si trova tra i router e la piattaforma (comune con Docker Desktop, o un router che esporta attraverso un firewall), i flussi arrivano dall'indirizzo del gateway NAT invece del router e non corrispondono a nessun dispositivo. NetFlow non ha alcuna autenticazione, quindi l'assunzione di flussi da indirizzi che non sono dispositivi gestiti consente di raggiungere UDP 2055 invio di dati di traffico.

Questo è controllato da **Accetti i flussi da esportatori non identificati** su **Servizi di rete → NetFlow** (solo amministratori dei dispositivi):

- **Fuori!** (il default per le nuove installazioni): tali flussi vengono rifiutati, e la pagina elenca gli indirizzi rifiutati così il traffico mancante non è un mistero.
- **Su**: sono accettati, ma solo da indirizzi privati, CGNAT, link-local o loopback, dove sarebbe un gateway NAT di fronte alla piattaforma. I flussi da un indirizzo pubblico sono sempre rifiutati, e la pagina lo dice; vedere uno significa che il collettore è raggiungibile dall'esterno della rete (vedere [Esposizione della rete](configuration.md#network-exposure)).

Un esportatore non identificato non può dire a quale sito appartiene, quindi i suoi flussi sono abbinati a un cliente solo quando l'indirizzo esiste in esattamente un sito. Con un unico sito sempre il caso. Se gli stessi indirizzi sono in uso in più di un sito, questi flussi sono contati solo nella vista di tutti i siti.

Installa da prima 0.24.47 mantenere l'impostazione che avevano, che era su.

Con l'accettare, un router dietro NAT è solitamente ancora riconosciuto da quando è stato avviato: ogni pacchetto NetFlow porta quel tempo, e la polling lo registra per ogni dispositivo. I suoi flussi vengono poi contati sotto il proprio nome e sito, come se provenissero dal suo indirizzo. Due router che si sono avviati entro 10 secondi l'uno dall'altro rimangono non identificati.

**Servizi di rete → NetFlow** configura gli esportatori e il collezionista.

## Che cosa mostra {#what-it-shows}

| Vista | Risposte |
|---|---|
| **Top Talkers** | Quali client utilizzano di più, oltre 1h → 30d |
| **Ripartizione delle domande** | HTTPS, QUIC, DNS, SSH, e-mail, WireGuard e altri, per porta e protocollo; fare clic su uno per vedere chi lo sta usando |
| **Storia per cliente** | Che cosa un cliente ha fatto nel tempo |
| **Serie di tempo** | Attraverso l'intervallo selezionato |

I Top Talkers possono essere filtrati da IP, nome, MAC o fornitore, e ordinati. La selezione di un client apre la sua pagina di dettaglio — vedi [Client](clients.md).

**Non attribuito (locale)** è il traffico il cui fine locale è un indirizzo privato, CGNAT o link-local che MikroTik Control Center non può corrispondere a un cliente che conosce in quel sito, come un host che non ha visto in DHCP o ARP. I download attraverso NAT sono registrati quando arrivano sulla WAN, indirizzati al router, e sono contati per il client LAN dalla destinazione post-NAT, quindi lasciate `nat-dst-address` nelle impostazioni IPFIX del router (**IP > Flusso di traffico > IPFIX**X; è su per impostazione predefinita). Prima di prima 1.0.32 e 1.1.0 -rc.4, un router il cui WAN l'indirizzo è di per sé privato (dietro
un modem ISP o CGNAT) aveva i suoi download contati qui invece (Discussion #486).

Gli utenti di un server VPN sul router, e gli host all'estremità di un tunnel, sono contati anche qui: i loro indirizzi sono privati, ma non sono client. Il traffico di un dispositivo gestito con Internet, come i pacchetti VPN e tunnel del router, non è affatto contato, dal momento che non è di un cliente. Prima di 1.1.4 e 1.2.0-beta.4 è stato contato qui quando l'indirizzo WAN del router era privato, quindi il traffico dell'utente VPN è stato contato due volte (Discussion #486).

Seleziona un'applicazione nel grafico o nell'elenco **Traffico per applicazione** per vedere fino a 50 client, ordinati per volume di traffico nello stesso intervallo. La pagina mostra download, upload e quota di traffico dell'applicazione (da [@azizfayziev](https://github.com/azizfayziev) #366). Seleziona un client per aprire la relativa pagina. La sezione **Altri** del grafico raggruppa più applicazioni. Per esaminarle, selezionale singolarmente nell'elenco.

### Ingrandire in un tempo {#zooming-in-on-a-time}

Per guardare in un punto, trascinalo su **Traffico di rete** o **Imballaggi in entrata** grafico (da [@ronchan44](https://github.com/ronchan44) E'... #463 ). L'intera pagina poi copre solo quella finestra: i totali, entrambi i grafici, Top Talkers, Traffic by Application e i client dietro un'applicazione, Top Destinations e i nomi hanno cercato. Una barra in alto mostra la finestra, e **Torna a** ritorna al range su cui eri. Scegliere un altro range fa lo stesso.

I grafici si ridisegnano in gradini più sottili per la finestra, fino a un minuto, in modo da poter trascinare di nuovo per restringere ulteriormente. Una finestra può durare da un minuto a 31 giorni. Una vista ingrandita non si rinfresca, poiché una finestra del passato non cambia.

Le Top Destinations e i nomi ricercati sono tenuti entro l'ora, quindi coprono ogni ora intera la finestra tocca: una finestra dalle 20:15 alle 20:45 mostra le 20:00 alle 21:00 ora. Il bar dice quali ore quando la finestra non inizia e finisce nell'ora.

### Dove va il traffico {#where-traffic-goes}

La scheda di ogni applicazione ha una seconda scheda, **Dove va**: gli indirizzi remoti che l'hanno portata, prima più affollata (#366). Sotto Top Talkers, **Principali destinazioni** fa lo stesso per tutto il traffico del sito; fare clic su uno per vedere quali client l'hanno utilizzato. In una riga del cliente, **Dove mangiare** elenca le destinazioni del cliente per l'applicazione, e una pagina del cliente ha **Dove va** sotto il suo traffico.

Ogni indirizzo è chiamato dall'organizzazione che lo possiede (Google, Telegram, Cloudflare...), con il suo paese, il numero AS e il nome inverso DNS. Gli indirizzi privati, CGNAT e multicast lo dicono invece. I nomi provengono dall'elenco [iptoasn.com](https://iptoasn.com)X (dominio pubblico): una copia è incorporata in ogni rilascio, e una nuova viene scaricata settimanale a meno che **Impostazioni → Modalità Dark Site** non lo spenga. Un'organizzazione è che possiede l'indirizzo, non sempre il servizio: un CDN come Cloudflare o Akamai porta molti siti. Il nome che il cliente ha effettivamente cercato proviene da
le fonti sotto [Nomi per indirizzi](#names-for-addresses).

Per tenerlo piccolo, ogni cliente mantiene i suoi 20 indirizzi più affollati per applicazione in ogni minuto, contati entro l'ora; il resto viene aggiunto insieme e mostrato come un totale sotto l'elenco. Viene contato solo il traffico tra un cliente e un indirizzo esterno alla rete.

Le destinazioni partono da quando la console ha iniziato a registrarle, per una nuova installazione o subito dopo l'aggiornamento che li ha aggiunti, quindi per un po 'una vista di 24 ore detiene solo le ore da allora. La lista dice poi quando è iniziata la registrazione, quindi il divario non legge come traffico mancante.

### I nomi hanno cercato (AdGuard Home e Pi-hole) {#names-looked-up-adguard-home-and-pi-hole}

NetFlow porta indirizzi, non nomi. Aggiungi i server che rispondono a DNS di un sito sotto **Impostazioni → DNS** (amministratore di rete; gli operatori dei dispositivi lo vedono in sola lettura): AdGuard Home o Pi-hole (versione 6 o versioni successive), con il sito i cui client lo utilizzano, il suo indirizzo web e il login. Aggiungete ciascuno di loro: due risolutori che condividono il carico che ciascuno vede la propria parte delle ricerche, e i conti aggiungono. **Test test** controlla l'indirizzo e effettua il login prima. MikroTik Control Center poi legge ogni registro di query ogni minuto e mantiene quanto spesso ogni cliente ha cercato ogni nome, all'ora, e quanti di quelli sono stati bloccati.

Poi l'applicazione **DNS** ha una scheda **I nomi hanno cercato**, ogni riga del cliente sotto di esso mostra che le ricerche del cliente, e la pagina del cliente ha **I nomi hanno cercato**.

I server vedono i client per indirizzo, quindi le ricerche sono abbinate ai client attraverso gli indirizzi MikroTik Control Center sa per loro in quel sito. Un cliente dietro un altro NAT, o usando un diverso risolutore, non è coperto. Le ricerche che il server si fa (Pi-hole che nomina i suoi client) non sono contate. Le password vengono memorizzate crittografate, e la modifica dell'indirizzo o la disattivazione del controllo del certificato richiede la password digitata di nuovo, quindi una salvata non viene mai inviata a un server per cui non è stata salvata. Accedi con una sola password; con due fattori su cui effettuare il login, utilizzare un'app
password dalle impostazioni di Pi-hole. I registri dei server non sono copiati, solo i conti.

**AdGuard Home come componente aggiunto Home Assistant** risponde sul proprio porta solo una volta che uno è impostato: **Impostazioni → Componenti aggiuntivi → AdGuard Home → Configurazione → Rete → Interfaccia web** (ad esempio 3001), quindi riavviare l'add-on. Con l'add-on **- Sì.** opzione su, quella porta serve HTTPS e ha bisogno dei file di certificato in `/ssl`; senza di loro l'add-on non inizia affatto, DNS incluso, quindi girare **- Sì.** fuori (Signora) HTTP, per un manager sulla stessa rete) o aggiungere i certificati prima. L'indirizzo è quindi `http://<Home Assistant address>:3001`, e il login è
un utente Home Assistant: uno separato per la console, senza diritti di amministratore, è sufficiente.

### Nomi per indirizzi {#names-for-addresses}

Destinazioni, [Log del firewall](firewall-events.md) (con nomi su) e Sessioni mostrano il nome dietro un indirizzo, dalla migliore fonte c'è:

1. **AdGuard Home's risposte:** AdGuard registra gli indirizzi con cui ogni nome ha risposto, quindi una destinazione ottiene il dominio richiesto dal client (`www.youtube.com` piuttosto che solo Google). Il buco non registra le risposte.
2. **cache Routers' DNS:** un router che risponde a DNS per la sua rete (**IP > DNS > Consentire richieste remote**) detiene i nomi risolti e i loro indirizzi. MikroTik Control Center legge la cache di quei router ogni sondaggio veloce e nomina ogni indirizzo dal nome che è stato chiesto, seguendo CNAMEs (`www.netflix.com`, non `ftl-www.netflix.com`). Questo copre Pi-hole, o qualsiasi risolutore che inoltra al router, ma non è per cliente. Spegnilo sotto **Impostazioni → Polling → Collezionisti**.
3. **Reverse DNS** dal proprio risolutore della console, che per una CDN spesso nomina il server piuttosto che il sito.

Un indirizzo condiviso (un CDN che serve molti siti) può portare diversi nomi; i più recenti sono mostrati. I nomi sono conservati per i giorni impostati per le lookup DNS sotto **Impostazioni → General → Retenzione dei dati**.

Con un sito selezionato, ogni vista mostra che il traffico del sito solo, e i conti limitati a siti particolari vedono solo loro. **Fonti di flusso e salute dei dati** elenca che i dispositivi di esportazione del sito troppo; i suoi pacchetti e i conti di flusso sono propri del collettore e coprono ogni sito. Gli esportatori non identificati e le fonti rifiutate non appartengono a nessun sito, quindi sono elencati solo nella vista di tutti i siti. Traffico registrato prima che 0.24.47 non ha un sito, quindi in un'installazione multi-sito appare solo nella vista all-site. In un unico sito di installazione, o qualsiasi selezione che include ogni dispositivo, nulla viene filtrato e tutto mostra (0.24.48;
0.24.47 lo nascose, e il suo filtro del sito ha anche reso le lunghe gamme abbastanza lento per tempo fuori).

La classificazione delle applicazioni è per porta e protocollo. Si identifica come un flusso *Guarda.* come, non che cosa è: nulla su 443 legge come HTTPS se o non è un browser.

Porte l'elenco incorporato non sa contare come **Altri TCP** o **Altri UDP**. I nomi delle porte aggiunti sotto **Impostazioni → Firewall Logs** ([Nomi di porta](firewall-events.md#application-and-row-colours)X) nominano anche quelli: aggiungere `udp 1198 OpenVPN` e una VPN su quella porta diventa un'applicazione del proprio, nella carta, nei suoi client e dove va, e le sue sessioni leggono il giusto giro. Un nome salvato non rinomina mai una porta l'elenco incorporato già nomi (443 soggiorni HTTPS), quindi le categorie e la loro storia non cambiano. I nuovi flussi prendono un cambiamento entro un minuto; il traffico già
registrato mantiene il nome che aveva.

Ogni grafico ricorda l'intervallo di tempo che hai scelto per l'ultima volta, in questo browser, piuttosto che tornare al suo default (#331). Questo vale anche per i grafici su pagine di dispositivo, client e porta.

## Retenzione {#retention}

Quattro impostazioni, sotto **Impostazioni → General → Retenzione dei dati**:

| Impostazione | Predefinito | Descrizione |
|---|---|---|
| `netflow_retention_days` | 30 | Serie di tempo per-client (un minuto di dettaglio) |
| `netflow_daily_retention_days` | 365 | Rulli giornalieri per-cliente |
| `retention_destinations_days` | 7 | Dove il traffico va: per cliente, applicazione e indirizzo remoto, per ora |
| `retention_dns_days` | 7 | Lookup conta e risponde da AdGuard Home e Pi-hole, e nomi da router' DNS caches |

I dischi di flusso sono quelli ingombranti; i rollup giornalieri sono piccoli e sono da che cosa le gamme più lunghe sono disegnate. Aumentare il primo è il cambiamento costoso.

## Uso del proxy {#proxy-usage}

Se un router esegue un proxy in un contenitore RouterOS (3proxy, per esempio) che scrive il suo log di accesso come JSON al registro del dispositivo, il cruscotto mostra una scheda **Uso del proxy**. Si posiziona il più trafficato **Client**, autenticato **Utenti**, **Destinazioni**, e **Denied** tenta oltre 1 ora, 24 ore, 7 giorni o 30 giorni, con un selettore quando c'è più di un proxy. Fare clic su una riga apre le linee corrispondenti nella pagina Eventi.

Le linee sono lette dal registro che la console già raccoglie, sotto gli argomenti `container,info,debug`, quindi nulla funziona in più sul dispositivo. La carta appare solo una volta che tali linee esistono. I record parsed sono conservati per i giorni **Ritenzione del registro di proxy** (Impostazioni → Generali, 30 per impostazione predefinita). Al primo avviamento dopo l'aggiornamento, gli eventi esistenti vengono scansionati una volta per le linee proxy.

`GET /api/proxy/top?by=client|user|destination|denied&range=1h|24h|7d|30d` e `GET /api/proxy/sources` servono la carta. Contribuito da thanhtrung5763 in #177.

Le classifiche 24h, 7d e 30d leggono un rollup oraria (`proxy_usage_hourly`, una riga all'ora, dispositivo, proxy, porta, client/user/destination e peer) che viene aggiornato come i registri arrivano, quindi rimangono veloci ma molte connessioni vengono memorizzate; **1 )** legge le connessioni memorizzate ed è esatto al minuto. Il rollup inizia all'ora contenente *ora meno la gamma*, quindi una gamma può raggiungere fino a un'ora più indietro. E 'costruito dalle connessioni memorizzate in background dopo il primo avvio dopo un aggiornamento, quindi l'avvio non è tenuto in su (fino a quando non finisce, la scheda legge direttamente le connessioni memorizzate; l'elenco delle istanze è riempito l'elenco delle istanze
allo stesso modo), e le ultime 48 ore sono ricomputate una volta al giorno per riparare qualsiasi deriva. Per tornare alla lettura delle connessioni memorizzate, impostare l'impostazione app `proxy_usage_rollup` a `false`.

## Se non vengono visualizzati dati {#if-no-data-appears}

1. Il collettore è abilitato? `netflow_enabled`X in **Impostazioni impostazioni**.
2. UDP 2055 è raggiungibile dal dispositivo? La piattaforma deve essere raggiungibile *da* il router, che non è la stessa direzione della connessione API.
3. L'esportatore corrisponde a un dispositivo noto? Se i flussi arrivano da un indirizzo la piattaforma non può corrispondere, vengono rifiutati a meno che **Accetti i flussi da esportatori non identificati** non sia attiva, e sempre da un indirizzo pubblico. La pagina NetFlow elenca le fonti rifiutate e perché.
