# Log del firewall {#firewall-logs}

La pagina **Sicurezza → Firewall Logs** presenta i registri dei pacchetti firewall RouterOS come eventi strutturati.

Ogni riga può mostrare:

- tempo e dispositivo
- azione firewall inferta
- indirizzo sorgente e destinazione (o nome) e porta
- protocollo
- catena del firewall
- interfaccia di ingresso e uscita, o da e per zona su un dispositivo di gestione zona

I registri dei pacchetti IPv4 e IPv6 sono supportati.

Una regola in una catena del proprio (un bersaglio di salto) è registrata sotto il nome di quella catena piuttosto che l'ingresso, l'inoltro o l'uscita. Prima di prima 1.1.0 - Beta.71 (e) 1.0.25 ) queste linee sono state lasciate da questa pagina; ora mostrano con il nome della propria catena, e le colonne della zona funzionano se il pacchetto era al router, da esso, o passando dalle sue interfacce. **Log** di una regola di zona scrive linee come questa (vedere [Zone](devices.md#zones)).

## Gruppo e grezzo {#grouped-and-raw}

RouterOS registra ogni pacchetto che una regola di registrazione corrisponde, quindi un client bloccato riprova, o una scansione della porta, riempie la pagina. La pagina si apre **Gruppo**, il modo in cui un Palo Alto o Check Point registra: una linea per dispositivo, regola, catena, interfacce, protocollo, sorgente, destinazione e porta di destinazione, con quante linee è e quando è stato visto per la prima e l'ultima volta. La porta di origine viene lasciata fuori, quindi i ripresi da nuovi porti rimangono su una linea. Fare clic su un conteggio per vedere le sue linee in **Raw**, che mostra ogni linea come il dispositivo ha effettuato l'accesso. La pagina ricorda quale visualizzare
usato l'ultimo.

Grouping legge le più recenti 100.000 linee che corrispondono ai filtri; restringono per dispositivo o ricerca per guardare più indietro.

Per intere connessioni piuttosto che i pacchetti registrati, con byte ogni modo e come ciascuno si è concluso, vedi [Sessioni](sessions.md), costruito da NetFlow.

## Zone {#zones}

