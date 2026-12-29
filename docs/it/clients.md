# Client {#clients}

Ogni dispositivo visto sulla rete, dove è collegato, e che cosa sta facendo.

## Da dove provengono i dati {#where-the-data-comes-from}

I client sono assemblati sul sondaggio veloce da diverse fonti su ogni dispositivo gestito: DHCP, la tabella ARP, la tabella dell'host del bridge e le registrazioni wireless. Un singolo cliente di solito appare in più di uno di questi, e sono fusi da indirizzo MAC.

Questa fusione è il motivo per cui un cliente mostra una porta di commutazione *e* un punto di accesso: la MAC è conosciuta a entrambi.

Quando diversi dispositivi conoscono un client, viene mostrato dove è collegato: il punto di accesso a cui è registrato, o l'interruttore che lo vede su una porta di bordo. Ogni interruttore tra il client e il router impara la sua MAC, la maggior parte di loro su un uplink, quindi un avvistamento su una porta che affronta un altro dispositivo gestito (un uplink, un legame o un collegamento peer) viene ultimo (#363).

Un avvistamento dall'ultimo giorno conta per dove si trova un client, anche se è andato tranquillo: durante la notte un interruttore dimentica un PC inattivo mentre la tabella ARP del router lo elenca ancora, e il PC rimane sulla sua porta di interruttore piuttosto che trasferirsi al router. Se un cliente è online, e quando è stato visto l'ultima volta, provengono da tutti i suoi avvistamenti: online se un dispositivo lo vede ora.

