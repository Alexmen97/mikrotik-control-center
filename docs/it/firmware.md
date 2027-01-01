# Aggiornamenti del firmware {#firmware-rollouts}

[← Indice della documentazione](README.md)

Aggiornare RouterOS attraverso una rete in gruppi, con una pipeline verificata per dispositivo e un punto di arresto prima che una cattiva costruzione raggiunga tutto.

## Pagina Firmware {#the-firmware-page}

**Versioni dei dispositivi** elenca RouterOS di ogni dispositivo, l'ultima sul suo canale, e RouterBOOT. I dispositivi con nulla da installare sono nascosti per impostazione predefinita; **Mostra up-to-date (N)** li riporta indietro, e la scelta è ricordata.

**Non noto.** nella colonna Status significa che il proprio controllo di aggiornamento del dispositivo non ha segnalato alcuna nuova versione (#586), quindi potrebbe essere fuori data. Di solito significa che il dispositivo non può raggiungere il server di aggiornamento di MikroTik: un x86 o CHR senza accesso a internet, un problema DNS, o un canale di aggiornamento che non può raggiungere. Questi dispositivi non sono contati fino ad oggi e non sono nascosti.

La pagina mostra il rollout in esecuzione o ultimo e i cinque prima di esso. **Tutti gli aggiornamenti della storia** apre ogni rollout, il più nuovo prima, 25 a una pagina; fare clic su uno per vedere i suoi dispositivi e passaggi.

**Controlla tutti gli aggiornamenti** chiede ad ogni dispositivo online per il suo nuovo RouterOS e legge anche il RouterBOOT, quindi un aggiornamento del bootloader che un nuovo RouterOS porta mostra subito piuttosto che al controllo giornaliero. Un rollout lo legge anche una volta che un dispositivo è tornato sulla sua nuova versione.

Il controllo e l'installazione di RouterOS e RouterBOOT di un singolo dispositivo sono sulla scheda **Firmware** di quel dispositivo, che si collega a questa pagina per l'aggiornamento di diversi dispositivi contemporaneamente. Il banner del cruscotto "Aggiornamenti disponibili" apre questa pagina.

## Tempi di attesa {#timeouts}

Due impostazioni, entrambe in pochi minuti, cambiate senza riavviare:

| Impostazione | Predefinito | Descrizione |
|---|---|---|
| `firmware_download_timeout_min` | 10 | Attesa del completamento del trasferimento dell'immagine |
| `firmware_reboot_timeout_min` | 12 | Attesa della riconnessione dopo l'installazione |

Entrambi sono bloccati a 1–120 minuti.

Alzare il timeout di riavvio per hardware lento. Gli interruttori CRS sono stati segnalati prendendo un pieno di dodici minuti per tornare, che è esattamente il vecchio soffitto fisso — in modo che una tavola lenta potrebbe fallire al confine senza colpa dell'aggiornamento. Aumentare il timeout di download se i server di MikroTik stanno bloccando per voi; un dispositivo che non riesce a scaricare non è riavviato, quindi questo è un ritardo piuttosto che un rischio.

## Fasi dell'aggiornamento {#the-pipeline}

Ogni dispositivo segue la stessa sequenza.

1. **Backup prima dell'aggiornamento** (facoltativo, attivo per impostazione predefinita).
2. **Verifica degli aggiornamenti**. La console salta i dispositivi già alla versione prevista o per i quali il canale offre una versione **precedente**. Ad esempio, può succedere passando dal canale stable a long-term. Anche se RouterOS segnala una nuova versione, la console evita il downgrade automatico. Il pulsante **Installa** segue la stessa regola.
   Il passaggio a una **nuova versione principale** (da RouterOS 6 a 7) richiede l'opzione **Consenti aggiornamenti principali**. L'aggiornamento converte la configurazione, è difficile da annullare e alcuni dispositivi devono restare su RouterOS 6. Il canale testing propone la versione 7 come un aggiornamento normale. Il modulo elenca i dispositivi interessati e il pulsante **Installa** chiede conferma.
3. **Download dell'immagine** e verifica del trasferimento.
4. **Riavvio**.
5. **Verifica del riavvio**. Il tempo di attività deve essere diminuito.
6. **Verifica della versione**. Il dispositivo deve riportare esattamente la versione installata.
7. **RouterBOOT** (facoltativo). La console esegue una seconda installazione e un secondo riavvio. Dopo il primo riavvio attende che il dispositivo si stabilizzi e riprova la connessione. Se la versione del bootloader è cambiata, il riavvio è confermato. Altrimenti confronta il tempo di attività con la misurazione precedente e il tempo trascorso. Se dopo due minuti il dispositivo è ancora attivo, richiede un altro riavvio. Infine verifica la versione prevista del bootloader.
8. **Comandi dopo l'aggiornamento** (facoltativi, #163). Con **Poi esegui** selezioni un modello dalla pagina Modelli. La console copia i comandi alla creazione dell'aggiornamento, quindi eventuali modifiche successive al modello non hanno effetto. Esegue i comandi via SSH con Change Guard, come per i comandi in blocco, solo sui dispositivi aggiornati e dopo la verifica della versione. Conserva l'output nella riga del dispositivo. Se i comandi falliscono, l'aggiornamento risulta comunque completato, ma si applica l'arresto in caso di errore. Per creare o avviare un aggiornamento con questi comandi devi avere accesso amministrativo a tutti i dispositivi coinvolti.


### Solo RouterBOOT {#routerboot-only}

Per aggiornare il bootloader senza toccare RouterOS (#262), scegliere **Aggiornamento: solo RouterBOOT** sopra la tabella dei dispositivi. Solo i dispositivi con un aggiornamento RouterBOOT in attesa possono essere raccolti, e il rollout esegue il backup pre-upgrade facoltativo e poi passo 7 da solo: applica l'aggiornamento in sospeso, dimostra il riavvio avvenuto, e controlla il bootloader riporta la versione a cui si stava aggiornando. Un dispositivo già corrente è saltato, non fallito. Onde, stop-on-failure, programmazione e cancellazione del lavoro come per qualsiasi rollout; non ci sono comandi post-upgrade.

RouterBOOT navi all'interno del pacchetto RouterOS, quindi la versione a cui un dispositivo può effettuare l'aggiornamento è quella che è venuta con il suo RouterOS. Aggiornare RouterOS prima se si desidera un bootloader più nuovo.

Un aggiornamento RouterBOOT conta come in attesa solo quando la versione RouterOS offre è più recente di quella installata, e la bandiera si schiarisce al sondaggio successivo una volta che è fatto, compreso quando è stato fatto fuori dal gestore. Prima di 1.0.1 è rimasto fino al successivo controllo del firmware, e dopo un RouterOS downgrade un vecchio RouterBOOT è stato elencato come un aggiornamento (#372).

I passaggi 3 e 5 esistono a causa di un guasto specifico. `/system/package/update/install` fasci scaricare e riavviare in una sola chiamata il cui progresso non può essere osservato, e un CCR2216 è stato visto per accettarlo, non fare né, e segnalare nulla. Questo è "riavviato ma ancora segnala 7.24.1", perché nulla può dire ad un dispositivo che non si riavvia mai da uno che riavvia invariato.

Scaricando prima rende il successo verificabile *prima* qualsiasi cosa riavvia, quindi un dispositivo non è mai riavviato per un'immagine che non ha.

!!! note "I download sono lenti, e questo è normale"
    `/system/package/update/download` blocchi fino a quando l'immagine è atterrata — un minuto o più su un collegamento normale. Ha un budget di dieci minuti. Se il comando non ritorna in modo pulito il dispositivo viene chiesto di nuovo su una connessione fresca che cosa è successo realmente, piuttosto che essere dichiarato fallito: un download lento non è uno rotto.

## Mirror locale dei pacchetti {#local-package-mirror}

Per impostazione predefinita ogni dispositivo scarica RouterOS da MikroTik - I server. Su una grande rete un dispositivo o due in ogni dozzina può non scaricare, e il rollout si ferma a loro. Uno mirror locale si muove che si scarica in un posto: la console mantiene un router che si sceglie fornito con i pacchetti, e i dispositivi si tirano da esso invece.

Utilizza la funzione di aggiornamento locale di RouterOS (`/system/package/local-update`), quindi i dispositivi hanno bisogno di **RouterOS 7.17 o versioni successive**. Dispositivi più vecchi e dispositivi non impostati per lo mirror, continuare a scaricare da MikroTik.

Aprila da **Firmware → Specchio pacchetto**.

### Configurazione {#setting-it-up}

1. **Scegli il server dei pacchetti.** Qualsiasi RouterOS 7.17+ dispositivo la console. Ha bisogno di spazio per ogni architettura e pacchetto i vostri dispositivi funzionano, circa 10–25 MB per file di pacchetto per versione, quindi un CHR o un router con storage reale è il migliore. Un router di 128 MB non può contenere una versione per una rete mista.
2. **Memorizza i pacchetti.** Memorizzazione interna, o un disco che il server ha montato: una scheda microSD, USB bastone o NVMe Guida. Vedi [Mantenere i pacchetti su un disco](#keeping-packages-on-a-disk).
3. **I dispositivi di indirizzo lo raggiungono.** Lascialo in bianco per usare l'indirizzo che usa la console. Impostare quando i dispositivi raggiungono il server in un altro modo (NAT, VPN, un'altra interfaccia).
4. **Versioni conservate** (1-5, default 3), **canale di rilascio** (stabile o a lungo termine), e se le nuove versioni vengono prese automaticamente.

Impostarlo crea un login chiamato `mtm-mirror` sul server, con una password che solo la console conosce, in un gruppo di propri (anche `mtm-mirror`). I dispositivi lo utilizzano per recuperare i pacchetti su Winbox (TCP 8291), quindi hanno bisogno di un percorso per il server su quella porta.

Il gruppo ha le autorizzazioni di lettura integrate di RouterOS più `ftp`. L'aggiornamento locale elenca i pacchetti con accesso a lettura ma li scarica come file, e il gruppo di lettura incorporato non ha accesso ai file, quindi con esso i dispositivi vedono i pacchetti e ogni download fallisce tranquillamente. Il login non può cambiare nulla, ma può leggere ogni file sul server, quindi **utilizzare un server di pacchetti che non contiene nulla di sensibile**, idealmente uno dedicato al lavoro, piuttosto che un router con i backup o le esportazioni su di esso.

C'è uno mirror per tutta la rete, e facoltativamente uno per sito, quindi un sito remoto può tirare da qualcosa di locale. Lo mirror di un sito serve i dispositivi di quel sito; lo mirror dei dispositivi serve il resto. Gli amministratori delle flotte gestiscono lo mirror dei dispositivi; gli amministratori di un sito gestiscono il suo mirror.

### Sincronizzazione {#syncing}

**Sincronizza ora** fetches l'ultima versione sul canale dello mirror. Con l'acquisizione automatica, la console controlla ogni sei ore e sincronizza una nuova release da solo. Una sincronizzazione:

- Funziona quali file i dispositivi servono: ogni pacchetto installato (routero, wifi-qcom, container e così via) per ogni architettura in uso, e nient'altro.
- Downloads ogni file una volta da `download.mikrotik.com` sopra. HTTPS, lo controlla contro MikroTik Pubblicazioni SHA -256, e lo tiene nel volume dei dati della console.
- Controlla che il server abbia spazio, quindi carica ciò che manca oltre SFTP nella cartella dello mirror (`mtm-packages` per impostazione predefinita) e conferma le dimensioni di ciascun file sul server.
- Rimuove le versioni al di là del numero tenuto, dal server e dal gestore.

I pacchetti vanno in una cartella, mai il livello superiore del server, perché RouterOS installa qualsiasi file `.npk` nel suo livello superiore la prossima volta che riavvia. In una cartella che sono mai serviti.

Nulla sul server cambia a meno che ogni file sia stato recuperato e verificato prima. Se il server è a corto di spazio la sincronizzazione si ferma e dice quanto è necessario.

Rimuovere lo mirror prende i pacchetti, il login e il suo gruppo dal server di nuovo.

### Mantenere i pacchetti su un disco {#keeping-packages-on-a-disk}

Molti router hanno solo 16 MB di memoria interna, troppo poco per una versione, ma prendere una scheda microSD o USB stick. Quando si sceglie il server di pacchetto, i suoi dischi sono elencati con il loro spazio libero, e quello con la maggior parte della stanza è scelto per voi. I pacchetti poi vanno in `<disk>/<folder>`, per esempio `sd1/mtm-packages`, e il controllo libero-spazio prima che ogni sincronizzazione guardi a quel disco.

- **Dischi RAM** (`/disk add type=tmpfs`) sono elencati ma mai scelti per voi: sono svuotati su ogni riavvio, quindi lo mirror avrebbe bisogno di una sincronizzazione dopo ogni uno.
- **Cambiare il disco in seguito**, nelle impostazioni dello mirror, rimuove i pacchetti dal vecchio; la prossima sincronizzazione, automatica o **Sincronizza ora**, li mette sul nuovo. I dispositivi mantengono lo stesso indirizzo e login.
- **Un disco che scompare** (carta tirata, bastone scompigliato) blocca la sincronizzazione con un messaggio che lo nomina, piuttosto che riempire lo storage interno.

### Passaggio dei dispositivi al mirror {#switching-devices-to-the-mirror}

La tabella **Apparecchi** elenca i dispositivi che serve uno mirror. Selezionare alcuni e scegliere **Utilizzare questo mirror**: la console aggiunge il server dei pacchetti alle sorgenti di aggiornamento locali di ciascun dispositivo. **Smettila di usarlo.** lo rimuove di nuovo. I dispositivi più vecchi di 7.17 non possono essere selezionati.

Un dispositivo il cui mirror contiene una versione più recente di quanto non funzioni, è dotato di un aggiornamento ovunque nel gestore: il Dashboard, l'elenco dei dispositivi, avvisi e report, non solo la pagina Firmware. Ciò conta per i dispositivi senza internet, il cui proprio controllo con MikroTik non trova nulla. La console guarda tra circa dieci minuti di una sincronizzazione o di un dispositivo che si uniscono allo mirror, senza contattare alcun dispositivo, quindi funziona anche in modalità Dark Site. **Installazione e riavvio** sulla pagina di un dispositivo installa dai server MikroTik. Per un dispositivo che può ottenere solo l'aggiornamento dallo mirror, lo dice così; aggiornarlo con un rollout invece.

### Aggiornamenti dal mirror {#rollouts-from-the-mirror}

Quando un dispositivo selezionato utilizza uno mirror, la barra di rollout offre **Pacchetti da: Specchio locale** (il default) o **MikroTik**. Con lo mirror scelto, ciascuno di questi dispositivi:

1. È aggiornato alla versione più recente per cui lo mirror detiene **ogni pacchetto**. L'aggiornamento di RouterOS da solo lascerebbe, diciamo, wifi-qcom alla vecchia versione, e RouterOS disabilita un pacchetto sbagliato sul riavvio, quindi un punto di accesso sarebbe tornato senza wireless. Un dispositivo i cui pacchetti non sono tutti sullo mirror fallisce prima che cambi qualcosa.
2. La console verifica lo spazio per i pacchetti. Nella maggior parte dei dispositivi controlla lo spazio libero su disco. I modelli con 16 MB di flash, come CRS309 e hAP ac2, eseguono RouterOS in RAM e montano la memoria flash come `flash`. Per questi dispositivi la console controlla la RAM libera, riservando al sistema il 15% della memoria totale e almeno 16 MB.
3. Chiede lo mirror per loro e li scarica attraverso l'aggiornamento locale.
4. È confermato di avere ogni file, alla dimensione lo mirror registrato, prima che riavvia. Il download di RouterOS viene eseguito in background e può fallire senza dirlo, quindi i file stessi sono la prova. Se non arrivano tutti, quelli che sono stati rimossi (non impostato parziale sarebbe installato dal prossimo riavvio) e nulla viene riavviato.

Da lì la pipeline è la stessa: riavviare, provarlo, verificare la versione, RouterBOOT. Dispositivi nello stesso rollout che non utilizzano uno mirror scaricabile da MikroTik come prima.

La tabella **Versioni dei dispositivi** mostra la nuova versione disponibile di un dispositivo a mirror sotto **Più recenti**, e la offre per l'aggiornamento quando è più recente di quello che il dispositivo viene eseguito, anche se il dispositivo non ha chiesto MikroTik.

## Onde {#waves}

Le gruppi sono il punto. I dispositivi sono assegnati alle gruppi da 1 a 9, e **gruppi corrono rigorosamente in sequenza**. L'gruppo 1 è il tuo canarino: metti un dispositivo in esso, lascia che finisca, e il resto dei dispositivi è ancora intatto se va storto.

**Arresto al fallimento** ferma il rollout piuttosto che continuare nell'gruppo successiva. I dispositivi mai raggiunti sono contrassegnati `skipped`, non `failed` — non sono stati eseguiti.

Un dispositivo conta come aggiornato solo quando torna a segnalare la versione esatta installata. Tornando sulla vecchia versione, su un'altra versione, o con una versione che non può essere letto è un fallimento. RouterBOOT viene controllato contro la sua versione di destinazione allo stesso modo.

### Onde da tags {#waves-from-tags}

[Tags](devices.md) sono il modo in cui i dispositivi sono raggruppati. Accanto a **Selezionare tutti i updatable** c'è un chip per ogni tag in uso. Fare clic su uno aggiunge i dispositivi updatable di quel tag come l'gruppo successiva. Un tipico rollout è un dispositivo canarino in gruppo 1, poi `lab`, poi `branch`, poi `core`.

## Aggiornare i canali {#update-channels}

RouterOS controlla gli aggiornamenti su un canale: `stable`, `long-term`, `testing` o `development`. La scheda **Aggiornamento del canale** lo imposta.

- **Predefinizione dei dispositivi** si applica ad ogni dispositivo. *Lasciare ogni dispositivo sul proprio canale* significa che la console non cambia mai il canale di un dispositivo.
- **Overrides** scegliere un tag o un singolo dispositivo e dargli un canale diverso, o impostarlo a *seguire il default dei dispositivi*. Un dispositivo override vince sul default dei dispositivi.
- I dispositivi con un override sono **elencato** sotto la scheda, con il canale ogni report ora. **Cancellazione** rimuove un override, **Cancella tutto** li rimuove tutti. Senza set di default dei dispositivi, un dispositivo sgomberato rimane su qualsiasi canale è su.

Il canale è scritto al dispositivo (`/system/package/update/set channel=...`) la prossima volta che la console lo controlla per gli aggiornamenti, e solo se differisce. La scheda mostra anche il canale ogni dispositivo ha riportato l'ultima volta.

!!! note "RouterOS v6 a v7"
    Trasferire un dispositivo v6 a v7 non è lo stesso di cambiare canale. MikroMan non installa una nuova versione principale a meno che non lo consenta: **Consentire grandi aggiornamenti** su un rollout, o la conferma sul pulsante **Installazione** del dispositivo. Controlla le note di MikroTik per il modello prima di farlo.

## Aggiornamento di diversi dispositivi contemporaneamente {#upgrading-several-devices-at-once}

Per impostazione predefinita i dispositivi all'interno di un aggiornamento d'gruppo **uno alla volta**. Questo è sicuro e lento: un interruttore CRS può richiedere cinque minuti per riavviare, quindi dieci di loro è la maggior parte di un'ora passata in attesa.

Il controllo **Subito.** solleva quanti dispositivi nella stessa gruppo possono aggiornare simultaneamente. Le gruppi rimangono sequenziali in entrambi i modi, in modo che il canarino ancora cancelli tutto dopo di esso.

Ci sono due costi, ed entrambi valgono la pena di capire prima di alzarlo.

**L'arresto diventa meno preciso.** Un guasto ferma qualsiasi ulteriore dispositivo da *inizio*, immediatamente — ma i dispositivi già in esecuzione finitura, perché l'interruzione di un mid-write è come si mattone. Così con **Subito.** impostato a cinque, fino a cinque dispositivi possono portare una cattiva costruzione prima che qualsiasi cosa si fermi. Al default di 1 nient'altro è iniziato, quindi un fallimento arresta il rollout esattamente come ha sempre.

**Dispositivi riavviare insieme.** Che è bene per router indipendenti. Non è bene per un interruttore che gli altri sono raggiunti *attraverso*: riavviarlo accanto a loro taglia il percorso a dispositivi che sono di media-upgrade. Change Guard non copre questo — protegge la configurazione, e un dispositivo che è irraggiungibile perché il suo uplink riavviato non ha alcuna modifica di configurazione da ripristinare.

Il costruttore di rollout avverte quando può vedere che un dispositivo selezionato trasporta il traffico di un altro. Questo avviso è volutamente conservatore: si accende solo quando un collegamento è la porta radice di un dispositivo di spanning-tree *e* che la porta si risolve esattamente a un prossimo. La topologia scoperta è spesso ambigua — una porta del tronco può risolvere contemporaneamente a diversi vicini — e nominare l'interruttore sbagliato sarebbe peggio di dire nulla. **L'assenza di un avvertimento non è la prova che è sicuro riavviare tutto insieme.**

Un modello ragionevole per una grande rete su un noto patch release:

| Onda | Apparecchi | Subito. |
|---|---|---|
| 1 | un dispositivo rappresentativo | 1 |
| 2 | lo strato di accesso | 5–10 |
| 3 | qualsiasi cosa a monte dell'gruppo 2 | 1 |

## Scheduling e cancellazione {#scheduling-and-cancelling}

Un rollout può essere programmato; abbinarlo con una finestra di manutenzione programmando all'interno uno. Un rollout funziona alla volta.

Un rollout programmato inizia solo all'interno della sua finestra: dal suo tempo programmato fino a **Non iniziare dopo**, o un'ora dopo se questo è lasciato vuoto. Se la console non può avviarlo in tempo (era giù, o un rollout precedente ha funzionato a lungo) il rollout è contrassegnato **Mancato** e nulla è aggiornato; programmare di nuovo quando si adatta. Quando un rollout programmato viene dovuto è controllato contro l'account che lo ha programmato, come quel conto è ora: se ha da allora perso l'accesso a uno dei dispositivi (o ai comandi post-upgrade), o è stato rimosso, il rollout viene cancellato con il motivo
su ogni linea del dispositivo, e nulla viene aggiornato. Prima di 0.24.39 un rollout tardivo è iniziato ogni volta che la console ha raggiunto, il che potrebbe significare riavviare i dispositivi nel bel mezzo della giornata.

I dispositivi già appartenenti a un rollout non finito sono rifiutati per nome quando si tenta di creare un altro per loro, prima di qualsiasi cosa è scritta.

**Cancelling non interrompe mai un flash in volo.** Non si avviano più dispositivi. Un dispositivo ancora scaricando la sua immagine ha il download fermato sul dispositivo e non è riavviato (#586): nulla si installa prima del riavvio, quindi è sicuro, e rimane sulla sua versione. Un dispositivo già riavviare nella sua nuova versione finisce prima, perché interrompere un dispositivo mid-write è come si mattone. La pagina dice **Annullamento** fino a quando il rollout non si è fermato, anche dopo aver lasciato la pagina e tornare.

## Riavvio della console durante un aggiornamento {#if-the-manager-restarts-mid-rollout}

Il rollout attivo è tracciato in memoria, quindi un manager riavvia — un crash, un OOM uccidere, o tirare una nuova immagine — lo termina. Nulla riprende automaticamente: un dispositivo potrebbe essere stato mid-reboot, e continuare un aggiornamento da uno stato sconosciuto è come l'hardware viene in mattoni.

All'avvio qualsiasi rollout ancora segnato in esecuzione è chiuso e segnalato onestamente:

- dispositivi che non ha mai raggiunto sono **saltato** — "non raggiunto"
- un dispositivo che era di media superiore è **fallito**, dicendo che il suo stato reale è sconosciuto e controllarlo prima di riavviare
- dispositivi che hanno già finito mantengono il loro risultato

Questo conta oltre la tidiosità. Un rollout incompiuto blocca i suoi dispositivi da unire a un nuovo, che è giusto mentre è veramente in esecuzione e sbagliato per uno che non può mai finire — senza questo, un rollout interrotto ha lasciato i suoi dispositivi permanentemente in grado di essere aggiornato.

## Quando fallisce {#when-it-fails}

I messaggi di errore nominano il meccanismo piuttosto che il sintomo. "Il dispositivo non ha finito di scaricare entro dieci minuti. Non e' stato riavviato niente. Le segnalazioni del dispositivo 91.6 MB free" ti dice dove guardare; "upgrade fail" non lo fa.

Se un rollout segnala un dispositivo bloccato alla vecchia versione, controllare il proprio stato `/system/package/update` del dispositivo prima di ri-running — può avere l'immagine già.
