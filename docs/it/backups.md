# Backup {#backups}

[← Indice della documentazione](README.md)

Configurazione di backup per ogni dispositivo, su richiesta o su un programma, con gli strumenti per trovare, leggere e confrontare.

## Che cosa un backup in realtà è {#what-a-backup-actually-is}

`/export compact` è eseguito su SSH (o [sopra l'API](#devices-with-ssh-off) quando SSH è spento), memorizzato come file `.rsc` — **semplice script RouterOS, non il binario `.backup` blob**.

Questa distinzione forma tutto il resto in questa pagina. Una `.rsc` può essere letta, diffusa, modificata e applicata in modo selettivo; una `.backup` può essere ripristinata solo all'ingrosso sullo stesso dispositivo. Significa anche un backup è testo leggibile dall'uomo, motivo per cui l'anteprima e il confronto è possibile a tutti.

Significa anche un backup fa **non** cattura le cose `/export` omette: password utente, certificati e file sul disco. A `.rsc` ripristina una configurazione, non un dispositivo.

### Grandi configurazioni {#large-configurations}

Una grande configurazione richiede un po' di tempo per esportare: decine di migliaia di voci della lista degli indirizzi possono richiedere un minuto o più su un router occupato. Un backup non riesce solo se l'esportazione va **60 secondi senza inviare nulla**, o è ancora in esecuzione dopo 10 minuti, quindi un'esportazione lenta che sta facendo progressi finisce. La pagina Backups aspetta a lungo, e se un backup non riesce dice perché. Prima di 0.24.50 un'esportazione è stata tagliata dopo 30 secondi in totale, e la pagina ha mostrato solo "Backup fallito".

Quando il dispositivo ha una chiave SSH dal gestore, i backup lo utilizzano. La password viene provata solo se il dispositivo rifiuta la chiave al login. Prima di 0.24.50 un backup chiave che è stato aggiornato anche è caduto alla password, che RouterOS rifiuta una volta che una chiave è installata, in modo che il dispositivo ha registrato un "errore di registrazione" e la ragione reale è stata persa.

### Dispositivi con SSH off {#devices-with-ssh-off}

Un dispositivo con SSH disattivato, o rifiutando il login, viene eseguito sul API, invece, su RouterOS 7.13 o successivamente (#392). La console esegue la stessa esportazione in un file sul dispositivo, legge il file indietro rispetto alla API e lo cancella, quindi il backup è lo stesso script, byte for byte, come uno ha preso tramite SSH. **Sincronizzazione** e le snapshot di storia di conflitto funzionano allo stesso modo. Dopo questo ha funzionato, il dispositivo prova il API prima per sei ore, quindi uno il cui SSH è filtrato non aspetta un timeout SSH ogni volta.

Il file si trova sull'archiviazione del dispositivo per circa un secondo, quindi l'esportazione funziona solo quando c'è spazio da risparmiare: due volte la dimensione dell'ultimo backup del dispositivo (512 KiB se non ne ha), più 1 MiB o 5 % del disco, a seconda dei casi, lasciato libero. Altrimenti il backup fallisce e dice quanto è libero. Un file che un'esecuzione fallita a sinistra dietro (`mtm-backup-<12 hex digits>.rsc`) viene eliminato al backup successivo; nessun altro file viene toccato. Il API l'utente ha bisogno delle politiche di lettura, scrittura e ftp, e anche sensibile per [password e chiavi](#passwords-and-keys).

Una chiave host che non corrisponde a quella registrata non funziona mai in questo modo: quel backup fallisce e lo dice. Prima che 7.13 RouterOS non possa leggere i file sull'API, quindi quei dispositivi hanno ancora bisogno di SSH.

### Il backup di ogni dispositivo {#backing-up-every-device}

**Backup tutti** sul cruscotto supporta ogni dispositivo online in vista, alcuni alla volta, e mostra quanti sono fatti. Continua a funzionare sul server se si lascia la pagina. Quando finisce dice quanti hanno lavorato, e elenca ogni dispositivo che non lo ha fatto, con la ragione. Fare clic sul nome di un dispositivo per aprirlo. Poiché un backup è un'esportazione SSH, il motivo è di solito il login SSH, la porta SSH, o SSH è disattivato su un dispositivo prima di RouterOS 7.13. Prima di 1.0.5 è stato mostrato solo il conteggio. **Sincronizzazione** fa lo stesso.

**Impostazioni → General → Backups at Once** imposta quanti dispositivi sono supportati allo stesso tempo, da **Backup tutti** e da backup programmati: 4 a meno che non lo cambi, e 1 li sostiene uno dopo l'altro. Scegliere un numero più basso se i backup non riescono con *Tempo fuori in attesa di handshake* o RADIUS timeout, per esempio su un Raspberry Pi. Un dispositivo che a volte fuori viene provato ancora una volta dopo gli altri.

## Password e chiavi {#passwords-and-keys}

Per impostazione predefinita RouterOS v7 lascia anche le chiavi Wi-Fi, VPN e PPP, le chiavi private WireGuard e le comunità SNMP, quindi un ripristino riporta la configurazione senza di esse.

**Impostazioni → General → Includere password e chiavi in backup** (solo admins, fuori per impostazione predefinita) li aggiunge, utilizzando `/export compact show-sensitive`. Un backup che li tiene:

- è **criptato su disco** con `ENCRYPTION_KEY`, la stessa chiave che protegge i login del dispositivo
- è contrassegnato con una serratura verde nell'elenco Backups
- può essere **in anteprima, confrontato e scaricato solo da amministratori**; il download è il leggibile `.rsc`, decifrato
- può ancora essere **restaurato da operatori**, dal momento che il ripristino invia i segreti al dispositivo senza mostrarli a chiunque

Le istantanee di storia di conflitto non includono mai segreti, perché il loro testo è tenuto nel database e mostrato in diff.

RouterOS v6 è l'altro round: il `/export` include segreti a meno che non detto `hide-sensitive`. v6 dispositivi ora seguire la stessa impostazione di v7: con esso off, backup e snapshot uso `/export compact hide-sensitive`; con esso, i backup portano i segreti e sono crittografati e solo amministratore. Fino a 0.24.35, v6 snapshot conservavano segreti nella storia di conflitto. Quelle vecchie istantanee sono ora solo di amministratore.

Un dispositivo la cui versione RouterOS non è ancora stata letta (prima del suo primo sondaggio) è trattato come possibilmente v6: i suoi backup sono contrassegnati come tenere segreti, e nessuna snapshot viene presa fino a quando la versione è conosciuta.

!!! warning "Tenere la cassaforte ENCRYPTION_KEY"
    Un backup crittografato può essere letto solo con la chiave che è stato scritto sotto (o una chiave più vecchia ancora configurata per la rotazione). Perdere la chiave e quei backup non possono essere letti.

## Trovarne uno {#finding-one}

La tabella filtra da **dispositivo**, **tipo**, un **intervallo di date** e testo gratuito attraverso il nome del dispositivo, il nome del file e le note, e mostra 100 backup a una pagina. I range di data includono entrambe le estremità — "a: 3 settembre" copre tutto ciò che è successo il 3 °.

Tipi:

| Tipologia | Creato da |
|---|---|
| `manual` | Il pulsante Crea backup |
| `scheduled` | Il programma giornaliero/settimanale/mese |
| `pre-upgrade` | Un rollout del firmware, prima che tocchi il dispositivo |
| `config-snapshot` | Config History, quando cattura un cambiamento |

Una `config-snapshot` viene memorizzata solo quando la configurazione cambia, quindi un dispositivo che non è cambiato in settimane può avere un vecchio backup più recente che è ancora attuale. L'avviso **nessun backup recente** del cruscotto lo sa. Un dispositivo conta come backup mentre il suo controllo di configurazione (ora per impostazione predefinita) continua a trovarlo invariato. L'avvertimento mostra quando un dispositivo non ha alcun backup, o quando né un backup né un controllo di successo è avvenuto negli ultimi 7 giorni.

## Lettura e confronto {#reading-and-comparing}

Fare clic su qualsiasi riga per leggere il backup in posizione. Selezionare esattamente due e scegliere **Confronta** per un diff di linea — lo stesso diff Config History utilizza per le istantanee.

Il confronto è sempre ordinato più vecchio a più recente, indipendentemente dall'ordine che hai cliccato, così le aggiunte leggono come aggiunte.

La **nome del file** non è una colonna nella tabella; appare invece nell'anteprima e nelle intestazioni diff. Si tratta di un nome dispositivo e di un timestamp — utile quando si sta guardando un file specifico o citando a qualcuno, meno utile come una colonna in competizione per la larghezza con il dispositivo e la data in cui si filtra effettivamente su.

## Deleting, e l'unica cosa da sapere prima {#deleting-and-the-one-thing-to-know-first}

Un backup e la sua snapshot Config History sono **un artefatto**. Essi sono uniti nel database con `ON DELETE CASCADE` precisamente in modo che non possono allontanarsi — una snapshot la cui restaurabile `.rsc` era stata cancellata offrirebbe un rollback che non poteva eseguire.

Quindi, la cancellazione di un backup `config-snapshot` rimuove anche quella snapshot dalla storia di configurazione del dispositivo, e la capacità di tornare a esso.

Le cancellazioni singole di un backup istantaneo-linked richiedono la conferma e dicono questo in modo chiaro. **Bulk delete** fa lo stesso, ma con i numeri: riporta quanti backup per dispositivo andranno, e quante snapshot di storia di conflitto andranno con loro, prima di confermare. Non c'e' niente da fare.

Bulk delete è bloccato a 200 per azione ed è indirizzato alla [sito corrente](sites.md), quindi non può raggiungere la storia di un altro sito.

## Restauro {#restoring}

Ripristino (e il rollback di Config History) carica la `.rsc` e la gestisce con `/import`. Si tratta di un vero e proprio cambiamento di configurazione con tutto il rischio che implica, quindi viene eseguito sotto [Cambia la guardia](change-guard.md): se il dispositivo smette di rispondere durante l'importazione, o l'importazione si ferma in modo parziale, rimette la sua configurazione precedente di per sé. Con Change Guard, un ripristino funziona solo una volta che il ripristino automatico è armato, con un timer di almeno sei minuti in modo che l'importazione può finire. Con Change Guard disattivato in Impostazioni funziona senza, e il risultato dice così. Si accede con la chiave SSH del dispositivo quando uno viene distribuito.

**Sapere cosa fa `/import` prima di affidarsi a esso.** Riproduce i comandi del backup sulla configurazione *in esecuzione*, una riga alla volta e si ferma al primo che non riesce. Un backup completo inizia creando cose (`/interface bridge add name=bridge`X), e su un dispositivo che ancora li ha il primo `add` non riesce. Quindi su un dispositivo di lavoro, un ripristino di solito non cambia nulla. E 'più utile su un dispositivo che è stato resettato, o per un backup rifilato verso il basso per la parte che si desidera indietro.

Il risultato ti dice esattamente cosa è successo:

| Risultato | Significato |
|---|---|
| **Restaurato** | RouterOS ha eseguito ogni linea, e il dispositivo è stato confermato raggiungibile in seguito |
| **Nulla è cambiato** | Si è fermato prima di eseguire qualsiasi comando, e il messaggio dà la linea e la ragione |
| **parzialmente restaurato** | Con Change Guard off solo: ha eseguito alcuni comandi, poi si è fermato alla linea data. Il dispositivo ora ha un mix del backup e la sua configurazione precedente |
| **Restaurarsi** | Il dispositivo ha smesso di rispondere, o l'importazione ha interrotto la fase di partway, quindi Change Guard sta rimettendo la configurazione precedente |

`/import` esce con successo anche quando fallisce, quindi prima di 0.24.36 ogni ripristino ha segnalato il successo. Ogni ripristino carica anche sotto un nome proprio ed elimina il file in seguito, dal momento che un backup può contenere segreti.

## API {#api}

| Metodo | Percorso | Oggetto |
|---|---|---|
| `GET` | `/api/backups` | Elenco, con `deviceId`, `type`, `from`X, `to`, `search`; aggiungere `limit`X (fino a 500) e `offset`X a pagina, con il totale nell'intestazione `X-Total-Count` |
| `GET` | `/api/backups/types` | Tipi presenti, con conteggi |
| `POST` | `/api/backups` | Crearne uno per un dispositivo |
| `GET` | `/api/backups/:id/content` | Leggi il testo (incassato a 2 MB) |
| `GET` | `/api/backups/:from/diff/:to` | Entrambi i testi, per un diff lato cliente |
| `GET` | `/api/backups/:id/download` | Scarica la `.rsc` |
| `POST` | `/api/backups/:id/restore` | Applicarlo al dispositivo |
| `DELETE` | `/api/backups/:id` | Cancella uno |
| `GET` | `/api/backups/bulk-delete/preview` | Che cosa una rinfusa eliminare rimuoverebbe |
| `POST` | `/api/backups/bulk-delete` | Eliminare molti |
