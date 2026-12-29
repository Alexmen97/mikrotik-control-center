# Comandi in blocco {#bulk-commands}

[← Indice della documentazione](README.md)

Eseguire i comandi della console RouterOS su molti dispositivi, in gruppi, fermandosi al primo fallimento. Diversi comandi su linee separate vengono eseguiti in ordine.

I comandi vengono eseguiti su **SSH**, perché la sintassi della console — `:put`, `:foreach`, `/interface print` — non è raggiungibile attraverso il binario API, che ha il proprio albero di comando.

Comandi di esecuzione e pianificazione è per **amministratori** (admins del cavo, o amministratori del sito su dispositivi nei loro siti), dal momento che un comando può fare tutto ciò che l'account di amministratore del router può. Gli operatori possono vedere le piste e gli orari e annullare un'esecuzione in corso. Pianifica un operatore salvato in precedenza mantenere in esecuzione; un amministratore può modificare, mettere in pausa o eliminarli.

## Modelli {#templates}

I comandi che si eseguono più volte possono essere salvati come modelli: regole firewall, impostazioni LTE, predefinizioni DNS e NTP, tutto ciò che si avrebbe altrimenti mantenere in un file di note. Creare, modificare e cancellare i modelli è per gli amministratori dei dispositivi, poiché un modello può essere eseguito dopo un aggiornamento del firmware. Gli amministratori del sito possono caricarli ed eseguirli.

- La pagina **Modelli** (sotto Operazioni) li elenca tutti, con la ricerca, e consente di creare, modificare, duplicare ed eliminarli. **Corri!** apre un modello in Comandi in blocco.
- Su Comandi in blocco, **Salva come modello** salva ciò che è nella casella di comando, e **Caricare un modello salvato** ne rimette uno. Modificala se necessario; **Aggiornamento** salva la versione modificata.

