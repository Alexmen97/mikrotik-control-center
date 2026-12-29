# Sistemi wireless e allineamento antenna {#wireless-systems-and-antenna-alignment}

**Sistemi wireless** è la categoria di dispositivi per bridge PTP/PtMP esterni, radio direzionali e CPE. Il tipo API/CSV è `wisp`; CSV accetta anche `ptp`, `ptmp` e `cpe`X. Il tipo memorizzato rimane `wisp` quando il nome del display cambia, mantenendo le classificazioni esistenti. I punti di accesso wireless interni ordinari conservano la categoria **Wireless AP**.

I dispositivi esistenti mantengono il loro tipo. In **Apparecchi → Modifica**, cambiare entrambi i bridge termina a **Sistemi wireless (PTP / PtMP / CPE)**. I modelli esterni riconosciuti e le interfacce W60G sono classificati come Sistemi Wireless quando sono stati adottati di recente; altri dispositivi possono essere classificati manualmente. I distintivi di tipo compatto e i filtri utilizzano **WS**, con il nome completo nelle forme del dispositivo. I dispositivi rimangono un unico collegamento laterale. La categoria appare nei filtri di dispositivo, cruscotto, importazione CSV, topologia e impostazioni di scoperta della rete. Le pagine wireless condivise coprono ancora tutte le apparecchiature radio e mostrano la sua categoria di dispositivi.

## Utilizzare l'allineatore {#use-the-aligner}

1. Aggiungi entrambe le radio a Manager utilizzando il loro RouterOS esistente API / API-SSL login.
2. Impostare il tipo di dispositivo a **Sistemi wireless**.
3. Aprire o dispositivo e scegliere **Allineamento antenna**.
4. Selezionare facoltativamente l'altro dispositivo Wireless Systems gestito. Scegliere l'interfaccia e peer MAC ad ogni estremità del link previsto. Una singola interfaccia/peer viene selezionata automaticamente; più scelte richiedono sempre una selezione. Un peer selezionato disconnesso viene mantenuto piuttosto che sostituito con un link non correlato più forte.
5. Regolare le antenne in piccoli passaggi mentre si guarda il segnale RX, le letture per catena/spread, SNR, CCQ, i tassi di collegamento e la cronologia del segnale. Meno negativo dBm significa più potenza ricevuta. Queste letture aiutano l'allineamento; non sostituiscono il bilancio di collegamento della radio e i limiti operativi.
6. **Abilitare il tono** dà audio del browser il cui passo aumenta con il segnale RX fresco più debole. **Reset migliore** inizia una nuova storia locale / migliore misurazione. Viene offerto a schermo intero quando il browser lo supporta.

Il rinfresco predefinito è un secondo; sono disponibili anche 500 ms e due secondi. Pausa, nascondendo la scheda del browser, lasciando l'allineatore, o cambiando il link interrompe le sue richieste. Le connessioni di backend sono condivise tra gli spettatori, con alla maggior parte due campioni/secondo per dispositivo, e si chiudono dopo dieci secondi di idle. Al massimo 16 dispositivi hanno sessioni di allineamento contemporaneamente. Nessun lavoro di allineamento di sfondo funziona. Una lettura dal vivo ha una scadenza di quindici secondi in modo che un dispositivo lento non può tenerlo aperto a tempo indeterminato.

Una vecchia lettura è tenuta per più di tre secondi, esplicitamente contrassegnata **Ultima lettura**, poi sgomberata. Le letture mancanti non migliorano mai il miglior valore o guidano il tono; in una vista accoppiata entrambe le estremità devono essere fresche per una lettura più debole-link. La storia e le migliori misurazioni sono dati di sessione del browser, non memorizzati in InfluxDB. La selezione di un dispositivo/interfaccia/peer diverso inizia una nuova storia. Le misurazioni non segnalate mostrano un trattino em, piuttosto che un punteggio zero o di qualità inventato. Un peer registrato senza una misurazione RX è etichettato **Segnale non disponibile**;
non viene segnalato come **Nessun link**. Altre misure segnalate rimangono visibili.

