# Dispositivi {#devices}

L'elenco dei dispositivi è il punto di partenza per gestire la rete. Questa guida spiega come aggiungere dispositivi, cosa mostra ogni scheda e quali operazioni modificano la configurazione.

## Aggiunta di dispositivi {#adding-devices}

Usa **Sistemi wireless** per bridge PTP/PtMP esterni, antenne e CPE. La pagina offre un filtro dedicato e la scheda **Allineamento antenna** per monitorare entrambe le estremità del collegamento. Puoi riclassificare un dispositivo in Modifica dispositivo. Vedi la [guida all'allineamento](antenna-aligner.md).

**Dispositivi → Scopri** rileva gli apparati MikroTik visibili ai dispositivi gestiti tramite LLDP, CDP e MNDP. Con **Adotta dispositivo** la piattaforma configura prima gli apparati alle impostazioni di fabbrica e registra direttamente quelli già configurati. Vedi [Adozione dei dispositivi](adoption.md).

Se il rilevamento non trova il dispositivo, usa **+ Aggiungi dispositivo**. Inserisci l'indirizzo e le credenziali. Puoi scegliere un [profilo di credenziali](#device-credentials) per riutilizzare nome utente e password.

In **Sito** seleziona il [sito](sites.md) di destinazione. La console propone quello corrente o il primo del gruppo visualizzato. Un account con accesso all'intera rete può scegliere **Nuovo sito…** e associarlo a un gruppo (cliente) nuovo o esistente (#306). Se esiste un solo sito, compare **Aggiungi a un nuovo sito…**. Il sito resta disponibile anche se l'aggiunta del dispositivo fallisce. Usa lo stesso nome al prossimo tentativo.

Puoi usare un IP LAN, un IP pubblico, un indirizzo IPv6 o un nome host (DNS locale o DDNS del router tramite `/ip cloud`). Se incolli un URL completo come `https://203.0.113.5:8729/`, la console riporta automaticamente la porta nel campo Porta API. Anche l'API accetta un indirizzo con porta, purché non sia indicata una seconda porta diversa.

Lascia vuoto il campo **Porta API** per provare **prima API-SSL (8729)**. La console passa all'API in chiaro (8728) solo se API-SSL è disattivata, bloccata dal firewall o priva di certificato. Se API-SSL rifiuta l'accesso o presenta un certificato diverso da quello memorizzato, la console interrompe il tentativo. Prima della versione 1.0.1 la console provava entrambe le porte contemporaneamente e trasmetteva la password in chiaro anche quando API-SSL funzionava. Se specifichi una porta direttamente o nel profilo di credenziali, la console la usa. L'API in chiaro invia le credenziali a ogni interrogazione. Puoi passare ad API-SSL dalla [pagina Sicurezza](security.md#encrypted-management-api-ssl), dove sono elencati i dispositivi sulla porta 8728. Se scegli la porta 8728 per un indirizzo pubblico, compare un avviso.

**Forza aggiunta senza verificare la connettività** salva il dispositivo con lo stato sconosciuto senza connettersi. Se no API la porta è stata specificata nel modulo, indirizzo o preimpostazione delle credenziali, memorizza la porta `0` fino a quando un sondaggio può connettersi: il sondaggio prova API-SSL prima, poi la API in chiaro quando API-SSL non è disponibile, e salva la porta di lavoro. Un esplicito API-SSL la scelta utilizza la sua porta standard corrispondente invece. Una porta specificata viene mantenuta come indicato. Se **La API non è ancora abilitata su questo dispositivo** è anche legato, il primo sondaggio utilizza invece SSH; i sondaggi successivi riprendono l'API come descritto di seguito.

Sul primo collegamento di successo, un seriale del dispositivo **forza-aggiunto** viene controllato prima che venga raccolto. I sondaggi falliti lo lasciano sconosciuto e in attesa fino a quando non si collega; le statistiche di inquinamento conservano i dettagli di guasto. I controlli di sincronizzazione manuale e API sono disponibili dopo che il primo sondaggio ha successo. Se corrisponde a un dispositivo nello stesso sito, il nuovo record viene rimosso quando il dispositivo esistente è online. In caso contrario, le nuove impostazioni di connessione vengono unite nel record esistente, mantenendo la sua storia e combinando i tag; il nuovo record viene rimosso. Un dispositivo esistente disabilitato rimane disabilitato. Abbinamenti in un altro sito, più partite o conflitti
pin di identità disabilitare il nuovo dispositivo e registrare un evento per un amministratore invece. Se il dispositivo non segnala un seriale, nessun duplicato può essere identificato in questo modo.

Quando si entra in una porta, una scatola **API-SSL (crittografato)** appare sotto di essa. È legato per 8729 e chiaro per qualsiasi altro porta. Segnalalo quando api-ssl viene eseguito su un'altra porta: una porta inoltrata attraverso NAT per raggiungere diversi dispositivi dietro un indirizzo, ad esempio, o una rete in cui 8729 è bloccata (#257). La scatola è anche in Modifica dispositivo. Prima di 0.46.0, qualsiasi porta diversa da 8729 è stata presa per essere la semplice API, e il dispositivo ha registrato errori TLS. I porti al di fuori del 1–65535 sono rifiutati.

### Dispositivi con API disattivata (solo SSH) {#devices-without-the-api-enabled-ssh-only}

Molte flotte iniziano con i servizi RouterOS API (`api`, `api-ssl`) disattivati. Tick **La API non è ancora abilitata su questo dispositivo** in Add Device, o mettere `yes` nella colonna `ssh_only` di una [CSV Importazione](#importing-from-csv) (#174).

A meno che non venga selezionato l'aggiunta di forza, la console prova prima l'API, e se risponde, il dispositivo viene aggiunto normalmente. Se non lo fa, la console accede invece a più di SSH. Questo legge l'identità del dispositivo, il modello, la versione RouterOS e il numero di serie (il serial cattura ancora i duplicati), e pin la sua chiave host SSH. Lo stesso login viene utilizzato per SSH ora e provato sul API più tardi. Anche una preimpostazione delle credenziali funziona: SSH il login viene utilizzato, o il suo API login quando non ha SSH Uno. Con forza aggiungere, nessuna connessione viene controllata fino al primo sondaggio, che utilizza SSH.

Il dispositivo è elencato come **SSH ONLY** nella colonna API. Fino a quando l'API è attiva:

- Comandi alla rinfusa **Questi lavori:**, modelli di comando, terminale, backup e cronologia di configurazione. La console controlla tramite SSH ogni minuto che il dispositivo è in funzione. Un outage avvisa come al solito, e il nome, la versione e il modello rimangono corrente.
- **Questi aspettano l'API:** stato live e grafici, client, porte, VLAN e le altre schede del dispositivo, aggiornamenti del firmware e Change Guard. La pagina del dispositivo mostra solo Panoramica e storia di conflitto, con una nota che spiega il perché.

Per attivare l'API, eseguire un comando o un modello di massa su questi dispositivi con **Cambia la guardia**, poiché Change Guard ha bisogno dell'API stessa. Per esempio:

```
/ip service enable api-ssl
```

È inoltre possibile creare un utente separato per la console allo stesso tempo. Se lo fai, impostalo come login API del dispositivo in Modifica dispositivo.

La console prova l'API ogni minuto, o ogni 15 minuti dopo un login rifiutato, quindi una password sbagliata non riempie il registro del router. Una volta API risposte, il dispositivo diventa ordinario: API-SSL è preferito, il suo certificato è pinned, un'avvio completo della sincronizzazione, e un evento è registrato. **Check API** sulla pagina del dispositivo prova subito e dice perché ha fallito, se lo ha fatto.

### Indirizzi IPv6 {#ipv6-addresses}

Immettere un indirizzo IPv6 con o senza staffe: `2001:db8::1` e `[2001:db8::1]` sia il lavoro, e `[2001:db8::1]:8729` mette 8729 nel campo API Port.

Raggiungere i dispositivi IPv6 è **off by default**, perché cambia come Docker imposta la rete dell'host. Accendere solo se si dispone di dispositivi è possibile raggiungere solo su IPv6.

**Prima di accenderlo**, controlla l'host:

- **Ha IPv6 stesso.** Se `curl -6 https://ipv6.google.com` non riesce sull'host, la console non può raggiungere nemmeno i dispositivi IPv6.
- **Docker 27 o più tardi.** Check con `docker version`.
- **`accept_ra=2` sulla sua interfaccia di rete.** Docker consente l'inoltro di IPv6 quando crea una rete IPv6 e la maggior parte delle distribuzioni Linux smette di accettare annunci di router. Un host che ottiene il suo indirizzo IPv6 e il suo percorso predefinito automaticamente può perdere la propria connettività IPv6. Impostare `accept_ra` a 2 lo mantiene, ad esempio per `eth0`:

  ```bash
  echo 'net.ipv6.conf.eth0.accept_ra = 2' | sudo tee /etc/sysctl.d/99-docker-ipv6.conf
  sudo sysctl --system
  ```

  Gli host con un indirizzo IPv6 statico e un gateway non hanno bisogno di questo.

**Per accenderlo**, aggiungi questa linea a `.env` accanto al tuo file di composizione:

```bash
ENABLE_IPV6=true
```

poi ricreare lo stack. I tuoi dati sono conservati, e la console è a terra per circa un minuto:

```bash
docker compose down
docker compose up -d
```

Con le immagini pre-costruite, aggiungere `-f docker-compose.ghcr.yml` a entrambi i comandi.

Per disattivarlo, rimuovere la riga ed eseguire gli stessi due comandi.

L'interfaccia web UI (nginx) e il backend ascoltano sia IPv4 che IPv6 all'interno dei loro contenitori ogni volta che il kernel dell'host ha IPv6, sia che questa impostazione sia attiva. Con esso, accettano connessioni IPv6 direttamente, tra cui da un proxy inverso del proprio. Su un host avviato con IPv6 disabilitati ascoltano solo IPv4.

Utilizzare `down` poi `up` piuttosto che semplicemente `up -d`. Docker deve ricostruire la rete quando questa impostazione cambia. Le versioni Compose recenti lo fanno su una semplice `up -d`, ma quelle più vecchie possono mantenere la vecchia rete e non applicare il cambiamento. `down` poi `up` funziona su tutti loro.

I dispositivi IPv4 funzionano allo stesso modo.

!!! note "Raggiungibile su un VPN ma non sopra il suo IP pubblico?"
    La lista `IP → Services`X di RouterOS limita ogni servizio (`api`, `api-ssl`) da una lista di indirizzi **"Available From"**. Accetta la connessione TCP da qualsiasi luogo, quindi silenziosamente lo abbassa mid-login se la fonte non è in quella lista — che si presenta qui come "Il dispositivo ha chiuso la connessione durante il login," non un normale errore rifiutato / timed-out. Se un dispositivo si collega a fine WireGuard (o un altro VPN) ma non dal suo IP pubblico, controlla quel campo: o aggiunge la gamma raggiungibile, o lasciala limitata e continuare a usare la VPN, che è la scelta più sicura per la gestione di Internet.

**Provare** esegue una rinfusa aggiungere in ogni dispositivo scoperto come un lavoro lato server. Sopravvive a una scheda del browser chiusa e segnala i progressi e i guasti per dispositivo.

Un dispositivo scoperto che è già gestito è contrassegnato **gestito** con il nome di quel dispositivo, e non è offerto per l'aggiunta. È riconosciuto da uno qualsiasi del suo MACs ovunque, o dal suo indirizzo o nome quando il dispositivo gestito è nello stesso sito del dispositivo che l'ha sentito, o ha raggiunto lo stesso modo (lo stesso host intermedio, o entrambi direttamente). Così i siti dietro i propri host intermedio possono riutilizzare gli stessi indirizzi privati: i dispositivi di un nuovo sito non sono presi per un altro sito (#640).

### Importazione da CSV {#importing-from-csv}

**Importazione CSV** nella pagina Dispositivi aggiunge fino a 500 dispositivi da un foglio di calcolo.

1. Nella finestra di dialogo import, fare clic su **Scarica il modello**.
2. Aprila in Excel o Google Sheets. Ha una colonna per campo e alcune righe di esempio.
3. Sostituisci le righe di esempio con i tuoi dispositivi, uno per riga, e salvare come CSV.
4. Scegliere il file nella stessa finestra di dialogo.

| Colonna | Requisito | Contenuto |
|---|---|---|
| `ip_address` | Obbligatorio | L'indirizzo IP del dispositivo o il nome host |
| `name` | Facoltativo | Se vuoto usa l'indirizzo |
| `type` | Facoltativo | `router`, `switch`, `ap`, `wisp` o `other`. |
| `preset` | Credenziali | Il nome di un salvato [preimpostazione delle credenziali](#device-credentials) |
| `username`, `password` | Credenziali | Il login RouterOS, se non si utilizza una preimpostazione |
| `port` | Facoltativo | La porta API. Prova a vuoto API-SSL (8729), poi 8728 |
| `api_ssl` | Facoltativo | `yes` quando `port` corre api-ssl su una porta diverso da 8729, `no` per la API in chiaro su 8729 |
| `ssh_username`, `ssh_password` | Facoltativo | Solo se SSH utilizza un login diverso. Se vuoto usa le credenziali precedenti |
| `ssh_only` | Facoltativo | `yes` quando l'API non è ancora abilitata; vedi [SSH solo](#devices-without-the-api-enabled-ssh-only) |
| `tags` | Facoltativo | I tag esistenti. Creali sotto Impostazioni → Tag primo |
| `site` | Facoltativo | Il [sito](sites.md) si unisce, per nome, a uno che non esiste ancora (conti a tutto il mondo). |
| `site_group` | Facoltativo | Il [gruppo](sites.md#groups) (cliente) un nuovo sito entra, fatto se è nuovo. Leggi anche come `customer` o `client` |
| `notes` | Facoltativo | Tutto quello che ti piace |

Una colonna `group` viene letta come tag, come sempre è stato; la finestra di dialogo lo dice. Il gruppo di un sito che già esiste è lasciato così com'è. La finestra di dialogo elenca i siti che un'importazione farà.

Per diversi tag su un dispositivo, separarli con una barra verticale: `branch|lab`.

Ogni dispositivo ha bisogno di un login: un preset, o un nome utente e una password. Una riga `ssh_only` può invece usare `ssh_username` e `ssh_password`. `port` e `ssh_port` possono essere aggiunti come colonne supplementari se le tue non sono le impostazioni predefinite (8728 e 22).

Il file viene controllato prima che venga inviato qualcosa. Ogni riga mostra come pronto, saltato o un problema, con il motivo. Le righe saltate sono:

- dispositivi già gestiti
- le righe di esempio del modello, se sono state lasciate in (utilizzano `192.0.2.x`, un intervallo di indirizzi riservato per esempi)

Le colonne possono essere separate da virgole, semicoloni (che Excel utilizza in molti paesi) o schede. Le colonne sconosciute sono elencate e ignorate.

L'importazione viene eseguita come lo stesso lavoro lato server di **Provare**, in modo che la scheda può essere chiusa.

!!! note "Le credenziali vengono memorizzate crittografate"
    Le password API sono criptate a riposo con la chiave di `ENCRYPTION_KEY`. Perdere tale chiave significa re-entrare ogni password del dispositivo; vedere [Configurazione](configuration.md).

## Credenziali dei dispositivi {#device-credentials}

**Operazioni → Credenziali** detiene le credenziali preset: un nome utente e password RouterOS (e facoltativamente SSH login) salvati una volta e raccolti quando si aggiungono i dispositivi. Le password sono crittografate e non sono mai inviate al browser.

Una preimpostazione è **a livello di rete** o appartiene a **un sito**:

- Gli amministratori dei dispositivi gestiscono ogni preset. Un amministratore del sito gestisce i preset dei siti che amministrano.
- Il preset di un sito è offerto solo, e accettato solo, per i dispositivi in quel sito. Il dispositivo Add, importazione CSV e Prova Tutte le finestre di dialogo elencano preset a livello di rete e quelli del sito il nuovo dispositivo si unisce (il sito selezionato, o il sito predefinito quando nessuno è).
- **Accesso operatore** off rende un preimpostato utilizzabile solo da amministratori: amministratori dei dispositivi per preset a livello di rete, e amministratori di quel sito per la preimpostazione di un sito. Un nuovo preset inizia con esso off, così gli operatori possono utilizzare uno solo una volta che un amministratore lo accende.
- I nomi sono unici all'interno di un sito, quindi l'importazione CSV corrisponde a un nome preimpostato contro i preimpostati di quel sito e quelli di tutta la rete.
- Con un sito o un gruppo scelto nel selettore del sito, l'elenco mostra i suoi preset e quelli a livello dei dispositivi, e dice quanti nasconde. Un nuovo preset inizia nel sito scelto.

Prima che i preimpostati 0.30.0 fossero a livello di rete solo e vivevano sotto Impostazioni.

**Modifica del dispositivo** offre le stesse preset (#259): selezionando uno sostituisce il login del dispositivo, SSH login incluso, con il preset. La console entra con esso prima, e nulla viene salvato se questo non riesce.

**Modifica dell'indirizzo o delle porte di un dispositivo.** Chiunque tranne un amministratore dei dispositivi deve entrare nel dispositivo API password (o scegliere una preimpostazione) per spostarla in un altro indirizzo, API porta o porta SSH porta, o per girare API-SSL off, e le password salvate rimanere indietro: dopo la mossa il dispositivo ha solo le password inserite con esso, e SSH utilizza il API password a meno che una SSH la password è stata inserita anche (cambiando solo il API la porta lascia SSH login da solo). Quindi spostare un dispositivo non può inviare le sue password salvate a un host qualcun altro funziona, nemmeno uno dietro una porta inoltrata. Un amministratore dei dispositivi può spostare un dispositivo con le sue password salvate. Prima di 1.0.1 qualsiasi API
la password è stata accettata e la password salvata SSH è andata al nuovo indirizzo.

### Modificare le credenziali di più dispositivi {#changing-the-login-for-many-devices}

Selezionare i dispositivi nell'elenco dei dispositivi e scegliere **Cambia login...** nella barra sopra di esso (#259). Scegli un preset o digita un nome utente e una password (opzionalmente un SSH login troppo). Questo cambia il login che la console utilizza, non nulla sui dispositivi. Ogni dispositivo è collegato con il nuovo login prima, e mantiene il suo attuale se ciò non funziona; il risultato elenca ogni dispositivo e perché qualsiasi è stato lasciato da solo. I preimpostazioni sono offerti solo quando il sito di ogni dispositivo selezionato può utilizzarli.

Un uso tipico: i dispositivi aggiunti con un login amministratore condiviso, poi spostati a un utente manager dedicato una volta che l'utente esiste su di loro.

### Credenziali RouterOS usate dalla console {#the-routeros-login-the-manager-uses}

Dare alla console un utente RouterOS nel gruppo integrato **`full`**. Legge e modifica la configurazione sul API, prende i backup, aggiorna il firmware ed esegue i comandi di rinfusa, e tra di loro quelli hanno bisogno della maggior parte delle autorizzazioni di RouterOS.

[Cambia la guardia](change-guard.md) in particolare ha bisogno del permesso **`policy`**. Prima di ogni cambiamento protetto salva un punto di ripristino con `/system backup save`, che RouterOS rifiuta senza `policy`, e la riverte che gli orari vengono eseguiti con le autorizzazioni dell'utente che lo ha creato. Il gruppo di RouterOS 7 integrato nel gruppo **`write`** ha ogni permesso tranne `policy` e `ftp`, quindi con un utente `write` il punto di ripristino non riesce con "le autorizzazioni non bastate" e:

- modifiche protette sono applicate senza ripristino automatico, e il risultato dice così: *Applicato senza protezione ripristino automatico: Non potrebbe braccio ripristino automatico su questo dispositivo (non abbastanza autorizzazioni (9))*;
- i cambiamenti che potrebbero tagliare la console fuori sono rifiutati piuttosto che applicati non protetti.

Un utente del gruppo `read` può essere monitorato ma non modificato.

Per controllare un dispositivo, eseguire `/user print` e guardare il gruppo dell'utente la console accede come. Per risolverlo, `/user set [find name=<user>] group=full`. Se si preferisce utilizzare un gruppo di proprio, Change Guard ha bisogno di `read`, `write`, `test`, `api` e `policy` (testato su RouterOS 7.24.5: salvare il punto di ripristino, e un revert lo spara e ripristinarlo).

Se il login deve rimanere nel gruppo `write`, impostare **Impostazioni → General → Cambia Guardia → Come si ritorsce** a **Destinato, nessun riavvio** ([modalità script](change-guard.md#settings)): non ha bisogno del permesso `policy`X e non riavvia mai. Cambia la modalità script non copre ancora bisogno di un punto di ripristino binario, in modo che coloro che rimangono non protetti per un utente `write`.

## Elenco dei dispositivi {#the-device-list}

Filtra per stato, tipo, tag, rack o posizione, e ordina per qualsiasi colonna. La casella di ricerca corrisponde a nome, indirizzo, seriale e MAC. **Tutti** cancella lo stato e il tipo di filtro AP/SW/RTR; fare clic sul tipo selezionato lo cancella anche.

Due colonne mostrano come la console raggiunge ogni dispositivo, e ciascuna ha un filtro:

- **API**: **SSL** per API-SSL (8729, o un'altra porta impostata a API-SSL), **PLAIN** per l'API non crittografata (8728). Vedi [Gestione crittografata](security.md#encrypted-management-api-ssl).
- **Accedi** : **P** quando la console ha solo la password, **PW+ KEY** quando ha anche verificato [SSH chiave](ssh-keys.md) ( SSH poi utilizza la chiave), **KEY** per una chiave senza password.

L'elenco aggiorna da solo come finitura sondaggi; non c'è bisogno di ricaricare.

L'icona di alimentazione sulla riga di un dispositivo lo riavvia, dopo una conferma (#292). Non è offerto per un dispositivo aggiunto solo su SSH.

**Colonne** alla fine della barra del filtro mostra o nasconde colonne, a parte il punto di stato, il nome e i pulsanti di azione (#283). Trascinare il bordo destro dell'intestazione di una colonna per renderlo più ampio o più stretto, e fare doppio clic su quel bordo per rimetterlo indietro. **Ripristina le colonne** ripristina i valori predefiniti. La scelta è ricordata nel vostro browser.

### Nomi di dispositivo {#device-names}

Il nome di un dispositivo segue la sua identità RouterOS (`/system identity`): rinominare un router sul dispositivo, o dalla sua scheda Config qui, e il nuovo nome viene visualizzato al sondaggio successivo.

Un nome che scegliete voi stessi è tenuto invece. Questo accade quando si digita un nome in **Aggiungi dispositivo** che differisce dall'identità del router, o rinomina un dispositivo in **Modifica del dispositivo**. Il nome rimane quindi messo quello che dice l'identità, e Modifica dispositivo mostra "Set manualmente". Fare clic su **Utilizzare l'identità del router** lì per tornare a seguirlo.

Quando i due differiscono, il **Informazioni sul sistema** del dispositivo mostra sia: **Nome** (nel gestore) che **Identità sul router**. **Utilizzare questo nome** accanto all'identità passa subito e lo segue da allora in poi (#253).

Un dispositivo aggiunto senza un nome (da una riga CSV senza `name`, o **Provare**) inizia a prendere il nome dal suo indirizzo, e passa alla sua identità al primo sondaggio.

Le tag appaiono accanto al nome del dispositivo. Sono l'unico raggruppamento che attraversa sia i siti che i tipi di dispositivi — vedi [Comandi in blocco](commands.md) per la selezione di una rete per tag.

Per taggare molti dispositivi in una sola volta, selezionarli nell'elenco (la casella nell'intestazione seleziona ogni dispositivo che i filtri attuali mostrano), quindi scegliere **Aggiungi il tag...** o **Rimuovi il tag...** nella barra che appare. I tag possono anche essere raccolti quando si aggiunge un dispositivo, e impostare per riga in una [CSV Importazione](#importing-from-csv). I tag stessi sono creati sotto **Impostazioni → Tag**.

## Colori di stato {#status-colours}

| Colore | Significato |
|---|---|
| Verde | Online Online |
| Ambra Amber | **Degrado**: online, ma un alimentatore o un ventilatore segnala un guasto, o una temperatura è a o oltre il limite |
| Rosso | Offline |
| Grigio | Sconosciuto, o offline quando il dispositivo è contrassegnato come previsto |

### Salute dell'hardware {#hardware-health}

La console legge `/system/health` ogni pochi minuti, e su **Traduzione:**. Un dispositivo viene degradato quando:

- uno stato di alimentazione (`psu1-state`, `psu2-state`,...) è qualcosa di diverso da `ok`
- `fan-state` è qualcosa di diverso da `ok` (una velocità del ventilatore di 0 da solo non è un fallimento, come alcuni modelli fermano i loro fan quando fresco)
- qualsiasi temperatura raggiunge il limite, 85 °C per impostazione predefinita, impostato sotto **Impostazioni → Alerting**

Le tensioni non sono giudicate, poiché i range normali dipendono dal modello e dalla fonte di energia.

La scheda Panoramica del dispositivo elenca il problema. Se è deliberato, ad esempio un interruttore a doppio rifornimento alimentato da una sola alimentazione, fare clic su **Ignora su questo dispositivo** e che la lettura non conta più. Le letture ignorate rimangono elencate in modo che non siano dimenticate.

Diventando degradato, e recuperando, alzare gli avvisi `device_degraded` e `device_health_restored`, e sono scritti sul registro eventi del dispositivo.

### Dispositivi che vanno offline di proposito {#devices-that-go-offline-on-purpose}

Nella scheda Panoramica di un dispositivo, selezionare **Aspettatevi di andare offline a volte** per dispositivi solari o alimentati a batteria, o qualsiasi altra cosa che si esaurisce normalmente. Un tale dispositivo:

- mostra grigio piuttosto che rosso quando offline, e non è considerato come irraggiungibile sul cruscotto
- non invia nessun avviso offline quando si esaurisce
- avvisi una volta che se rimane offline più lungo del suo limite (24 ore per impostazione predefinita; 0 significa mai), e poi invia un avviso di recupero quando ritorna
- non è elencato nella **Cose da gestire** del cruscotto mentre offline, né per i suoi outages quella settimana, fino a quando non è stato offline più lungo del suo limite (mai con 0)
- non è contato nella **Disponibilità 30d** del cruscotto; hovering dice quanti dispositivi sono stati lasciati fuori. Prima di 1.1.32 e 1.2.0-beta.69, entrambi ancora li contano.

### Disponibilità, uptime e riavviamenti {#availability-uptime-and-reboots}

Due figure suonano allo stesso modo e non sono (#326):

- **Disponibilità** (la *Disponibilità 30d* del cruscotto, e la scheda della pagina del dispositivo di 30 giorni) è la parte degli ultimi 30 giorni che la console potrebbe raggiungere il dispositivo.
- **Tempo di percorrenza** (nella pagina del dispositivo) è quanto tempo il dispositivo è stato avviato, con il tempo di avvio sotto di esso.

Un riavvio che è finito prima che il prossimo sondaggio non si presenti mai come un outage, quindi la disponibilità da sola manca. La console guarda anche il contatore uptime di ogni dispositivo: quando il tempo di avvio implica si muove più tardi, il dispositivo riavviato dall'ultimo sguardo, tuttavia rapidamente. Quelli sono contati come **Rivestimenti** sulla pagina del dispositivo (più caldo per l'ultimo) e accanto a *Disponibilità 30d* sul cruscotto. Il conteggio inizia dall'aggiornamento a 0.73.0.

### Ripristinare il conteggio di un dispositivo {#resetting-a-devices-outage-count}

Il cruscotto elenca un dispositivo che è andato offline più volte nella scorsa settimana come *ha avuto N outages questa settimana*. Una volta che hai affrontato la causa, o le gocce sono state attesi (un link LTE che ricollega, diciamo), **Conto di ripristino** su quell'articolo conta le interruzioni del dispositivo da ora in poi, quindi l'elemento va via fino a quando non scende di nuovo (#85). Solo il conteggio è resettato: la cronologia delle disponibilità, le cifre e i report di uptime tengono ogni outage. **Snooze** invece nasconde l'articolo per 24 ore.

## Schede del dispositivo {#device-tabs}

| Scheda | Che cosa è per |
|---|---|
| **Panoramica** | Stato, uptime, modello, firmware, grafici delle risorse, posizione |
| **Porte** | La piastra di interruttore, configurazione per porta, obbligazioni, VLAN |
| **Ponti** | Ogni bridge, le sue porte, il filtraggio VLAN e l'albero di spanning; creare, rinominare, modificare, eliminare |
| **VLAN** | La tabella bridge VLAN, copiando VLAN tra interruttori e interfacce VLAN (`/interface vlan`) con il loro genitore e indirizzi, che è possibile aggiungere, modificare e rimuovere |
| **802.1** | Autenticazione della porta su switch e router, con RADIUS da User Manager o il tuo server. [802.1](#8021x) |
| **Routing** | Percorsi IPv4, percorsi IPv6 (solo lettura), regole di routing, OSPF, BGP, tabelle e filtri di routing |
| **Firewall** | Filtro e NAT regole e elenchi di indirizzi, per IPv4 e IPv6 (il **IPv4** / **IPv6**X) con riordino e contatori, e [Regole rapide](#quick-firewall-rules)X. IPv6 NAT ha bisogno di RouterOS 7 |
| **Sicurezza** | Controlli di indurimento della linea di base e il punteggio di postura |
| **Larghezza di banda** | Queues (traffic shaping) e FastTrack. Vedi [Coda di larghezza di banda e FastTrack](#bandwidth-queues-and-fasttrack) |
| **Collegamenti** | La tabella di tracciamento della connessione live: il totale, e le prime 200, 500 o 2.000 connessioni, filtrate tramite protocollo sul router. Un router occupato non è richiesto per la sua intera tabella, e rinfrescante è su richiesta a meno che non si accende l'auto-refresh ( #300 ). Ogni colonna ordina, porte incluse (prima 0.71.0 # RouterOS # 7.24 I porti mancavano. |
| **Configurazione** | Impostazioni di sistema, certificati, tasti SSH, orologio |
| **Firmware** | Controllare e installare gli aggiornamenti RouterOS e RouterBOOT per questo dispositivo, con un link alla pagina dei dispositivi [Firmware](firmware.md) |
| **Storia di conflitto** | Istantanee di `/export`, diffs, e rollback ([cosa può fare il rollback](backups.md#restoring)) |
| **Hardware** | Sensori di salute, dettaglio modulo PoE, SFP, e CPU e storia della memoria: medie di 5 minuti come linee, con una banda leggera fino alla lettura più alta in ogni 5 minuti, quindi un breve scoppio al 100% non si nasconde nella media (#402). |
| **Grafici** | Storia per questo dispositivo, un intervallo per ogni grafico (1h a 30d), con un cursore hover condiviso su di essi. [Grafici del dispositivo](#device-graphs) |
| **Radio** | Interfacce wireless, SSID, canali, client collegati |
| **Allineamento antenna** | Segnale dal vivo mentre si punta un link punto a punto. [Allineamento antenna](antenna-aligner.md) |
| **LTE** | Segnale, vettore, bande e il tappo di dati — vedi [Cellulare](cellular.md) |
| **Strumenti** | Ping, traceroute, scansione IP, torcia, Wake-on-LAN, cattura dei pacchetti, test di larghezza di banda |

Le schede appaiono solo quando si applicano: un interruttore non ha scheda Radio, un dispositivo senza modem non ha scheda LTE, un punto di accesso non ha scheda 802.1, e Antenna Aligner mostra solo su dispositivi Wireless System gestiti sopra l'API.

### Modifica delle impostazioni {#editing-settings}

Un salvataggio cambia solo quello che hai cambiato. La scheda Config, le impostazioni radio e SSID inviano solo i campi modificati, quindi rinominando un dispositivo non reimposta più il suo orologio al momento dell'apertura del modulo, e la modifica di un SSID non pin più non impostato radio per scegliere il suo canale automaticamente. La scheda Configurazione modifica i primi due server NTP e mantiene tutti gli altri che il dispositivo ha.

Cancellare un campo lo sgombera sul dispositivo. Svuotare l'indirizzo, la porta o il commento di una regola del firewall o NAT, il commento di una coda, o l'endpoint di un peer WireGuard rimuove tale impostazione dall'elemento. Cambiare la sorgente o la destinazione di una regola tra un indirizzo e un elenco degli indirizzi rimuove l'altro. Prima di 0.24.39 un campo svuotato è stato lasciato fuori dal salvataggio e il dispositivo ha mantenuto il vecchio valore, mentre la pagina ha mostrato che è andato.

Su una porta di commutazione, cambiare il controllo del flusso in una direzione lascia l'altra direzione da sola.

Nella scheda Firewall, le voci **Elenchi degli indirizzi** possono essere disattivate e accese con il pulsante di accensione senza rimuoverle, come in WinBox. Una voce disabilitata rimane nella sua lista, ha colpito, e non corrisponde più. Change Guard lo controlla come una rimozione, quindi disabilitare l'ingresso che lascia entrare la console prima che venga applicato.

### Indirizzi IP {#ip-addresses}

Il **Configurazione** La scheda è **Indirizzi IP** la scheda elenca gli indirizzi IPv4 del dispositivo. Aggiungine uno con il modulo sottostante l'elenco, rimuovene uno con il cestino, oppure clicca sulla matita per modificarlo in posizione: l'indirizzo e il prefisso, l'interfaccia, il commento, e se è abilitato (#285). Gli indirizzi di un bridge possono anche essere modificati dalla sua riga sulla scheda **Ponti** (vedere [Ponti](#bridges)). Vengono inviati solo i campi che cambi. Gli indirizzi dinamici (da un client DHCP, ad esempio) non possono essere modificati.

Ogni cambiamento passa attraverso [Cambia la guardia](change-guard.md). Cambiare, disabilitare o spostare l'indirizzo da cui la console si connette è previsto come un blocco e si ferma per la conferma, e spostarlo in un'altra interfaccia conta anche, dal momento che la console raggiunge attraverso il vecchio.

### Coda di larghezza di banda e FastTrack {#bandwidth-queues-and-fasttrack}

La scheda **Queues** e **Limitare il client** sulla pagina di un client, creare una semplice coda RouterOS. Le connessioni FastTracked saltano code semplici, quindi su un dispositivo con una regola FastTrack abilitata una coda limita solo il traffico che non è FastTracked. Quando il dispositivo ha uno, la finestra di dialogo della coda dice così (#280). Per limitare un obiettivo, escluderlo da FastTrack (ad esempio, una regola di accettazione per esso sopra la regola FastTrack) o disattivare FastTrack.

## Grafici del dispositivo {#device-graphs}

La scheda **Grafici** (#402) mostra la storia di un dispositivo in sezioni, ognuna con un riepilogo di una linea nella sua intestazione. Fare clic su un'intestazione per piegare una sezione, o utilizzare i chip in alto per nascondere quelli che non hai bisogno; entrambi sono ricordati nel tuo browser. Sezioni appaiono solo dove il dispositivo ha i dati: un interruttore senza tracciamento di connessione non ha sezione connessioni, un dispositivo single-core nessun grafico per-core.

Sulla scheda **Capacità e salute** del cruscotto, CPU di un dispositivo apre questa scheda al suo grafico CPU e alla sua memoria al grafico Memory; il nome apre il dispositivo.

| Sezione | Che cosa mostra |
|---|---|
| **CPU** | Caricare come medie di 5 minuti (o più) con una banda leggera fino alla lettura più alta in ogni finestra, e ogni core da solo quando ci sono diversi: un core pinned al 100% difficilmente muove il carico complessivo |
| **Memoria** | Memoria utilizzata, con la banda di picco in cui differisce |
| **Collegamenti** | Connessioni attive (con il picco e la quota massima della tabella), connessioni per protocollo e traduzioni NAT (src-nat, dst-nat), e nuove connessioni al secondo dove il router li conta (sotto). |
| **Gocce di Firewall** | I pacchetti al secondo sono scesi dalle regole di goccia e rigetto, per catena (input, forward e raw), e le regole che hanno abbandonato di più nella gamma |
| **Interfacce** | Le quattro porte e i titoli più trafficati della gamma (o quelli che si prende, fino a otto), in e fuori su un grafico ciascuno, la loro utilizzazione della velocità di collegamento, e i pacchetti al secondo. Lo stesso traffico non è scelto due volte: un legame è raccolto piuttosto che i suoi membri, un client PPPoE piuttosto che la porta sotto di esso, e VLAN e VRRP Le interfacce sono lasciate fuori (il loro traffico è contato sulla porta o il legame su cui cavalcano). La velocità di un legame è i suoi membri in esecuzione insieme e un client PPPoE è la sua porta; un'interfaccia la cui velocità non è conosciuta è denominata sotto il grafico di utilizzo. Il raccoglitore elenca le porte in ordine di numero (ether1, ether2... ether48, poi SFP e QSFP porti, obbligazioni e VLAN ) |
| **Temperatura** | Ogni sensore di temperatura segnala il dispositivo |

Una serie che ha iniziato all'interno della gamma, come una nuova in questa release o un dispositivo aggiunto di recente, dice **Registrato da** Quando, quindi un inizio vuoto non viene letto come non succede nulla.

Che cosa costa il router: carico per-core, i totali di connessione-tracking e i contatori di regola cavalcano con la lettura esistente del sondaggio veloce. Il protocollo e la divisione NAT conta la tabella di connessione sul router, quindi funziona con il sondaggio lento, e non affatto su una tabella di oltre 200.000 connessioni.

**Nuove connessioni al secondo.** RouterOS non ha alcun contatore per esso. Aggiungi una regola che li conta, e la sezione Collegamenti lo disegna:

```
/ip firewall mangle add chain=prerouting connection-state=new action=passthrough comment=mtm:new-conn
```

## Regole firewall rapide {#quick-firewall-rules}

**Regole rapide** sulla scheda Firewall aggiunge le regole quasi ogni esigenza del router, vicino alla configurazione predefinita di MikroTik (#330). Scegli una preimpostazione:

| Preset | Aggiunti |
|---|---|
| **Fondamenti di input** | Accettare stabilito, relativo e non ritirato; cadere invalido; accettare ping (ICMP, o ICMPv6 con traceroute e DHCPv6 prefisso delegazione per IPv6); accettare al loopback (IPv4, per CAPsMAN); poi cadere tutto il resto non proveniente dalla LAN |
| **Accesso alla gestione** (IPv4) | Una lista degli indirizzi (`mtm-management`X a meno che non ne chiami un altro) che tiene il proprio indirizzo della console e qualsiasi altro che aggiungi, un'accettazione per WinBox, SSH, API e WebFig da quella lista, e una goccia per quelle porte da qualsiasi altra parte. |
| **Principi di base avanzati** | Per il traffico che passa: accettare stabilito, relativo e non ritirato; cadere invalido; cadere nuove connessioni dalla WAN che non sono in avanti porta (IPv6: cadere tutto non dalla LAN). **FastTrack** è facoltativo; con esso, il traffico IPsec è accettato prima quindi non è FastTracked |
| **Masquerade** (IPv4) | NAT fuori WAN, per un indirizzo WAN che cambia |
| **Protezione contro la forza bruta** (IPv4) | Bans un indirizzo che continua ad aprire nuove connessioni a SSH, WinBox, FTP, Telnet o VPN server. [Protezione contro la forza bruta](#brute-force-protection) |

Scegli tu quello che LAN e WAN sono: un elenco di interfaccia (il modulo inizia su `LAN` e `WAN` quando il dispositivo li ha, come fa defconf) o un'unica interfaccia. Prima di tutto viene aggiunto, la finestra di dialogo mostra ogni regola e dove va:

- **Accetta e la goccia non valida andare in alto** del tavolo, quindi lavorano qualsiasi altra cosa ci sia.
- **Cattura-tutte le gocce vanno alla fine**, quindi gli accetta che hai già continuato a lavorare. La perdita di gestione è l'eccezione: va in cima, subito dopo il suo consenso, dal momento che questo è il suo scopo.
- **Una regola che è già lì è saltata**: uno con la stessa catena, azione e matchers, abilitato, qualunque sia il suo commento.

Ogni regola viene commentata `mtm quick: …`. **Cambiamenti di recensione** mostra i comandi, e la preimpostazione viene aggiunta in una modifica [Cambia la guardia](change-guard.md): l'intero preset viene controllato prima della connessione della console, quindi una LAN che non include la gestione dell'interfaccia viene presa come blocco prima che venga aggiunto qualcosa. Per IPv6 si applica il solito ripristino automatico.

La console aggiunge il proprio indirizzo all'elenco di gestione quando lo può vedere sul dispositivo: dal monitoraggio della connessione, o, dove non è in esecuzione (la maggior parte degli switch), dalla propria sessione API in **Sistema > Utenti > Attivo**. Quando non lo mostra, il modulo chiede gli indirizzi che gestiscono il router, la console è incluso.

### Protezione contro la forza bruta {#brute-force-protection}

RouterOS non può vedere un login fallito, quindi questo preset conta nuove connessioni, invece, il solito modo su MikroTik (#405). Ogni nuova connessione a una porta protetta sposta l'indirizzo sorgente attraverso tre stadi di un minuto (`mtm-bf-1` a `mtm-bf-3`); il quarto in quei minuti lo mette su `mtm-banned` per il tempo di divieto che si sceglie (1 ora, 1 giorno o 1 settimana), e tutto da quella lista è caduto, non solo i porti protetti.

Cosa può essere protetto:

| Scelta | Porte |
|---|---|
| SSH, WinBox, FTP, Telnet | La porta configurata del servizio, quando è abilitata |
| L2TP/IPsec | UDP 500, 4500 e 1701 |
| PPTP | TCP 1723 |
| OpenVPN | La porta del server OpenVPN (1194 a meno che non sia cambiata), TCP e UDP |
| SSTP | TCP 443. Off a meno che non si seleziona: WebFig HTTPS e la [proxy inverso](certificates.md#reverse-proxy) condividono la porta, così i client web occupati potrebbero essere contati troppo |

Il modulo inizia con i servizi abilitati e i server VPN che sono su. Gli indirizzi sotto **Mai bandire**, e l'indirizzo della console, vanno in `mtm-bf-exempt` e non sono mai contati: la console apre sessioni SSH per i backup e il terminale, e un divieto lascerebbe la sua connessione API troppo. Se la console non riesce a vedere il proprio indirizzo sul dispositivo, il modulo non aggiungerà le regole finché non si entra sotto Mai ban.

Le regole: una goccia per `mtm-banned` e un salto per nuove connessioni alle porte protette in cima alla catena di input, e le regole di conteggio nella propria catena `mtm-bruteforce`. Una regola di divieto già là è tenuto come è; per cambiare il suo tempo di divieto, modificare la sua `address-list-timeout` sulla scheda Firewall.

Gli indirizzi bannati mostrano in una scheda **Banati** nella parte superiore della scheda Firewall, con il tempo a sinistra. **Unban** rimuove l'indirizzo da `mtm-banned`; **Mai bandire** aggiunge anche a `mtm-bf-exempt`. Un indirizzo non annunciato che continua a connettersi è vietato di nuovo. La pagina **Sicurezza** elenca ciò che è vietato in tutta la rete, come l'ultimo sondaggio lento di ogni dispositivo.

Il rilevamento della scheda di sicurezza **Nessuna regola del firewall di input-chain** (IPv4 o IPv6) ha un pulsante **Aggiungere le regole di input** che apre regole rapide sulle basi di input.

## Zone {#zones}

**Zone** sulla scheda Firewall (IPv4) costruisce l'intera tabella del filtro da una matrice, il modo in cui funzionano i firewall basati sulle zone (#369). Una zona è un elenco di interfaccia ( `LAN`, `WAN`, `DMZ` …). Per ogni coppia di zone, e da ogni zona al router stesso, si sceglie **Deny**, **Consenti tutto**, o **Solo questi servizi**:

| A | Servizi da scegliere |
|---|---|
| Un'altra zona | Ping, Web (80, 443), DNS, SSH, Desktop remoto, File sharing (SMB), NTP |
| Il router | Ping, WinBox, SSH, WebFig, API, DNS, DHCP, NTP, SNMP. WinBox, SSH, WebFig e API utilizzano le porte impostate in **Servizi IP** |

Qualsiasi coppia può avere anche fino a 10 regole del proprio, sotto **+ Regola doganale**: TCP o UDP porte (`8080`, `5000-5010,6000`X), un indirizzo sorgente, un indirizzo di destinazione, o qualsiasi di loro insieme. Un indirizzo può essere un indirizzo, una subnet (`10.0.0.0/24`) o un intervallo (`10.0.0.10-10.0.0.20`). Con un indirizzo le porte sono facoltative, e il protocollo può essere **Qualsiasi**. Così WAN a DMZ può lasciare che l'indirizzo di un partner raggiunga un server su 443 e nient'altro, e LAN al router può prendere SSH solo dalla subnet di amministrazione.

Una regola personalizzata può anche essere **ICMP**, con un tipo opzionale (`8` per la richiesta di eco) o tipo e codice (`3:4`X); vuoto sinistro che permette ogni tipo ICMP. Oppure può essere qualsiasi altro protocollo IP per numero sotto **Protocollo**: `89` per OSPF, `47` per GRE, `112`X per VRRP. RouterOS mostra un protocollo che ha un nome per quel nome, quindi la regola appare sul dispositivo come `protocol=ospf`. **Protocollo** 1, 6 o 17 viene salvato come ICMP, TCP o UDP; da solo consente tutto quel protocollo.

Una fonte o una destinazione possono anche essere una **nome host**, come `smtp.office365.com`. Il router lo guarda con il proprio DNS (**IP > DNS**) e mantiene un elenco di indirizzi di ogni indirizzo a cui si risolve, aggiornato come cambiano i record del nome, quindi un servizio dietro diversi indirizzi in evoluzione rimane abbinato. La console mantiene un elenco per nome, chiamato `mtm-zone-<name>`, tenendo una singola voce commentata `mtm zone host`, e la rimuove una volta che nessuna regola utilizza il nome. Se il router non riesce a risolvere un nome, le regole che lo usano non corrispondono a niente.

Tick **Log** su una regola personalizzata per registrare le connessioni che accetta (da [@ronchan44](https://github.com/ronchan44) E'... #369 ). La console mette una regola `action=log` con lo stesso protocollo, porte e indirizzi appena prima dell'accettazione, con il prefisso di log `zone accept`, quindi [Log del firewall](firewall-events.md) li mostra come accettati. Il traffico stabilito viene accettato prima delle regole della coppia, quindi ogni nuova connessione viene registrata una volta, non ogni pacchetto. Logging si ferma a 20 al secondo (borse di 40) per risparmiare il router; oltre che le connessioni sono ancora accettate, non appena registrati.

Una coppia impostata a **Consenti tutto** può registrare alcuni di ciò che consente di passare: **+ Log alcuni di esso** aggiunge una riga di porte, protocolli e indirizzi le cui connessioni sono registrate allo stesso modo, mentre tutto è ancora consentito (LAN a WAN posta di registrazione a `smtp.office365.com`, ad esempio). La cella di matrice legge **Consentire tutti, 1 registrato**. Passare una coppia da **Solo questi** a **Consenti tutto** mantiene solo le sue regole che registrano.

Il traffico tra le interfacce della stessa zona è consentito a meno che non si spenga per quella zona.

### Zone di rotazione su {#turning-zones-on}

Le zone sostituiscono l'intera tabella del filtro IPv4, in modo da poter essere attivate solo quando la tabella è vuota o contiene le regole di default di MikroTik (commenti che iniziano `defconf`). Fare clic su **Set up zone**: il modulo inizia dalle liste dell'interfaccia del dispositivo. Quando ha `LAN` e `WAN`, le celle iniziano come i valori predefiniti: LAN raggiunge tutto, WAN ottiene solo ping al router.

Aggiungere interfacce a una zona, o una nuova zona (che crea un elenco di interfaccia sul dispositivo). Metta le interfacce route in zone: un bridge, un'interfaccia VLAN, la porta WAN. Il firewall vede traffico instradato sul bridge, non sulle sue porte, quindi una zona fatta di porte a bridge ottiene un avviso. Così fa un'interfaccia con un indirizzo che non è in nessuna zona, dal momento che nulla raggiunge il router o un'altra zona attraverso di esso.

**Avviare da una preimpostazione** (#330) espone le zone e la matrice per una rete comune, e sostituisce qualsiasi sia la forma che si tiene:

| Preset | Zone | Che cosa permette |
|---|---|---|
| Casa o piccolo ufficio | LAN, WAN | LAN raggiunge tutto; WAN arriva a ping al router |
| Ufficio con una rete ospite | LAN, GUEST, WAN | Gli ospiti ottengono internet e il router DNS e DHCP, non il LAN o l'un l'altro |
| Rete di gestione | MGMT, LAN, GUEST, WAN | Solo MGMT gestisce il router e raggiunge ogni zona; LAN e gli ospiti ottengono internet e DNS, DHCP (e NTP per LAN) dal router |
| Server in una DMZ | LAN, DMZ, WAN | WAN raggiunge la DMZ solo sulle porte web (add a port forward per server); la DMZ non può raggiungere la LAN |

Una zona chiamata come un elenco di interfaccia già sul dispositivo mantiene le interfacce di quella lista; gli altri iniziano vuoti, per riempire. Quindi controllare le celle, e nulla viene inviato fino a quando si attivano le zone o si applicano.

Come si cambia la matrice, il modulo mostra cosa farà l'applicazione: le liste e i membri che cambia, e quante regole aggiunge, rimuove e mantiene. **Mostra le regole** elenca tutti.

### Le regole {#the-rules}

Ogni regola è commentata `mtm zone: …`. In ordine:

- **Input** (traffico al router): accettare stabilito, relativo e non ritirato; cadere invalido; accettare ciò che il router si invia (in su `lo` su RouterOS 7, quindi un CAPsMAN CAP non è caduto; a `127.0.0.1` su RouterOS 6); accettare l'indirizzo della console, quando MTM può vederlo sul dispositivo; un salto per zona che può raggiungere il router, per `<zone>-to-router`; poi cadere il resto.
- **Avanti** (traffico tra zone): FastTrack stabilito e relativo (opzionale, con scarico hardware su RouterOS 7); accettare stabilito, relativo e non trattato; cadere invalido; un'accettazione per zona per traffico della stessa zona; un salto per coppia aperta, a `<from>-to-<to>`; poi cadere il resto.
- **Una catena per coppia aperta**, tenendo i suoi accetti e terminando in un ritorno.

La regola della console permette al suo indirizzo di raggiungere tutto sul router per impostazione predefinita. Per restringere, impostare **La console può raggiungere** a **solo il API, API-SSL e SSH porti**. Sono tutti i manager che si collegano a: API per tutto ciò che legge e cambia, e SSH per il terminal, SSH - solo dispositivi e chiavi. Non si piegano dispositivi o li sondano oltre SNMP. Le porte sono quelle impostate in **Servizi IP**, quindi un server SSH spostato al 2222 è la porta consentita. La scelta appare solo quando MTM può vedere il proprio indirizzo sul dispositivo.

Le due gocce finali log per impostazione predefinita con i prefissi `zone drop in` e `zone drop fwd`, contrassegnati così [Log del firewall](firewall-events.md#which-rule-logged-it) collega ogni riga alla sua regola. Slega **Accedi a quello che è caduto** per lasciarli tranquilli. I ritorni e le gocce finali non sono mostrate nella matrice.

Un log di goccia registrato alla maggior parte di 5 pacchetti al secondo (bursti di 10, `limit=5,10`). Ciò che passa oltre che è caduto da una regola non registrata subito dopo di esso, `… past the log limit`, quindi una scansione o un'alluvione non può sovraccaricare un piccolo router con registrazione. Le zone applicate prima di 1.1.0-beta.46 registrano ogni goccia; la scheda Zones lo dice e **Applicare** li aggiorna.

Per calmare una zona, come una zona non attendibile che internet bussa tutto il giorno, sganciare **Gocce di registro** su quella zona. Il suo traffico è poi calato poco prima di ogni goccia finale da una regola non registrata, `drop the rest from <zone>`, quindi il resto di ciò che è caduto è ancora registrato. Solo il traffico che arriva *da* la zona è influenzata; una goccia sulla strada in esso si registra ancora.

Risposte sempre indietro: una connessione consentita una strada è tracciata, e lo stato accetta lasciare le sue risposte attraverso. I port forward (dstnat) sono abbinati dopo che l'indirizzo è cambiato, quindi consentire il servizio dalla zona esterna alla zona in cui il server è in.

### Applicare {#applying}

**Applicare** funziona come un cambiamento [Cambia la guardia](change-guard.md). L'intera nuova tabella viene controllata prima contro la connessione della console, compresi i salti nella catena di ciascuna zona e qualsiasi interfaccia spostata tra le liste, quindi una matrice che avrebbe tagliato la console fuori viene catturata prima di tutto è scritto. **Cambiamenti di recensione** mostra i comandi.

Regole che sono già giusto rimanere come sono, con i loro contatori; il resto viene aggiunto in luogo o rimosso. Nuove regole vanno in disabili e sono accesi con le gocce ultimo, quindi nessun passo lungo il percorso scende nulla il vecchio tavolo ha lasciato attraverso.

### Mentre le zone sono in corso {#while-zones-are-on}

Le zone possiedono la tabella del filtro IPv4. Le regole RouterOS che li effettuano (una catena per zona, con i suoi salti e ritorni) sono ripiegate sulla scheda Firewall, in modo che la scheda legge come zone e ciò che ciascuno può raggiungere. **Mostra regole RouterOS** li apre, con i loro contatori, e il browser ricorda la scelta; seguendo il link di regola di una riga di log li apre anche. Non possono essere modificati, spostati o cancellati lì, e regole rapide diverse dalla mascherata sono rifiutati. NAT, gli elenchi degli indirizzi e IPv6 sono invariati.

Se la tabella viene cambiata al di fuori MTM (in WinBox, ad esempio), la scheda Zones dice che cosa differisce, e [Integrità della configurazione](change-guard.md#config-health) rapporti **Firewall differisce dalle sue zone**X. **Applicare** mette le regole indietro.

Un hotspot (come [Ospite WiFi](wireless.md#guest-wifi)) aggiunge una regola disabilitata commentata `place hotspot rules here`, e RouterOS mette le regole del hotspot appena sopra di esso. Le zone lasciano quella regola in posizione e non la contano come un cambiamento. Se si trova al di sotto delle regole delle zone, la carta dice così e **Applicare** lo sposta in alto, quindi le regole del hotspot vengono prima delle gocce delle zone. RouterOS pone nuovamente le regole del hotspot quando il server hotspot riavvia.

**Spegnere le zone** smette di gestire la tabella. Nulla sul dispositivo cambia: le regole rimangono come regole ordinarie è possibile modificare. Le zone di riaccensione ricominciano dalla stessa matrice.

## Porte e la placca {#ports-and-the-faceplate}

Il frontale specchia il pannello frontale fisico — rame sbalzato dispari sopra anche come l'hardware è, SFP gabbie e QSFP corsie di rottura raggruppate separatamente. I bridge e i legami non sono sul pannello frontale, quindi siedono in una striscia **Virtuale** sotto di esso. Una gabbia QSFP è disegnata come una porta quando è vuota o contiene un modulo 40G o 100G; facendo clic seleziona la prima corsia, che il modulo utilizza. Le sue corsie sono disegnate una per una, ognuna con il proprio stato, una volta che un cavo di rottura collega su uno di loro. Ogni corsia è sempre elencata nella tabella port qui sotto.

Alcuni modelli hanno il loro layout incorporato, in modo che la piastra di faccia corrisponde al pannello senza alcuna impostazione: CRS354 -48P-4S+2Q+, CRS510 -8XS-2XQ, CRS317 -1G-16S+, CRS328 - 24P-4S+, CCR2216 -1G-12XS-2XQ e CRS518 - 16XS-2XQ ( #288 ). Altri modelli utilizzano il layout generico.

Le porte sono identificate dalla **nome della fabbrica** di RouterOS, non dal loro nome di visualizzazione, quindi rinominare una porta a qualcosa di utile non lo sposta nel gruppo sbagliato o costa la sua etichetta o posizione. Quando una porta è stato rinominato, il nome della fabbrica è mostrato sotto di esso.

La velocità di collegamento negoziata e i dettagli del modulo SFP — tipo, connettore, numero di parte del fornitore — sono letti dal dispositivo piuttosto che indovinati dal nome della porta, che distingue anche una gabbia vuota da una porta di rame. Una porta combo collegata sulla sua presa di rame dice **rame**. La tabella della porta elenca ogni tipo di porta insieme: Ethernet, SFP - Ok. SFP +, SFP28 # Allora # QSFP.

**Commento** di una porta è il suo commento di interfaccia, o, dove questo è vuoto, il commento sulla sua porta di bridge (Bridge → Ports in WinBox), che è dove molte persone li mettono (#290). Modificare il commento di una porta imposta il commento dell'interfaccia. La colonna è nascosta quando nessuna porta ha un commento.

Utilizzare **porte per fila** nell'intestazione della targhetta se il default non si adatta al tuo hardware; è ricordato per ogni dispositivo del browser, e un dispositivo che non hai ancora impostato utilizza l'ultima scelta che hai fatto. Accanto ad esso, **riga superiore** dice quali porti sono in cima: `2 4 6` # Come on MikroTik 's switch, con la porta 1 in basso a sinistra ( #582 ), o `1 3 5` se preferisci ( #277 ). Viene visualizzato quando le porte Ethernet siedono in due righe, ed è ricordato per modello nel browser. Una scelta che si fa lì sovrascrive il layout Ethernet integrato del modello.

La selezione di una porta mostra il suo throughput per la gamma scelta, e sotto di essa **Errori e gocce**: quanti ricevono e trasmettono errori, gocce e gocce di trasmissione che la porta aveva in quella gamma, con un piccolo grafico di loro quando c'erano, o "0 errori · 0 gocce in questa gamma" quando non c'erano (#402). Sono tenuti a parte dal throughput, quindi alcuni non sono appiattiti dal traffico gigabit. Le gocce sono contate da 1.1.0-beta.26 su.

### Una porta MTU {#a-ports-mtu}

Il modulo di modifica di una porta prende il suo MTU, dal 576 fino a quello che l'hardware della porta prende. RouterOS chiama che `max-l2mtu`, e il campo lo mostra ("fino a 10218 su questo porta"). Varia per porta: la maggior parte delle porte SFP+ e QSFP28 su interruttori CRS3xx e CRS5xxx impiegano 10218, mentre la porta di gestione di CRS510 (ether1) si ferma al 2028. RouterOS non rifiuta un MTU più alto; mantiene il massimo che può senza dirlo. Così la console rifiuta uno che la porta non può prendere, e lo riferisce se il dispositivo mantiene un valore diverso rispetto a chiesto.

La L2 MTU della porta viene sollevata con la MTU quando è troppo piccola, e non è mai abbassata, quindi una porta sollevata per tag VLAN o cornici jumbo la mantiene. La MTU viene inviata solo quando lo si cambia.

I telai Jumbo commutati tra i porti hanno bisogno solo di quelle porte' MTU sollevate. La MTU del bridge (vedere [Ponti](#bridges)) è solo per il traffico del router sul bridge.

### Alimentare una porta PoE {#power-cycling-a-poe-port}

Su una porta che fornisce PoE, **PoE del ciclo di energia** spegne la sua potenza per 5 secondi e torna su, che riavvia il punto di accesso, la fotocamera o il telefono poteri (#291). È nella barra di selezione quando viene selezionata la porta, e come icona del fulmine sulla riga della porta nella tabella porta. Se il traffico di gestione raggiunge il dispositivo attraverso quella porta, chiede in primo luogo: il dispositivo che viene alimentato può essere portato il collegamento della console.

### Modifica della VLAN di una porta {#changing-a-ports-vlan}

Selezionando una porta e impostandola a **accesso** o **tronco** scrive tre cose: la PVID, l'appartenenza al bridge VLAN, e l'ammissione al frame (`frame-types` e `ingress-filtering`).

Per un tronco, scegliere il nativo VLAN e spuntare il taggato VLAN. Un tronco accetta entrambi i tipi di telaio: contrassegnato cornici per la sua taggata VLAN, e cornici non montate, che si uniscono al nativo VLAN (il PVID). Così un dispositivo che non utilizza VLAN, come un computer portatile o un interruttore non gestito, funziona su una porta del tronco e atterra nel nativo VLAN. Il nativo VLAN è grigiato nella lista contrassegnata perché è portata non tagliata. La casella di testo sotto le caselle di controllo contiene la stessa lista, per la copia tra gli interruttori, e accetta intervalli come `10,20,100-110`. A VLAN digitato lì che
l'interruttore non ha ancora è creato sul bridge quando si salva.

Tick **Contrassegnato solo** per un tronco che dovrebbe cadere cornici non montate invece (`frame-types=admit-only-vlan-tagged`). Quindi non ha nativi VLAN. Prima di 1.0.11 ogni tronco è stato impostato in questo modo, quindi un tronco salvato da una versione precedente si apre con **Contrassegnato solo** ticked. Scollegare e salvare per lasciare che i dispositivi non taggati utilizzino il nativo VLAN.

Salvare un tronco porta anche la porta da qualsiasi VLAN non registrato diverso da quello nativo, quindi un'ex porta di accesso smette di inviare la sua vecchia VLAN non montata.

Slegare una VLAN rimuove la porta da esso. Un'eccezione: se l'interruttore contiene diversi VLAN in un solo bridge VLAN (ad esempio `vlan-ids=100-110`) e la porta mantiene alcuni di loro, che l'ingresso è lasciato da solo e l'editor vi dice che VLAN sono ancora contrassegnati. Spaccare l'ingresso sulla scheda VLAN per rimuoverli.

Una porta d'accesso porta una VLAN, la sua PVID, non montata. Impostare una porta per accedere lo porta fuori da ogni altro VLAN era in, taggato o non montato, quindi un vecchio tronco smette di inviare la sua VLAN. L'editor apre una porta in modalità di ammissione del telaio dice: una porta che ammette solo cornici non montate mostra come accesso, uno che ammette solo cornici contrassegnate come un tronco solo con tag.

!!! warning "Questo è un cambiamento custodito"
    Spostare la porta che trasporta il traffico di gestione è il modo più comune per bloccare un MikroTik da solo. Ogni VLAN il cambiamento passa attraverso [Cambia la guardia](change-guard.md), che predice l'arresto prima di applicare e consente al dispositivo di ripristinare se il contatto è perso.

### Porte traslocanti tra bridge {#moving-ports-between-bridges}

Selezionare una o più porte sulla piastra frontale (clicca-shift per diversi) e scegliere **Spostarsi sul bridge** (#258). Scegli un bridge esistente, **Nuovo bridge...** per creare uno (RSTP, VLAN filtraggio off), o **Nessun bridge** per togliere le porte, per una porta rotta con un indirizzo proprio. Un legame si muove come uno; i suoi porti membri e porta un servizio come CAPsMAN aggiunto a un bridge da solo, non può essere spostato a mano.

Le impostazioni di una porta VLAN appartengono al suo vecchio bridge, quindi dopo la mossa la sua PVID è 1 e ammette tutte le cornici, e la vecchia tavola VLAN del bridge non la elenca più. Impostare nuovamente la sua VLAN nel nuovo bridge se utilizza il filtraggio VLAN.

Se una porta viene spostata in un bridge ha un indirizzo IP o un client DHCP, la mossa si ferma e lo dice: un indirizzo su una porta smette di funzionare una volta che la porta è in un bridge, ed è così che la porta WAN del router viene tagliata. Si può ancora andare avanti con **Muovetevi comunque**.

La colonna **Bridge** della tabella porta mostra il bridge di ogni porta, contrassegnato **H** quando il chip di commutazione inoltra il suo traffico e **CPU** quando lo fa CPU. Un interruttore MikroTik-interruttori hardware-interruttori un bridge, così le porte in un secondo bridge sono commutate dalla CPU: più lento, e il carico CPU cresce con il traffico. MikroTik documenta CRS1xx e CRS2xx come in grado di scaricare diversi bridge, ma un CRS112 su RouterOS 7.24.5 non lo ha fatto, quindi la finestra di dialogo di spostamento avverte su ogni modello. Il risultato legge la propria bandiera del dispositivo dopo la mossa (e aspetta un po 'più per esso dove il
target bridge è già commutato hardware), e la colonna Bridge mostra la risposta. Per mantenere le reti separate su un interruttore, VLAN su un bridge mantenere l'interruttore dell'hardware; su un router, un bridge separato per una rete guest o IoT è comune, e di solito trasporta poco traffico.

Per eliminare un bridge, fare doppio clic sulla piastra e scegliere **Eliminare il bridge**. Solo un bridge senza porte, indirizzi, interfacce VLAN o server DHCP può essere cancellato.

I porti in movimento e i bridge di eliminazione passano attraverso [Cambia la guardia](change-guard.md): spostare il traffico di gestione portuale arriva fuori del suo bridge è previsto come un blocco prima che tutto venga applicato.

### VLAN nella tabella del chip di commutazione {#vlans-in-the-switch-chips-table}

I chip di commutazione più vecchi, come gli Atheros 8327 in un hAP ac2 e i chip nella lite RB951 e hEX, non possono attivare un bridge con il filtraggio VLAN: accenderlo sulle mosse che il bridge passa alla CPU. Su questi chip VLAN appartengono alla tabella del chip di commutazione (**Switch, VLAN** in WinBox), con la modalità VLAN di ogni porta, l'intestazione VLAN e l'impostazione predefinita VLAN.

Su tale dispositivo la scheda **VLAN** mostra una scheda **Chip di commutazione VLAN** con quella tabella e le impostazioni della porta (#278), e non suggerisce più di accendere il filtraggio del bridge VLAN. Bridge VLAN può ancora essere aggiunto o copiato da un altro interruttore sotto di esso; su questi chip sono commutati dalla CPU, che si adatta al traffico basso. È possibile modificare la tabella del chip di commutazione nella scheda:

- **Aggiungi l'interruttore VLAN** aggiunge una voce: un ID VLAN e le sue porte membri. Includere la porta CPU (`switch1-cpu`) per una VLAN il router stesso ha bisogno di raggiungere, come ad esempio con un'interfaccia VLAN su di esso; è legato per iniziare.
- La matita su una voce cambia i suoi porti o lo accende o spegne; il cestino lo rimuove.
- Ogni porta **Modalità VLAN**, **VLAN intestazione** e **predefinito VLAN** sono impostati nella tabella sottostante, con un pulsante di salvataggio che appare una volta che si cambia un valore. Hover a mode or header per vedere cosa fa. `secure` con `always-strip` e un predefinito VLAN è una tipica porta di accesso; `add-if-missing`X un tipico tronco.

Gli switch CRS1xx/2xxx (CRS112, CRS125, CRS226 e altri) hanno un chip di commutazione del proprio tipo. Le loro voci nominano nessun interruttore, e le loro porte non hanno modalità VLAN o intestazione, quindi la scheda ha la tabella VLAN da solo. La registrazione di tali chip è impostata nei tag egress VLAN dell'interruttore e la traduzione VLAN, che il MikroTik Control Center non modifica ancora: impostarli in WinBox (**Interruttore**).

Ogni cambiamento passa attraverso [Cambia la guardia](change-guard.md) con auto-ritorno richiesto. Il controllo di blocco non può modellare il chip di commutazione, in modo da non potervi dire in anticipo che un cambiamento è sicuro; invece, se il dispositivo smette di rispondere, ripristina la sua configurazione precedente. Queste modifiche utilizzano un punto di ripristino binario, quindi un riavvia anche il dispositivo. Dove il ripristino automatico non può essere armato (Change Guard disattivato, o un login senza il permesso `policy`), il cambiamento viene rifiutato piuttosto che eseguire non protetto. Chips che fanno il filtraggio VLAN in hardware su RouterOS 7 (CRS3xx e altri switch Marvell, e la MT7621 di hEX)
utilizzare il filtro bridge VLAN come descritto sopra e non mostrare la scheda.

### interfacce VLAN {#vlan-interfaces}

I router spesso trasportano VLAN come VLAN interfacce ( `/interface vlan`, **Interfacce, VLAN** in WinBox ) su una porta, senza bridge VLAN tavolo a tutti: il layout router-on-a-stick su un CCR, CHR o RB. Quando un dispositivo ha, il **VLAN** la scheda li elenca in un **VLAN Interfacce** carta (in inglese) #309 ): VLAN ID, nome, genitore, indirizzi (IPv4, e IPv6 diversi dal link-local), MTU, stato e commento.

L'etichetta accanto al genitore dice che cosa è:

- **porta**: una porta fisica, il solito layout router-on-a-stick
- **bridge, filtraggio**: un bridge con filtraggio VLAN; l'interfaccia VLAN è il modo in cui il dispositivo si unisce a quello VLAN, e la tavola VLAN bridge sopra decide quali porte lo portano
- **bridge, nessun filtro**: un bridge senza filtraggio VLAN; solo il dispositivo stesso vede il tag, nulla viene applicato sulle porte del bridge
- **obbligazioni obbligazionarie**, o **Q-in-Q** per una VLAN impilato su un'altra interfaccia VLAN

Un'interfaccia VLAN contrassegnata con il tag servizio 802.1ad (0x88a8) piuttosto che 802.1Q è contrassegnato **tag servizio**. Tick **Tag di servizio (802.1ad)** nella forma per uno su un bridge Q-in-Q (vedere [Q-in-Q e MVRP](#q-in-q-and-mvrp)) (#449).

L'interfaccia VLAN con **MVRP** è marcata **MVRP**: dichiara i suoi vicini VLAN a MVRP sul suo genitore, quindi gli interruttori che eseguono MVRP aggiungono la VLAN ai loro collegamenti verso questo dispositivo. Tick **MVRP** nella forma per accenderlo. Ha bisogno di RouterOS 7.15 o più tardi, e il modulo lo offre solo su un dispositivo che lo ha.

La scheda viene letta dal vivo dal dispositivo ogni volta che la scheda si apre e ogni minuto mentre è aperta.

Con l'accesso alla scrittura è possibile aggiungere, modificare e rimuovere le interfacce VLAN. **Aggiungere l'interfaccia VLAN** prende un ID VLAN, il genitore che è contrassegnato su, un nome (`vlan`X e l'ID se lasciato vuoto), un MTU, un commento, e facoltativamente un indirizzo IP per metterlo subito. La matita modifica le stesse impostazioni tranne l'indirizzo; cambia gli indirizzi sotto **Configurazione**, **Indirizzi IP**. Ogni cambiamento viene eseguito sotto [Cambia la guardia](change-guard.md):

- Modificare l'ID VLAN o il genitore dell'interfaccia VLAN la console raggiunge il dispositivo attraverso, o disabilitarlo o rimuoverlo, è previsto come un blocco e ha bisogno della conferma. Questo include un VLAN che è impilato su (Q-in-Q).
- Modificare la MTU di quell'interfaccia non può essere simulata, quindi richiede l'auto-ritorno.
- Rinominare non muove nulla: RouterOS rinomina ogni riferimento all'interfaccia con esso.

Su un bridge con filtraggio VLAN, una nuova interfaccia VLAN ottiene solo il traffico una volta che il bridge stesso è un membro contrassegnato di quella VLAN nella tabella bridge VLAN; la forma ricorda quando il genitore è un bridge. Rimuovere un'interfaccia VLAN rimuove anche i suoi indirizzi; RouterOS altrimenti li manterrebbe su un'interfaccia mancante, contrassegnata non valida.

## Ponti {#bridges}

La scheda **Ponti** elenca ogni bridge sul dispositivo (#284): se è in esecuzione, la sua modalità e la priorità dell'albero, il suo commento, le sue porte, se il filtraggio VLAN è acceso e che VLAN ha voci, e gli indirizzi su di esso. Ogni VLAN è elencato una volta; VLAN che RouterOS ha aggiunto solo da solo, per una porta PVID o un'interfaccia wifi, sono contrassegnati **(dinamica)**. Una porta commutata dalla CPU piuttosto che il chip di commutazione ha una piccola icona di chip; hover una porta per il suo PVID e il ruolo dell'albero di spanning.

- **Nuovo bridge** crea uno vuoto, con RSTP a meno che non si scelga altrimenti. Aggiungete le porte sulla scheda **Porte** (vedere [Porte traslocanti tra bridge](#moving-ports-between-bridges)).
- **Modifica** lo rinomina, cambia la sua modalità o la sua priorità tra alberi (0 a 61440 in gradini del 4096; la più bassa vince l'elezione radice), cambia il suo commento o MTU, o lo spegne. Rinominare mantiene i suoi porti, VLAN e indirizzi.
- **MTU** è `auto` per impostazione predefinita: RouterOS utilizza la più bassa MTU delle porte del bridge. Impostare un numero, o `auto` per tornare indietro. Il bridge MTU è per il traffico del router sul bridge: il suo indirizzo, il routing dentro e fuori, e le interfacce VLAN su di esso. I telai Jumbo commutati tra i porti non lo utilizzano; hanno solo bisogno di quelle porte' MTU sollevate (vedere [Una porta MTU](#a-ports-mtu)).

  La MTU di un bridge non può essere più del più piccolo L2 MTU dei suoi porti, e il campo dice che cosa è. Chiedendo di più, la console nomina i porti che sono troppo piccoli, perché la risposta di RouterOS è solo "non può impostare mtu". Alzare prima i porti ' MTU sulla scheda **Porte**. Una porta il cui hardware non può andare così in alto, come una porta di gestione 2028 byte di CRS510, deve lasciare invece il bridge.
- **accendere / spegnere** accanto a VLAN funziona filtraggio come fa dalla piastra di faccia.
- **Modifica** (o **Aggiungere uno** ) accanto agli indirizzi si apre gli indirizzi del bridge sotto di esso: aggiungerne uno, cambiarne uno in posizione, o rimuoverne uno, lo stesso come **Configurazione**, **Indirizzi IP** (v. [Indirizzi IP](#ip-addresses) ) ma solo per questo bridge (da [@ronchan44](https://github.com/ronchan44) E'... #466 ). Un server DHCP sul bridge non è cambiato con esso: dopo aver spostato un bridge su una nuova subnet, aggiornare la sua rete DHCP, gateway e pool su **Servizi di rete**, **DHCP**.
- **+ Aggiungi EoIP, wireless, VLAN...** sotto le porte di un bridge aggiunge un'interfaccia che non è sulla **Porte** targhetta: EoIP, VXLAN, VPLS, veth, VLAN, interfacce wifi o wlan (da [@ronchan44](https://github.com/ronchan44) E'... #466 ). Uno già in un altro bridge si muove da esso. Un'interfaccia wifi CAPsMAN aggiunto a un bridge da solo è elencato ma non può essere scelto. Un'interfaccia con un indirizzo proprio chiede prima, perché l'indirizzo smette di funzionare una volta che è una porta del bridge, e poi funziona con ripristino automatico. Interfacce Routed (WireGuard, GRE, IPIP, PPP e simili) portano IP piuttosto che cornici Ethernet, in modo che RouterOS non può collegarli e
  La console lo dice.
- Fare clic su una porta, quindi **Rimuovere dal bridge** per portarla fuori. Questo funziona per qualsiasi porta statica, Ethernet e SFP incluso.
- Il bin elimina un bridge senza porte, indirizzi o voci VLAN.

Tutto passa attraverso [Cambia la guardia](change-guard.md). Rinominando il bridge la console si collega attraverso, o cambiando il suo albero di spanning o MTU, non può essere simulato, quindi corre con auto-ritorno richiesto; spegnere quel bridge è previsto come un blocco e chiede prima.

### Q-in-Q e MVRP {#q-in-q-and-mvrp}

La forma **Modifica** del bridge e le sue porte coprono 802.1ad Q-in-Q, tag stacking e MVRP (#449).

- **VLAN tag (EtherType)** è il tag che il bridge legge come VLAN: 0x8100 (802.1Q, il default), 0x88a8 (il tag servizio 802.1ad) o 0x9100. Prende effetto con il filtraggio VLAN. Con 0x88a8, i tag 802.1Q di un cliente passano all'interno del servizio VLAN, e un'interfaccia VLAN sul bridge ha bisogno di **Servizio di assistenza** ticked. Un bridge che legge qualcosa di diverso da 0x8100 mostra un'etichetta **Q-in-Q**. Alcuni chip di commutazione fanno solo 0x8100 in hardware (MikroTik elenca gli 88E6393, 88E6191 e 88E6190 come non Q-in-Q), e commutare il resto sulla CPU.
- **MVRP** registra VLAN con interruttori vicini. A VLAN un registro vicino rende che la porta un membro taggato di esso, dinamicamente. L'impostazione mostra solo quando RouterOS del dispositivo ha MVRP.
- Entrambi sono VLAN impostazioni di filtraggio: RouterOS li mostra solo con VLAN filtraggio, quindi su un bridge con filtraggio fuori dal modulo ti chiede di accenderlo prima.
- Fare clic su una porta per impostare la sua **tag stacking**: ogni frame in è trattato come non montato e ottiene la PVID della porta come un tag esterno, su qualsiasi tag che aveva. Su un bridge con MVRP, lo stesso pannello imposta la porta **richiedente** (normale, o non partecipante: non invia nulla) e **Registrazione** (normale, o fisso: ignora le registrazioni e i soggiorni nella sua configurata VLAN). Una porta con impilamento tag è contrassegnata **TS**.
- Su un bridge che corre MVRP, una tabella elenca ogni porta **registrato** e **dichiarato**   VLAN, leggere dal dispositivo quando la scheda si apre.
- **MVRP porte proibite** sono impostati per VLAN, sulla scheda **VLAN**: aggiungere o modificare una VLAN su un bridge che esegue MVRP mostra il campo. Una porta vietata non registra mai che VLAN da un vicino e non lo dichiara mai, quindi MVRP non può estendere la VLAN su quel link. Ha bisogno di RouterOS 7.15 o più tardi. La tabella VLAN mostra le porte proibite nella loro colonna quando qualsiasi VLAN ha alcuni.
- Una **interfaccia VLAN** può dichiarare la sua VLAN anche su MVRP: spunta **MVRP** su di essa nella VLAN Interfaces card (vedere [interfacce VLAN](#vlan-interfaces)).

Sul bridge o sul porta la console si collega, questi funzionano con auto-ritorno richiesto.

Modificare una VLAN sulla scheda **VLAN** mantiene le parti della voce che il modulo non mostra: il suo commento (indicato come il nome di VLAN), sia che sia disabilitato, e le sue porte proibite. Prima di prima 1.1.0 - Beta.62, un'edizione li ha lasciati.

### L'albero di una porta {#a-ports-spanning-tree}

Fare clic su una porta su un bridge che esegue l'albero di spanning per impostare come prende parte. Il pannello mostra il ruolo della porta ora (radice, designato, alternativo) e se è in esecuzione come una porta bordo.

- **Priorità della porta** (0 a 240 in passi di 16, default 0x80) e **costo del percorso** decidono quale di due collegamenti allo stesso interruttore diventa la porta principale: il costo del percorso inferiore, quindi la priorità inferiore. RouterOS funziona il percorso costa se non si imposta uno, e non lo mostra allora; svuotare il campo per tornare a quello.
- **Bordo**: una porta di bordo va dritto all'inoltro, per i dispositivi finali. **Auto** tratta una porta come bordo fino a quando non arriva una BPDU. **Sì.** e **No.** la forzano; le scelte **scopri la scoperta** iniziano così e cambiano su ciò che la porta sente.
- **Punto a punto**: se la porta è un collegamento diretto ad un altro interruttore, che consente a RSTP di cambiare rapidamente lo stato. **Auto** va di duplex.
- **BPDU guardia** chiude la porta nel momento in cui arriva una BPDU: solo per le porte a fine dispositivi. Il pannello avvisa prima di accenderlo per una porta che è la porta root, alternativa o di backup, poiché un interruttore lo sta inviando BPDUs.
- **Ruolo restrittivo**: la porta non può mai diventare la porta principale, quindi le attrezzature oltre che non possono prendere il sopravvento come radice. Per i porti che affrontano le attrezzature non si controlla.
- **Limitato TCN**: i cambiamenti di topologia uditi sul porta non sono passati, quindi non sfregano le tabelle MAC del resto della rete.

Questi funzionano sotto [Cambia la guardia](change-guard.md), con auto-ritorno sul porta che la console collega attraverso: guardia BPDU, un'impostazione bordo o un ruolo limitato sulla porta sbagliata può prendere un collegamento giù. La priorità di ogni bridge è impostata dalla sua forma **Modifica**, o per un intero sito dalla scheda **Albero di spazzole** sulla pagina [Topologia](topology.md#the-spanning-tree-card).

## 802.1 {#8021x}

Interruttori e router hanno una scheda **802.1** (#360) per l'autenticazione della porta: una porta con 802.1 non passa nulla fino a quando un dispositivo su di esso si autentica contro un server RADIUS, come [Gestione utente](user-manager.md#8021x-with-user-manager).

- **Porte che autenticano:** gira 802.1 per una porta, con autenticazione 802.1, MAC o entrambe (MAC è provato dopo tre tentativi non supportati 802.1). Una porta può mettere i dispositivi in una **ospite VLAN** quando non fanno 802.1 (solo con 802.1, come richiede RouterOS), una **rifiuto VLAN** quando RADIUS dice di no, e una **server giù VLAN** quando RADIUS non risponde. Questi, e VLAN RADIUS assegna, hanno bisogno di filtraggio VLAN sul bridge. Ogni porta mostra il suo stato: autorizzato, non autorizzato, rifiutato o giù.
- **Autentico ora:** ogni dispositivo che è in, con il suo MAC, utente, come è arrivato in (802.1, MAC, o uno dei fallback VLAN) e la sua VLAN.
- **server RADIUS:** i server che questo dispositivo chiede per 802.1. I segreti condivisi non vengono mai mostrati; lasciare il campo vuoto durante la modifica per mantenere quello lì.
- **Questo dispositivo che autentica a monte:** un supplicant su un uplink in un interruttore che richiede 802.1, con i suoi metodi EAP, identità e password o certificato client.

Girare 802.1 su blocchi di una porta fino a quando qualcosa autentica, e un supplicante rifiutato perde il suo uplink. Entrambi funzionano sotto Change Guard: sulla porta il dispositivo viene gestito attraverso, chiede prima e braccia ripristino automatico. **Cambiamenti di recensione** mostra i comandi RouterOS prima che vengano inviati. RouterOS non ha 802.1 su dispositivi SMIPS (hAP lite, hAP mini); la scheda dice così lì.

## Routing tra VLAN in hardware {#routing-between-vlans-in-hardware}

Su un dispositivo il cui chip di commutazione lo supporta (Marvell 98D: CRS3xx, CRS5xx, CCR2116, CCR2216), la scheda **VLAN** ha una scheda **Caricamento hardware L3** (#254). Mostra:

- se il caricamento è acceso, e il chip di commutazione;
- che le interfacce VLAN hanno indirizzi, in modo che VLAN le vie del dispositivo tra;
- mentre è attiva, quanti host e percorsi le maniglie del chip, e quante voci vanno alla CPU (che conta sempre include gli indirizzi del dispositivo);
- routed VLAN il cui bridge non ha filtraggio VLAN su: solo le interfacce VLAN su un bridge filtrante hardware-offloaded, VLAN sono instradate in hardware;
- quante regole firewall a catena in avanti e regole NAT il dispositivo ha.

**Accendilo.** / **Spegnilo.** imposta `/interface/ethernet/switch l3-hw-offloading` sotto Change Guard, dal momento che il chip riprogramma i suoi tavoli e l'inoltro può fermarsi brevemente. Il traffico scaricato bypassa la CPU, quindi **il filtro firewall e le regole NAT non si applicano più al traffico percorso tra la VLAN**. Quando il dispositivo ha regole a catena in avanti o NAT, spegnendo il caricamento su chiede di confermare che nulla si basa su di loro per quel traffico. Le connessioni FastTracked possono ancora essere scaricate su chip che lo supportano.

Quando un dispositivo supportato percorsi tra due o più VLAN con offloading off, Config Health report *Routing tra VLAN corre sulla CPU*. Non c'è un solo clic di correzione: se scambiare il firewall per la velocità è la tua chiamata.

## Itinerari {#routes}

Il **Routing** La scheda è **Percorsi IPv4** elenca le rotte del dispositivo con la loro tabella di instradamento ( VRF ), e aggiunge o rimuove i percorsi statici attraverso [Cambia la guardia](change-guard.md); un percorso può essere messo in qualsiasi tabella di routing il dispositivo ha ( #328 ). **Percorsi IPv6** elenca la tabella di instradamento IPv6 ( #312 ): destinazione, gateway, tavolo, distanza, se è attivo e come è stato appreso (statico, collegato, OSPF, BGP e così via), e buche nere o percorsi non accessibili. E' solo per ora. Dispositivi con IPv6 spento, o senza il pacchetto ipv6, dire così piuttosto che mostrare una tabella vuota.

### Regole di routine {#routing-rules}

**Regole** elenca le regole di routing policy del dispositivo (`/routing/rule`, o `/ip/route/rule` su RouterOS 6) nell'ordine che RouterOS li prova, da richiesta di Ron in #370. Ogni mostra ciò che corrisponde (fonte, destinazione, routing mark, in interfaccia) e ciò che fa; per una ricerca, fare clic sull'azione per vedere le rotte di quella tabella sotto la regola. La prima regola che corrisponde decide, quindi la scheda bandiere:

- una regola che è la **come una prima**, o che una regola precedente **già coperti** (ad esempio `192.168.52.0/24` dopo `192.168.0.0/16`): non si applica mai;
- una ricerca in un **tavolo che non esiste** (RouterOS 7);
- una ricerca in una **tavolo senza percorsi attivi**; con *Guarda in alto solo in tavola* che il traffico è irraggiungibile.

Una regola con `min-prefix` può passare il traffico alla regola successiva, quindi non è mai considerato come coprire quelli dopo di esso. Le regole possono essere aggiunte (alla fine) e rimosse attraverso [Cambia la guardia](change-guard.md), con **Cambiamenti di recensione** prima se ti piace.

## Strumenti {#tools}

Tutti questi eseguire **sul dispositivo**, non dal gestore, in modo da vedere la rete da dove il dispositivo siede.

| Strumento | Osservazioni |
|---|---|
| Ping | Raggiungibilità con RTT e perdita |
| Traceroute | Percorso di Hop-by-hop |
| Scansione IP | ARP spazzata di una subnet |
| Wake-on-LAN | Pacchetto magico inviato dal dispositivo |
| Acquisizione di pacchetti | 5–60 sniff, scaricato come `.pcap`. Richiede SSH |
| Test di banda | Tra due dispositivi gestiti; il server di prova dell'obiettivo è abilitato e disabilitato per voi, e i segni di prova in con un utente temporaneo ( `mtm-bandwidth-test` ) che viene rimosso dopo. Aggiungerlo ha bisogno del [`policy`X permesso](#the-routeros-login-the-manager-uses) |
| Torcia | Traffico live su un'interfaccia, flusso per flusso, rinfrescato ogni secondo (sotto) |

### Torcia {#torch}

**Torcia** mostra chi sta parlando su un'interfaccia in questo momento: protocollo, sorgente e destinazione con le porte, e ogni flusso di TX e RX tasso, più affollato prima, rinfrescato ogni secondo. Limitarlo per fonte, destinazione (IPv4 o IPv6, un unico indirizzo o un prefisso), porta e protocollo prima di iniziare. È la `/tool torch`X di RouterOS, che si legge sull'API.

La torcia costa il router CPU mentre viene eseguito, quindi è limitato: si ferma quando si preme **Fermati.** o si lascia la pagina, e di per sé dopo 10 minuti. Un dispositivo viene eseguito al massimo due in una volta. Traffico che un chip di commutazione in avanti nell'hardware non raggiunge mai la CPU, quindi su una torcia di commutazione CRS mostra solo ciò che le maniglie CPU. Gli operatori e gli amministratori possono utilizzarlo, e ogni inizio è nel registro di audit.

### Web Admin {#web-admin}

**Web Admin** nella parte superiore della pagina di un dispositivo apre la sua interfaccia web (WebFig) in una nuova scheda. Richiede al dispositivo in cui risponde WebFig: oltre HTTPS quando `www-ssl` è acceso (anche con la semplice `www`, come [WebFig su HTTPS](security.md#webfig-over-https) lo lascia), altrimenti oltre HTTP, ciascuna sulla porta utilizza il dispositivo (#335). Se entrambi sono spenti lo dice invece, e se `www-ssl` non ha un certificato avverte che HTTPS non può rispondere (la scheda di sicurezza **Passare a HTTPS** imposta uno su). Quando il dispositivo non risponde alla console, ritorna a `http://` sull'indirizzo del dispositivo.

### Terminal {#terminal}

Il terminale apre una shell SSH sul dispositivo, per gli amministratori nel sito del dispositivo. Gli operatori non ne ottengono uno: un shell skips Change Guard e revisione cambia, in modo da fare i loro cambiamenti attraverso le schede e comandi di massa invece. Il registro di audit registra l'avvio di ogni sessione, che l'ha aperta, da quale indirizzo, e quando è stato rifiutato (ad esempio dal limite di tasso). **Ciò che viene digitato nella shell non viene registrato.** Se avete bisogno di un record di comandi, accendere il login sul dispositivo stesso (`/system logging`), o utilizzare comandi di rinfuse, i cui comandi e l'output sono tenuti.

Prima di 0.24.49 l'indirizzo registrato era il proxy della console, non quello dell'utente.

## Sincronizzazione e inquinamento {#syncing-and-polling}

I dispositivi sono inquinati su tre cadenze — vedi [Polling e scaling](scaling.md) per il modello e per l'accensione di singoli collettori spenti.

**Traduzione:** costringe immediatamente una collezione completa piuttosto che aspettare il prossimo ciclo. Onora le impostazioni del collezionista, quindi un collezionista che hai spento rimane spento. Quando finisce, ogni scheda sulla pagina del dispositivo ricarica, quindi quello che stai guardando riflette la sincronizzazione subito.

La scheda è propria **Rifiuti** legge ciò che mostra quella scheda. La maggior parte delle schede leggono il dispositivo in diretta ogni volta. Le schede **VLAN** e **Radio** mostrano ciò che il poller memorizzato, quindi per gli operatori e gli amministratori il loro Refresh prima legge solo quella parte dal dispositivo (interfacce e VLAN, o le radio), poi ricarica; per i conti di sola lettura ricarica ciò che è memorizzato.
