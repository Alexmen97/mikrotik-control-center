# Host intermedi SSH {#jump-hosts}

[← Indice della documentazione](README.md)

Alcuni dispositivi non possono essere raggiunti dal gestore: siedono su una rete dietro un router che può essere raggiunto tramite SSH. A **salto host** è quel router. La console mantiene una connessione SSH e lo chiede di aprire ogni connessione verso i dispositivi dietro di esso, in modo che quei dispositivi sono gestiti come qualsiasi altro, dai loro indirizzi reali, con nulla da eseguire sull'host Docker.

Tutto ciò che la console fa con un dispositivo passa attraverso il suo host intermedio: il RouterOS API e API-SSL, backup e config export, comandi di rinfuse, cattura di pacchetti, SSH chiavi, certificati e il terminale.

## Sul router intermedio {#on-the-jump-router}

Consentire al server SSH di aprire le connessioni in avanti per gli utenti registrati:

```
/ip ssh set forwarding-enabled=local
```

Senza di esso, RouterOS non risponde alle richieste della console di inoltrarsi affatto. Una volta che una richiesta è andata senza risposta per tutto il tempo che la console avrebbe aspettato il dispositivo (5 a 20 secondi, a seconda di quello che sta facendo), la console mostra l'host intermedio come non inoltro, con questo comando, e dà che come l'errore del dispositivo troppo. (Altri SSH server, come OpenSSH, rifiuta subito.) Una volta acceso, il prossimo sondaggio (o **Test test** ) apre una nuova SSH connessione al router: alcuni SSH server, OpenSSH tra di loro, applicare solo l'impostazione alle connessioni aperte dopo che è cambiato.

L'utente che la console accede come non ha bisogno di nulla oltre l'accesso SSH. I dispositivi dietro il router vedono le connessioni provenienti dall'indirizzo del router, quindi i loro servizi API e SSH (e tutti i limiti `address=` su di loro) devono permetterlo.

## Aggiungere uno {#adding-one}

Sotto **Operazioni → Credenziali → Jump hosts**:

- **Indirizzo e porta SSH** del router, come la console raggiunge.
- **Accedi**: una password, una chiave privata (OpenSSH o PEM, con la sua passphrase se ne ha una), o una [preimpostazione delle credenziali](devices.md). Viene utilizzato il login SSH di un preset, o il suo login API quando non ne ha.
- **Chiave di impronta digitale**, opzionale, come `ssh-keygen -l` lo stampa (`SHA256:…`) o come esagonale. A sinistra vuota, la chiave che il router presenta la prima volta è pinned.
- **Sito web**: un host intermedio è a livello di rete o di un sito. L'host intermedio di un sito è offerto solo per i dispositivi di quel sito, e i suoi amministratori la gestiscono.

Le password, le chiavi e le password sono crittografate con la chiave della console, come le password del dispositivo. Non vengono mai rimandati al browser, sono inclusi in [backup della piattaforma](platform-backup.md), e vengono ri-crittografati quando la chiave viene ruotata o un backup viene ripristinato su un altro server.

**Test test** si collega subito e mostra la chiave host che è stata data. Una volta che i dispositivi utilizzano l'host intermedio, chiede anche al router una connessione a uno di essi, chiuso non appena si apre, per controllare che l'inoltro funzioni. Un dispositivo che non risponde non fallisce il test; questo è il dispositivo, non l'host intermedio.

Per monitorare il router intermedio stesso, spunta **Aggiungilo anche come dispositivo**. Una volta salvato l'host intermedio, Aggiungi dispositivo si apre con il suo nome, indirizzo, sito e login riempito (solo il nome utente di una chiave privata: inserire la password del router lì), collegato a direttamente. Controllare e cambiare qualcosa prima di aggiungerlo.

Con un sito o un gruppo scelto nel selettore del sito, l'elenco mostra i suoi host intermedio e quelli a livello di rete, e un nuovo host intermedio inizia nel sito scelto.

## Usare uno {#using-one}

In **Aggiungi dispositivo** e **Modifica del dispositivo**, **Collegamento tramite** sceglie come si raggiunge un dispositivo: direttamente, o attraverso uno dei jump hosts. Il dispositivo viene controllato attraverso quel percorso prima che venga salvato. Il campo appare solo una volta che c'è un ospite di salto.

Un sito può nominare un host intermedio predefinito (edit il sito sotto **Siti**). I nuovi dispositivi aggiunti al sito lo utilizzano a meno che non scelgano altrimenti, compresi quelli [Decisione adottata](adoption.md); senza alcun difetto, un dispositivo adottato è raggiunto il modo in cui il vicino è stato adottato attraverso. Il default non cambia mai i dispositivi già nel sito, quindi il router intermedio stesso, e qualsiasi cosa raggiungibile direttamente, rimane come è.

Cambiare il percorso di un dispositivo conta come cambiare il suo indirizzo, perché lo stesso indirizzo dietro un host intermedio diverso può essere un router diverso. Così la stessa regola si applica ([Apparecchi](devices.md)): chiunque tranne un amministratore dei dispositivi deve inserire la password API del dispositivo, e le sue password salvate rimangono indietro.

## Quando l'host intermedio è giù {#when-the-jump-host-is-down}

**Un dispositivo dietro un host intermedio non è mai collegato direttamente a.** Se l'host intermedio non può essere raggiunto, rifiuta il login, o presenta una chiave host diversa, i suoi dispositivi mostrano come offline con quello come il motivo, per esempio:

> Jump host "branch-gw" (203.0.113.10:22) è irraggiungibile: non ha risposto in tempo

