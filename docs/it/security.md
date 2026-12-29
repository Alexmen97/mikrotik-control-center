# Pagina Sicurezza {#security-page}

[← Indice della documentazione](README.md)

La pagina Sicurezza riunisce la postura del firewall dei dispositivi, i certificati e le vulnerabilità note nelle versioni RouterOS che esegue.

**Sicurezza** nel menu apre questa pagina e, sotto, [Log del firewall](firewall-events.md) e [Sessioni](sessions.md).

I controlli di ogni dispositivo vengono letti in background, alcuni dispositivi alla volta, e conservati fino a 15 minuti, quindi la pagina si apre subito su una grande rete e si riempie come le letture arrivano (#302). **Flotta di re-scan** legge di nuovo ogni dispositivo. Una modifica fatta a un dispositivo scende la sua lettura cache, quindi un rilevamento fisso si chiarisce subito. **Aggiornamento RouterOS disponibile** e **Aggiornamento RouterBOOT in attesa di** provengono dal record della console piuttosto che dalla lettura cache, quindi corrispondono sempre alla pagina Firmware, compreso subito dopo un aggiornamento (#371). Così fa **Known RouterOS
vulnerabilità** ( [di seguito](#routeros-vulnerabilities) ). Il controllo **firewall di ingresso IPv6** segnala un dispositivo che ha un indirizzo IPv6 instradabile ma nessuna regola di goccia o di rifiuto sulla catena di input IPv6, come il controllo IPv4 per IPv4 (#312).

## Gestione crittografata (API-SSL) {#encrypted-management-api-ssl}

La console parla a ogni dispositivo sopra il RouterOS API. Sulla API in chiaro (porta 8728) il nome utente e la password del dispositivo attraversano la rete non crittografata su ogni sondaggio, ogni 30 secondi. API-SSL (porta 8729) crittografa l'intera sessione.

Mentre qualsiasi dispositivo è ancora sulla API in chiaro, la pagina di sicurezza mostra un avviso che li elenca ("I dispositivi N sono gestiti sopra l'API non crittografata"). Una volta che ogni dispositivo è acceso API-SSL l'avviso va via. Muting the *MikroTik Centro di controllo si collega sopra la API in chiaro* check lo nasconde anche: a livello di rete muted, la notifica va; disattivato su un dispositivo, quel dispositivo non viene contato. **Passare a API-SSL** (per dispositivo, o **Interruttore tutto online** quando più di uno è online) lo fa sul dispositivo:

1. Utilizza il certificato già assegnato al servizio `api-ssl` se ha uno funzionante. Altrimenti crea un certificato autofirmato chiamato `mtm-api-ssl` (valida 10 anni) e lo firma sul dispositivo, che richiede pochi secondi, più a lungo su piccoli dispositivi.
2. Consente `api-ssl` sulla porta 8729 con quel certificato. Se la pianura `api` il servizio accetta solo connessioni da determinati indirizzi (il suo *Disponibile da* elenco) e `api-ssl` accetta qualsiasi, `api-ssl` ottiene la stessa lista. Viene mantenuto un elenco già impostato su `api-ssl`.
3. Accedi oltre API-SSL su una nuova connessione. Solo se funziona la console sposta la sua connessione per il dispositivo a 8729.

Se il login su API-SSL non riesce, il dispositivo rimane su 8728 e la scheda dice perché. La causa abituale è una regola del firewall, o la `api-ssl` servizio *Disponibile da* lista, che permette 8728 in ma non 8729. Il servizio normale `api` viene lasciato in esecuzione a meno che non si spunta **Quindi spegnere la semplice API su ciascuno** prima di commutare.

### Spegnimento della API in chiaro {#turning-the-plain-api-off}

Una volta che un dispositivo è su API-SSL, la semplice `api` è solo una porta aperta (#201). **Spegnere la API in chiaro** (sul **Sicurezza** del dispositivo scheda, o per ogni dispositivo subito sotto *Non crittografato API (api) è abilitato* in Common Findings sulla pagina di sicurezza) controlla prima due cose:

- la console può accedere a oltre API-SSL in questo momento, su una connessione fresca;
- nient'altro è collegato alla API in chiaro (uno script o strumento di monitoraggio). Se c'è qualcosa, il dispositivo viene saltato e il messaggio nomina gli indirizzi che ancora lo utilizzano, in modo che possano essere spostati a 8729 prima.

Il cambiamento poi corre sotto la Guardia Cambia. Un dispositivo gestito sopra la API in chiaro è rifiutato; passarlo prima a API-SSL.

Lo stesso interruttore è sulla scheda **Sicurezza** di ogni dispositivo, accanto alla ricerca *MikroTik Centro di controllo si collega sopra la API in chiaro*.

### Che si rivolge a un servizio accetta {#which-addresses-a-service-accepts}

La tabella **Servizi di gestione** sulla scheda **Sicurezza** di un dispositivo mostra l'elenco *Ammessi da* di ogni servizio (RouterOS *Disponibile da*X; vuoto significa qualsiasi indirizzo). **Modifica** lo cambia: inserire indirizzi o prefissi separati da virgole, o lasciarlo vuoto per qualsiasi. Sul servizio la console si collega, un elenco che lascia fuori l'indirizzo dal dispositivo vede che la console di collegamento da è rifiutato, dal momento che il salvataggio avrebbe tagliato la console off. Il cambiamento funziona anche sotto [Cambia la guardia](change-guard.md), che lo annulla se la console perde comunque il dispositivo.

Prima di 0.25.0 la colonna mostrava *qualsiasi* per ogni servizio sul RouterOS 7, attuale che rinominò il campo, e un servizio con una sessione aperta potrebbe essere elencato come quella sessione.

Il certificato è autofirmato, quindi non c'è autorità di certificazione per controllarlo. Invece la console lo indica, qui sotto.

## Certificati, chiave host e pinning numeri seriali {#certificate-host-key-and-serial-number-pinning}

La prima volta che la console si connette a un dispositivo API-SSL ricorda il certificato del dispositivo e la prima volta SSH la sua chiave ospite. Ogni connessione successiva deve presentare lo stesso. Se non lo fa, la console si ferma **prima di inviare il login del dispositivo**, quindi qualcuno che si posa come dispositivo sulla rete non riceve mai la password.

Quando questo accade:

- il dispositivo mostra come offline, e la sua pagina mostra un banner rosso con l'impronta digitale la console si fida e quello che il dispositivo ora presenta;
- la pagina di sicurezza lo elenca in alto;
- un evento critico è registrato e gli incendi di allarme `device_identity_changed` (su per impostazione predefinita).

Un certificato modificato o chiave host di solito ha una causa ordinaria: il dispositivo è stato resettato, il suo certificato è stato rigenerato, o è stato sostituito. Controllare la nuova impronta digitale sul dispositivo prima di fidarsi di esso:

- **Certificato:** sul dispositivo, **Sistema → Certificati**, aprire il certificato il servizio `api-ssl` utilizza e confrontare il suo **Impronte per la stampa**. La console lo mostra nella stessa forma.
- **SSH chiave host:** da un computer su una rete di cui ti fidi, esegui `ssh-keyscan -p PORT ADDRESS | ssh-keygen -lf -` e confronta il valore `SHA256:`.

Un amministratore quindi fa clic **Fidatevi del nuovo certificato** (o **fiducia nuova chiave host**) sul banner, e la console si riconnette. Quando la console sostituisce il certificato di un dispositivo stesso, attraverso **Passare a API-SSL** o [Certificati di dispositivo](certificates.md), aggiorna il perno da solo. Un dispositivo con un certificato della CA della console deve presentare anche una firma della CA.

### Numeri seriali {#serial-numbers}

La console ricorda anche il numero di serie di ogni dispositivo, e lo controlla subito dopo l'accesso, prima che legga o cambi qualcosa. Se un dispositivo con diverse risposte seriali all'indirizzo, la console si ferma lì: nulla viene raccolto nel record del vecchio dispositivo, e i backup, i ripristino, il firmware e i comandi per esso non vengono eseguiti sull'altro dispositivo. La pagina del dispositivo mostra **Un altro dispositivo risponde a questo indirizzo**, con entrambi i serial.

Due cose lo causano:

- **Il dispositivo è stato sostituito** (un RMA, o nuovo hardware allo stesso indirizzo). Controllare la seriale sull'etichetta o in **Sistema → RouterBOARD**, quindi fare clic su **Questo è il nuovo dispositivo**.
- **Due dispositivi scambiati indirizzi**, di solito attraverso DHCP. Non accettarlo; correggere l'indirizzo in **Modifica del dispositivo** invece, o dare ai dispositivi indirizzi statici.

I dispositivi senza numero di serie (CHR, x86) non vengono controllati. Il seriale già registrato è il primo pinned, quindi uno swap che è successo prima che l'aggiornamento sia catturato troppo.

Pinning inizia silenziosamente sull'aggiornamento: i dispositivi già gestiti sono pinned la prossima volta che la console si connette a loro. Gestire ogni dispositivo dal proprio indirizzo; due dispositivi che condividono un indirizzo (un indirizzo VRRP, per esempio) sembrerebbero come un dispositivo il cui certificato continua a cambiare.

## WebFig su HTTPS {#webfig-over-https}

Plain WebFig (il servizio `www`X, porta 80) invia chiunque si insegni ad esso, e tutto ciò che fanno, non crittografato. La console non usa mai WebFig questo è per le persone che lo fanno.

La ricerca *Non crittografato WebFig (www) è abilitato* sulla scheda **Sicurezza** di un dispositivo ha un pulsante **Passare a HTTPS**. Nella pagina Sicurezza, espandere lo stesso risultato sotto **Rilevazioni comuni** per **Passare tutto a HTTPS**, che fa ogni dispositivo elencato a sua volta. Lo fa sul dispositivo:

1. Utilizza un certificato di lavoro già assegnato a `www-ssl`. In caso contrario condivide l'utilizzo di un `api-ssl`, e altrimenti crea e firma il certificato `mtm-api-ssl` autofirmato sopra descritto.
2. Abilita `www-ssl` con quel certificato, sulla porta che ha già (443 per impostazione predefinita). Se `www` accetta solo alcuni indirizzi e `www-ssl` accetta qualsiasi, `www-ssl` ottiene la stessa lista.
3. Controlla dal gestore che WebFig risponde su HTTPS (attraverso il [salto host](jump-hosts.md) del dispositivo, se ne ha uno). Solo allora si spegne la semplice `www`.

Se HTTPS non risponde, `www` è lasciato su e il risultato dice perché. La causa abituale è una regola del firewall, o `www-ssl` E'... *Disponibile da* elenco, che permette la porta 80 in ma non 443.

Il certificato è auto-firmato, quindi i browser avvertono la prima volta. Un certificato della propria CA può essere assegnato a `www-ssl` sul dispositivo invece; uno funzionante viene mantenuto da allora in poi.

Se hai bisogno `www` per qualcos'altro, come il rinnovo di un certificato Let's Encrypt, spegnere WebFig e il REST   API su di esso invece, in WinBox E'... **Server Web** finestra o con `/ip/service/webserver/set webfig-plain=no rest-plain=no`. Nessuno può firmare sopra la pianura HTTP poi, e il ritrovamento va via (#736). Con solo la REST API a sinistra, si chiama *Non crittografato REST API (www) è abilitato*.

Un relativo risultato, *HTTPS WebFig (www-ssl) non ha certificato*, appare quando `www-ssl` è abilitato senza uno. Non può completare una connessione HTTPS come quella; lo stesso pulsante lo risolve.

## Romonio {#romon}

RoMON raggiunge un dispositivo sopra lo strato 2 quando il suo percorso IP non riesce, da WinBox o `/tool romon ssh` di un altro router, ma solo se è stato acceso in anticipo (#311). Impostare ciò che ci si aspetta nella pagina **Siti** sotto **Romonio**: tenerlo, e il segreto che la sua rete RoMON utilizza, come default dei dispositivi e per gruppo o sito (l'impostazione di un sito vince sul suo gruppo, e sia sopra il default dei dispositivi). I segreti vengono memorizzati crittografati e non vengono mai più mostrati.

I controlli di ogni dispositivo includono poi **RoMON è spento**, o **Il segreto di RoMON differisce dal suo sito**, con un pulsante che applica l'impostazione. In questa pagina, il ritrovamento offre di applicarlo su ogni dispositivo che chiama, uno alla volta, dopo aver chiesto. Nulla è cambiato da solo. Il segreto è paragonato solo dove il dispositivo lo mostra (il API l'utente ha bisogno di *sensibili* policy); le porte RoMON sono lasciate come sono, quindi con l'ingresso predefinito ogni interfaccia prende parte.

RoMON autentica con il suo segreto ma non cripta; WinBox e SSH su di esso sono crittografati come al solito.

## vulnerabilità RouterOS {#routeros-vulnerabilities}

Ogni versione RouterOS in uso nel sito corrente è elencata con le vulnerabilità note (CVE) depositate contro di esso. Le versioni con i problemi più gravi vengono prima, e una versione con nessuno dice così.

Aprire una versione per vedere i suoi dispositivi e ogni CVE:

- **Severità e punteggio** (CVSS), dal più recente punteggio l'ingresso ha
- **Sfruttamento attivo**: CISA lo elenca come uno attaccante sta usando. Tratta questi primi
- **Risolto in**: la prima release su quella linea che non è interessata, quando la voce dice
- Una breve descrizione, e un link alla scrittura completa

**Da dove viene.** L'elenco è le voci del National Vulnerability Database (NVD) di NIST, con il catalogo di Vulnerabilità esplorate CISA che marca quelle sfruttate. La console scarica sia una volta al giorno (una richiesta a ciascuno), e **Controlla ora** li fetches su richiesta. Una chiave NVD API è facoltativa; imposta `NVD_API_KEY` per usarne una.

**Le note di rilascio di MikroTik.** NVD può richiedere settimane per elencare le versioni che colpisce la nuova CVE, e fino a quando non lo fa, la CVE non può essere abbinata. MikroTik 's note di rilascio nominare la correzione subito, per esempio "sistema - migliorare la stabilità (include CVE -2026-84411)" 6.49.23. Così la console legge anche le note di rilascio di ogni release dall'inizio di una linea che si esegue (7.24, diciamo) al più recente conosciuto per quella versione principale. A CVE una versione dice che corregge i conti contro le versioni precedenti della stessa versione principale. Mostra come **Risolto in** che rilascia, con la linea MikroTik
Citato.

MikroTik fissa spesso la stessa CVE nella linea a lungo termine e stabile, quindi la linea propria di un dispositivo decide: 7.24.8 non è contrassegnata per una CVE che 7.24.7 e 7.25.2 sia fissa, e 7.25.1 è. Se solo le note di una nuova linea chiamano la CVE, conta contro la tua versione. MikroTik potrebbe aver risolto la tua linea senza dirlo.

- Le note di rilascio **Prelievo:** non cambiano mai, quindi ognuna viene letta una volta.
- **Quando NVD ha la CVE:** se ha la CVE ma non elenca la tua versione, la partita mostra ancora. Una partita *non può essere applicato* viene confermata quando le note di rilascio per il nome della linea CVE.
- **Descrizione e valutazione:** per una CVE che la lista RouterOS di NVD non ha ancora, la console guarda in su in NVD da id, alcuni al giorno. Se NVD non ha ancora voce, la CVE mostra come *non classificato*.
- **Avvisi:** il [CVE allerta](alerting.md) spara anche per questi, una volta che sono classificati critici o alti.

**Nel punteggio di indurimento.** Un dispositivo la cui versione ha conosciuto CVE prende un **Conosciute vulnerabilità RouterOS** trovare nella sua lista di controllo, e conta contro il punteggio come qualsiasi altro. La sua gravità è quella del peggiore CVE: critico o alto (o qualsiasi elenco CISA come sfruttato) è alta, media è media, il resto basso. Una ricerca copre tutto il CVE del dispositivo, nominandoli e il rilascio che li fissa. Corrisponde a quelle *non può essere applicato* e specifiche hardware che non sono conosciute per essere sfruttate, non contano. Il risultato proviene dalla lista CVE della console,
non la lettura cache, quindi segue un aggiornamento o una nuova CVE subito. Mutala come qualsiasi scoperta, su un dispositivo o su tutta la rete, se hai giudicato la CVE non si applica. Prima di prima 1.1.0 - Beta.20 CVE sono stati elencati qui, ma non ha influenzato il punteggio.

**Che fiammifero significa.** Una partita dice che la versione è *elencato* come interessato. Non dice che il dispositivo può essere attaccato: molti CVE hanno bisogno di un servizio particolare (SSH, WinBox, btest, l'interfaccia web, hotspot) da raggiungere. Leggete ciascuno prima di recitare. Alcune voci NVD non danno un intervallo di versione utilizzabile; non sono abbinate, e la pagina dice quanti.

**Le partite che non possono essere applicate.** NVD spesso elenca una CVE come "prima 7.5" senza versione di partenza, che prende in ogni RouterOS 6 rilascio anche quando il difetto era mai in v7. Su un dispositivo v6 tale partita viene mostrata grigia come *non può essere applicato*, con il motivo, e non viene conteggiata nel totale della versione. Attivo sfruttato CVE non sono mai grigiati.

**Correzioni.** Alcune voci sono note per essere errate per una linea di rilascio e sono lasciate fuori, con una nota che lo dice. Per esempio, CVE -2025-6443 è un VXLAN difetto elencato come "prima 7.20 ", ma RouterOS 6 non ha VXLAN. Se ne trova un altro, per favore [aprire un problema](https://github.com/Alexmen97/mikrotik-control-center/issues) con il CVE id.

**Modalità Dark Site.** Il download è elencato sotto **Impostazioni → Modalità Dark Site** come *Elenco delle vulnerabilità RouterOS*. E' spento, niente e' preso e la carta lo dice. Le note di rilascio seguono anche l'interruttore *RouterOS changelogs*.

| Metodo | Percorso | Oggetto |
|---|---|---|
| `GET` | `/api/security/cves` | Le versioni del sito corrente, con la loro CVE |
| `POST` | `/api/security/cves/refresh` | Scarica ora le liste |