## Supporto e accesso RouterOS {#routeros-support-and-access}

L'implementazione utilizza il nativo di Manager `RouterOSClient` attraverso `DeviceCollector`, comprese le credenziali crittografate salvate, la sua configurazione API porta, API-SSL perno di certificato e verifica seriale del dispositivo. Non ha bisogno dell'applicazione standalone Python o di un secondo insieme di credenziali.

Gli adattatori di menu supportati sono legacy `/interface/wireless` (compresi RouterOS 6), `/interface/wifi`, `/interface/wifiwave2` precedente e `/interface/w60g`. Legacy wireless inizia con la stampa di registrazione semplice dello strumento standalone originale, quindi prova statistiche e dettagli non filtrati se manca il segnale RX. I risultati parziali sono combinati da interfaccia e peer MAC; un ID interfaccia di registrazione è abbinato al suo nome. Nessun filtro di proprietà viene utilizzato per quelle letture legacy. Le interfacce di stazione e bridge/AP possono utilizzare un monitor a colpo singolo quando necessario. Il monitoraggio prova il nome dell'interfaccia ed entrambi gli incantesimi supportati `once` prima
un'interfaccia ID, sintesi precedenti che non contengono misurazioni RX. Una lettura a livello AP non è mai assegnata a diversi client: deve identificare un registrato MAC o appartenere al singolo pari conosciuto. Il pavimento del rumore e CCQ non sono sostituti per il segnale ricevuto. I guasti di permissione/trasporto fermano i rimessi. Convalida la telemetria disponibile con il pacchetto e la versione RouterOS del dispositivo. Le stazioni W60G utilizzano il loro monitor individuale; W60G `rssi` viene visualizzato come dBm e il suo valore di qualità `signal` positivo viene visualizzato separatamente. I campi disponibili dipendono dal pacchetto RouterOS/model/version e dalle autorizzazioni dell'account.

Vengono utilizzati solo i comandi `print` e `monitor ... once`. La funzione non esegue mai una scansione o la modalità dirompente `align` di RouterOS, e non cambia mai le impostazioni radio. L'account RouterOS salvato ha bisogno di API/leggi l'accesso e il permesso di eseguire il monitor (comunemente `read,api,test`). SSH - solo i dispositivi hanno bisogno di loro API abilitato per primo. API-SSL viene utilizzato quando si tratta della connessione configurata del dispositivo.

`GET /api/wireless/:id/alignment` richiede l'autenticazione e l'accesso al dispositivo/sito su ogni richiesta, compresi i campioni memorizzati nella cache. Gli spettatori possono leggerlo. Il backend rifiuta i dispositivi al di fuori della categoria Wireless Systems e le radio di sola SSH anche se chiamate direttamente. Le risposte contengono solo una telemetria normalizzata, mai password radio o configurazione raw. I guasti di trasporto scartano la sessione e la successiva richiesta si ricollega. I menu non supportati si distinguono da errori di autorizzazione/connessione, quindi una lettura non disponibile non è rappresentata come un link di successo vuoto.

Per limitare una lettura di grandi dimensioni accidentali, un'istantanea copre al massimo otto interfacce, 256 peer di registrazione per interfaccia e otto monitor di stazione W60G per interfaccia. Il trucco è mostrato nella vista. Questo è uno strumento di allineamento dal vivo, non un sostituto per il collettore dei dispositivi normale.

Gli adattatori sono testati con i dispositivi; verificare la telemetria sulle vostre radio reali prima di affidarsi a un pacchetto/versione appena supportato nel campo.

Riferimenti RouterOS:

- [Tavolino di registrazione wireless](https://manual.mikrotik.com/docs/wireless/abgn/wireless-interface/#registration-table)
- [WiFi tabella di registrazione](https://help.mikrotik.com/docs/spaces/ROS/pages/224559120/WiFi)
- [W60G monitor e comportamento allineare](https://manual.mikrotik.com/docs/wireless/w60g/)
- [Monitor stazione W60G](https://manual.mikrotik.com/docs/cli-reference/interface/w60g/station/monitor/)
