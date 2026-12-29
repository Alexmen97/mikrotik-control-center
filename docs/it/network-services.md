# Servizi di rete {#network-services}

DHCP, DNS, NTP, WireGuard, routing, tunnels e PPP, MLAG, logging, NetFlow e scoperta, vista attraverso la rete piuttosto che un dispositivo alla volta. **Servizi di rete → Panoramica** è una tabella di cui i dispositivi funzionano cosa: ricerca, ordina da qualsiasi servizio, e fare clic su una riga per aprire il dispositivo.

La panoramica e la vista dei dispositivi NetFlow mostrano che cosa è stata letta da ogni dispositivo e quando, rinfrescando qualcosa di più vecchio di dieci minuti in background; **Rifiuti** legge di nuovo ogni dispositivo. Su una grande rete la pagina si riempie in pochi secondi piuttosto che contattare ogni dispositivo in una sola volta (vedere [Scalatura](scaling.md#pages-that-show-something-from-every-device)).

DHCP, DNS e NTP mostrano un dispositivo alla volta, scelto nella parte superiore della pagina. Quando il sito o il gruppo selezionato ha un solo dispositivo, è scelto per voi (da [@ronchan44](https://github.com/ronchan44) E'... #464 ), e così è il router per **PPP Utenti e sessioni** quando ce n'e' solo uno.

La maggior parte di esso scrive al dispositivo (Routing, Tunnels & PPP e MLAG solo leggere). Le modifiche passano attraverso [Cambia la guardia](change-guard.md) dove potrebbero influenzare la raggiungibilità.

## DHCP {#dhcp}

Server, pool di indirizzi e locazioni, per dispositivo. Una lista di locazione mostra il primo 100; **Mostra tutto** elenca il resto.

- **Lease statiche IPv4** elenca le prenotazioni di un dispositivo: aggiungene una con **Statistiche**, rimuoverne una con il pulsante di cancellazione. Gli affitti dinamici sono sulla pagina [Client](clients.md), che conosce molto di più su ogni cliente.
- **Piscine** e **server** possono essere creati, modificati e rimossi. Quando un altro dispositivo gestito nello stesso sito già esegue un server DHCP, la pagina avverte prima di aggiungerne uno, poiché due su una rete escono gli indirizzi di clashing. I dispositivi in altri siti non sono contati. Prima di 1.1.32 e 1.2.0-beta.69 erano, quindi una configurazione multi-sito ha sempre mostrato l'avvertimento.
- Una statica **Rilegatura IPv6** è abbinata alla DUID del cliente, non al suo indirizzo MAC, e assegna un prefisso. Prima di 0.24.51 il modulo ha chiesto un indirizzo MAC, che RouterOS ha rifiutato.

Un server DHCP legato a un'interfaccia che cambia in seguito VLAN è un modo comune per distribuire gli indirizzi sul segmento sbagliato; l'elenco delle locazioni è il modo più veloce per notare.

**DHCP Uso della pool**, in cima alla pagina (e su Wireless → Panoramica), mostra quanto sia pieno ogni pool di indirizzi IPv4 attraverso la rete, letto su ogni sondaggio lento (#156): giallo dall'80%, rosso dal 95%. Una pool che si esaurisce è un fallimento tranquillo, dal momento che i client si connettono ma non ottenere indirizzo, quindi una pool quasi completa è anche elencato sul cruscotto. Pulire la gamma o accorciare il tempo di locazione.

## DNS {#dns}

La configurazione del risolutore su ogni dispositivo, più le voci statiche.

- Le voci **Statico DNS** sono gestite per dispositivo, comprese le voci regexp. Le tipologie di record sono proprie di RouterOS: A, AAAA, CNAME, MX (con preferenza), NS, TXT, SRV (con porta, priorità e peso) e FWD (per poi quel nome ad un altro server DNS). RouterOS non ha un record statico PTR. Prima di prima 0.24.51 MX, NS e SRV Gli obiettivi sono entrati nel campo sbagliato e il record non è stato creato.
- **cache flush** cancella la cache del risolutore su un dispositivo, che vale la pena di fare dopo aver cambiato un server a monte o una voce statica.
- **Server a monte DNS** sono modificati una voce alla volta (#207): digitare un indirizzo e premere Invio o incollare un elenco; × rimuove uno. Sono accettati solo gli indirizzi IP. I server DNS di un dispositivo, sotto la sua scheda **Configurazione**, funzionano allo stesso modo.
- **DNS su HTTPS (DoH)** (#468, 1.1): dare al router un server DoH URL, come `https://cloudflare-dns.com/dns-query` o `https://dns.google/dns-query`X, e invia le sue ricerche là sopra HTTPS invece che ai server a monte. Lascialo vuoto per la semplice DNS. Il router deve ancora cercare il proprio nome del server DoH, quindi mantenere un server a monte (o un record A statico per quel nome); la pagina avverte quando non c'è nè. **Verificare il certificato del server** è raccomandato: il recente RouterOS lo controlla contro le sue radici attendibili integrate, e la pagina dice quando un router non ha nessuno, in qual caso la CA del server
  il certificato deve essere importato prima o ogni ricerca fallisce.

## NTP {#ntp}

configurazione client e server. Preoccupa più attenzione di quanto di solito ottiene: un dispositivo con l'orologio sbagliato produce registri che non possono essere correlati, certificati che appaiono invalidi — vedi [Avvisi](alerting.md#certificate-expiry) — e il lavoro programmato che spara al momento sbagliato.

**Server NTP** sono modificati una voce alla volta, come i server DNS; gli indirizzi e i nomi host (`pool.ntp.org`) sono entrambi accettati.

[Modelli di configurazione](devices.md) può inviare gli stessi server NTP a molti dispositivi contemporaneamente.

Su RouterOS 6 il server NTP viene fornito con il pacchetto ntp opzionale, quindi un dispositivo stock mostra solo il client. Il suo client assume fino a due indirizzi IP più qualsiasi numero di nomi, e la sua modalità segue dai server: unicast quando alcuni sono impostati, trasmessi quando nessuno sono. Prima di prima 0.24.51 Risparmio NTP le impostazioni su un tale dispositivo non sono riuscite con un errore 500.

## WireGuard {#wireguard}

Interfacce e coetanei per dispositivo: creare, modificare, abilitare, disabilitare e rimuovere. Le chiavi pubbliche di Peer e gli indirizzi consentiti sono mostrati in modo che un tunnel possa essere controllato contro l'estremo senza lasciare la piattaforma.

Ogni dispositivo nel sito che ha WireGuard ottiene la propria carta. Dispositivi senza di esso sono elencati sotto; **Mostrare / aggiungere l'interfaccia** apre una scheda per uno in modo da poter aggiungere un'interfaccia.

Il mangime persistente di un coetaneo è in pochi secondi; lascialo vuoto per spegnere Keepalive.

### Configurazione client e codice QR {#client-config-and-qr-code}

**Vista** (l'occhio) su un peer mostra la `.conf`X del client e un codice QR per eseguire la scansione nell'app WireGuard, quando il router mantiene la chiave privata del client per quel peer. Pari realizzati con WinBox E'... WireGuard mago fare, e così i colleghi fatti qui con **Generare una coppia di tasti client ora** ( #444 ):

- La coppia chiave è fatta nel tuo browser. La chiave pubblica entra in pari, e la chiave privata viene salvata sul router con l'indirizzo del client, DNS e endpoint, come fa WinBox. Chiunque può leggere la configurazione del router può leggerla.
- **Host client endpoint** è dove il client raggiunge questo router. Si inizia come l'indirizzo di gestione, che spesso non è l'indirizzo che il cliente dovrebbe utilizzare, quindi controllalo. La porta di ascolto del router viene aggiunta a meno che non ne dia uno.
- **Cliente consentito IPs** è ciò che il cliente invia attraverso il tunnel. L'abbattimento dal tunnel completo ha bisogno di RouterOS 7.21 o più tardi.
- Accendendolo quando la modifica di un peer sostituisce la chiave del peer, quindi il client che utilizza il vecchio ha bisogno della nuova configurazione.

Un peer la cui chiave privata non è sul router non ha alcuna configurazione da mostrare; View dice così. Gli operatori e gli amministratori vedono View; gli account di sola lettura non ricevono mai chiavi private.

## Routing {#routing}

**Servizi di rete → Routing** elenca tutti i coetanei BGP e OSPF vicini di tutta la rete, o il sito selezionato (#279): il dispositivo, l'indirizzo del peer, AS o router ID, se è in su, quanto tempo per, e quando è cambiato l'ultima volta. I coetanei sono elencati per primo. Sono letti con il sondaggio lento di ogni dispositivo, quindi un cambiamento si presenta all'interno di quell'intervallo. Configura BGP e OSPF sulla scheda **Routing** di un dispositivo e attiva l'avviso **Pari di rout** ([Avvisi](alerting.md)) da indicare quando una sessione scende.

- **BGP:** una riga per connessione configurata (una `peer` su RouterOS 6). E 'in su quando la sua sessione è stabilita; una connessione con nessuna sessione è *Idle*, uno ancora cercando è *collegamento*, e uno disabilitato è *disabili*. L'aggiunta di una connessione BGP sulla scheda Routing di un dispositivo richiede il nome, l'indirizzo remoto, AS remoto, il ruolo e l'AS locale. Su RouterOS 7.20 e successivamente una connessione appartiene ad un'istanza BGP, che trasporta l'AS locale: l'istanza del dispositivo viene utilizzata (si sceglie quando ha più), e su un dispositivo con nessuno, si crea una `default` con l'AS locale che si immette. Su 7.0 a 7.19
locale AS va sulla connessione stessa, e su RouterOS 6 un peer è aggiunto. Prima di 0.59.1 l'aggiunta di una connessione è fallita su 7.20 e successivamente con *mancante = instance =*.

- **OSPF:** una fila per il prossimo. RouterOS dimentica un vicino una volta che smette di sentirlo, quindi la console mantiene l'ultima fila e la segna *giù*. Un vicino andato per una settimana è caduto dalla lista. *2-Way* conta come up: su un LAN, due router che non sono né DR né BDR ferma lì per design.

## Tunnel e PPP {#tunnels-and-ppp}

**Servizi di rete → Tunnels & PPP** elenca, attraverso la rete o il sito selezionato (#310), ogni peer IPsec, server PPPoE, client PPPoE, sessione PPP attiva e tunnel EoIP, GRE e IPIP. Mostra l'indirizzo locale e remoto di ciascuno, il suo stato, quanto tempo è stato su e quando è cambiato l'ultima volta. I problemi sono elencati per primo. Tutto è letto con il sondaggio lento di ogni dispositivo, in una richiesta in batch, quindi un cambiamento mostra entro tale intervallo; **Rifiuti** chiede un sondaggio fresco. Oltre a PPP (sotto), impostate questi sul dispositivo.

| Tipologia | Una riga per | Quando |
|---|---|---|
| IPsec | peer configurato, tra cui quelli dinamici un tunnel EoIP o GRE con un segreto IPsec crea | un peer che lo abbina è *stabilita*. Un peer passivo con nessuno collegato è *in attesa*, non giù |
| Server PPPoE | server (nome di servizio su un'interfaccia) | ha sessioni; con nessuno è *in attesa* |
| PPP sessione | sessione attiva in `/ppp active` (PPPoE, L2TP, SSTP, OpenVPN...) | sempre: viene rimossa una sessione terminata |
| client PPPoE | interfaccia client | è collegato |
| EoIP, GRE, IPIP | interfaccia del tunnel | è in corsa |

Un peer attivo IPsec è abbinato al peer configurato il cui indirizzo è la partita più specifica, come fa RouterOS; un peer che prende molti client (`0.0.0.0/0`) mostra quanti sono collegati. RouterOS non dice quale server PPPoE è attiva una sessione, quindi con più di un server il conte li copre tutti. I segreti (il segreto IPsec su un tunnel EoIP o GRE) non vengono mai memorizzati o visualizzati e le password PPP non vengono lette affatto. Fino a 5.000 sessioni sono conservate per dispositivo, e la pagina mostra i primi 500 che corrispondono ai filtri.

### PPP utenti e sessioni {#ppp-users-and-sessions}

**PPP Utenti e sessioni**, nella parte superiore della pagina, legge un router dal vivo: i suoi server PPPoE, che è collegato, e i suoi utenti PPP (`/ppp secret`). Scegliere il router o premere **gestire** su un server PPPoE o PPP fila di sessione. Gli operatori e gli amministratori possono:

- **Scollegamento** a sessione. Il suo cliente di solito si compone direttamente indietro; spegnere l'utente prima per tenerlo fuori. Una sessione il cui indirizzo è un dispositivo gestito chiede di nuovo, dal momento che la fine taglia la console fuori da quel dispositivo fino a quando non si riconnette.
- **Spegnere o accendere un utente.** Off lo interrompe l'accesso; una sessione che è già rimasta fino a quando non lo scollega. Ogni utente mostra se è collegato, il suo ultimo chiamante e quando è stato effettuato l'ultima registrazione.
- **Attiva o disattiva un server PPPoE.** Off termina ogni sessione PPPoE sul router, quindi chiede prima.

Le modifiche dell'utente e del server sono eseguite sotto [Cambia la guardia](change-guard.md) e possono essere riesaminate prima; ogni azione è nel registro di audit. Le password non sono lette.

## MLAG {#mlag}

**Servizi di rete → MLAG** mostra ogni coppia MLAG (#376), ed è nella barra laterale solo una volta che un dispositivo in vista ha un bridge con una porta peer MLAG. Per ogni coppia: sia stato, ruolo, priorità e impostazioni dei coetanei, il collegamento tra pari e quanti dei suoi membri sono in alto, e le obbligazioni MLAG affiancate da `mlag-id`, con il dispositivo a valle ogni partner LACP è. I due coetanei sono trovati dalla scoperta vicina sul collegamento tra pari, e il primario è mostrato sulla sinistra. È letto con il sondaggio lento, e solo su dispositivi con MLAG.

Tra i due coetanei, la **collegamento tra colleghi** ha un blocco proprio, dal momento che è la prima cosa da controllare quando MLAG va storto:

- **Membri fianco a fianco:** ogni porta fisica del collegamento peer su entrambi gli interruttori, su o giù (e "non attivo" quando il collegamento è up ma LACP non l'ha preso), con la velocità, il conteggio dei collegamenti di RouterOS e gli errori nelle ultime 24 ore. Le due estremità di ogni cavo sono accoppiate alla scoperta vicina, o per nome quando la scoperta non dice.
- **VLAN trasportato**, con VLAN 1 chiamato fuori, dal momento che la sincronizzazione host ne ha bisogno, e qualsiasi VLAN che è su un legame MLAG, ma mancante dal collegamento peer.
- **LACP partner:** partner di ogni lato dovrebbe essere l'altro pari. Un altro significa che il collegamento tra pari è collegato ad un altro dispositivo, che è un risultato critico.
- **Ultima lembo:** l'ultima volta che un membro è andato giù che la console ha visto (mantiene 7 giorni), contrassegnato **(rivela)** quando uno dei coetanei riavviato intorno a allora, quindi una vera patta si distingue da una finestra di manutenzione.

Una coppia è **critico critico** quando ha un risultato critico, **avvertimento** quando ha solo avvertimenti, e **sano** altrimenti. Un legame su entrambi i coetanei che non sono mai stati visti, per esempio uno impostato per un interruttore che non è ancora via cavo, mostra come grigio **inutilizzato** e non è un problema. Un legame che è stato su e ora è giù su entrambi i coetanei rimane rosso, con un avvertimento.

Controlla, prima peggio:

| Check | Severo |
|---|---|
| Un pari non è *collegato* | critico critico |
| Entrambi i coetanei primari (cervello split), o entrambi secondari | critico critico |
| Il collegamento peer è in calo / alcuni dei suoi membri non sono attivi | critico / avvertimento |
| One `mlag-id` con diversi partner LACP sui due coetanei (cabled to two device) | critico critico |
| Il partner del peer link LACP non è l'altro peer | critico critico |
| Una `mlag-id` su un solo peer (single-homed) | avvertimento |
| Una `mlag-id` che era su, ora giù su entrambi i pari | avvertimento |
| A VLAN su un MLAG legame che non è taggato sul link peer, VLAN 1 incluso. Gli host in esso non possono sincronizzare tra i pari: la "peer non ha sincronizzato" tempesta | avvertimento |
| `mlag-heartbeat`, `mlag-init-delay`, `mlag-lacp-fallback` o la versione RouterOS differiscono | avvertimento |
| Stato o ruolo cambiato nelle ultime 24 ore (il primo valore che la console legge non conta) | avvertimento |
| Timeout battito cardiaco nell'ultima ora (critical over 30), guasti di sincronizzazione host nell'ultima ora, collegamento peer down nelle ultime 24 ore, dai registri dei dispositivi | avvertimento |

L'avviso **MLAG degradato** ([Avvisi](alerting.md)) segnala i risultati critici. E' su per impostazione predefinita, e non fa niente su una rete senza MLAG.

## Netinstall {#netinstall}

**Servizi di rete → Netinstall** reinstalla RouterOS su un dispositivo da un router che esegue il pacchetto netinstall di MikroTik (#310), invece di un PC con lo strumento Netinstall. Il pacchetto ha bisogno di RouterOS 7.24 o versioni successive, e non è fatto per i dispositivi SMIPS. Il dispositivo installato deve essere sullo stesso segmento di strato 2 di quel router, ed etherboot ad esso. **Una riformatta di installazione che dispositivo**: ciò che è tenuto dipende dall'entrata (sotto).

A causa di questo, ogni cambiamento qui (installare o rimuovere il pacchetto, le voci, la cache, l'avvio di un'installazione) ha bisogno di un amministratore per il sito del router: un amministratore dei dispositivi, o un amministratore del sito lì. Gli operatori e gli spettatori vedono la pagina in sola lettura.

La pagina elenca i dispositivi in vista in tre gruppi:

- **Server Netinstall**: dispositivi con il pacchetto installato. Ognuno è letto dal vivo: le sue voci, i dispositivi che hanno etherbooted ad esso, e la sua cache.
- **È possibile eseguire Netinstall**: **Installa il pacchetto** lo installa. Il dispositivo si riavvia per farlo, e si mostra come un server una volta che è tornato e inquinato. L'installazione del pacchetto non cambia nient'altro: il dispositivo non risponde a etherboot finché non viene aggiunta una voce. **Rimuovere il pacchetto** su un server lo toglie di nuovo, anche con un riavvio. O viene rifiutato mentre un altro cambiamento di pacchetto è in attesa sul dispositivo, o quando il suo flash è troppo pieno. Quando l'ultimo aggiornamento del dispositivo ha trovato un RouterOS più recente, RouterOS può installare che anche mentre si applica il cambiamento (un interruttore di prova è passato da 7.25 a 7.25.1 in questo modo), quindi la console chiede prima. Tick **Anche upgrade
  RouterOS** per andare avanti, o aggiornarlo da [Firmware](firmware.md) Prima.
- **Non è possibile eseguire Netinstall**: più vecchio di 7.24, SMIPS, o non ancora inquinato.

### Voci {#entries}

Una voce rende il server risposta etherboot su un'interfaccia. **Ogni voce deve nominare l'indirizzo MAC del dispositivo che installa, o avere Wait on**, quindi ogni installazione è iniziata da questa pagina. Senza uno qualsiasi dispositivo su quel segmento che etherboots sarebbe riformattato, in modo che la console rifiuta di salvare o abilitare uno, e bandiere uno fatto al di fuori di esso in rosso. Una nuova voce ha Wait on e FlashFig off.

| Impostazione | Che cosa fa |
|---|---|
| Indirizzo MAC | Installare solo questo dispositivo. RouterOS non può cancellarlo più tardi: eliminare l'entrata e aggiungere un nuovo |
| Campo d'azione | Gli indirizzi consegnati durante l'installazione, al massimo 256 |
| Versione RouterOS | Empty installa l'ultima nel canale di aggiornamento del server |
| Pacchetti extra | Installato con RouterOS, che è sempre installato |
| Dopo l'installazione | Riavvia, chiudi o non fai niente. |
| Mantenere la vecchia configurazione | Mette la configurazione del dispositivo e gli utenti indietro dopo l'installazione (i file e i contenitori non sono tenuti). Off con **Applicare la configurazione predefinita** per un dispositivo pulito |
| Installare ogni dispositivo solo una volta | Ignora un dispositivo di nuovo dopo che è stato installato, fino al riavvio del server |
| Aspetta. | Tenere ogni dispositivo che etherboots fino alla sua installazione è iniziata qui |
| Risposta etherboot / FlashFig | A cosa risponde l'iscrizione |

Le voci sono scritte sotto [Cambia la guardia](change-guard.md), e **Cambiamenti di recensione** mostra i comandi prima. I file Script e mode non sono ancora offerti.

### Installazione di un dispositivo {#installing-a-device}

Un dispositivo che etherboots a un server è elencato sotto **Dispositivi visti**, con il suo modello, l'architettura e il progresso. L'elenco si aggiorna ogni cinque secondi mentre ha dispositivi in esso. Quando l'indirizzo MAC è uno di un dispositivo gestito ha, il dispositivo è chiamato. **Reinstallare...** inizia l'installazione. È possibile scegliere una versione e pacchetti, e ti chiede di digitare l'indirizzo MAC del dispositivo prima.

### Cache {#cache}

Installa i file scaricabili da MikroTik quando un'installazione ne ha bisogno. **Scarica i file** li fetches prima, quindi le installazioni non aspettano e funzionano senza accesso a Internet. L'intestazione mostra dove si trova la cache. Su un dispositivo con una cartella `flash` (una CRS309, diciamo) la cartella principale è RAM, quindi i file ci utilizzano RAM e sono andati dopo un riavvio. Su altri dispositivi utilizzano flash. **Cartella di cache** lo indica invece su un disco, un'unità USB o un disco RAM (`/disk add type=tmpfs`).

Flash e RAM non sono mai riempiti. Prima di abilitare una voce, i file vengono scaricati o viene avviata un'installazione, la console stima il download (circa 20 MB per RouterOS, più i pacchetti extra) e si rifiuta quando non si adatta. Mantiene il 5% di flash libero, e almeno 32 MB di RAM.

## Registrazione (syslog) {#logging-syslog}

Dove ogni dispositivo invia i suoi registri — azioni remote e le regole che selezionano quali argomenti vanno a loro. Le regole possono essere regolate senza eliminarle.

Sull'attuale RouterOS 7, un'azione remota con una struttura e gravità viene inviata in formato syslog (`remote-log-format=syslog`), e **BSD syslog** sceglie lo stile di timestamp BSD su ISO 8601. Il vecchio RouterOS prende le stesse impostazioni nella sua forma. Le azioni integrate (memoria, disco, eco, telecomando) possono essere modificate ma non rinominate o modificate in un altro tipo. Prima di 0.24.51 aggiungere un'azione non riuscita su ogni dispositivo.

Questo è separato dagli eventi che la piattaforma si raccoglie. La piattaforma legge `/log/print` sulla propria cadenza, indipendentemente dal fatto che si inoltrano i registri ovunque.

## NetFlow {#netflow}

Configurazione degli esportatori su ogni dispositivo, e il collettore costruito nella piattaforma. Vedere [Analisi del traffico](traffic.md) per quello che è fatto con i dati.

L'interruttore **Sessioni** su ogni dispositivo mantiene una riga per connessione dai suoi flussi, su **Sicurezza → [Sessioni](sessions.md)**. È l'impostazione di MikroTik Control Center; nulla è scritto al dispositivo.

## Discovery e SNMP {#discovery-and-snmp}

Impostazioni del protocollo di scoperta del vicino (LLDP, CDP, MNDP) per dispositivo, e la configurazione SNMP.

Discovery è ciò che popola la mappa della topologia e trova i dispositivi da adottare. Spegnerlo su un dispositivo rende quel dispositivo invisibile ai suoi vicini — e questa piattaforma.

La sezione LLDP copre tutti i dispositivi online presenti nel sito attuale: router, switch, wireless AP e qualsiasi altra cosa che esegue RouterOS. Utilizzare le schede per restringere ad un tipo. **Abilita'** e **Disattivare** toccano solo i dispositivi elencati.

La API è `GET /api/network-services/lldp` e `PUT /api/network-services/lldp` con `{"enabled": true, "device_types": ["wireless_ap"]}`. Lasciare fuori `device_types` per colpire ogni tipo. Il vecchio `/api/routers/lldp` e `/api/switches/lldp` funzionano ancora.

### Applicazione delle impostazioni SNMP {#applying-snmp-settings}

La sezione SNMP copre tutti i dispositivi online presenti nel sito corrente: router, switch, wireless AP e qualsiasi altra cosa che esegue RouterOS (utilizzato per coprire solo router e switch). Utilizzare le schede per restringere l'elenco a un tipo.

Scegliere dove un cambiamento va con **Scegli i dispositivi** (uno o più, con Seleziona tutto), quindi **Applicare a selezionato**, o utilizzare **Applicare a tutti**. Nulla viene spinto automaticamente, e Applica ti chiede di confermare le modifiche esatte e i dispositivi che vanno al primo.

**Il modulo mostra quello che i dispositivi scelti hanno ora**, o, con nessuno scelto, quello che ogni dispositivo elencato ha. Un'impostazione che non tutti condividono mostra come *differisce* (il cursore si siede al centro) invece di un default di make-up.

**Solo quello che cambia viene inviato.** Il modulo ricorda quali campi li hai modificati e li mette in evidenza; tutto il resto viene lasciato come è su ogni dispositivo, quindi impostare una destinazione di trappola non riscrive anche la comunità di ciascun dispositivo o accendere o spegnere SNMP. **Ripristino** scarta le modifiche. Un nome comunitario che un dispositivo non ha è **aggiunto** accanto a quelli esistenti; nulla viene rinominato o rimosso. Prima di 0.24.37 il modulo è stato riempito da un dispositivo e ogni campo è stato inviato, quindi Applica copiato comunità, versione e on/off di quel dispositivo all'intera rete, rinominando
la prima comunità di ogni dispositivo.

Un'eccezione: l'interruttore **Abilitare SNMP**. Mostra lo stato dei dispositivi prescelti, quindi con un dispositivo scelto può leggere *su* mentre gli altri sono spenti. **Applicare a tutti** poi invia l'interruttore come mostrato troppo, e la conferma dice quanti dispositivi si accende o spegne. Prima di 1.1.32 e 1.2.0-beta.69 è stato lasciato fuori, quindi SNMP è rimasto fuori sugli altri.

Per SNMPv3, lasciare la password di privacy vuota mantiene quella corrente e mantiene l'utente crittografato. Ha usato solo per far cadere l'utente all'autenticazione.

La API è `GET /api/network-services/snmp` (ogni tipo di dispositivo) e `PUT /api/network-services/snmp`, che ha bisogno di `device_ids`: un elenco di id del dispositivo, o `"all"` (opzionale con `device_types`). Solo le impostazioni del corpo sono cambiate, ad esempio `{"device_ids": [8, 12], "trap_target": "10.0.0.5"}`. Il vecchio `/api/routers/snmp` e `/api/switches/snmp` funzionano ancora.

### SNMP contatto e posizione per dispositivo {#snmp-contact-and-location-per-device}

Il target di contatto, la posizione e la trappola può usare variabili, riempite per dispositivo:

| Variabile | Valore |
|---|---|
| `{identity}` | IdentitÃ RouterOS (`/system identity`). `{$systemidentity}` funziona anche |
| `{name}` | Nome del dispositivo nel gestore |
| `{ip}` | Indirizzo di gestione |
| `{model}`, `{serial}` | Dal dispositivo |
| `{site}` | Nome del sito |
| `{location}` | La posizione del dispositivo, o l'indirizzo del suo sito se non ha nessuno |

Ad esempio, contattare `{identity}@example.com` o la posizione `{site} / {location}`. Una variabile sconosciuta viene rifiutata prima che tutto sia scritto.

Il modulo ricorda l'ultima destinazione di contatto, posizione e trappola che hai applicato, variabili e tutto il resto, e li mostra quando ritorni (la tabella mostra il valore di ogni dispositivo riempito). Un valore ricordato non viene inviato a meno che non lo cambi o premi **Mandalo.** sotto il campo, ed è così che si applica lo stesso modello ai dispositivi aggiunti in seguito.

Un campo vuoto mantiene il valore attuale di ogni dispositivo. Prima di 0.24.26 un campo vuoto lo sovrascrive con nulla.
