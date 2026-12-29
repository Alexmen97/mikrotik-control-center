# Avvisi {#alerting}

[← Indice della documentazione](README.md)

Regole di allarme, canali, webhook in uscita e rapporti programmati sono sotto **Impostazioni → Alerting** e **Impostazioni → Automazione**. Cambiandole ha bisogno di un amministratore dei dispositivi; gli operatori dei dispositivi li vedono in sola lettura (prima di 1.1, gli operatori potrebbero cambiarli anche).

## Regole di avviso {#alert-rules}

Ogni regola può essere abilitata in modo indipendente, con la propria soglia dove applicabile e un raffreddamento che impedisce a un dispositivo di ribaltamento di inondare i canali.

| Evento | Osservazioni |
|---|---|
| `device_offline` / `device_online` | Il servizio di polling segnala l'interruzione e la chiude al ripristino della connessione |
| `high_cpu` / `high_memory` | Soglia configurabile |
| `cert_expiry` | Certificati che si avvicinano alla scadenza |
| `firmware_update_available` | Esiste un nuovo rilascio RouterOS per il dispositivo |
| `cve_active` | Una versione RouterOS la rete è influenzata da una CVE che è noto per essere sfruttato, o valutato critico o alto (da [elenco vulnerabilità](security.md) ). Off per impostazione predefinita. Controllato dopo l'aggiornamento della lista quotidiana e non appena la regola è attivata; ogni CVE e la versione è annunciata una volta. |
| `log_error` / `log_warning` | Una linea di errore o di avviso appena letta dal registro del dispositivo, dagli ultimi 15 minuti (un avviso per sondaggio per ciascuno; un vecchio backlog letto da un dispositivo appena aggiunto non avvisa). `ntp change time`, `cloud change time` ) sono memorizzati come informazioni, non errori, e nascosto nella pagina Eventi a meno che **Cambiamenti dell'orologio** è legato |
| `device_discovered` | Un vicino non gestito è apparso via LLDP / CDP / MNDP. Ogni vicino viene segnalato una volta per sito, noto dalla sua MAC (per esempio il suo indirizzo); i vicini già sentiti quando si aggiorna 1.1.1 non sono segnalati |
| `config_drift` | La configurazione del dispositivo è cambiata (disattiva per impostazione predefinita). L'avviso porta ciò che è cambiato, come un diff con tre linee intorno ad ogni cambiamento (#406), tagliato a 60 linee o circa 3.500 caratteri in modo da adattarsi a ogni canale; il resto è in [Storia di conflitto](backups.md#reading-and-comparing). |
| `device_degraded` / `device_health_restored` | Un problema di alimentazione, ventola o temperatura è apparso o sgomberato. [Salute dell'hardware](devices.md#hardware-health) |
| `device_identity_changed` | Un dispositivo API-SSL certificato, SSH numero di host o di serie cambiato, in modo che la console ha smesso di connettersi ad esso (su per impostazione predefinita). [Certificati, chiave host e pinning numeri seriali](security.md#certificate-host-key-and-serial-number-pinning) |
| `wireguard_stale` | A WireGuard ultimo handshake del pari è più vecchio della soglia, in minuti (default 15; off per impostazione predefinita). WireGuard I pari che non hanno mai collegato, i coetanei disabili e i pari su un'interfaccia disabile sono lasciati fuori. Handshakes sono letti con il sondaggio lento e controllato ogni 5 minuti, quindi un tunnel che va giù viene notato al sondaggio lento successivo al più tardi; il cooldown si applica a ogni peer separatamente. Prima 1.1.6 e 1.2.0 -beta.6 il tempo da quando quel sondaggio ha contato troppo, quindi con una soglia più corta del lento sondaggio un tunnel di lavoro è stato segnalato stallo (Discussioni #507 ) |
| `routing_peer_down` | Una sessione BGP o il prossimo OSPF che è stato in su è giù per più lungo della soglia, in minuti (default 2; off per impostazione predefinita) (#279). BGP connessioni che sono disabilitate, e i pari che non sono mai saliti, sono lasciati fuori. |
| `tunnel_down` | An IPsec peer, EoIP, GRE o IPIP tunnel, o client PPPoE che è stato su è giù per più lungo della soglia, in minuti (default 5; off by default) ( #310 ). Uno che non si è mai alzato, disabili, passivi IPsec peers e server PPPoE in attesa di qualcuno, e PPP Le sessioni (che terminano piuttosto che scendere) vengono lasciate fuori. I tunnel vengono letti con il sondaggio lento e controllati ogni minuto; il cooldown si applica a ogni tunnel separatamente. [Tunnel e PPP](network-services.md#tunnels-and-ppp) |
| `mlag_degraded` | Una critica MLAG problema ( #376 ): un pari non collegato, entrambi coetanei primari, il peer link down, un `mlag-id` cavo a due dispositivi, o più di 30 timeout battito cardiaco in un'ora (su di default; nulla accade senza MLAG ). Controllato ogni minuto; il cooldown si applica a ogni coppia e problema separatamente. [MLAG](network-services.md#mlag) |
| `interface_errors` | Cornici Bad su una porta: FCS, allineamento, overflow e altri errori ricevono, al minuto, in media oltre 5 minuti (default 10; off per impostazione predefinita). Di solito un'ottica o un cavo difettoso mentre il collegamento rimane in alto. [Errori di interfaccia e ribaltamento](#interface-errors-and-flapping); il raffreddore si applica ad ogni porta separatamente |
| `interface_flapping` | Il collegamento di una porta è sceso almeno il numero di soglia di volte nell'ultima ora (default 3; off by default). |
| `optic_degraded` | Una luce di ricezione o di trasmissione dell'ottica è almeno la soglia in dB lontano dal livello abituale della porta, in entrambi i casi (default 3 dB; off by default), la sua luce di ricezione attraversa un limite fisso opzionale, o il modulo è a 70 °C o più. [Livelli di luce ottica](#optic-light-levels); il raffreddore si applica ad ogni porta separatamente |
| `scheduled_command_failed` | Un [comando in blocco programmato](commands.md#schedules) non è riuscito su un dispositivo, halted, o non è stato eseguito: mancato mentre la console era giù, il suo account rimosso, o nessun dispositivo in una finestra di manutenzione (#359). |

### Quando un dispositivo conta come offline {#when-a-device-counts-as-offline}

Un dispositivo è contrassegnato offline solo dopo che **2 sondaggi veloci di fila** hanno fallito (**Impostazioni → Alerting → Sondaggi mancati prima offline**, da 1 a 10; 1 è il vecchio comportamento). Un sondaggio fallito è spesso la console o il percorso, non il dispositivo: un sondaggio che ha corso il suo limite di tempo, un pacchetto perso, uno stallo di pochi secondi. Fino ad allora il dispositivo rimane online, i suoi client e i collegamenti rimangono come erano, e niente avvisi; il registro poller nota il sondaggio mancato. Un dispositivo che è già offline, o non è mai stato online, non ha grazia.

Quando la maggior parte di un sito (tre quarti, a siti con 3 dispositivi o più) smette di rispondere entro due minuti, **Dispositivo offline** invia un avviso che nomina il sito e quanti dispositivi sono andati tranquilli, invece di uno per dispositivo. Questo è di solito il percorso dal manager al sito, il sito è uplink, o la console stesso. Quando tornano, **Dispositivi online** invia un avviso anche per il sito. Dispositivi che erano già giù prima di allora, dispositivi e dispositivi disabilitati che non hanno mai risposto sono lasciati fuori dal conteggio.

Un dispositivo che è giù di proposito non avvisa quando va offline, e non viene contato verso un sito che va tranquillo:

- **Un riavvio della console ha inviato:** il pulsante Reboot, un aggiornamento RouterBOOT, o un [rollout del firmware](firmware.md). Ha 10 minuti per tornare.
- **Un rollout del firmware** che sta aggiornando, riavviando o controllando il dispositivo.
- **A [finestra di manutenzione](#maintenance-windows)** che copre il dispositivo.

Se è ancora offline una volta che è passato, **Dispositivo offline** avvisa allora, dicendo che non è tornato. Un dispositivo che torna indietro nel tempo non invia né **Dispositivi online**, poiché nulla ha detto che era andato.

I dispositivi contrassegnati come [previsto di andare offline](devices.md#devices-that-go-offline-on-purpose) inviano solo un avviso offline una volta che sono andati più a lungo del loro limite.

### Sessioni della console {#the-managers-own-sessions}

Ogni sondaggio si iscrive al dispositivo, e backup, comandi di rinfuse e le sessioni terminali aperte SSH. RouterOS registra ogni uno, in modo che la console altrimenti memorizzare e allertare sui propri login. Queste righe sono lasciate fuori Eventi e avvisi di registro:

- `user <account> logged in/out from <manager address> via api`, per l'account API del dispositivo;
- `user <account> logged in/out from <manager address> via ssh`, per il conto SSH della console;
- `publickey accepted for user: <account>, fingerprint: ...` quando l'impronta digitale è la chiave che la console ha distribuito a quel dispositivo, che nessun altro detiene.

L'indirizzo della console viene appreso dall'elenco delle sessioni attive del dispositivo. Finche' non e' noto, le linee di accesso sono mantenute. Il login di chiunque altro, compreso con lo stesso account da un altro indirizzo, è sempre mantenuto.

## Errori e instabilità delle interfacce {#interface-errors-and-flapping}

Un ottico inadempiente, un cavo di patch sporco o danneggiato, o un problema all'estremità lontana spesso mantiene il collegamento mentre corrompe cornici, quindi lo stato di collegamento manca da solo (#249). Ogni sondaggio veloce (30 secondi) legge i contatori di errore di ogni porta Ethernet e il conteggio di link-down, e mantiene solo gli intervalli in cui sono cresciuti, per una settimana.

- **Contato:**   FCS errori, errori di allineamento, ricevere overflow (un buffer completo di ricezione, che è congestione piuttosto che un collegamento difettoso), e altri errori di livello fisico (frammenti, jabber, codice, vettore, runt, collisioni tardive). I frame oversize non sono contati; puntano ad un errore MTU, non un collegamento cattivo. Non tutti i modelli riportano ogni contatore.
- Gli errori **Tassi, non totali:** da prima che la console iniziasse a guardare, o da un problema che si è fermato, non contare. Un contatore che va all'indietro (un riavvio o un reset) imposta solo un nuovo punto di partenza.
- **Sulla scheda Porte**, una porta con errori negli ultimi 15 minuti ottiene un profilo giallo e una **!**. Si trasforma in rosso quando raggiunge il tasso `interface_errors` o il conteggio `interface_flapping`. Hovering dà i conti, e la carta di informazioni della porta mostra l'ultima ora interrotta per genere.
- **Sul cruscotto**, l'elenco Operazioni nomina le porte colpite per dispositivo.

I marcatori utilizzano le soglie delle regole di allarme anche quando gli avvisi stessi sono spenti, quindi impostando una soglia imposta anche dove il rosso inizia.

RouterOS mostra la modalità FEC di una porta, ma non tiene conto degli errori FEC corretti o non corretti, quindi i tassi di errore FEC non possono essere visualizzati. Errori che FEC non possono correggere ancora apparire come errori FCS.

## Livelli di potenza ottica {#optic-light-levels}

La luce che lentamente sbiadisce è spesso il primo segno di un'ottica inadeguata, un connettore sporco o una fibra danneggiata, prima che qualsiasi cornice vada male. Il sondaggio lento (ogni 5 minuti) legge già ogni porta SFP e QSFP, e ora mantiene l'ottica di ricevere e trasmettere potenza, temperatura, corrente di bias e tensione di alimentazione per due settimane. Cavi e moduli di rame DAC senza rapporto diagnostico nessuno di questi e sono saltati.

Ciò che conta come basso dipende dall'ottica e dalla lunghezza del link, quindi ogni porta è confrontato con **il suo livello abituale**: la mediana della scorsa settimana, lasciando l'ultima ora in modo che una goccia fresca non si nasconda. Un porta ha bisogno di circa tre ore di letture prima di essere giudicato.

- **Rosso** quando la luce è almeno la soglia `optic_degraded` lontana dal solito, in entrambe le direzioni (3 dB per impostazione predefinita), o il modulo è a 70 °C o più, il limite per ottiche di livello commerciale. La luce che scende di solito significa un connettore sporco, una fibra danneggiata o un laser di invecchiamento; la luce che si alza può significare un sensore difettoso nell'ottica, riflesso di una faccia di fine danneggiata, o la sua mancanza di controllo di potenza (#249).
- **Giallo** a metà della soglia, o da 60 °C, che di solito significa flusso d'aria povero o un ventilatore fallito.
- **Limiti fissi opzionali:** sotto Impostazioni → Alerting, **Limiti di ricezione dell'ottica** imposta un livello basso e alto di ricezione (dBm). Attraversare o gira la porta rosso e avvisi. Sono spenti fino al set, perché i valori giusti dipendono dalle ottiche: circa -8 e +2 dBm si adattano alle ottiche 100G, ma un collegamento LR 10G va bene vicino -12 dBm.
- Su un modulo multi-lane (QSFP), il conteggio più debole della corsia, e la scheda di porta elenca ogni corsia.
- Nessuna luce affatto significa che il collegamento è giù, che il link-down e [lembottitura](#interface-errors-and-flapping) controlla già segnalano.

La scheda di informazioni della porta sulla scheda Ports mostra la luce ora, il suo livello abituale, quanto di sotto è, e un grafico della settimana passata. Le porte oltre la soglia sono anche elencate sul cruscotto.

## Scadenza dei certificati {#certificate-expiry}

I certificati su ogni dispositivo sono letti sul sondaggio lento e controllati orariamente. La regola `cert_expiry` decide il resto: la sua **soglia** è la finestra di avvertimento in giorni (14 per impostazione predefinita) e la sua **- Fresco.** come spesso viene detto sullo stesso certificato (per impostazione predefinita).

È **off by default** — accenderlo in **Impostazioni → Alerting**.

Ogni certificato viene tracciato separatamente, quindi un dispositivo con una CA e un certificato client che esprima solleva due avvisi piuttosto che uno. Un'autorità di certificazione è chiamata tale, perché la sua scadenza invalida tutto ciò che ha firmato piuttosto che una connessione.

Tre stati alzano un avviso:

| Stato | Significato |
|---|---|
| scaduto | Già oltre la sua data; qualsiasi cosa che si basa su di esso sta fallendo ora |
| Esperimenti | All'interno della finestra di avviso |
| non ancora valida | La validità inizia in futuro — di solito un orologio del dispositivo sbagliato |

Un quarto stato è mostrato ma deliberatamente **non lo fa** allerta:

| Stato | Significato |
|---|---|
| revocato | Ritirato dal suo emittente, qualunque sia la sua data |

La revoca non può essere elaborata dalle date — un certificato revocato mantiene una scadenza perfettamente buona — quindi è letta dal dispositivo e mostrata con la data in cui è stato ritirato al posto di un conto alla rovescia che sarebbe vero e inutile. Non si avvisa perché la revoca è qualcosa che hai fatto di proposito, e alcuni certificati revocati non possono essere eliminati affatto mentre una CA li fa riferimento ancora attraverso una CRL. Alerting significherebbe un promemoria quotidiano di una decisione che hai già preso e non puoi annullare.

Ogni certificato raccolto è elencato sulla **pagina del dispositivo** sotto System & Config, e attraverso la rete sulla pagina **Sicurezza** — con la sua data di scadenza, giorni rimanenti, tipo chiave, e se è un'autorità di certificazione. Le scadenze e quelle scadute appaiono anche sul cruscotto **Operazioni**.

Quando un dispositivo è scaduto i certificati, una modifica **Nascondere scaduto** appare sopra l'elenco, ricordata separatamente per la pagina del dispositivo e la visualizzazione dei dispositivi. Esiste per i certificati che non possono essere rimossi — RouterOS rifiuta di eliminare uno mentre una CA lo fa ancora riferimento — che altrimenti siede permanentemente rosso con nulla da fare su di loro. I certificati scarsi sono visualizzati per impostazione predefinita e il conteggio nascosto rimane visibile, perché sono la cosa principale che questa funzione esiste per la superficie.

I certificati di CAPsMAN funzionano dall'altra parte. Quelli che genera per sé e il suo CAPs (nominato `CAPsMAN-CA-<mac>`, `CAPsMAN-<mac>` e `CAP-<mac>`, con un prefisso `WiFi-` sul nuovo pacchetto wifi) sono validi fino al 2038 e non hanno bisogno di attenzione, quindi sono nascosti per impostazione predefinita; **Mostra i certificati CAPsMAN (N)** li elenca. Uno che non è più valido è sempre mostrato.

Lo stato mostrato su queste pagine è deciso dal server utilizzando la stessa funzione e la stessa soglia che producono l'avviso, quindi una pagina non può essere in disaccordo con una email inviata circa lo stesso certificato.

!!! note "La cronologia degli avvisi registra consegne, non eventi"
    `alert_history` è scritto quando un canale accetta un avviso. Senza canali configurati, un avviso può sparare, essere collegato al registro server e non lasciare nessuna riga. La linea di registro del server inizia `[Certs]`.

## Canali di notifica {#delivery-channels}

Email, Slack, Discord, Telegram, **#** e **Complimenti**. I canali sono configurati sotto **Impostazioni → Alerting → Canali di allarme**; i segreti sono mascherati su letto e conservati quando si salva un canale senza ridimensionarli. Sono memorizzati crittografati con la stessa chiave delle password del dispositivo (SMTP, bot e app token, Slack e Discord webhook URLs), e decifrati solo per inviare. I canali salvati prima che 0.24.50 siano crittografati all'inizio successivo.

### Email {#email}

E-mail controlla il certificato del server di posta, e quando il canale si registra nella porta 587 richiede STARTTLS, quindi il login SMTP non viene mai inviato non crittografato. I report programmati utilizzano le stesse impostazioni. Per un server eseguito con un certificato autofirmato, untick **Controllare il certificato del server** sul canale; chiunque tra la console e quel server potrebbe quindi leggere il login. Prima che 1.0.1 e-mail di avviso non abbia mai controllato il certificato.

### ntfy {#ntfy}

Funziona con il pubblico `ntfy.sh` o la propria istanza.

| Campo di applicazione | Osservazioni |
|---|---|
| **Server URL** | Coperto per `https://ntfy.sh`, o la tua istanza |
| **Argomento** | Obbligatorio |
| **Accesso al gettone** | `tk_…`; preferito, in quanto può essere oggetto e revocato |
| **Nome utente / password** | Basic-auth alternativa |
| **Manager URL** | Facoltativo — rende ogni notifica tappable, aprendo il dispositivo si riferisce a |

L'autenticazione è facoltativa, ma un argomento non protetto significa che chiunque indovini il nome può pubblicarlo, quindi usa uno dei due.

**Mappatura prioritaria.** Severity mappa sulla scala 1-5 di ntfy, quindi il canale rimane degno di essere svegliato da:

| Eventi | Priorità |
|---|---|
| Dispositivo offline o degradato, certificato o chiave host modificato, errori di registro, CPU / pressione di memoria | **4** — interrompe attraverso do-not-disturb |
| scadenza del certificato, deriva di configurazione, firmware disponibile | 3 — default |
| Ripristino del dispositivo, nuovo dispositivo scoperto | 2 — basso |

Ogni notifica porta il suo tipo di evento come **taggati**, in modo che un cliente può essere filtrato per svegliarsi solo per gli eventi che ti interessano piuttosto che bisogno di un canale per evento.

### Complimenti {#gotify}

Per un server [Complimenti](https://gotify.net) ospitato.

| Campo di applicazione | Osservazioni |
|---|---|
| **Server URL** | Obbligatorio, ad esempio `https://gotify.example.com` (un sottopassaggio funziona anche) |
| **App token** | In Gotify, creare un'applicazione sotto **Apps** e copiare il suo token |
| **Manager URL** | Facoltativo. Fa aprire ogni notifica il dispositivo che si riferisce a |

Il gettone viene inviato nell'intestazione `X-Gotify-Key`, non URL, quindi non finisce nei registri proxy.

**Mappatura prioritaria.** App Android di Gotify tratta 8 e sopra come alta importanza:

| Eventi | Priorità |
|---|---|
| Dispositivo offline o degradato, certificato o chiave host modificato, errori di registro, CPU / pressione di memoria | **8** |
| scadenza del certificato, deriva di configurazione, firmware disponibile | 5 |
| Recupero, nuovo dispositivo scoperto | 2 |

## Webhooks in uscita {#outbound-webhooks}

Iscriviti a qualsiasi URL a diciassette eventi: up/down dispositivo, errori di log e avvisi, alta CPU, alta memoria, scadenza del certificato, dispositivo scoperto, aggiornamento firmware disponibile, config drift, rollout del firmware completato/fallito, hardware degradato/sano di nuovo, un certificato del dispositivo modificato o chiave dell'host, una seria CVE che interessa la rete, e un peer stale WireGuard.

Le consegne sono JSON `POST`X, **HMAC - SHA256 firmato** in `X-MTM-Signature` quando viene impostato un segreto. Il segreto è memorizzato crittografato. Lo stato di ultima consegna è tracciato per webhook e c'è un pulsante Invia-test.

Webhooks fuoco attraverso la stessa pipeline di altri avvisi, in modo da rispettare regole di allarme, cooldowns e finestre di manutenzione piuttosto che bypassarli.

## Rapporti e-mail programmati {#scheduled-email-reports}

Quotidiano, settimanale o mensile (inviato al 1°) HTML sintetici dei dispositivi a qualsiasi elenco destinatario, utilizzando le stesse impostazioni SMTP come avvisi via e-mail. Ogni report copre dispositivi online, outage e downtime totali, conteggi di errore e avvisi, aggiornamenti in sospeso, backup presi e client top per traffico. Send-now è disponibile per una copia immediata.

## Finestre di manutenzione {#maintenance-windows}

Pianificare i tempi di fermo pianificati in modo che gli avvisi siano tenuti indietro automaticamente, piuttosto che essere muted globalmente e dimenticato. Gestito sotto **Impostazioni → Manutenzione**.

- **Apparecchi:** tutti i dispositivi, o quelli che tick. Una finestra con nessun dispositivo ticked copre ogni dispositivo.
- **Ripeto:** una volta, ogni giorno, o ogni settimana lo stesso giorno. Una finestra di ripetizione inizia alla data che si dà e dura fino al primo evento (fine meno inizio); il tempo del giorno segue la zona di tempo della console (X**Impostazioni → Generale**).
- Windows può essere disabilitato in anticipo e cancellato.
- Un dispositivo che è andato offline durante una finestra ed è ancora offline quando finisce avvisi allora.

Attraverso l'API una finestra può ripetere su qualsiasi espressione di cron (`recurring_cron`, cinque campi).

Prima di 0.24.37, le finestre fatte nell'interfaccia utente non hanno soppresso nulla: la forma ha salvato una lista di dispositivi vuoti, che non corrispondeva a nessun dispositivo, e le finestre ripetute hanno mai lavorato una volta sola.