Su un dispositivo il cui firewall è gestito con [zone](devices.md#zones), le colonne In e Out diventano **Da zona** e **In zona** e mostrano nomi delle zone invece delle interfacce. Il traffico da o verso il router stesso mostra **Router** come la sua zona. La catena è lasciata fuori su quelle linee, dal momento che le zone dicono già dove il traffico è andato.

Ogni zona si presenta come un distintivo colorato. La console non sa quale zona ti fidi, quindi il colore viene dal nome:

- nomi come untrust, WAN, all'esterno o Internet sono rossi;
- fiducia, LAN, interno o interno sono verdi;
- DMZ, guest o IoT sono ambra;
- Router è grigio;
- qualsiasi altra zona ottiene un colore proprio che rimane la stessa da pagina a pagina.

- Un'interfaccia in nessuna zona mostra come il nome dell'interfaccia, in corsivo.
- Quando la pagina mescola i dispositivi di zona e non zona, le colonne sono etichettate **Da** e **A**.
- La console legge l'appartenenza alla zona quando si applicano le zone, quando si apre la scheda Zones, e con il controllo di configurazione oraria. Un cambiamento di appartenenza fatto sul dispositivo mostra qui entro l'ora.

Quando un dispositivo nel sito o gruppo selezionato esegue zone, due filtri appaiono accanto alla regola filtri: **Da qualsiasi zona** e **A qualsiasi zona**. Scegli una zona in una per vedere solo il traffico da esso, o nell'altra per il traffico ad esso, o sia per una direzione, come da WAN a LAN. **Router** è il traffico da, o a, il router stesso. I filtri coprono tutti i dispositivi gestiti da zone in ambito, quindi la scelta LAN porta in LAN su ciascuno di essi; scegli un dispositivo anche per uno solo. Le linee da dispositivi senza zone non corrispondono a un filtro zona.

## Risolvere i nomi {#resolve-names}

**Risolvere i nomi** mostra i nomi al posto degli indirizzi. Hover un nome per vedere il suo indirizzo. Un nome deriva da uno dei due posti:

- il nome host di un [cliente](clients.md) la console conosce nello stesso sito;
- altrimenti, un'inversione DNS (PTR) lookup dal proprio risolutore della console.

Le risposte DNS sono mantenute per un'ora e mancano per dieci minuti. Una pagina aspetta al massimo 1.5 secondi per loro, e le risposte più lente mostrano sul prossimo aggiornamento. L'impostazione è disattivata per impostazione predefinita, perché inversa DNS invia gli indirizzi nella pagina al server DNS della console. La ricerca corrisponde ancora agli indirizzi, non ai nomi.

## Colori di applicazione e riga {#application-and-row-colours}

La colonna **Applicazione** nomina il servizio dietro la porta di una linea (#415): 443 è HTTPS, 587 è SUBMISSION, 8291 è WINBOX. Passa dalla porta di destinazione, o dalla porta sorgente per una risposta (una risposta DNS dalla porta 53 di nuovo ad un client mostra come DNS). La vista raggruppata ha solo la porta di destinazione, quindi lo nomina. I nomi provengono da un elenco integrato basato su `/etc/services`, più le porte MikroTik che non conosce (WinBox, API, MNDP, test di larghezza di banda). La ricerca corrisponde ancora ai porti, non ai nomi.

I nomi che aggiungi sotto **Impostazioni → Firewall Logs** anche le applicazioni di nome in [Traffico](traffic.md#what-it-shows), per le porte che altrimenti conterebbe come Altro TCP o Altro UDP.

Due tipi di traffico di fondo ottenere un colore di fila, in modo che si distinguono:

- **DHCP**: UDP 67/68, e DHCPv6 su 546/547. A DHCP scoprire a 255.255.255.255 conta come DHCP.
- **Multicast e broadcast**: 224.0.0.0/4, ff00::/8 e 255.255.255.255. L'indirizzo di trasmissione di una subnet (192.168.88.255, diciamo) non è riconosciuto, perché la linea di registro non porta la maschera.

Impostare sia sotto **Impostazioni impostazioni**, **Log del firewall**, o con **Nomi di porta e colori** sulla pagina. Ogni colore può essere uno dei nove, o **Nessuno**. **Nome della porta** aggiunge una porta che la lista non conosce, o i nomi uno che fa la vostra strada, per TCP, UDP o entrambi. Una porta può anche essere una gamma, come `5000-5100`, che nomina ogni porta in esso (da [@ronchan44](https://github.com/ronchan44)'s #415). Una singola porta elencata mantiene il proprio nome, una gamma più stretta vince su una più ampia, e due intervalli non possono sovrapporre. Mostra l'elenco incorporato per vedere che cosa già i nomi; una porta che hai rinominato è colpito là fuori. Tutti vedono gli stessi nomi e colori;
solo gli amministratori li cambiano.

## Da dove vengono gli eventi {#where-the-events-come-from}

I registri delle pareti di fuoco sono raccolti dal normale flusso di registro RouterOS. Una regola del firewall produce quindi voci su questa pagina solo quando la registrazione è abilitata per tale regola.

Per impostazione predefinita, la pagina richiede eventi firewall dalle ultime 24 ore. Il selettore di periodo cambia che all'ultima ora, 7 giorni o 30 giorni (solo le linee ancora all'interno della ritenzione di registro del firewall sono lì per trovare), e un link può aprirlo con `?range=1h|24h|7d|30d`. I risultati possono essere filtrati da dispositivo, azione, protocollo, [zona](#zones) o testo come indirizzo, porta, interfaccia o prefisso di registro.

**Tutte le regole** restringe la pagina alle linee di una regola. Elenca i prefissi di registro che hanno effettuato l'accesso al periodo, ciascuno con il suo dispositivo e quante linee ha scritto, prima più affollato; con un dispositivo scelto, una regola contrassegnata è denominata dal suo commento. La partita è sull'intero prefisso, quindi `PERMIT-ZT` non porta anche in `PERMIT-ZT-ADMIN` il modo in cui la casella di ricerca fa. Scegliere una regola sceglie anche il suo dispositivo, e un link può aprirlo con `?device=ID&rule=<prefix>`. Le linee registrate senza un prefisso non sono elencate: nulla dice le loro regole a parte.

**Nascondi le regole** fa il contrario: lascia le regole controllate e mostra tutto il resto, che è come leggere la pagina senza che Internet esegue una regola di goccia registri tutto il giorno. Ogni regola nascosta è un prefisso su un dispositivo, abbinato completamente come **Tutte le regole**, in entrambe le viste; le linee registrate senza un prefisso non sono mai nascoste. Fino a 20 regole possono essere nascoste. La scelta è mantenuta nel browser, e una regola nascosta che non ha registrato nel periodo rimane nell'elenco in modo che possa essere mostrata di nuovo. La API la prende come `?hide=<deviceId>|<prefix>`, ripetuta.

## Attivare il monitoraggio del firewall {#enabling-firewall-monitoring}

Gli utenti con accesso a scrittura possono selezionare **Configurare il monitoraggio** nella pagina dei registri Firewall.

La finestra di dialogo mostra le regole del filtro firewall per il dispositivo selezionato e consente di abilitare la registrazione per regola. MikroTik Control Center cambia solo le impostazioni di registrazione della regola; non cambia l'azione della regola, le condizioni di corrispondenza o l'ordine.

Le regole gestite da MikroTik Control Center utilizzano un prefisso di registro `MTM-FW-*` in modo che la loro azione possa essere identificata quando l'ingresso di registro è parsed.

L'esistere registrazione personalizzata non è sovrascritto.

### Stime dell'attività della regola {#rule-activity-estimate}

Prima di abilitare la registrazione, MikroTik Control Center campiona il contapacchi della regola per circa 5 secondi e mostra una velocità stimata di pacchetti per minuto nella colonna **Attività**.

La stima è intesa come una rapida indicazione di quanto traffico di registro una regola può produrre. Regole corrispondenti **1.000 pacchetti/min o più** sono trattati come ad alto volume e richiedono l'esplicito **Consentire regole ad alto volume** opzione prima che il monitoraggio possa essere abilitato.

Si applicano ancora i controlli di sicurezza strutturali esistenti. Le regole FastTrack non possono essere monitorate, e le regole come le regole generali ACCEPT o stabilite / relative richiedono anche il sovrascrittura ad alto volume.

Per la sicurezza:

- regole dinamiche non possono essere modificate
- Le regole FastTrack non sono abilitate per il monitoraggio
- esistente registrazione personalizzata è conservato
- regole potenzialmente ad alto volume richiedono l'opzione esplicita **Consentire regole ad alto volume** prima che il loro controllo di gioco diventi disponibile

L'opzione high-volume sblocca solo quelle regole di gioco. Non abilita la registrazione automaticamente.

Disabilitare il monitoraggio per una regola che MikroTik Control Center precedentemente abilitato spegne il suo log gestito e rimuove il prefisso gestito.

## Quale regola l'ha registrato {#which-rule-logged-it}

RouterOS scrive il prefisso di registro di una regola di fronte a ogni riga che registra, e nient'altro che identifica la regola. Quindi, una regola di filtro o NAT che i registri ottengono una breve **taggati** alla fine del suo prefisso, `mtm#` e quattro lettere o cifre, unica sul dispositivo, dalla richiesta di Ron in #369:

```
MTM-FW-DROP mtm#7f3a input: in:ether1 out:(unknown 0), proto TCP ...
```

- Una linea con un tag mostra **regola mtm#7f3a** accanto alla sua catena. Si apre la scheda Firewall del dispositivo con quella regola selezionata.
- Nella scheda Firewall, una regola contrassegnata mostra **mtm #7 f3a · linee di log**, che apre questa pagina filtrata a quel dispositivo e le linee di quella regola. **Impiego** restringe la scheda alle regole che registrano a tutti (`log=yes`).
- Una regola aggiunta o modificata in MikroTik Control Center con registrazione su ottiene un tag da solo, e una regola modificata mantiene il tag che aveva. Un prefisso che hai impostato è tenuto, con il tag dopo di esso.
- Regole che già registrano senza un tag, come quelli fatti in Winbox, sono contati nella parte superiore della scheda Firewall, con **Taggato tutto** (e **Cambiamenti di recensione**) per etichettarli in un solo colpo. Solo i loro prefissi di registro cambiano, attraverso [Cambia la guardia](change-guard.md).

## Log del dispositivo {#device-logs}

I registri dei pacchetti Firewall hanno la loro pagina **Sicurezza → Firewall Logs**, quindi sono nascosti da **Log del dispositivo** per impostazione predefinita.

Abilitare la **Pacchetti Firewall** di attivare i registri dei dispositivi per includerli in quella vista quando necessario.

## Retenzione e compensazione {#retention-and-clearing}

I registri dei pacchetti Firewall hanno un'impostazione di ritenzione separata sotto **Impostazioni → General → Retenzione dei dati**. La ritenzione di log firewall predefinita è **7 giorni**.

Altri eventi del dispositivo continuano a utilizzare la normale impostazione `retention_events_days`.

Gli utenti con accesso a scrittura possono utilizzare **Cancellazione** nella pagina dei registri Firewall per eliminare gli eventi dei pacchetti firewall memorizzati. Quando un dispositivo viene selezionato, solo i registri del firewall del dispositivo vengono cancellati. Senza un dispositivo selezionato, l'operazione è limitata all'attuale ambito del sito writable dell'utente.

Cancellare i registri di Firewall non cancella i registri di dispositivo ordinari.
