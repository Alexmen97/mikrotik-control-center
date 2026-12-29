# Rete cellulare (LTE) {#cellular-lte}

[← Indice della documentazione](README.md)

Tutto qui è letto dal modem che il dispositivo ha già. Nulla ha bisogno di attivare sul dispositivo per la metà di monitoraggio; il data-cap SMS alla fine è l'unica parte che scrive nulla.

## Quali rapporti modem dipendono dal modem {#what-a-modem-reports-depends-on-the-modem}

Questa è la cosa più importante da sapere prima di leggere il resto. RouterOS non è la fonte di questi campi — il modulo cellulare è, e i moduli non sono d'accordo.

La piattaforma è stata costruita contro una **Quectel EG18-EA** ( MikroTik   ATL 18), quali relazioni `data-class` dove la documentazione dice `access-technology`, `iccid` dove WinBox spettacoli `UICC`, `status: running` piuttosto che `connected`, e non riporta `registration-status`, `pin-status` o zona di tracciamento affatto.

Ogni campo viene quindi trattato come facoltativo. Un pannello che mostra "—" per qualcosa di solito è il vostro modem non segnalarlo, non un difetto.

## Qualità dei segnali {#signal-quality}

Quattro misure sono raccolte sul sondaggio veloce e mantenute come serie di tempo:

| Campo di applicazione | Unità | Significato |
|---|---|---|
| RSRP | dBm | Potenza del segnale di riferimento — quanto forte la torre è |
| RSRQ | D | Qualità di quel segnale |
| SINR | D | Segnale contro il rumore — come *utilizzabile* è |
| RSSI | dBm | Potenza ricevuta della banda larga |

Il pannello classifica il link piuttosto che solo numeri di stampa, e **SINR porta quel grado**. RSRP solo fuorvi: il dispositivo di riferimento segnala −97 dBm — nominalmente "fair" — su un collegamento che esegue 256QAM al massimo segnalato canale di qualità con due flussi spaziali. Questo è il modem al suo soffitto. RSRP modera il grado ma non può definirlo.

I valori che non possono essere reali sono scartati piuttosto che tracciati. Una lettura positiva dBm appare nei registri reali e significa che il modem sta segnalando qualcosa di diverso da una misura.

## Portatori e aggregazione {#carriers-and-aggregation}

`primary-band` e `ca-band` arrivano come stringhe composte — `B1@20Mhz earfcn: 500 phy-cellid: 190` — e sono parsed in banda, larghezza di banda, EARFCN e id di cella fisica.

Un modem Cat-18 segnala **uno `ca-band` per vettore aggregato**. Poiché una frase API appiattita in un oggetto detiene un valore per chiave, gli attributi ripetuti sono conservati esplicitamente; senza di essa, un dispositivo che aggrega quattro vettori segnala solo l'ultimo, e l'ultimo è spesso il più stretto. Il pannello mostra ogni vettore e la larghezza di banda aggregata.

### Ancoraggio di collegamento {#uplink-anchor}

Uplink cavalca la **vettore principale da solo**. Sinistra su automatico, un modem ancora a qualsiasi band che sente più forte — spesso uno stretto — e aggrega bande più ampie per downlink solo, che i tappi caricano non importa quanto downlink è impilato in cima.

Quando il primario è più stretto di un vettore aggregato, il pannello dice così. Questo è il motivo effettivo che gli operatori bloccano le bande, ed è invisibile in RouterOS.

## Bande osservate {#observed-bands}

Le bande viste che servono il dispositivo si accumulano da polling, e sono mostrate accanto alle bande che la configurazione consente.

Questo esiste perché la scansione non è una risposta affidabile a "è questa band disponibile qui?" — costa servizio per eseguire e non restituisce nulla in un sito con una singola stazione di base. Una band che il modem ha effettivamente usato funziona dimostrabilmente là; uno non ha mai osservato è un candidato per infilare un dispositivo su un albero.

## Torre e movimento della banda {#tower-and-band-movement}

Le manovre, le registrazioni e i cambiamenti della band vengono ricostruiti confrontando i sondaggi consecutivi. Una sessione di uptime che esegue *all'indietro* significa che il modem re-registrato; un id cellulare cambiato significa che ha consegnato.

Questo non è volutamente basato sui registri. Il modem che questo è stato costruito per può non registrare affatto, quindi polling è il punto di osservazione che esiste sempre.

## Dove il link passa il suo tempo {#where-the-link-spends-its-time}

I cambi di banda e di avanzamento sono aggregati anche in totali di abitazione — per quanto tempo il modem ha trascorso su ogni banda e su ogni cella — oltre 24 ore, 7 giorni o 30 giorni.

Due proprietà valgono la comprensione:

**I vettori aggregati contano per l'intero tratto.** Un periodo speso per B1 e B3 insieme crediti sia con la durata completa, così le quote di banda descrivono quanto della finestra ogni band era *in uso* piuttosto che dividere la finestra tra di loro. I totali possono quindi superare il 100%, che è la descrizione onesta dell'aggregazione portante.

**La finestra è delimitata da quando la raccolta è iniziata.** Storia è scritta sul cambiamento, quindi il pannello dice chiaramente quando i record iniziano più tardi della gamma che hai chiesto.

I singoli eventi di cambiamento rimangono disponibili sotto, ripiegati. Rispondono a una domanda più stretta — ciò che è successo, e quando — e crescono senza limiti, ed è per questo che non sono più la visione primaria.

## SMS per azzerare il contatore dati {#data-cap-reset-sms}

Diversi vettori europei vendono dati "illimitati" che vengono scongelati oltre un'indennità giornaliera, e sollevano l'acceleratore quando l'abbonato scrive un breve codice.

Configurare per interfaccia: **numero**, **indennità di indennità**, **tempo di reset e fuso orario**, **- Fresco.**, e quanto lontano **presto.** per inviare.

### Perché manda presto {#why-it-sends-early}

I contatori di byte di interfaccia non sopravvivono a un riavvio, quindi non c'è un totale in esecuzione da leggere — l'uso è accumulato sondaggio per sondaggio. Ciò rende la figura una **CONTRO** permanente: il traffico durante un riavvio, un sondaggio mancato, o prima che il dispositivo è stato adottato è invisibile.

Incontrando incendi *tardi.*, e tardi significa già tremato. Così il trigger si accende sotto l'indennità configurata, 5% per impostazione predefinita. Firing costi anticipati un messaggio; sparare tardi costa la sera.

La grazia salvifica è che il vettore si resetta anche ogni giorno, quindi l'errore non può accumularsi oltre un singolo periodo.

### Calibrazione del margine {#calibrating-the-margin}

Se si è scongelati mentre la barra legge ancora sotto il punto di attivazione, il gap **è** la correzione. Trattenuto a 8.7 GB contro un assegno da 10 GB significa circa un 13% di conto; impostato "send anticipatamente" al 15-20%.

Riavviamento del dispositivo e downtime della console sia allargare il gap e sono visibili a voi ma non a noi.

### Inviare manualmente {#sending-manually}

Il pulsante **Invia ora** è indipendente da tutto il resto — non gated sulla regola che è abilitata, su una soglia, o sulla stima di utilizzo. È la metà degna di fiducia: un'azione conosciuta per un motivo che hai già. Il grilletto automatico è uno strato di convenienza in cima.

Il lato automatico porta un cooldown, perché l'uso siede *a)* il tappo una volta raggiunto piuttosto che sopra di esso. Senza uno, un link parcheggiato sul suo limite avrebbe inviato il vettore su ogni sondaggio.

### Requisiti e una trappola {#requirements-and-a-trap}

Il modem ha bisogno SMS abilitato `/tool/sms/print` dovrebbe riferire `receive-enabled: yes` e la porta che la tua interfaccia utilizza.

Se l'output mostra anche `sms-storage: sim` con `remove-sent-sms-after-send: no`, i messaggi inviati si accumulano sulla SIM. Una SIM detiene venti o trenta, e **un negozio completo fa inviare fallo silenziosamente** — il peggior fallimento possibile qui. Impostare `remove-sent-sms-after-send=yes` rimuove il rischio.

Ogni invio viene registrato con la controlettura all'epoca, quindi un errore è spiegabile piuttosto che misterioso.

### Risposte dell'operatore {#the-carriers-replies}

I vettori spesso rispondono al reset SMS, e in un giorno occupato che può essere di dieci o venti messaggi, che riempiono la casella di posta. Tick **Eliminare le risposte del vettore dalla casella di posta** sulla regola, e ogni pochi minuti i messaggi dal numero che la regola invia a sono rimossi dal modem, e nient'altro. Se le risposte provengono da un'altra parte (un codice breve o un nome come `Operator`), inseritelo sotto **Le risposte provengono da**. Spazi, trattini, staffe e lettere non importa.

## SMS in arrivo {#sms-inbox}

La scheda **SMS in arrivo** sulla scheda LTE mostra la casella di posta del modem: mittente, tempo e testo, letto dal dispositivo quando la scheda si apre e non memorizzata. L'intestazione mostra quanti messaggi ci sono; fare clic su **Mostra** per leggerli. Cancellare un messaggio, ogni messaggio da un mittente, o tutti loro. Un testo può contenere qualsiasi cosa inviata alla SIM, codici inclusi, quindi la scheda è lì solo per gli utenti che possono cambiare il dispositivo. Se la ricezione è spenta sul modem, la scheda lo dice; nuovi messaggi quindi rimanere sul SIM e non mostrare.