Dopo un fallimento la console aspetta prima di provare l'host intermedio di nuovo: 5 secondi, poi 10, 20 e così via fino a 5 minuti. Nel frattempo i suoi dispositivi falliscono subito con l'ultimo errore, piuttosto che ogni aspettare fuori il proprio timeout. Modificare l'host intermedio, o **Test test**, prova ancora una volta. Un host intermedio che smette di rispondere senza chiudere la connessione viene notato in circa un minuto. (RouterOS non risponde ai manutentori standard SSH, quindi la console controlla con una richiesta che RouterOS risponde, e solo quando nulla è stato ascoltato per 15 secondi.)

Se l'host intermedio è in alto, ma un dispositivo dietro di esso non è, l'errore dipende dall'host intermedio. Un router intermedio RouterOS accetta la connessione prima di provare il dispositivo, quindi l'errore del dispositivo è la chiusura della connessione (`Connection closed`, o una connessione TLS chiusa prima dell'installazione) quando il dispositivo lo rifiuta, o il timeout di connessione del dispositivo quando nulla risponde. Altri server SSH, come OpenSSH, dicono che cosa è andato storto:

> Jump host "branch-gw" (203.0.113.10:22) non poteva connettersi a 10.20.0.5:8729: nulla accettò la connessione

e arrendersi dopo 20 secondi al massimo, qualunque sia il loro timeout.

## Cambiare uno {#changing-one}

Un nuovo indirizzo, porta, login o chiave host chiude la connessione dell'host intermedio, terminando le sessioni attraverso di esso (un terminale aperto, per esempio); la connessione successiva utilizza le nuove impostazioni. Un nuovo nome, sito o note lo lasciano aperto.

Un host intermedio può passare a un sito solo mentre nessun dispositivo in un altro sito lo utilizza e nessun altro sito lo ha come suo default; un amministratore dei dispositivi può sempre farlo a livello di rete.

Puntare un host intermedio da qualche altra parte invia il suo login, e il salvato API password di ogni dispositivo dietro di esso, a qualsiasi risposta lì. È il motivo per cui il nuovo indirizzo di un dispositivo ha bisogno della sua password ([Apparecchi](devices.md)), quindi i padroni di casa di salto hanno una regola simile:

- Mentre i dispositivi utilizzano un host intermedio, solo un amministratore dei dispositivi può cambiare il suo indirizzo, porta o chiave host (tra cui **Fidatevi della nuova chiave**). Un amministratore del sito può ancora cambiare il suo nome, le note e il login.
- Su un host intermedio nessun dispositivo utilizza, chiunque tranne un amministratore dei dispositivi che cambia il suo indirizzo o la porta entra di nuovo nel suo login (la sua password o chiave; una preimpostazione delle credenziali viene inviata di nuovo da solo), dal momento che quella salvata viene inviata solo all'indirizzo per cui è stata salvata.

## Le chiavi dell'host {#host-keys}

La chiavetta host SSH dell'host intermedio è bloccata, come quella di un dispositivo. Una chiave diversa ferma la connessione prima dell'invio del login, solleva un avviso, e mostra **Chiave cambiata** sul jump host con la nuova impronta digitale. Dopo aver controllato, ad esempio con `ssh-keyscan -p 22 203.0.113.10 | ssh-keygen -lf -` da una macchina di cui ti fidi, scegli **Fidatevi della nuova chiave**.

Cambiare l'indirizzo di un ospite di salto indica di nuovo la sua chiave, a meno che non venga data un'impronta digitale con il cambiamento. Mentre i dispositivi lo utilizzano, solo un amministratore dei dispositivi può fidarsi di una nuova chiave o sostituire quella pinned ([Cambiare uno](#changing-one)).

I dispositivi dietro un host intermedio mantengono i propri perni (certificato APISSL, chiave host SSH, numero di serie). I perni sono tenuti per indirizzo **e percorso**, quindi due dispositivi con lo stesso indirizzo privato dietro diversi host intermedio non si incidono a vicenda.

## Change Guard {#change-guard}

Il controllo di Change Guard dopo un cambiamento rischioso apre una nuova connessione al dispositivo, per dimostrare che il cambiamento non ha tagliato la console. Attraverso un host intermedio che è una nuova connessione inoltrata dal router intermedio al dispositivo, quindi il controllo significa la stessa cosa di un dispositivo diretto.

Il modello di percorso vede la connessione della console come proveniente dal router intermedio, che è il percorso che conta per il dispositivo. Le modifiche al router intermedio stesso sono sorvegliate come qualsiasi altro cambiamento, ma Change Guard controlla solo il router intermedio API; non controlla che i dispositivi dietro di esso sono ancora raggiungibili.

## Altre connessioni {#other-connections}

Passando da WebFig a HTTPS (la sua scheda **Sicurezza**) il dispositivo verifica che WebFig risponde prima che la semplice HTTP sia disattivata ([dettagli dettagli](security.md#webfig-over-https)); per un dispositivo dietro un host intermedio, che il controllo passa anche attraverso di esso.

[Backup della piattaforma](platform-backup.md) tenere host intermedio e percorso di ogni dispositivo. Ripristino di uno mette indietro le rotte che detiene, tra cui saltare host cancellati dal momento che è stato preso.

## Limiti {#limits}

- Un host intermedio per dispositivo: nessuna catena di host intermedio.
- No SOCKS o HTTP proxies, e nessun agente inoltro.
- L'indirizzo delle copie di una pagina del dispositivo per WinBox è ancora il dispositivo, che WinBox sul computer di solito non può raggiungere.
- Un host intermedio in uso non può essere eliminato, e una credenziale preimpostata un registro host intermedio con non può essere cancellato. Un dispositivo non può essere spostato in un altro sito mentre utilizza il suo attuale host intermedio del sito.
