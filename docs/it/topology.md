# Topologia {#topology}

Una mappa scoperta automatica di come la rete è collegata.

## Un sito, o un dispositivo, alla volta {#one-site-or-one-device-at-a-time}

Il commutatore del sito restringe la mappa a un sito. Con **Tutti i siti** scelto su una rete di oltre 40 dispositivi distribuiti su diversi siti, la pagina chiede quale sito mappare piuttosto che disegnare tutto in una volta; **Disegnare tutti i dispositivi comunque** è ancora lì (#305).

**Topologia** sulla pagina di un dispositivo apre la mappa a quel dispositivo: esso e ciò che è all'interno di un hop, con **2 luppolo** e **3 kg** per ampliarlo. L'oppure conta attraverso la scoperta dei vicini e i nodi che hai aggiunto, poiché un interruttore non gestito tra due dei tuoi è ancora il percorso tra loro. I client vengono con quello a cui si collegano e non contano come un hop. La tabella dei collegamenti sotto la mappa mostra solo i link in vista. **Mappa completa** torna alla mappa completa. L'accordo è la stessa mappa, quindi una carta spostata qui rimane spostata lì.

## Come trovare i link {#how-links-are-found}

I vicini sono letti sul sondaggio lento da LLDP, CDP e MNDP. LLDP è trattato come verità di base; dove due protocolli riportano lo stesso vicino, la priorità bassa è soppressa in modo che un singolo link non compaia due volte. Se un dispositivo gestito segnala un cavo LLDP e l'altro sopra CDP, la mappa ne disegna uno LLDP collegamento quando entrambi i rapporti identificano gli stessi due dispositivi e la stessa porta ad ogni estremità. Ad esempio, `bridge/ether5` corrisponde a `ether5`. I nomi dei porti mancanti o in conflitto mantengono questi rapporti separati. I cavi paralleli rimangono distinti.

**OSPF.** La scoperta del vicinato non attraversa un tunnel WireGuard, GRE o IPsec, ma OSPF fa, quindi ogni OSPF adjacency le letture del sondaggio lento (le stesse di **Servizi di rete → Routing**) è un collegamento troppo (#373). Due router gestiti sono uniti da un link che mostra entrambe le interfacce, a meno che la mappa non li si unisca già. Un router che la console non gestisce diventa un nodo chiamato dal suo ID router, quindi un router raggiunto oltre diversi tunnel è un nodo. Un ajacency perso rimane sulla mappa, disegnato rosso e schiacciato e etichettato *giù*; hover un link per "(OSPF)". Un'interfaccia con più di
un vicino OSPF è un segmento condiviso piuttosto che un collegamento ed è lasciato fuori, come è una scoperta vicina già si disegna sullo stesso porta. L'ID del router o l'indirizzo del vicino deve essere uno degli indirizzi di un dispositivo gestito per i due da abbinare.

I vicini sono abbinati a dispositivi gestiti **di MAC prima dell'IP**, perché un MAC è unico in tutta la rete e un indirizzo non è. Le coppie bidirezionali — dove ogni dispositivo segnala l'altro — sono unite in un bordo che mostra entrambi i nomi delle porte.

Il match viene anche memorizzato con il link per il resto dell'app (un client a monte, gruppi di rollout firmware), all'interno del sito del dispositivo: per indirizzo, poi per MAC, poi per identità, ogni solo dove esattamente un dispositivo si adatta. Un core switch gestito dalla band non ha alcun indirizzo sulle sue porte in tessuto, quindi i suoi collegamenti sono abbinati a MAC o al nome (#363). A MAC due dispositivi condividono, come un VRRP virtuale MAC, non corrisponde a nessuno.

I nomi dei dispositivi si avvolgono su una seconda linea piuttosto che essere tagliati, e mostrare in pieno su hover.

I nomi delle porte sui collegamenti sono accorciati in modo che due di loro si adattano sotto un interruttore (#367): `ether17`X è `e17`, `sfp-sfpplus1`X è `sfp1`, e il bridge RouterOS mette davanti a una porta in LLDP è lasciato fuori. Una porta in un legame mantiene il legame, quindi una LAG si legge ancora come una: `bridge/Po1/sfp-sfpplus1` è `Po1·sfp1`. LLDP nomina solo il legame della fine; la fine vicina viene dai legami propri del dispositivo, quindi un uplink tra due obbligazioni legge `Po9·sfp9 ↔ Po1·sfp2`. I porti Cisco prendono le forme corte di Cisco (`GigabitEthernet1/0/17` è `Gi1/0/17`). Hover un'etichetta, o il link, per i nomi completi.

**Display → Etichette portuali** sceglie quanto mostrare, ricordato in questo browser:

| Scelta | `bridge/Po1/sfp-sfpplus1` | `bridge/ether17` |
|---|---|---|
| **Corto + legame** (default) | `Po1·sfp1` | `e17` |
| **Breve** | `sfp1` | `e17` |
| **Pieno**, come dice RouterOS | `bridge/Po1/sfp-sfpplus1` | `bridge/ether17` |
| **Fuori!**, solo su hover | | |

Il legame è la parte centrale di `bridge/<bond>/<port>`. In un nome di due parti conta solo quando è chiaramente uno (`bond1/ether2`, `Po3/…`, `lag…`), dal momento che `bridge/ether17` è un bridge.

CDP e MNDP sono trasmissioni, quindi una porta può sentire molti vicini in una sola volta: tutto nello stesso dominio di trasmissione, non solo ciò che è collegato ad esso. Un porta con un solo simile vicino è disegnato come un collegamento. Una porta che sente diversi non disegna nulla, perché il protocollo non può dire quale di loro è effettivamente collegato. Collegare quelli a mano se li si desidera sulla mappa. Anche i vicini LLDP contano: su una porta in cui LLDP ci nomina un interruttore, un dispositivo sentito sopra CDP o MNDP è dietro quell'interruttore, quindi non è disegnato come un cavo per la porta.

Due dispositivi riscuotono più di VLAN, VRRP, interfacce di bridge o di legame, o oltre un tunnel, non sono uniti da un altro cavo. Quei avvistamenti si piegano nel cavo tra i due, che mostra un piccolo **+N**; lo imboccano per la lista (#367). Due router hanno sentito oltre CDP su venti interfacce VLAN e VRRP accanto al loro unico cavo disegnare una linea con **+20**. Due dispositivi senza cavo tra di loro, solo avvistamenti logici, ottenere una linea per tutti loro. Un link sentito sopra un tunnel (WireGuard, EoIP, GRE, L2TP e simili) è disegnato punteggiato. Il tipo di porta proviene dal
elenco dell'interfaccia del dispositivo, e per l'estremo, o un altro fornitore, dal suo nome ( `Vlan10`, `Po15`, `Tunnel0` ). Ogni cavo è ancora disegnato: due cavi tra due interruttori sono due linee.

LLDP non è sempre punto di punto: RouterOS bridge in avanti, in modo che un dispositivo può sentire un interruttore non gestito attraverso il resto della rete come se fosse collegato ad esso. Un interruttore dice da quale delle proprie porte ogni annuncio è partito. Quando due dispositivi gestiti segnalano la porta *lo stesso* dello stesso interruttore non gestito, solo uno può essere il cavo: il rapporto da una porta che non deve affrontare nessun altro dispositivo gestito è tenuto, e quello sentito su un uplink è calato (discussione #85). Segnalazioni che nominano porte diverse possono essere entrambi cavi reali e sono lasciati soli, come sono quelli in cui non può
Dillo. Un link che è ancora sbagliato può essere [nascosto](#hiding-a-discovered-link).

!!! note "Questo può essere spento"
    **Impostazioni → Polling → Collezionisti** può disattivarlo, dopo di che la mappa smette di aggiornare e i nuovi dispositivi non vengono più scoperti automaticamente.

## Albero da spalmare {#spanning-tree}

LLDP riporta frequentemente diversi vicini su una porta, e non può dire che è a monte. Dove i dispositivi funzionano STP hanno già calcolato quella risposta. Per la porta radice di ogni bridge, l'albero di spanning nomina la **bridge designato**, l'interruttore all'altra estremità, e che viene utilizzato come a monte (#260):

- un interruttore gestito: il dispositivo si blocca sotto di esso;
- un interruttore che la console non gestisce (un interruttore di terze parti che esegue STP): il dispositivo è appeso sotto quel vicino, chiamato dalla scoperta dove è stato visto. Due interruttori sullo stesso interruttore non gestito mostrano come fratelli, non uno sotto l'altro.

Gli ids Bridge possono ripetersi attraverso una rete, tipicamente dove le configurazioni sono state clonate con una `admin-mac` fissa. Quando più di un bridge gestito ha l'id del bridge designato, quello nel sito del dispositivo viene utilizzato, allora la scoperta ha visto sulla porta principale. Un match solo in un altro sito, senza alcun link ad esso, non viene utilizzato, e molti nel sito che non può essere detto a parte lasciare il upstream indeciso. Un dispositivo in un sito è stato disegnato sotto un router in un altro (#365).

I dati da prima che il bridge designato fosse letto ricadono nuovamente sulla regola precedente: il vicino sulla porta radice che è nello stesso dominio STP e più vicino alla radice, utilizzato solo quando esattamente si qualifica. Dove l'albero di spanning prova un cavo che la scoperta ha lasciato fuori (un interruttore visto solo da CDP o MNDP su una porta occupato), è disegnato come un collegamento **stp.**X. Anche i dispositivi RouterOS 6 ne ottengono uno: essi chiamano il bridge di fondo `designated-bridge` dove RouterOS 7 dice `designated-bridge-id` (D507).

Dove STP dice che la radice appartiene alle attrezzature al di fuori dei dispositivi, il dispositivo superiore di quella parte della mappa lo dice, con il bridge id della radice, e con un nome ("probabilmente LAB-NW-CORE") quando una vista di scoperta vicina ha un indirizzo MAC che si adatta.

Quando diversi bridge affermano di essere radice (un punto di accesso che esegue un bridge proprio, diciamo), quello l'altro interruttori punta a vittorie, ed è segnato con un ★.

Ogni cavo viene disegnato una volta, con il ruolo più rivelatore delle sue due estremità. I cavi **Bloccato** (un percorso ridondante che ha spento l'albero) sono disegnati di rosso e schiacciato, e un secondo cavo tra gli stessi due interruttori ottiene il proprio bordo. Un percorso ridondante che altrimenti non si vedrebbe mai è esattamente quello che si desidera sapere prima di sguazzare qualcosa.

[Integrità della configurazione](change-guard.md) bandiere separate:

- bridge con albero di spanning spento: un avvertimento, o **critico critico** quando la scoperta vede interruttori su due o più porte del bridge, dove un cavo randagi fa un loop;
- bridge ancora in esecuzione classico STP piuttosto che RSTP;
- un albero la cui radice ha mantenuto la priorità predefinita (0x8000), quindi ha vinto il più basso indirizzo MAC piuttosto che per scelta di chiunque; segnalato sulla radice, o sui suoi membri quando la radice non è gestita;
- un punto di accesso come radice di un albero di diversi interruttori.

### La carta dell'albero di spanning {#the-spanning-tree-card}

Sotto la mappa, **Albero di spazzole** elenca ogni albero tra i bridge in vista: la sua radice, poi ogni bridge con la sua modalità, priorità, porta radice e costo alla radice. I bridge con l'albero di spanning fuori sono elencati a parte, dal momento che non prendono parte a nessuno. La priorità di ogni bridge può essere cambiata in posizione (la matita), attraverso [Cambia la guardia](change-guard.md); la lista mostra la nuova priorità in una sola volta, e il resto dell'albero come ogni dispositivo è inquinato successivo.

La priorità più bassa vince radice, e una cravatta va al più basso indirizzo MAC. Sceglilo di proposito: il core switch più basso (0x1000), la distribuzione successiva (0x2000 a 0x4000), gli switch di accesso al valore predefinito 0x8000 e i punti di accesso più alti (0xF000), quindi un punto di accesso non finisce mai su root.

La carta dice quando:

- i bridge formano più di un albero. In una rete che significa che un collegamento tra loro sta calando BPDUs: l'albero che spazia su una porta o un bridge, il filtraggio BPDU, o un interruttore non gestito che non li passa. Né l'albero protegge l'altro da un cappio;
- una radice ha mantenuto la priorità di default, quindi ha vinto sul più basso indirizzo MAC, e se è un punto di accesso;
- una radice non è gestita qui, chiamato come scoperta ha visto dove può essere.

## Telaio {#layout}

La mappa è disegnata in livelli, dal gateway verso il basso (#367). Ogni dispositivo è appeso sotto il suo **fino in fondo**, lo stesso uplink un percorso di connessione del client segue (vedere [Client](clients.md#where-the-data-comes-from)): il router gateway in alto, quindi i commutatori di nucleo, gli switch di accesso e i punti di accesso. Due router gateway (una coppia VRRP) condividono la riga superiore, fianco a fianco, quindi il cavo tra di loro è chiaro. Quando due interruttori ogni nome l'altro come la loro strada verso l'alto (né ha una porta radice di ardere di vampate), la radice di ardesia va sopra, mancando che quella con più collegamenti. Un interruttore non gestito che un
il dispositivo passa attraverso, che solo quel dispositivo sente, è disegnato tra esso e il dispositivo sopra. Un vicino raggiunto solo sopra un tunnel, come un peer WireGuard in un altro sito, si siede accanto al suo router piuttosto che sotto di esso. I collegamenti nascosti o disegnati a mano contano come li avete lasciati: un dispositivo il cui senso è nascosto va sotto il link che potete vedere. Prima di 1.1 la radice dell'albero spanning era in cima, che spesso metteva un interruttore sopra il router.

Dove la rete incontra l'esterno è spesso qualcosa che la console non riesce: un firewall o un router da un altro fornitore, dietro interruttori non gestiti. Aggiungerlo come [il tuo nodo](#your-own-nodes) (**Internet / WAN**, **ISP modem / ONT**, **Firewall** o **Router (altro fornitore)**) e collegarlo, e diventa la parte superiore della sua parte della mappa, con tutto appeso sotto di esso lungo i collegamenti, attraverso gli interruttori non gestiti troppo. Una scoperta vicina ha scoperto che hai segnato come uno di quei tipi conta lo stesso. Senza uno, la console può vedere solo fino al primo
Interruttore non gestito, quindi la parte superiore è la sua migliore ipotesi. Un dispositivo è in alto solo quando c'è un collegamento sulla mappa tra i due: CDP e MNDP può essere sentito attraverso un interruttore non gestito, che ha fatto i dispositivi sembrano come se fossero saliti a un interruttore a cui non sono cavi.

**Display → Layout** pone la mappa fuori **In alto** (il default) o **Da sinistra a destra**, lo stesso albero girato sul suo lato. Si applica alle carte che non hai spostato; **Disposizioni** tira fuori il resto. La scelta è ricordata nel vostro browser. Ogni scheda dettagliata è la stessa larghezza, quindi un dispositivo si trova incentrata su quelli sottostanti.

I fratelli rimangono in una riga finché si adattano a una larghezza ragionevole. Una famiglia più ampia si avvolge su alcuni **anche righe**, come il testo, piuttosto che eseguire migliaia di pixel attraverso, e ogni interruttore mantiene i propri dispositivi sotto di esso. Un gruppo di dispositivi finali con niente sotto di loro (punti di accesso, client) è imballato in una griglia compatta. Le parti separate della rete e i dispositivi non collegati sono imballati allo stesso modo, quindi l'intera mappa rimane approssimativamente la forma della finestra (#115, #147).

**Hover** un dispositivo per illuminare i suoi collegamenti e dissolvere il resto; fare doppio clic su di esso per aprire la sua pagina.

### Vista compatta {#compact-view}

**Visualizza → Carte** nella parte superiore della pagina passa tra le **Dettagli dettagli** (nome, indirizzo e modello) e le icone **Compatto**: un router, un'icona del punto di accesso o dell'interruttore con un punto di stato, il nome e l'indirizzo sotto di esso, e il resto quando si hover. Un chip sopra dice che cosa fa il dispositivo: **Gateway**, **CAPsMAN** o **CAP**, **STP radice**; una scoperta vicina ha trovato dice **non gestito**, e la sua icona segue ciò che è. La scelta è ricordata nel vostro browser e si applica anche alle esportazioni.

### Organizzare la mappa {#arranging-the-map}

Il layout automatico è un punto di partenza. Trascina le carte ovunque descrivono meglio la tua rete. L'accordo viene salvato non appena si cambia qualcosa (moving a card, disegnando un link, aggiungendo un nodo), ed è condiviso: tutti vedono lo stesso disegno. Gli spettatori possono spostare le carte per guardare intorno, ma i loro cambiamenti non sono salvati.

Una volta sistemata, la mappa rimane ferma. Un nuovo link, un nuovo nodo o un aggiornamento non sposta nulla, e la vista non è riadattata. Un nuovo dispositivo, o un elenco client che si apre, appare accanto a quello a cui si collega. **Disposizioni** pone le carte in vista di nuovo automaticamente, ogni sotto il suo uplink, e mantiene i lati che hai scelto per i collegamenti a. **Ripristinare il layout** dimentica entrambi: dove le carte sono state spostate e quali collegamenti laterali si collegano. O si cambia il disegno condiviso, per tutti.

Qualsiasi collegamento, scoperto o disegnato, può essere dato un colore dal suo menu, per scegliere i tronchi, diciamo (#260); **Predefinito** torna al colore il suo genere gli conferisce. Un link che va giù o viene bloccato da un albero che si sprigiona diventa rosso qualunque sia il suo colore, e ottiene il suo colore indietro una volta che è sano (#403). I colori vengono mantenuti quando il layout viene ripristinato.

I collegamenti sono curvi: lasciano il fondo della carta superiore e entrano nella parte superiore della parte inferiore, o corrono fianco a fianco tra le carte sulla stessa riga, e seguono le carte come si muovono. **Visualizza → Links** nella parte superiore della pagina passa alle linee rette; la scelta è ricordata nel browser. Fare clic su un link per scegliere dove ogni estremità si collega: **Top**, **Inferiore**, **Sinistra**, **Giusto.** o **Automatico**. Un'estremità a spillo lascia il suo lato ad un angolo retto e il collegamento si snoda intorno, come in un diagramma di cablaggio. Un secondo cavo tra le stesse due carte è disegnato accanto al primo.

I collegamenti curvi che lasciano lo stesso lato di una carta ogni ottenere il proprio punto lungo di esso, nell'ordine di dove vanno (#367), quindi un interruttore con dieci collegamenti sottostanti ha dieci linee e etichette separate, non un fascio dal centro del suo bordo inferiore. I punti si muovono come le carte fanno.

### Esportazione della mappa {#exporting-the-map}

**Esportazione** salva l'intera mappa come un'immagine, non solo la parte sullo schermo, come viene mostrato ora: il sito o il dispositivo che stai visualizzando, i client se sono visualizzati, i collegamenti curve o retti, e il tema chiaro o scuro. Prende il nome da quello che mostra e il giorno, per esempio `topology-HQ-2026-11-03.png`.

- **PNG immagine**: per documenti, biglietti e chat. Disegnato a due volte la dimensione per testo tagliente (una mappa molto grande in meno, per rimanere all'interno di che browser possono disegnare).
- **SVG**: scala a qualsiasi dimensione in un browser web. Contiene la mappa come pagina web all'interno della SVG, quindi strumenti di disegno come Visio, Inkscape o Illustrator non possono aprirlo per la modifica.

## Dispositivi client {#client-devices}

**Mostra ai client** aggiunge un chip sotto ogni interruttore, punto di accesso o vicino non gestito con il numero di client collegati attraverso di esso (e quanti sono su Wi-Fi). Fare clic su un chip per mostrare ogni client; fare clic su di esso di nuovo per ripiegarli. Fare clic su un client per aprirlo.

Tick **Di VLAN** per aprire un chip in un chip per VLAN prima, ciascuno con il suo conteggio, e aprire quelli per vedere i loro client (#296). Un ospite VLAN con centinaia di telefoni poi rimane piegato mentre i pochi client sulla gestione o la fotocamera VLAN sono un clic di distanza. A VLAN prende il nome dall'interfaccia VLAN su cui il client è stato visto, o indicato come "VLAN 1212" con il nome del dispositivo per quello VLAN quando ne ha uno. Un dispositivo i cui client sono tutti in un VLAN si apre direttamente a loro. L'impostazione è ricordata nel tuo browser.

Un client è solitamente visto da diversi dispositivi in una sola volta: il router in ARP, ogni interruttore sulla strada verso di esso, e il punto di accesso a cui è associato. È disegnato dove effettivamente si collega:

1. il punto di accesso la cui tabella di registrazione la elenca, per Wi-Fi;
2. una porta di interruttore senza nessun altro dispositivo dietro di esso (una porta di accesso);
3. dietro un vicino non gestito, quando è imparato su una porta di fronte a un interruttore la piattaforma non riesce (uno visto sopra LLDP);
4. altrimenti il dispositivo che l'ha visto, ha segnato *porta non noto*.

Vengono mostrati solo i client attivi. L'impostazione è ricordata nel tuo browser.

## La scoperta dei vicini trovata {#neighbours-discovery-found}

Un dispositivo che la console non gestisce, visto oltre LLDP, CDP o MNDP, è disegnato con un bordo tratteggiato ed etichettato da ciò che pubblicizza: un interruttore, un router, un punto di accesso, un telefono o un computer. Un computer che esegue un bridge software (Hyper-V, un bridge Linux) pubblicizza anche "bridge"; da 0.50.0 è etichettato un computer, non un interruttore (#260). Alcuni punti di accesso pubblicizzano anche solo "bridge"; uno la cui piattaforma o LLDP la descrizione del sistema nomina un punto di accesso (un Cisco 9120, Aironet, UniFi, Aruba o simile) è etichettato un punto di accesso, non un interruttore (#367). A Cisco AP
la cui piattaforma è solo "Cisco" è riconosciuta dalla sua descrizione, che viene letta da 1.1.0-beta.15; si mostra sul prossimo sondaggio lento dopo l'aggiornamento.

I computer spesso inviano LLDP dalle loro schede di rete, senza nome di sistema e senza funzionalità. Due o più di quelli sotto un dispositivo diventano un chip **N host** (#367); fare clic su di esso per mostrare ciascuno in una riga sotto il chip, fare clic di nuovo per ripiegarli. Gli host aperti seguono il loro chip: spostare il chip per spostarli. Dove vanno non vengono salvati, e un posto salvato per un host prima che i chip vengano ignorati. Uno sentito da più di un dispositivo mantiene la propria carta. Così fa uno che hai chiamato, digitato o collegato a mano: nominare un host per tenerlo sulla mappa. I client hanno imparato dietro un host raggruppato appendere dal suo interruttore.

Fare clic su un vicino per dargli un nome migliore o impostare il suo tipo a mano; **Torna a quello che dice la scoperta** annulla quello. La scoperta continua a trovarlo come prima; solo come viene mostrato cambia.

## I tuoi nodi {#your-own-nodes}

**Aggiungere nodo** mette qualcosa che la piattaforma non riesce a gestire sulla mappa: il modem ISP o ONT, Internet, un router o un firewall da un altro fornitore, un interruttore non gestito, un server, una NAS, una stampante, una fotocamera o NVR, un sistema telefonico, un computer. Dagli un nome, un tipo e facoltativamente un indirizzo e note; cliccalo in seguito per modificarlo o cancellarlo.

Collegalo con **Modalità di connessione**. Un nodo di router Internet, modem, firewall o altro-vendor è il top della sua parte della mappa, con tutto il resto sotto di esso (vedere [Telaio](#layout)). I nodi appartengono al sito in cui sono stati aggiunti.

## Link disegnati a mano {#links-drawn-by-hand}

Discovery non può vedere tutto: un interruttore non gestito nel mezzo di una corsa, o un cavo per apparecchiature da un altro fornitore. Accendere **Modalità di connessione** e trascinare da qualsiasi manico blu a un altro nodo per disegnare un link. O la fine può essere un dispositivo gestito, uno dei vostri nodi, o una scoperta vicina trovata, ma la piattaforma non riesce. Le maniglie funzionano da qualsiasi lato.

I collegamenti a mano sono viola e schiacciati in modo che non possano essere scambiati per quelli scoperti. Fare clic su uno per digitare la porta ad ogni estremità e un'etichetta, mostrata sul link come `ether5 ↔ sfp1 · trunk` (#260). Per rimuoverne uno, fare clic su di esso e scegliere **Rimuovi**, o utilizzare il × sulla sua etichetta in Modalità Connect (#663): all'esterno Connetti la modalità × è nascosta, in modo da muoversi intorno alla mappa non può rimuovere un collegamento per caso. Tutti sono elencati sotto **Link disegnati a mano** sotto la mappa, ciascuno con un pulsante **Rimuovi**.

Un vicino che hai collegato rimane sulla mappa, marcato *non più visto dalla scoperta*, se la scoperta smette di vederlo, in modo che il link possa ancora essere rimosso. I collegamenti tracciati prima di questo rilascio sono stati portati avanti.

## Nascondere un link scoperto {#hiding-a-discovered-link}

La scoperta può sbagliare, e conosci il tuo cablaggio. Fare clic su un link scoperto e scegliere **Nascondi questo link**. Scompaiono dalla mappa per tutti, e rimane nascosto come la scoperta corre di nuovo; un vicino che solo i collegamenti nascosti raggiunto va con loro. I link nascosti sono elencati sotto **Link nascosti a mano** sotto la mappa, con chi li ha nascosti e quando, e **Mostra di nuovo** riporta uno indietro.

Un collegamento nascosto è abbinato alle sue due estremità e alle loro porte, quindi se gli stessi due dispositivi sono successivamente via cavo su diverse porte, il nuovo link mostra.

## Orfani {#orphans}

I dispositivi senza connessioni conosciute sono raggruppati separatamente con un prompt per collegarli. Un orfano di solito significa una delle tre cose: la scoperta è disabilitata su di esso, è collegato attraverso attrezzature che la piattaforma non riesce, o veramente non ha vicini.

## API {#api}

| Metodo | Percorso | Oggetto |
|---|---|---|
| `GET` | `/api/topology` | La mappa: dispositivi, collegamenti, albero di spanning, i nodi, collegamenti a mano ( `handLinks` ), la disposizione salvata ( `layout` ) e link nascosti ( `hiddenLinks` ). Aggiungere `?clients=1` per dispositivi client |
| `POST` | `/api/topology/nodes` | Aggiungi un nodo: `name`, `kind`, opzionale `address` e `notes` |
| `PUT` / `DELETE` | `/api/topology/nodes/:id` | Modificare o eliminare un nodo (i suoi collegamenti vanno con esso) |
| `POST` | `/api/topology/hand-links` | Disegnare un link: `{"a": {"kind": "device", "ref": 1}, "b": {"kind": "node", "ref": 4}, "label": "WAN"}`. `kind` è `device`, `node` o `external` (una mappa del vicino id, `ext-…`, con un `name` opzionale) |
| `PUT` | `/api/topology/hand-links/:id` | Porte ad ogni estremità e l'etichetta di un link disegnato a mano: `a_port`, `b_port`, `label` (null clears) |
| `DELETE` | `/api/topology/hand-links/:id` | Rimuovere un link disegnato a mano |
| `PUT` | `/api/topology/neighbours/:id` | Nome e tipo per una scoperta vicina trovato: `{"name": "…", "kind": "computer"}`; entrambi null tornare alla scoperta |
| `POST` / `DELETE` | `/api/topology/manual-links` | La forma più vecchia, per gli script: un collegamento tra due dispositivi gestiti (`from_device_id`, `to_device_id`) |
| `POST` | `/api/topology/hidden-links` | Nascondi un link scoperto: `{"key": "cable:…", "label": "…"}`, il link è id dalla mappa |
| `DELETE` | `/api/topology/hidden-links?key=…` | Mostra di nuovo un link nascosto |
| `PUT` | `/api/topology/layout` | Salvare le posizioni della scheda (`positions: {id: {x, y}}`), i lati di collegamento (`anchors: {linkId: {sourceHandle, targetHandle}}`, `t`/`b`/`l`X/`r`XX, o `null` per i colori di collegamento automatico) e i colori di collegamento (`colors: {linkId: "#rrggbb" or null}`X); uniti in ciò che è salvato |
| `POST` | `/api/topology/layout/reset` | Dimenticare la disposizione delle carte indicate (`keys`) e collegamenti (`edges`) |