Caricamento o esecuzione di un modello riempie solo la casella di comando. Funziona come qualsiasi comando digitato, con le stesse gruppi, halt-on-failure e Change Guard. Un modello può anche essere eseguito su ogni dispositivo dopo un aggiornamento del firmware: sceglierlo sotto **Allora correte.** quando si crea un rollout (vedere [Arrotondamenti di firmware](firmware.md#the-pipeline)). Come l'esecuzione dei comandi, che ha bisogno di accesso di amministratore ad ogni dispositivo nel rollout.

### Un modello da un dispositivo {#a-template-from-a-device}

Per copiare le impostazioni da un dispositivo che hai già impostato, premere **Da un dispositivo...** sulla pagina Modelli. Scegli il dispositivo e cosa prendere: server DNS, client NTP, servizi IP (on o off, indirizzi porta e consentiti), SNMP (on o off, contatto e posizione), target syslog remoto e la zona di tempo. Il dispositivo viene letto lì e poi, e le sue impostazioni sono scritte come i comandi che li impostano, per esempio `/ip dns set servers=1.1.1.1,9.9.9.9 allow-remote-requests=yes`, in un nuovo modello per controllare e modificare prima di salvarlo. Tutto quello che non poteva prendere è elencato sotto i comandi.

Niente di segreto è preso: nessuna comunità SNMP, password o chiavi. Né è nulla che appartiene al dispositivo stesso, come la sua identità, indirizzi e interfacce. NTP è scritto per la versione RouterOS che il dispositivo esegue (un elenco server su 7, primario e secondario su 6), quindi catturare da un dispositivo sulla stessa versione principale di quelli che lo eseguirai.

Per puntare molti dispositivi a una fonte di pacchetto, utilizzare il [pacchetto locale mirror](firmware.md#switching-devices-to-the-mirror) invece.

### Segreti in comandi {#secrets-in-commands}

Un comando che imposta una password, come la creazione di un utente dedicato per la console su ogni dispositivo, mostrerebbe altrimenti che la password nel modello, l'esecuzione, la sua storia e la sua uscita. Conservalo come **segreto** invece (#259):

1. Sulla **Modelli** pagina, sotto **Segreti**, dare un nome e digitare il valore o scegliere **Generazione** per un casuale 24 caratteri uno. Il valore viene memorizzato crittografato e non viene mai mostrato di nuovo, nemmeno a chi lo ha salvato.
2. Usalo in un comando o modello come `{{secret:name}}`, ad esempio:

   ```
   /user add name=mtm group=full password="{{secret:mtm_password}}" address=10.0.0.5/32
   ```

Quando il comando viene eseguito, la console riempie il valore in poco tempo prima di inviarlo al dispositivo. Tutto memorizzato o mostrato mantiene il segnaposto: il modello, il comando dell'esecuzione, la sua storia, i registri della console. Se un dispositivo stampa il valore indietro (in un errore, ad esempio), viene mostrato come `••••`.

Solo gli amministratori dei dispositivi possono eseguire un comando che utilizza segreti, o mettere uno in un firmware rollout **Allora correte.**: un comando può stampare un valore un pezzo alla volta, che la mascheratura non può catturare, in modo che chiunque lo scrive deve essere qualcuno di fiducia con il segreto comunque. Un comando che nomina un segreto che non esiste viene rifiutato prima che scada. I valori non possono contenere citazioni, backslashes, `$` o interruzioni di riga, poiché sono posizionati all'interno di un comando RouterOS.

Per far sì che la console utilizzi un utente creato in questo modo, vedi [Modifica del login per molti dispositivi](devices.md#changing-the-login-for-many-devices).

### Modelli di configurazione {#config-templates}

Configurazione Modelli, che potrebbero impostare solo server DNS, server NTP e un host syslog, sono stati uniti in modelli. I precedenti vengono convertiti automaticamente in aggiornamento, contrassegnati "da Modelli di Configurazione", in comandi equivalenti:

```
/ip dns set servers="1.1.1.1,8.8.8.8"
/system ntp client set enabled=yes servers="pool.ntp.org"
:local a [/system logging action find target=remote]; :if ([:len $a] > 0) do={ /system logging action set ($a->0) remote="10.0.0.5" }
```

La linea syslog fa ciò che ha fatto Config Templates: aggiorna la prima azione di registrazione remota e non fa nulla se non c'è uno. La linea NTP utilizza la sintassi RouterOS v7; la vecchia versione ha anche provato la forma v6. I vecchi endpoint `/api/config-templates` rispondono ora a `410 Gone`.

## Scelta di dispositivi {#choosing-devices}

Sceglili singolarmente, o usa **Tutti** / **Nessuno**. I dispositivi sono raggruppati per sito, con una casella di controllo per sito che seleziona tutto, e una casella di ricerca una volta che l'elenco è lungo. Con una ricerca digitata, **Tutti**, le caselle di controllo del sito e i chip del tag selezionano solo i dispositivi che mostra la ricerca. Dispositivi selezionati prima di cercare di rimanere selezionato, e il raccoglitore dice quanti la ricerca si nasconde. Lo stesso raccoglitore viene utilizzato per [finestre di manutenzione](alerting.md#maintenance-windows).

Quando i dispositivi portano i tag, ogni tag in uso appare come un chip accanto a quei pulsanti e seleziona ogni dispositivo che lo trasporta. I tag sono assegnati alla pagina del dispositivo, o a molti dispositivi subito dalla [elenco dei dispositivi](devices.md#the-device-list).

Questo e' il motivo per cui sono i tag. I dispositivi di gruppo dei siti da dove sono e i tipi di dispositivo li raggruppano per quello che sono, ed entrambi sono a valore singolo; un tag è molti-per dispositivo e attraversa entrambi, il che lo rende il modo giusto per esprimere "i tre interruttori che aggiorno prima" o "mai toccare questi durante le ore di lavoro".

## Perché lavorare per gruppi {#why-waves-exist}

Un loop di shell gestisce già un comando su molti host, non costa nulla, e stampa gli errori come accade. Ciò che non può fare è **Fermati.**.

I dispositivi si corrono insieme all'interno di un'gruppo; le gruppi funzionano rigorosamente in sequenza. Con l'arresto infallibile abilitato, un errore raggiunge un'gruppo piuttosto che l'intera rete. Questo è l'intero motivo per farlo qui piuttosto che in un terminale — senza di esso, questo sarebbe un ciclo di conchiglia peggiore.

Inizia con un'ondata di uno. Sbrigatelo una volta che il comando si è dimostrato.

## Rilevamento degli errori {#detecting-failure}

RouterOS segnala la maggior parte degli errori nella **testo di uscita** piuttosto che attraverso un codice di uscita, quindi un comando respinto e uno di successo sono indistinguibili a meno che l'output non sia letto.

L'uscita viene scansionata per marcatori non ambigui — `syntax error`, `bad command name`, `no such item`, `failure:` e simili. L'abbinamento è volutamente conservatore: l'emissione ordinaria sbagliata per il fallimento avrebbe interrotto una corsa che stava lavorando, che è peggio dell'errore che protegge contro.

## Change Guard {#change-guard}

Ogni dispositivo è avvolto da [Cambia la guardia](change-guard.md) per impostazione predefinita, quindi uno che smette di rispondere dopo che il comando si ripristina.

Con Change Guard on, un dispositivo che non può armarlo (ad esempio, il suo utente API non è consentito salvare un backup) è contrassegnato **fallito** piuttosto che eseguire senza protezione, e che conta verso l'arresto-sul-fallio. Un dispositivo in cui il revert non poteva essere confermato rimosso è contrassegnato con successo, con una nota che dà il tempo che può ancora tornare.

Cambia Guardia arma la sua ripristino automatico sul RouterOS API, in modo da non poter proteggere un dispositivo [aggiunto solo su SSH](devices.md#devices-without-the-api-enabled-ssh-only). Con la guardia in avanti, un tale dispositivo non riesce con una nota dicendo così, e il modulo avverte prima di iniziare. Eseguire il comando che gira l'API su (`/ip service enable api-ssl`) con Change Guard spento.

E' **un clic per spegnere**. Si può sapere esattamente perché si sta eseguendo qualcosa che lascerà un dispositivo, e uno strumento che si rifiuta di tagliare non è uno strumento affilato.

L'unica combinazione che chiede un riconoscimento esplicito è un comando che può separare la gestione **con la guardia disabilitata** - l'unico caso in cui nulla cattura un errore.

## Anteprima {#preview}

Prima di eseguire, l'anteprima mostra:

- che i dispositivi sono selezionati e che gruppi ogni cade
- se il comando corrisponde a modelli che possono tagliare l'accesso alla gestione, e perché
- dispositivi con **no SSH credenziali**, che altrimenti produrrebbe un'gruppo di guasti di autenticazione identici

Avverte; non blocca mai.

## Risultati {#output}

Catturato per dispositivo e tenuto con la corsa. Alcuni comandi esistono puramente per la loro uscita — `:put [:resolve google.com]` attraverso una rete è un uso legittimo — e "ha fallito" senza le parole proprie del dispositivo non è attuabile.

## Interruzione di un'esecuzione {#stopping-a-run}

La cancellazione impedisce la **gruppo successiva**. Dispositivi già in esecuzione finitura, perché questo è l'unico punto a cui fermarsi è sicuro.

## Pianificazioni {#schedules}

**Pianifica...**, accanto a **Esegui!**, salva il comando per eseguirlo in seguito o a intervalli regolari, come richiesto da Ron in #359. La pianificazione include i dispositivi selezionati e quelli con i tag o nei siti scelti. La console ricalcola l'elenco a ogni esecuzione, quindi include anche i dispositivi aggiunti in seguito.

Quando funziona:

- **Una volta:** a data e ora.
- **Semplice:** ogni giorno, settimanale il giorno, o mensile in un giorno da 1 a 28, in un momento del giorno.
- **Avanzato:** a cron espressione con cinque campi (minuto, ora, giorno del mese, mese, giorno della settimana), per esempio `0 3 * * 1-5` per 03:00 nei giorni feriali, o `*/15 * * * *` per ogni 15 minuti.

I tempi sono nella zona di tempo della console (**Impostazioni → Generale**), tranne una data di una tantum, che si inserisce nel tempo del browser.

Ogni corsa programmata è una corsa ordinaria in **Correzioni recenti**, contrassegnata con un calendario, con gruppi, Change Guard e uscita come al solito. Le sue opzioni:

- **Solo all'interno di una finestra di manutenzione:** un dispositivo che non è in un [finestra di manutenzione](alerting.md#maintenance-windows) attivo quando viene eseguito viene saltato.
- **Avvertire quando fallisce o non corre**, attraverso i canali di avviso; su per impostazione predefinita.
- **Cambia la guardia**, su per impostazione predefinita. Un comando che può tagliare l'accesso alla gestione può essere programmato solo con Change Guard, poiché nessuno sta guardando quando viene eseguito.

Alcune cose fermano una corsa programmata, e poi mostra come **Mancato** nella storia della corsa, con il motivo:

- La console non stava correndo in quel momento. Non viene mai eseguito tardi: un comando viene eseguito quando è stato impostato per eseguire, o non affatto. Una corsa può ancora iniziare fino a cinque minuti di ritardo, per esempio mentre la console riparte.
- Un'altra pista di rinfuse stava ancora andando dopo 15 minuti. Solo una corsa all'ingrosso va alla volta.
- L'account che l'ultima volta l'ha salvato è stato rimosso o fatto in sola lettura. Un programma viene eseguito come tale account: un account limitato ad alcuni siti raggiunge solo i dispositivi in quei siti, e un comando con segreti ha bisogno di un amministratore dei dispositivi.
- Nessuno dei suoi dispositivi era in una finestra di manutenzione, quando è impostato per funzionare solo all'interno di uno.

L'elenco **Orari** mostra la prossima corsa di ognuno, come l'ultimo è andato (cliccarlo per aprire la corsa), e **Correte ora**, **Pausa**, **Modifica** e **Cancella**. A partire da quel momento, il tempo di attesa è passato: i tempi sono stati sospesi, mentre non sono stati contati come mancati. Cancellare un programma mantiene le sue corse passate.

## Requisiti {#requirements}

Ogni dispositivo mirato ha bisogno di una credenziali SSH: una password, o una [SSH chiave](ssh-keys.md) verificata. Su una rete di qualsiasi dimensione, le chiavi sono la risposta pratica.
