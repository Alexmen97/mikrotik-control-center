# Certificati dei dispositivi {#device-certificates}

**Operazioni → Certificati** (solo gli amministratori) ha due schede: **PKI**, descritto prima e [**Proxy inverso**](#reverse-proxy).

La scheda **PKI** fornisce i certificati di dispositivi da un'autorità di certificazione (CA) di propria, invece dei certificati auto-firmati RouterOS e la console fanno. Quindi la console, il browser, gli script e altri strumenti possono controllare correttamente il certificato di un dispositivo (#200).

E' facoltativo. Nulla cambia su qualsiasi dispositivo fino a quando non si imposta una CA e rilascia un certificato ad esso, un dispositivo o una selezione alla volta.

## Perché? {#why}

Senza di esso, il certificato api-ssl e WebFig di ogni dispositivo è auto-firmato. La console si protegge ricordando il certificato che un dispositivo ha mostrato la prima volta e rifiutando un altro più tardi (vedi [Sicurezza](security.md)), ma niente altro può dire un vero certificato da un falso, i browser avvertono su ogni visita a WebFig, e un certificato sostituito ha bisogno di qualcuno per approvarlo.

Con una CA, ogni dispositivo iscritto presenta un certificato firmato da esso per gli indirizzi e i nomi che si utilizzano. Installare il certificato CA come attendibile una volta, e ogni dispositivo si verifica.

## Impostazione della CA {#setting-up-the-ca}

Scegli uno:

- **Creare una nuova CA.** Dategli un nome, facoltativamente un'organizzazione, e una vita di 5, 10 o 20 anni. Può firmare solo i certificati del dispositivo, non altri CAs.
- **Importare una CA esistente**, ad esempio un intermedio della PKI della vostra organizzazione: il suo certificato e la chiave privata (PEM, la chiave opzionalmente crittografata con una passphrase). La console controlla che sia una CA, che le partite chiave, e che non sia scaduto. Se ha *vincoli di nome* si ottiene un avviso: RouterOS 7 è stato visto rifiutarsi di importare una CA con vincoli di nome critici, e i certificati di dispositivo devono cadere dentro di loro.

La chiave privata della CA viene memorizzata crittografata con la chiave di crittografia della console, come le password del dispositivo, ed è inclusa nella [backup della piattaforma](platform-backup.md). **Scarica il certificato CA** ti dà il certificato pubblico da installare nei browser e negli strumenti.

Fidatevi della CA solo dove vi fidereste della console stesso: chiunque ne detiene la chiave può firmare un certificato per qualsiasi nome.

La CA può essere cancellata una volta che nessun dispositivo ha un certificato da esso.

## Predefiniti {#defaults}

| Impostazione | Predefinito | |
|---|---|---|
| Vita | 1 anno | 30 giorni a 5 anni, o qualsiasi numero di giorni. Un certificato non supera mai la CA |
| Rinnovo prima della scadenza | 30 giorni | |
| Rinnovo automaticamente | Su | Controllato ogni 30 minuti; un rinnovo fallito viene riattivato dopo 6 ore |
| Utilizzare per WebFig | Su | Può essere scelto per dispositivo al momento dell'emissione |

## Emissione di un certificato {#issuing-a-certificate}

Scegliere **Fascicolo** su un dispositivo, o selezionare diversi e scegliere **Fascicolo selezionato**. È possibile impostare la vita, se WebFig (www-ssl) lo utilizza anche, e, per un singolo dispositivo, nomi extra: nomi DNS o altri indirizzi che le persone usano per raggiungerlo. L'indirizzo di gestione del dispositivo è sempre incluso.

La console poi:

1. Rende una chiave e un certificato. La chiave viene inviata al dispositivo una volta, crittografata con un passphrase una volta, e non viene mantenuta: il rinnovamento fa una nuova chiave.
2. Carica il certificato CA (se il dispositivo non lo ha ancora), il certificato del dispositivo e la chiave. RouterOS 7.9 e poi prendere i file sopra l'API. Sul vecchio RouterOS la console utilizza SFTP, che ha bisogno del dispositivo di accesso SSH. RouterOS cancella i file una volta importati.
3. Le importa, e controlla il certificato è arrivato con la sua chiave.
4. Punti api-ssl al nuovo certificato e **dimostra che**: un login fresco deve funzionare, e il dispositivo deve presentare esattamente il certificato appena rilasciato. In caso contrario, api-ssl torna al certificato che aveva, il nuovo viene rimosso, e la ragione viene mostrata.
5. Punti WebFig anche ad esso, se scelto.

Un dispositivo ancora gestito sopra la API in chiaro si muove a API-SSL nello stesso passo: api-ssl è abilitato su 8729 con il nuovo certificato (e gli indirizzi consentiti di api, se api-ssl non ne ha). La mossa avviene solo se il login su API-SSL funziona. Se non lo fa, di solito perché un firewall o api-ssl "disponibile dall'elenco" permette 8728 in ma non 8729, il dispositivo rimane sulla API in chiaro e nulla cambia.

I certificati appaiono nell'elenco dei certificati del dispositivo anche sulla [Pagina di sicurezza](security.md).

## Come la console controlla i dispositivi iscritti {#how-the-manager-checks-enrolled-devices}

Un dispositivo con un certificato della CA deve presentare quel certificato esatto, firmato dalla CA, prima che la console invii il suo login. I rinnovi lo aggiornano automaticamente, quindi non c'e' nulla da approvare. I dispositivi senza uno mantengono il normale pinning di primo utilizzo.

Se un dispositivo iscritto presenta un certificato diverso (qualcuno lo ha sostituito sul dispositivo, o il dispositivo è stato resettato), la console smette di connettersi e chiede, come fa per qualsiasi certificato modificato. Fidarsi del nuovo certificato toglie il dispositivo dall'elenco della CA.

## Rinnovare, cambiare e rimuovere {#renewing-changing-and-removing}

- **Rinnova ora** rilascia un certificato fresco con le stesse impostazioni.
- **Variazione** (pencil) ristampa con una vita diversa, nomi o scelta WebFig.
- **Rimuovi** mette api-ssl e WebFig sui certificati che avevano prima (o quello auto-firmato della console, se il vecchio certificato è andato), dimostra il login, quindi cancella il certificato della console e il certificato CA installato. Il dispositivo torna a pinning di primo utilizzo.
- **Lascia perdere** appare se Remove non riesce: lascia cadere il record senza toccare il dispositivo, per un dispositivo che è stato resettato o sostituito.

Se il rinnovo automatico fallisce, il dispositivo mostra **Il rinnovamento non è riuscito** con la ragione, un evento viene registrato, e gli incendi di avviso **Rinnovamento del certificato del dispositivo fallito** (su impostazione predefinita; vedi [Avvisi](alerting.md)). Anche il solito avviso di scadenza del certificato si applica ancora.

## Backup della piattaforma {#platform-backups}

La CA (il suo certificato e la chiave crittografata), i default e l'elenco dei dispositivi iscritti fanno parte di ogni [piattaforma di backup](platform-backup.md), configurazione e configurazione + database. Restaurato su un altro server, la chiave CA viene ri-crittografata con la chiave del server. Le chiavi del dispositivo non sono memorizzate da nessuna parte, ma sui dispositivi, quindi non c'è nient'altro da eseguire.

Ripristinare un backup più vecchio può lasciare la console ricordando un certificato più vecchio di un dispositivo ora serve: uno rinnovato da allora, o un dispositivo iscritto dopo che il backup è stato fatto. La console risolve tutto da solo sulla prossima connessione. Un certificato firmato dalla CA, ancora valido, i cui nomi coprono l'indirizzo di gestione del dispositivo, viene accettato e registrato, con un evento informativo invece di un avviso di identità modificato. Tutto il resto è ancora rifiutato. Un dispositivo adottato in questo modo dopo essere stato iscritto dopo che il backup non ha alcuna registrazione di ciò che api-ssl utilizzato prima, quindi **Rimuovi** lo mette sul certificato auto-firmato della console e lascia la CA
certificato sul dispositivo.

## Fiducia della CA {#trusting-the-ca}

Installare `mikrotik-control-center-ca.crt` come root attendibile:

- **MacOS:** aprirlo in Keychain Access, aggiungerlo alla portachiavi di sistema, e impostarlo a *Sempre fiducia*.
- **Finestre:** `certutil -addstore -f Root mikrotik-control-center-ca.crt`, oppure fare doppio click e installarlo in *Autorità di certificazione radice attendibili*.
- **Linux (Debian/Ubuntu):** copiarlo a `/usr/local/share/ca-certificates/` ed eseguire `sudo update-ca-certificates`.
- **Firefox** mantiene il proprio negozio: Impostazioni → Privacy & Security → Certificati → Importazione.
- **Scripts:** indica il client al file, ad esempio `curl --cacert mikrotik-control-center-ca.crt`, o `ssl_context.load_verify_locations('mikrotik-control-center-ca.crt')` in Python.

## proxy inverso {#reverse-proxy}

La scheda **Proxy inverso** gestisce il proxy inverso di RouterOS (#358). Un router risponde a HTTPS per un nome host, come `nas.example.com`, e passa la richiesta a un server web dietro di esso oltre la semplice HTTP. Diversi server possono quindi condividere l'indirizzo del router sulla porta 443 senza una regola NAT ciascuna. Ha bisogno di RouterOS 7.22 o versioni successive, e non è disponibile su dispositivi SMIPS (hAP lite, hAP mini). Indicare il nome di ogni host DNS al router.

La scheda elenca ogni dispositivo in vista che ha regole, leggere con il sondaggio lento. Per ogni regola mostra il server web, il certificato che serve e quando scade. Un certificato rilasciato dalla CA della console è contrassegnato **CA, rinnova**. Qui di seguito vengono i dispositivi che possono utilizzare il proxy inverso, con **Aggiungi regola**, e quelli che non possono, e perché.

### Regole {#rules}

Una regola ha:

| Impostazione | |
|---|---|
| Nome host | I browser di nome chiedono, abbinati esattamente: RouterOS non corrisponde a jolly, quindi aggiungi una regola per nome. |
| Indirizzo e porta del server Web | Dove vanno le richieste. Il router si collega sopra la semplice HTTP, anche alla porta 443 |
| Certificato | Ciò che il router presenta per il nome. Il modulo elenca i certificati del dispositivo che lo nominano prima |
| VRF | Mostrato quando il dispositivo ha più di uno |

Le regole sono scritte sotto [Cambia la guardia](change-guard.md), e **Cambiamenti di recensione** mostra i comandi prima. Regole RouterOS fa per le applicazioni dei container sono mostrate ma non modificate: modificate quelle nell'app.

### Porto 443 e WebFig {#port-443-and-webfig}

WebFig su HTTPS (`www-ssl`) utilizza anche la porta 443 per impostazione predefinita. Il proxy inverso ascolta solo una volta che ha una regola abilitata, ma poi uno dei due non può. Quando una regola lo causerebbe, il modulo chiede quale muoversi e a quale porta:

- **Spostare WebFig HTTPS**, a 8443 per esempio. Gli indirizzi indicati rimangono semplici `https://name/`, e il pulsante **Aprire** della console segue WebFig al suo nuovo porta.
- **Spostare il proxy inverso.** WebFig mantiene 443, e gli indirizzi prossi hanno bisogno della porta (`https://name:8443/`).

**Porte** sulla scheda di un dispositivo si muove uno in qualsiasi momento, per esempio WebFig torna a 443 dopo che l'ultima regola è sparita. Un porta un altro uso di servizio abilitato è rifiutato.

### Certificati per regole {#certificates-for-rules}

Il certificato di ogni regola è uno di:

- **Un certificato già sul dispositivo**, con la sua chiave privata. Deve nominare l'host, direttamente o con una wildcard come `*.example.com`, o browser rifiutarlo, in modo che il modulo non salverà uno che non lo fa.
- **Uno emesso dalla CA della console** (infliggere gli amministratori, una volta che la CA è impostata sulla scheda PKI). La console rilascia un certificato per il nome host e lo installa con il certificato CA. Ogni regola per quel nome lo serve. Si rinnova sulle impostazioni della CA (**Rinnovare questo molti giorni prima della scadenza** e **Rinnovo automaticamente**), come i certificati del dispositivo, e un rinnovo fallito solleva lo stesso avviso. **Rinnova ora** e **Rimuovi** sono sulla scheda del dispositivo. Rimuovere i rifiuti mentre una regola utilizza ancora il certificato. I browser si fidano di esso una volta che il certificato CA è installato su di loro
  ([Fiducia della CA](#trusting-the-ca)).
- **Crittografia**, per un nome pubblico ([di seguito](#lets-encrypt)).
- **Il certificato del servizio inverso-proxy**, impostato in Servizi IP. Con nessuno dei due, HTTPS per il nome non riesce, e la scheda dice così.

### Crittografia {#lets-encrypt}

Per un nome host che è pubblico (accessibile da internet), i browser hanno bisogno di un certificato da un'autorità pubblica, quindi la CA della console non lo farà. Scegliere **Crittografia** come certificato della regola: il router richiede il certificato da Let's Encrypt stesso (RouterOS 7.22 e successivamente), e lo rinnova quando l'80% della sua vita è passata.

Per questo lavorare:

- il nome deve puntare all'indirizzo pubblico del router in **pubblico pubblico DNS**. Il modulo mostra a cosa il nome si risolve dal gestore, come suggerimento;
- **TCP porta 80 deve raggiungere il router da internet**, almeno mentre il certificato viene rilasciato e rinnovato. Crittografia controlli lì (il HTTP -01 sfida);
- il nome deve essere pubblico: Encrypt non emette nomi come `nas.lan` o `nas.local`, e il modulo li rifiuta. Usa la CA della console per quelle.

**Prova con il server di staging per primo** è spuntato per impostazione predefinita. Let's Encrypt staging server non ha limiti di tasso, quindi gli errori non costano nulla, ma i browser non si fidano di ciò che emette. La regola viene salvata e la richiesta fatta in un colpo solo; la riga della regola mostra i progressi (*generazione di chiave privata*, *richiesta di validazione*) e, se non riesce, la ragione di Encrypt, per esempio che il nome non ha record DNS o che la porta 80 non potrebbe essere raggiunta. Fissare questo e premere **Prova ancora.**. Una volta che la messa in scena riesce, **Ottieni il vero certificato** richiede uno dal server di produzione e sposta la regola
a esso; il certificato di stadiazione viene quindi rimosso.

**Rinnova ora** chiede a RouterOS di rinnovare subito. La console non conserva una copia di questi certificati: vivono sul router e sono elencati con gli altri certificati del dispositivo (l'elenco **Certificati** nella pagina Sicurezza e la scheda Configurazione del dispositivo). Finche' non si e' rilasciato, e' stato lasciato fuori dagli avvisi di scadenza.

Due comportamenti RouterOS da sapere: un certificato la cui richiesta è ancora in esecuzione non può essere rimosso fino alla fine della richiesta (o il router riavvia), e su alcune versioni RouterOS un servizio mantenuto al servizio del vecchio certificato dopo un rinnovo fino al riavvio del router.

La console non può testare questo fine per finire sui propri dispositivi di prova, poiché nessuno è raggiungibile da internet; se qualcosa non si comporta come descritto, si prega di dire così su [il tracker del problema](https://github.com/Alexmen97/mikrotik-control-center/issues).