Una voce ARP conta solo mentre il router è effettivamente in contatto con il client: `reachable`, `delay`, `probe`, o una voce statica. RouterOS mantiene le voci `stale` e `failed`, MAC e tutto, fino a quando non arriva rotonda per cancellarle, che su una tranquilla VLAN può richiedere giorni, quindi contarli ha tenuto i telefoni online tutto il fine settimana dopo che sono stati lasciati (#363). Una voce `failed` non conta mai. Una `stale` mantiene un client già online per 15 minuti dopo l'ultima volta che il router l'ha visto correttamente, dal momento che una stampante o un telefono in standby che è ancora lì spende la maggior parte del suo tempo
`stale`, ma non porta un cliente online, e non si muove **Ultimo accesso**.

Nella pagina del cliente, **Percorso di connessione** mostra il dispositivo che il cliente è acceso e l'intero modo da lì alla parte superiore del sito, un passo alla volta, con la porta ogni passo parte e la porta in cui arriva. I nomi avvolgono in pieno e collegano al dispositivo.

Ogni passo è la risposta dell'albero che spazia dove ha uno, lo stesso che utilizza [mappa di topologia](topology.md#spanning-tree): l'interruttore all'altra estremità della porta radice del dispositivo, gestito o meno. Un interruttore non gestito è mostrato dalla scoperta del nome sentito, marcato **non gestito**, e il percorso termina lì. Un dispositivo che è il bridge radice è la parte superiore del suo albero, quindi da lì il percorso sale solo un livello, a un router sopra un interruttore o un interruttore sopra un punto di accesso, mai indietro verso il basso nell'albero. Un punto di accesso il cui bridge non sente BPDUs si chiama radice, e continua a salire al suo interruttore.

Se l'albero non ha risposta, il passo viene dalla scoperta del vicino: un collegamento su una porta di bridge (o un membro di un bonded uno) piuttosto che una porta di gestione fuori banda, e tra quelli un vicino sentito oltre LLDP. I bridge passano MNDP e CDP su ma non LLDP, quindi un punto di accesso dietro un interruttore sente anche il router attraverso di esso, e solo il LLDP vicino, l'interruttore, è all'altra estremità del cavo. Quando i collegamenti sono ancora legati, un router viene prima di un interruttore, e un interruttore prima di qualsiasi altra cosa, e un vicino il cui proprio modo di salire è questo dispositivo viene ultimo (#365). A
vicino la console non riesce è un passo solo quando non c'è nessuno gestito, e solo se è stato sentito oltre LLDP. La parte superiore di un sito non ha modo di salire: quando il vicino migliore sale attraverso questo dispositivo ed è un livello inferiore, il percorso si ferma. Hover una freccia per vedere quale modo ha scelto.

Un percorso può attraversare in un altro sito. La scoperta corrisponde solo a un vicino a un dispositivo nello stesso sito, quindi un interruttore collegato a uno gestito in un altro sito sembra non gestito da qui. Il percorso lo mostra ancora come quel dispositivo gestito quando il vicino lo dimostra: il suo MAC è uno di quel dispositivo, nessun altro dispositivo dei dispositivi lo ha, e si chiama con il nome di quel dispositivo. Il sentiero prosegue poi nell'altro sito. Se non riesci a vedere quel sito, il passaggio mostra la scoperta del nome sentito, marcato **in un sito non si vede**, e il percorso si ferma lì.

Un cliente visto solo su uplinks, dietro attrezzature che la console non gestisce, è posto sul dispositivo più profondo nell'albero che lo vede su una porta che conduce verso il basso, piuttosto che su uno che lo vede sul suo senso in alto (la sua porta principale, o un collegamento a un dispositivo un livello superiore).

L'indirizzo di un dispositivo gestito viene ascoltato da ogni interruttore che lo circonda. La sua pagina dice così, si collega al dispositivo, e inizia il percorso lì; ha usato per iniziare a un vicino che l'ha sentito, e portare indietro al dispositivo stesso.

!!! note "Questo può essere spento"
    Il monitoraggio del cliente è il collettore più pesante sulla maggior parte delle flotte. **Impostazioni → Polling → Collezionisti** può disabilitarlo, a costo di questa pagina e tutto il alimentato da esso. Vedi [Polling e scaling](scaling.md).

## La lista {#the-list}

I dispositivi di rete non sono client, quindi l'elenco li lascia fuori: MAC indirizzi di dispositivi gestiti (qualsiasi interfaccia o radio), VRRP 's virtuale MACs, e interruttori, router e punti di accesso la console non riesce, ma che si annunciano oltre LLDP, CDP o MNDP come bridge, router o WLAN punto di accesso ( #363 ). Un telefono IP che dice anche che è un bridge, per la sua porta PC, rimane un client. La barra dei filtri dice quanti sono nascosti, con **show show show** per riportarli indietro.

Filtra per stato (online, o tutti compresi i client inattivi), tipo (wired o wireless), il dispositivo a cui un client è collegato, VLAN, o intervallo di segnale, nella stessa barra di filtro dell'elenco dei dispositivi. Cerca partite con hostname, MAC, indirizzo IP e fornitore. **Rifiuti**, l'intervallo di aggiornamento automatico e **Pugnale di Purge** siediti accanto al titolo della pagina. **Rifiuti** chiede ai dispositivi in vista di un sondaggio fresco e ricarica l'elenco mentre le loro risposte arrivano nei prossimi secondi; la pagina Wireless e Routing Refresh funziona allo stesso modo. Un aggiornamento non inizia mentre l'ultimo è ancora in caricamento, e un elenco che richiede più tempo
25 secondi da leggere viene interrotto e lo dice; ricerca, o filtro per dispositivo, per elencare meno.

Ogni colonna ordina. Con **Senza fili** selezionato, SSID, Segnale e Tasso sostituire la colonna Tipo e ordinare troppo; Segnale ordina prima forte sul primo clic. **Tasso** è la velocità di collegamento corrente del client, visto dal punto di accesso: TX è verso il client, RX da esso. E 'anche sulla pagina del cliente, e viene dal nuovo pacchetto Wi-Fi, il driver wireless legacy e CAPsMAN legacy allo stesso modo.

L'elenco ha una larghezza minima, quindi in una finestra stretta scorre lateralmente piuttosto che tagliare gli indirizzi IP (#336). Hover un nome abbreviato, fornitore, SSID, interfaccia o dispositivo per vedere tutto.

**Colonne** alla fine della barra del filtro mostra o nasconde colonne, a parte l'host (#336). Trascinare il bordo destro dell'intestazione di una colonna per renderlo più ampio o più stretto, e fare doppio clic su quel bordo per rimetterlo indietro. **Ripristina le colonne** ripristina i valori predefiniti. La scelta è ricordata nel tuo browser e si applica in ogni vista: una colonna nascosta rimane nascosta se stai guardando cablata, wireless o tutti i client.

**Attivo** significa che il cliente era presente al sondaggio più recente del dispositivo a cui è collegato. I client che scompaiono sono tenuti e contrassegnati inattivi piuttosto che cancellati, quindi la storia sopravvive a un computer portatile che chiude il coperchio; `retention_clients_days` (default 7) decide quanto tempo un client inattivo è tenuto.

## Identificazione {#identification}

Ogni client è classificato in una categoria — ingranaggi di rete, server, computer, telefono, TV, fotocamera, stampante, console di gioco, assistente vocale, casa intelligente, IoT — derivato dal suo prefisso del fornitore MAC e dal nome host.

Questa è una ipotesi, e a volte è sbagliato. Sia la categoria che il nome del display possono essere sovrascritti per cliente, e un override persiste attraverso sondaggi piuttosto che essere re-derivati. Utilizzare **nome personalizzato** per l'etichetta che si riconosce effettivamente il dispositivo da; il nome host che pubblicizza è tenuto accanto.

Il nome e la categoria personalizzati appartengono al cliente, ovunque si veda: un punto di interruttore o di accesso che lo vede per la prima volta dopo che l'hai rinominato utilizza anche loro, e così ogni lista, Top Talkers incluso. Prima di 1.1.5 un dispositivo che per la prima volta ha visto il client dopo il rinominamento non aveva alcun nome per esso, quindi alcuni luoghi hanno mostrato il venditore invece; l'aggiornamento riempie quelli in. I nomi rimangono all'interno di un sito: un cliente visto in due siti può avere un nome diverso in ciascuno.

## Dettagli del client {#client-detail}

Selezionando un client si apre la propria pagina:

| Sezione | Contenuto |
|---|---|
| **Connettività** | Connessione attuale, porta o radio |
| **Presenza** | Cronologia della presenza |
| **Traffico** | Cronologia del throughput per client |
| **Segnale** | Per i client wireless, RSSI nel tempo |
| **Roaming** | Passaggi tra access point e segnale a ogni passaggio |

Roaming e la cronologia dei segnali sono i due che rispondono alle domande che nessun altro può: un cliente che continua a cadere è di solito o roaming tra due AP che entrambi lo sentono in modo debole, o seduto al bordo di uno.

Quando un cliente va offline, la sua pagina mantiene la sua cronologia Wi-Fi: il traffico, il segnale e il roaming soggiorno, e **Ultimo percorso di connessione** mostra il punto di accesso che è stato l'ultima su. Il distintivo in cima dice **Offline**.

Le bande di qualità dei segnali sono −70 / −55 / −45 dBm. Un telefono in genere scende da una rete intorno −75 dBm, quindi qualsiasi cosa nella banda Poveri è a o oltre il bordo di utilizzabile. Le radio punta a punto dedicate sono un'eccezione e leggeranno Poveri mentre lavorano perfettamente.

## Client per porta {#per-port-clients}

La scheda **Porte** di un interruttore mostra che è fisicamente su ogni porta. Le porte Uplink e trunk vengono rilevate automaticamente — da un vicino LLDP, da MACs che spazia da diversi VLAN, o da un alto conteggio MAC — e mostrano una spiegazione piuttosto che elencare ogni MAC raggiungibile attraverso di loro. La tabella completa è un clic di distanza se lo vuoi.

## Azioni {#actions}

- **Elenchi degli indirizzi** (#145), nella pagina di un client accanto al suo indirizzo IP, o l'icona dell'elenco nella sua riga: gli elenchi degli indirizzi firewall del router, collegati dove l'indirizzo del client è già un membro. Tick o scollegare, o digitare un nuovo nome di lista, quindi **Applicare**. Un indirizzo può essere in diverse liste contemporaneamente.
    - Le voci di una regola del firewall aggiunta (dinamica) sono mostrate ma non possono essere cambiate qui.
    - Le liste di una regola del firewall sono marcate *usato per regole*. Ogni cambiamento passa attraverso Change Guard, che chiede prima di tutto ciò che prevede avrebbe chiuso la console fuori.
    - Se l'indirizzo è un contratto **dinamica** DHCP, un avviso lo dice: le liste seguono l'indirizzo, non il dispositivo. Rendere il contratto statico per tenerli insieme.
- **Scollegamento** (#338), su una pagina del client wireless o l'icona Wi-Fi-off sulla sua riga, lo rimuove dalla tabella di registrazione del suo punto di accesso, come **Rimuovi** fa in WinBox, quindi riassocia, normalmente entro secondi. Funziona con il pacchetto Wi-Fi, il driver wireless legacy e CAPsMAN legacy, ed è per gli operatori e gli amministratori nel sito del cliente. Se il client è uno dei tuoi dispositivi gestiti (un backhaul wireless in modalità stazione, ad esempio), chiede di nuovo prima, dal momento che questo abbassa il dispositivo e tutto raggiunto attraverso di esso fino a quando non si riconnette. Ogni disconnessione è in
  il registro dell'audit.
- **Wake-on-LAN** invia un pacchetto magico dal MikroTik più vicino al client, non dal gestore, quindi raggiunge i dispositivi che la console non può indirizzare.
- **Osservazioni** sono testo libero tenuto contro la MAC.
