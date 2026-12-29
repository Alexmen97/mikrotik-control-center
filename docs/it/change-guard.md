# Change Guard e integrità della configurazione {#change-guard-and-config-health}

[← Indice della documentazione](README.md)

RouterOS applica ogni comando immediatamente e in modo indipendente. Non offre transazioni, annullamento automatico o verifiche tra oggetti diversi. Una modifica può quindi interrompere la connessione usata per gestire il dispositivo. MikroTik consiglia di tenere pronta una console seriale prima di attivare il filtro VLAN.

La piattaforma offre tre livelli di protezione. Questa guida spiega come funzionano e come configurarli. Trovi una sintesi nel [README](https://github.com/Alexmen97/mikrotik-control-center/blob/main/README.md#funzioni-principali).

## Change Guard e ripristino automatico sul dispositivo {#change-guard-device-side-auto-revert}

Per ogni modifica protetta la console segue questa procedura.

1. Il dispositivo salva localmente un **punto di ripristino**.
2. La console programma il **ripristino automatico** allo scadere del tempo previsto.
3. Applica la modifica.
4. Verifica che il dispositivo sia raggiungibile **aprendo una nuova connessione**.
5. Se la verifica riesce, annulla il ripristino programmato ed elimina il punto di ripristino. Se il dispositivo è irraggiungibile, lo lascia ripristinare autonomamente.

Il dispositivo salva il punto di ripristino *prima* di programmare l'operazione. La configurazione ripristinata esclude quindi sia la modifica sia l'operazione programmata. Questo evita un ciclo di ripristini.

La procedura usa l'API di RouterOS e funziona anche sui dispositivi privi di credenziali SSH.


### Modifiche protette {#covered-changes}

Ogni scrittura che può togliere un dispositivo dalla rete viene eseguita sotto Change Guard. Alcuni sono anche simulati prima, quindi un cambiamento previsto per tagliare la gestione viene fermato prima che venga applicato; il resto è protetto da auto-ritorno da solo.

| Ambito | Operazioni | Predetti? |
|---|---|---|
| Filtro di Firewall | aggiungere, modificare, abilitare/disattivare, spostare, eliminare | Sì, in ordine di regola (vedere [Regole di Firewall](#firewall-rules)) |
| Elenco degli indirizzi Firewall | aggiungere, modificare, abilitare/disattivare, rimuovere | Sì. |
| firewall IPv6 | filtro, NAT e liste degli indirizzi: aggiungere, modificare, abilitare/disattivare, spostare, eliminare | No; auto-ritorno solo, richiesto quando la console si connette su IPv6 (vedi [Regole di Firewall](#firewall-rules) ) |
| Bridge | VLAN filtraggio per attivare | Sì. |
| Bridge | spostare le porte tra bridge, creare un bridge con la mossa, eliminare un bridge vuoto | Sì. |
| Porte | PVID e con tag / abbonamento abbonato | Sì. |
| Porte | abilitare/disattivare | Sì. |
| Porte | MTU, FEC, controllo del flusso, velocità, PoE | Segnalato quando la porta trasporta la gestione |
| Bridge VLAN | aggiungere, aggiornare, eliminare, copiare da un altro switch | Sì. |
| Indirizzo | Indirizzo IP aggiungere, modificare, rimuovere | Sì. |
| interfacce VLAN | aggiungere, modificare, abilitare/disattivare, rimuovere | Sì; una modifica MTU è contrassegnata quando l'interfaccia trasporta la gestione |
| Routing | aggiungere percorso statico, rimuovere | Sì. |
| Routing | regole di routing, OSPF, BGP, tabelle di routing, filtri di rotta | No. |
| Obbligazione | creare, modificare, eliminare | Segnalato quando un membro o il legame porta la gestione |
| Servizi | servizio di gestione abilitare/disattivare | Sì. |
| NAT | aggiungere, modificare, spostare, eliminare | No. |
| WireGuard | interfaccia abilitare/disattivare, eliminare | Sì; il tunnel che arriva la console è di sola lettura, sotto |
| WireGuard | interfaccia modifica, peers | Segnalato quando il tunnel porta la gestione; il tunnel della console è in sola lettura, sotto |
| Senza fili | interfaccia modificare, abilitare/disattivare, eliminare; modifica profilo di sicurezza, eliminare | Abilitare/disattivare ed eliminare predetto; modifiche contrassegnate quando l'interfaccia trasporta la gestione |
| Connessione Wi-Fi gratuita | setup hotspot, attiva/disattiva server, rimuovere | Impostazione contrassegnata quando l'interfaccia scelta trasporta la gestione |

"Flagged" significa che il cambiamento non può essere simulato, ma perché tocca qualcosa che la connessione della console passa attraverso, ripristino automatico diventa obbligatorio per esso (vedere [Quando la protezione è richiesta](#when-protection-is-required)).

### Tunnel WireGuard della console {#the-managers-wireguard-tunnel}

Quando la console raggiunge un dispositivo attraverso WireGuard, quel tunnel viene lasciato da solo da qui (#205). E' l'interfaccia WireGuard che o tiene l'indirizzo a cui la console si connette, o riporta il percorso del dispositivo alla console. IPv4 e IPv6 contano entrambi, quindi si trova anche un tunnel IPv6-solo, e così è un dispositivo aggiunto dal nome host (l'indirizzo effettivamente raggiunto è quello cercato).

- La pagina WireGuard lo segna **Protetto**, dice perché, e mostra l'interfaccia e ogni peer su di essa in sola lettura: nessun spegnimento, editing o cancellazione, e nessun aggiunta di peers. Il peer che trasporta l'indirizzo della console è contrassegnato *Manager*.
- La API rifiuta qualsiasi cambiamento a quell'interfaccia o ai suoi coetanei, tra cui spostare un altro peer su di esso, con la ragione.

Modificarlo sul dispositivo stesso (WinBox o il terminale), o spostare la gestione dal tunnel prima. Altre interfacce WireGuard funzionano come prima, sotto Change Guard.

Se il dispositivo non traccia le connessioni, la console non può vedere il proprio indirizzo lì, quindi il peer che lo trasporta non può essere singled out (*Forse manager*X su ogni peer). Il tunnel è protetto in entrambi i casi.

La creazione di un legame sposta anche l'appartenenza ai porti membri VLAN sul legame, e la cancellazione dà ai porti il loro VLAN indietro. Prima di 0.24.44 una porta taggato su una VLAN divenne un legame che non era, e che VLAN ha smesso di attraversare il collegamento.

Ogni cambiamento custodito richiede pochi secondi più di uno non protetto: il dispositivo salva prima un punto di ripristino, e la console dimostra che può ancora connettersi prima di disarmare.

### Una modifica alla volta per dispositivo {#one-change-at-a-time-per-device}

Mentre viene applicata o verificata una modifica protetta, altre scritture allo stesso dispositivo vengono rifiutate con HTTP 409 e `code: "device_busy"`. Un revert ripristina un backup preso prima del suo cambiamento, quindi una scrittura che scivolava tra sarebbe annullata con esso. Le letture, la diagnostica e i record della console (locazione, monitoraggio) non sono influenzati.

### Cosa vedi quando spara {#what-you-see-when-it-fires}

Finale verificato alla fine di un CRS che esegue RouterOS 7.23.3 eliminando deliberatamente l'indirizzo di gestione di un interruttore:

```
T+0      restore point saved, revert scheduler armed, change applied
T+0s     device drops off the network
T+40s    manager gives up after 4 fresh connection attempts and reports back
T+120s   device restores its own backup and reboots
T+3m     device is back, change undone, scheduler and restore point gone
```

La richiesta ritorna **HTTP 200** con `guard.auto_reverting: true` e il messaggio *"Contatto con il dispositivo è stato perso durante l'applicazione di questa modifica. Si sta ristabilindo e dovrebbe tornare a breve."* — deliberatamente non un errore.

Questo è importante. I cambiamenti più pericolosi sever la connessione stessa che li trasporta, così il API tempo di chiamata fuori anche se il cambiamento è riuscito sul dispositivo. **L'accessibilità, non l'eccezione, decide il risultato.** Un cambiamento che lancia mentre il dispositivo è ancora raggiungibile è un vero fallimento, e la guardia è disarmata immediatamente in modo che nulla si riavvia per nulla.

L'eccezione è un cambiamento che non riesce a far parte della pista: un legame mezzo costruito, una entrata VLAN rimossa ma non ri-aggiunta, un ripristino che si è fermato al centro. Il dispositivo non è poi in né il vecchio stato né quello nuovo, quindi la deviazione è lasciata armata e lo rimette (#281). Un passo che il dispositivo chiaramente respinto prima che qualcosa fosse scritto è un fallimento ordinario; una risposta perduta conta come eventualmente applicato.

Anche la console non manterrà un cambiamento una volta che il revert è entro 20 secondi dal licenziamento, o oltre: cancellarlo poi correrebbe il revert. Lascia correre il ritorno e lo dice. Per annullare un revert esso disabilita il programmatore, lo legge di nuovo disabilitato, e solo allora lo rimuove, in modo che una risposta persa non può essere scambiata per una deviazione che ha già iniziato.

### Storia della guardia {#guard-history}

Ogni cambiamento protetto viene registrato per dispositivo:

| Stato | Significato |
|---|---|
| `committed` | Cambio applicato, dispositivo confermato raggiungibile, guardia disarmata e provata scomparsa |
| `reverted` | Contatto perso; il dispositivo è stato lasciato per ripristinare se stesso |
| `failed` | Cambiamento respinto dal dispositivo; niente applicato, guardia disarmata |
| `uncertain` | Cambiare applicato e il dispositivo è raggiungibile, ma il programmatore di deviazione non poteva essere confermato rimosso, o era già andato, in modo che il rivert potrebbe già essere eseguito. Il dispositivo può ripristinare (o aver ripristinato) la sua configurazione precedente; l'interfaccia utente dà il tempo e dice quale. |

Il disarmo è contato solo una volta che la console ha riletto i programmatori del dispositivo e ha visto il ritorsione andato. Una lettura fallita è un fallimento, non una lista vuota: prima di 0.24.36 una lettura timed-out potrebbe registrare `committed` mentre il revert rimase armato e successivamente annullare il cambiamento. Mentre una deviazione può ancora sparare, il dispositivo rimane bloccato contro altre modifiche protette.

### Impostazioni {#settings}

**Impostazioni → General → Cambia Guardia** ha tutti e tre (solo admins; prima di 0.48.0 possono essere impostati solo attraverso l'API).

| Impostazione | Predefinito | Descrizione |
|---|---|---|
| `change_guard_enabled` | `true` | Interruttore Master. Quando spento, le modifiche di routine sorvegliate si applicano senza rete di sicurezza, e le modifiche che hanno bisogno di protezione (vedi sotto) sono rifiutate. |
| `change_guard_mode` | `binary` | Vedi di seguito. |
| `change_guard_timeout_sec` | `120` | Quanto tempo il dispositivo aspetta prima di salvarsi. |

**Scegliere una modalità:**

| Modalità | Che cosa fa il revert | Riavviati? | Le esigenze di accesso |
|---|---|---|---|
| `binary` (default) | Ripristina una `/system backup` presa poco prima della modifica: l'intera configurazione, esattamente | **Sì.** | il permesso `policy` (il gruppo `full` ha esso) |
| `script` | Rimette solo i menu che il cambiamento potrebbe toccare, esattamente | No. | il gruppo `write` è sufficiente |

`binary` rimette tutto, qualunque sia il cambiamento fatto, al costo di un riavvio quando si accende.

`script` evita il riavvio (#258). Prima della modifica legge i menu che tipo di cambiamento può toccare e scrive un ripristino per esattamente quelli, tenuti sul dispositivo come `/system script` voci che il programmatore di ritorsione funziona:

- righe il cambiamento modificato sono impostati di nuovo ai loro vecchi valori, righe che ha cancellato vengono aggiunti indietro, e le righe che ha creato vengono rimosse (in abbinamento agli id interni di RouterOS, che sopravvivono alle modifiche);
- filtro firewall e NAT sono ricostruiti nel loro vecchio ordine, e solo se ogni regola potrebbe essere aggiunta indietro;
- il programmatore si rimuove prima, quindi una volta viene eseguito un revert.

Copre le modifiche di bridge e di porta (VLAN, PVID, porte in movimento tra bridge, VLAN, obbligazioni), impostazioni della porta, indirizzi IP, rotte statiche, servizi, filtro firewall, NAT e elenchi di indirizzi. Qualsiasi altra modifica (comandi di rigonfiamento, firmware, protocolli di routing, WireGuard, wireless, hotspot) è protetta con un punto di ripristino binario invece, anche in modalità script, e il record di guardia lo dice. I dispositivi RouterOS 6 utilizzano sempre binari.

Prima che la modalità di script 0.48.0 abbia salvato una `/export` completa e l'ha importata in revert. `/import` si ferma al suo primo errore, e un'esportazione completa inizia aggiungendo oggetti che già esistono, in modo che il ritorsione si sia fermata sulle sue prime linee e non abbia ripristinato nulla. Se avessi impostato `change_guard_mode` a `script`, le modifiche non erano protette fino a questa versione.

**Scegliere un timeout:** deve superare il tempo necessario alla console per verificare la raggiungibilità — circa 40 secondi attraverso quattro tentativi di connessione — con margine per un dispositivo lento. Troppo corto e un dispositivo sano ritorna un buon cambiamento; troppo lungo e un'estrazione dura più a lungo di quello che deve.

## Previsione della perdita di accesso {#lockout-prediction}

Invece di bloccare le operazioni che qualcuno una volta deciso erano pericolosi, la piattaforma legge lo stato del dispositivo dal vivo, risolve come la console effettivamente raggiunge il dispositivo, simula il cambiamento proposto contro quel modello, e segnala qualsiasi invariante che capovolge da soddisfatto per violato.

Due dettagli rendono il risultato preciso piuttosto che semplicemente prudente:

- La **indirizzo della console**, come lo vede il dispositivo, è letta dal monitoraggio della connessione del dispositivo, piuttosto che essere trattata come inconoscibile dietro NAT. Quando altri host (uno strumento di monitoraggio, WinBox) sono collegati alla porta API, la console sceglie la propria sessione dalla sua porta sorgente; se non può, lo dice e funziona dal gateway predefinito invece di indovinare.
- Solo ciò che è necessario è letto dal dispositivo: le connessioni alla sua porta API, e le rotte il cui prefisso copre l'indirizzo della console (il dispositivo sceglie il più lungo di quelli, e includono sempre la rotta predefinita). Un router che trasporta una tavola BGP completa utilizzata per ogni percorso e ogni connessione tracciata, che potrebbe richiedere minuti; lo stesso vale per il controllo del tunnel della pagina WireGuard (#313).
- La **ingressi porta** è presa dal tavolo di inoltro del bridge, quindi è la porta che il traffico arriva effettivamente, non un'ipotesi da topologia.

Cosa segue il modello:

- l'indirizzo, l'interfaccia che lo tiene, e la porta madre di un'interfaccia VLAN, quindi disabilitando `ether1` sotto `vlan10` è catturato;
- il bridge e la sua tavola VLAN, tra cui un'interfaccia VLAN raggiunta attraverso una porta di accesso la cui PVID è quella VLAN (tagged alla CPU, non montata sul filo);
- un legame che tiene l'indirizzo, sotto la sua interfaccia VLAN, o come la porta di ingresso;
- la porta che tiene l'indirizzo, o la porta madre della sua interfaccia VLAN, essendo spostata in un bridge, dove avrebbe smesso di ricevere la gestione (#281);
- il percorso di ritorno a un manager off-subnet: quello che il dispositivo avrebbe effettivamente scelto (prefisso più lungo, quindi la distanza) nella tabella di routing (VRF) la sessione di gestione utilizza (il API servizio `vrf`X, o VRF la sua interfaccia è in, altrimenti `main`), quindi un percorso predefinito altrove non conta, e un percorso buco nero non conta come nessun ritorno. Il router è richiesto per le rotte che coprono l'indirizzo della console in ogni tabella; la tabella viene scelta in seguito. Un percorso in qualsiasi altra tabella non è trattato come incidere sulla gestione, e se la tabella non può essere confermata (ad esempio `/ip/vrf` è illeggibile) i rapporti di controllo incerti;
- il servizio API e la catena firewall di input.

Una lettura fallita durante il controllo non viene mai presa come "niente lì": il controllo non riesce, e il cambiamento quindi richiede auto-ritorno. Le modifiche VLAN sono simulate con lo stesso codice di pianificazione che il dispositivo usa, in modo che la previsione e la scrittura non possano essere in disaccordo su quali file cambiano. (Prima di 0.24.49 una porta elencata sia come taggata che non montata per una VLAN è stata simulata sia come; la scrittura lascia intasata).

L'avvertimento che ne risulta nomina il meccanismo:

> **Questa modifica è prevista per ridurre l'accesso alla gestione a LAB-NW-100G.**
> La gestione arriva senza precedenti `sfp28-1` ( PVID 1) — il gateway MAC è imparato lì —
> ma VLAN 1 non ha bridge VLAN elenco `bridge1` come membro non registrato.

### Regole di Firewall {#firewall-rules}

La catena di input viene valutata come RouterOS lo fa, vince la prima partita, per la connessione che la console apre realmente: una nuova connessione TCP dal suo indirizzo alla porta API, arrivando sull'interfaccia che tiene l'indirizzo di gestione. Sono seguite liste di indirizzi, elenchi di interfacce e salti in catene personalizzate. Tutto ciò che il controllo non può valutare (tcp-flags, limiti di tasso, segni, tempo) conta come "forse", e una regola che forse corrisponde rende la risposta "non può dire" piuttosto che una supposizione.

Quindi, abilitare una regola di goccia messa in scena con il gioco, spostando una goccia sopra la regola che accetta la console, eliminando che accetta la regola, o rimuovendo o disabilitando l'ingresso della console in una lista di indirizzi accettati viene catturato prima che venga applicato. La configurazione predefinita di RouterOS è compresa correttamente: consente al traffico LAN di raggiungere la fine della catena, quindi appending a drop-all a esso è previsto come un lockout.

Viene controllata solo la tabella del filtro IPv4. Le regole nella tabella grezzo non sono, e un gestore che collega IPv6 non è affatto interessato dal filtro IPv4. I cambiamenti del firewall IPv6 (#312) non sono prevedibili: quando la console si connette al dispositivo tramite l'indirizzo IPv4 non può toccare la sua connessione, e vengono eseguiti con il ripristino automatico come al solito. Quando si collega con l'indirizzo IPv6 o con il nome host, è necessario per loro il ripristino automatico. Se il dispositivo ha il monitoraggio della connessione disattivato (RouterOS lo attiva solo una volta che esistono regole firewall), l'indirizzo della console non è noto, quindi le regole per un numero di indirizzi di origine come "non può
"dillo".

### Superare un verdetto {#overriding-a-verdict}

Decisamente imbarazzante. La API richiede `confirm_lockout: true` nel corpo di richiesta, e l'interfaccia utente richiede di digitare il nome del dispositivo. Il cambiamento poi funziona sotto Change Guard indipendentemente, quindi un override è una decisione di *affidarsi a* auto-ritorno - per non bypassare la protezione.

### Quando la protezione è richiesta {#when-protection-is-required}

Auto-revert è obbligatorio, non è il miglior sforzo, per un cambiamento che:

- ha confermato oltre un avvertimento di blocco,
- la previsione è stata contrassegnata come un avvertimento, o
- non poteva essere analizzato (lo stato del dispositivo non poteva essere letto), o
- dipende da qualcosa che il controllo non poteva valutare, tra cui un controllo che non è riuscito a eseguire, o un cambio di porta su un bridge in cui la gestione portuale arriva non è noto.

Un backup di ripristino, e spostando le porte in un bridge dopo aver confermato che un indirizzo su di loro smetterà di funzionare, sempre ne ha bisogno. Un ripristino funziona ancora quando Change Guard è spento in Impostazioni, e dice che è corsa senza auto-ritorno.

Una lettura fallita di qualsiasi parte dello stato del dispositivo conta come "non può essere analizzata". Prima di 0.24.44 una lettura fallita è stata trattata come un tavolo vuoto, che potrebbe produrre un sicuro "sicuro".

Se il dispositivo non può braccio ripristino automatico per uno di questi (l'utente API non può salvare un backup o aggiungere un programmatore, il flash è pieno, o Change Guard è spento), il cambiamento è **rifiutato prima che tutto venga applicato**, con HTTP 422 e `code: "guard_required"`X. Fino a 0.24.36 corse non protetto e lo disse solo dopo. Comandi in blocco con Change Guard spuntati seguono la stessa regola: un dispositivo che non può braccio è contrassegnato fallito, che conta verso l'arresto-su-fallimento.

La finestra di dialogo di blocco controlla questo prima di confermare, in modo da non promette mai protezione il dispositivo non può dare:

```
POST /api/devices/:id/change-guard/check   ->  { "ready": true, "mode": "binary", "reason": null }
```

Il controllo fa quello che fa una vera guardia, con nomi di getta: salva un punto di ripristino e aggiunge un scheduler, quindi rimuove entrambi.

Una violazione preesistente è riportata separatamente da uno che il vostro cambiamento causerebbe. Questa distinzione conta: se un invariante è già rotto, quel controllo non può rilevare una nuova rottura, e il verdetto lo dice piuttosto che implicare un risultato pulito. Un avvertimento preesistente che il vostro cambiamento avrebbe fatto i conti critici come causato dal cambiamento.

### Sonda di capacità {#capability-probe}

```
POST /api/devices/:id/change-guard/probe
```

Segnala quali meccanismi di sicurezza un dispositivo realmente supporta, testato sul dispositivo piuttosto che assunto. Non distruttivo — crea e rimuove un programmatore innocuo e non lascia nulla indietro.

Stabilisce anche se `/system history` può ripristinare un cambiamento senza un riavvio. Misurata su RouterOS 7.23 sul binario API:

| Comando | Risultato |
|---|---|
| `/system/history/print` | opere |
| `/system/history/undo` | nessun comando |
| `/undo numbers=<id>` | parametro sconosciuto |
| `/undo` | lavori — ritorna l'azione più recente, nessun riavvio |

Undo è quindi reale, ma **untargeted**, e non può sostituire il ripristino automatico: un interruttore di uomo morto deve sparare una volta che la console ha già perso il contatto, e l'emissione di un disordine richiede il contatto che è stato appena perso. Il ripristino binario rimane il default.

## Verificare una modifica prima di applicarla {#reviewing-a-change-before-applying-it}

La maggior parte delle forme di modifica hanno un pulsante **Cambiamenti di recensione** accanto a Save (#255). È opzionale: Salva funziona esattamente come prima, e la recensione appare solo quando lo chiedi.

Le modifiche della recensione eseguono il modulo attraverso lo stesso codice di Save, contro il dispositivo live, ma nulla viene inviato: ogni scrittura viene registrata invece, e nulla viene salvato nel gestore. Una finestra mostra quindi:

- **Variazioni**: ogni elemento che sarebbe stato aggiunto, cambiato o rimosso. Una modifica elenca ogni impostazione con il suo valore attuale e quello nuovo. Una rimozione mostra che l'elemento viene rimosso. Le impostazioni del dispositivo sono già elencate come "Set pronto" piuttosto che come modifiche.
- **Comandi**: lo stesso scrive dei comandi dei terminali RouterOS, con un pulsante Copia. Gli articoli sono selezionati per nome, o per il loro interno id dove il menu non ha nomi, mai per commento.
- **La previsione di Change Guard**: un avviso o un blocco previsto appare in cima, lo stesso verdetto che Save vi darà, senza che il cambiamento venga rifiutato.

Passphrases, chiavi e password sono mostrati come *(nascosto)*, sia come valori che nei comandi. Il pulsante di applicazione della finestra, etichettato come il modulo (**Aggiungi VLAN**, **Salva la regola**), si applica attraverso il normale Salva, con Change Guard come al solito. Chiudilo per tornare al modulo.

La recensione è disponibile su:
- **VLAN:** aggiungere e modificare.
- **Porte:** l'editor di porta (configurazioni di collegamento e ruolo VLAN).
- **Indirizzi e percorsi IP:** aggiungendo e modificando un indirizzo in posizione. Una rete o un indirizzo di trasmissione ( 192.168.33.0 /24, 192.168.33.255 /24) è rifiutato, con un indirizzo host suggerito. Così è un percorso la cui destinazione non è un indirizzo IPv4 o prefisso (10.100.32.256/24), o il cui gateway legge come indirizzo, ma non è uno.
- Regole di routing **Routing:**, istanze e aree OSPF, connessioni BGP, filtri di route, tabelle di routing.
- Filtro **Firewall:** e regole NAT, e liste di indirizzi.
- **Le code di larghezza di banda.**
- server **DHCP:**, pool e locazioni statiche.
- Impostazioni **DNS:** e record statici.
- **NTP e WireGuard:**   NTP impostazioni, e WireGuard interfacce e coetanei.
- Impostazioni di interfaccia **Senza fili:** su un AP.

I comandi e i modelli Bulk mostrano già i loro comandi prima di eseguire, e così fare Config Health correzioni.

Un'anteprima è registrata nel registro di audit come `PREVIEW` seguito dalla richiesta, quindi non si sbaglia per un cambiamento.

## Integrità della configurazione {#config-health}

Un audit programmato, di sola lettura per le configurazioni RouterOS accetta senza reclamo e poi tranquillamente non riesce a onorare. Ogni ricerca spiega cosa fa alla rete, come risolverlo, quanto tempo è stato presente e collega la relativa documentazione MikroTik.

I risultati appaiono nella parte superiore della scheda **Configurazione** del dispositivo e nella *Cose da gestire*X del cruscotto.

### Correzioni di un clic {#one-click-fixes}

I risultati con una correzione nettamente corretta hanno un pulsante **Risolvilo.** (#239). Mostra prima il cambiamento esatto, poi lo gestisce sotto Change Guard, e l'audit corre di nuovo in seguito in modo che il risultato chiarisca:

| Trovare | Risolto |
|---|---|
| Spanning albero su un bridge | `/interface/bridge set <bridge> protocol-mode=rstp` |
| Bridge corsa classico STP | `/interface/bridge set <bridge> protocol-mode=rstp` |
| interfaccia VLAN il cui VLAN il bridge non è contrassegnato in | Aggiunge il bridge alle porte contrassegnate di VLAN, creando l'ingresso se non c'è. Una VLAN che fa parte di un ingresso multi-VLAN è lasciato per voi per cambiare sul dispositivo |
| Porta di accesso ancora in altri VLAN | Salva la porta come accesso di nuovo, come fa l'editor portuale: rimane intasato nel suo PVID E'... VLAN e lascia l'uno all'altro. VLAN in una riga di gamma che copre anche PVID è lasciato, e il risultato dice quale |

Gli altri non hanno pulsante, e dire perché: la maggior parte hanno più di una soluzione ragionevole (movi l'indirizzo o porta fuori dal bridge? abbassare la MTU o alzare la L2 MTU?), e dispositivo-mode può essere cambiato solo al dispositivo. Il loro consiglio è invariato.

### Che cosa controlla? {#what-it-checks}

| Trovare | Conseguenza |
|---|---|
| Indirizzo IP su una porta di schiava del bridge | L'indirizzo è servito dal bridge, o non affatto |
| interfaccia VLAN su una porta slave bridge | L'interfaccia non riceve nulla; la gestione può essere irraggiungibile |
| interfaccia VLAN aggiunta come una porta del bridge, a meno che non sia una porta del bordo | BPDUs uscire taggato, che 802.1w non consente |
| schiavo di Bond che è anche una porta di bridge | percorso di inoltro non definito; il legame perde silenziosamente i membri |
| interfaccia VLAN il cui VLAN il bridge non è contrassegnato in | L'interfaccia è su e non porta nulla |
| Gestione sopravvissuta solo a una entrata dinamica VLAN | Funziona oggi; scompare il momento in cui una porta ammette solo cornici taggati |
| Porta in no VLAN su un bridge filtrante | Collegamenti in alto, poi ogni cornice è calata |
| Ingresso bridge multi-VLAN con porte non montate | Ambiguo; RouterOS avverte e lo applica comunque |
| PVID accanto a `frame-type=admit-only-vlan-tagged` | La PVID è memorizzata ma non applicata |
| Porta di accesso (impegna solo cornici non montate) ancora elencata in altri VLAN | L'interruttore continua a inviarne la VLAN e a cadere ciò che torna contrassegnato. Un set per accedere prima che 1.0.4 fosse lasciato come questo |
| Diversi bridge in competizione per l'offload hardware su un dispositivo con un chip di commutazione (non su un CHR o x86, che non hanno, #673) | Una silenziosa ricade indietro a CPU in avanti |
| Routing tra VLAN sulla CPU di un chip di commutazione che può farlo in hardware | Inter... VLAN il traffico scorre a una frazione della velocità dei porti; vedi [Routing tra VLAN in hardware](devices.md#routing-between-vlans-in-hardware) |
| MTU sopra L2MTU | Grandi cornici cadute senza errore |
| Duplicare l'indirizzo su due interfacce nello stesso VRF | Solo uno può rispondere; che non è indicato dalla configurazione. `/32` gli indirizzi, compresi gli indirizzi senza prefisso, sono esclusi solo quando la rete riportata differisce dall'indirizzo. VRF appartenenza segue ordinato VRF ingressi (RouterOS 7 `/ip/vrf` o RouterOS 6 `/ip/route/vrf` ) e liste di interfaccia; interfacce senza espliciti VRF sono controllati insieme in `main`. Se l'adesione non può essere determinata, l'audit lo segnala come non confermato invece. |
| Firewall differisce dalla sua [zone](devices.md#zones) | Una regola è stata aggiunta, modificata o rimossa al di fuori MTM, quindi la tabella non fa più ciò che dice la matrice |
| La porta in entrata respingerebbe la gestione dei frame arriva in | `admit-only-vlan-tagged` su una porta che trasporta una gestione non registrata lo scende all'ingresso, mentre ogni riga VLAN elenca ancora la porta |
| Spanning tree off su un bridge con diversi porti attivi | Niente ferma un loop; il secondo cavo che qualcuno collega diventa una tempesta di trasmissione |
| Bridge running classic STP piuttosto che RSTP | La convergenza richiede decine di secondi in cui RSTP prende sotto uno |
| Spegnimento albero con interruttori su due o più porte (criticale) | Un cavo randagio tra questi interruttori è un loop niente qui si romperà |
| Radice di spanning-tree scelta dal più basso MAC (priorità di default su ogni bridge) | Aggiungere o sostituire un interruttore e la radice può muoversi ad esso; l'albero si riconverga intorno a una scatola nessuno ha scelto |
| Un punto di accesso è la radice dell'albero di spanning su altri switch | Il suo reboot o il collegamento lembo riconverte l'intero albero |
| Il dispositivo-mode blocca il programmatore | Change Guard non può armare il suo automatico disfare, in modo che i cambiamenti che potrebbero tagliare la gestione sono rifiutati |
| Blocchi di movimento dispositivo bandwidth-test, sniffer, hotspot o fetch | Il test di larghezza di banda, la cattura dei pacchetti, la procedura guidata guest WiFi o l'adozione attraverso questo dispositivo non sono consentiti con "non consentite da dispositivo-mode" |
| RouterOS ha contrassegnato il dispositivo | RouterOS ha trovato la configurazione che considera sospetto; dispositivo-mode non può cambiare fino a quando non è sgomberato |

Cambiando [dispositivo-mode](https://help.mikrotik.com/docs/spaces/ROS/pages/93749258/Device-mode) ha bisogno di qualcuno al dispositivo: RouterOS chiede una pressione del pulsante o un ciclo di alimentazione per confermare.

### Impostazioni {#settings_1}

| Impostazione | Predefinito | Descrizione |
|---|---|---|
| `config_health_enabled` | `true` | Esegue l'audit in piedi |
| `config_health_interval_min` | `60` | Cadence per dispositivo — una sola snapshot di sola lettura rispetto alla API |

Entrambi sono sotto **Impostazioni → General → Configurazione Salute**. Prima di 0.24.37 il programmatore non li ha mai letti, quindi l'audit ha sempre funzionato orariamente qualsiasi cosa abbiano detto.

### Una nota sui falsi positivi {#a-note-on-false-positives}

Le regole sono calibrate contro hardware reale piuttosto che documentazione da sola. Ad esempio, RouterOS 7 trasferisce un indirizzo configurato su una porta slave del bridge sul bridge stesso (`actual-interface`), in modo che la configurazione delle scorte funzioni - e viene segnalato come informativo piuttosto che critico. Allo stesso modo, una porta che appartiene a no VLAN è riportata solo quando è in realtà attiva, perché una porta non montata che trasporta nessuna configurazione non è un difetto.
