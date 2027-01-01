# Siti {#sites}

[← Indice della documentazione](README.md)

A **sito** è una raccolta denominata di dispositivi i cui dati — client, eventi, topologia, backup, statistiche — sono visualizzati separatamente da ogni altro sito.

Per i siti di default separare solo ciò che si **vedi**: ogni account può vedere ogni sito. Per separare chi può vedere e cambiare cosa, dare conti [accesso per sito](#per-site-access), in modo che il personale di un cliente raggiunga solo i propri siti.

## Se si esegue una rete, ignorare questa pagina {#if-you-run-one-network-ignore-this-page}

Su aggiornamento, viene creato un singolo sito chiamato **Sito predefinito** e ogni dispositivo esistente viene assegnato ad esso. Nulla si muove, nessuna cifra cambia, e il selettore del sito non appare. Non incontrerai mai il concetto a meno che non crei un secondo sito.

## Creazione e commutazione {#creating-and-switching}

Il selettore siede sotto il logo in alto a sinistra, sotto il blocco del marchio. Elenca i tuoi siti e offre **Nuovo sito**, **rinomina** (la matita, su hover) e **Tutti i siti**.

Il sito di commutazione ricarica i dati che stai cercando. Questo è intenzionale e non un bug di performance: ogni figura cache apparteneva al sito appena lasciato, e mostrarlo sotto il nome di un altro sito sarebbe peggio di un breve ricarico.

## Gruppi {#groups}

Un gruppo è un insieme di siti appartenenti a un cliente: utile per un MSP i cui client hanno diversi siti ciascuno (#306). Scegliere un gruppo nel commutatore del sito e ogni pagina si restringe ai suoi siti, come sarebbe a un sito. Un sito appartiene alla maggior parte di un gruppo, e i dispositivi appartengono attraverso il loro sito, in modo da spostare un sito in un gruppo porta i suoi dispositivi con esso.

Fare gruppi sulla pagina **Siti** sotto **Gruppi**: nominarlo e spuntare i suoi siti. Ticcare un sito che è in un altro gruppo lo muove. Il gruppo di un sito può anche essere impostato durante la modifica del sito. Cancellare un gruppo lascia i suoi siti e dispositivi dove sono, senza un gruppo. I gruppi sono gestiti da account di tutto il parco, dal momento che mettere un sito in un gruppo dà a tutti l'accesso a quel gruppo di accesso al sito.

Con molti siti, il commutatore ha una casella di ricerca, e la pagina dei Siti può essere filtrata.

La pagina dei Siti contiene anche le impostazioni **Romonio**, per sito, per gruppo e per tutta la rete; vedi [Romonio](security.md#romon).

## Dispositivi mobili {#moving-devices}

Un dispositivo appartiene a un sito esattamente. Spostarlo da **Dispositivo → Dettagli fisici → Sito**; il raccoglitore appare solo quando esiste più di un sito. Per spostarne diversi in una volta, selezionarli nella pagina Dispositivi e scegliere **Muovetevi in loco...** nella barra sopra l'elenco (#306).

Spostare un dispositivo prende la sua storia con esso — client, eventi, backup, statistiche di interfaccia. Nulla viene copiato o perso, perché nessuno di questi dati trasporta un sito proprio: si blocca il dispositivo, e il dispositivo trasporta il sito.

I dispositivi aggiunti attraverso l'interfaccia utente o API uniscono qualsiasi sito che si stesse visualizzando, cadendo indietro al sito predefinito. Un dispositivo che appartiene a nessun sito sarebbe invisibile nel momento in cui un sito è selezionato, quindi il campo è sempre impostato piuttosto che lasciato vuoto.

## La vista di tutti i siti {#the-all-sites-view}

**Tutti i siti** nel selettore apre una tabella di ogni sito con il suo indirizzo e il numero di dispositivo, oltre a una mappa mondiale con un perno per sito geocoded. Selezione di un interruttore di riga su quel sito.

Scegliere **Tutti i siti** fa anche ogni altra pagina a livello di rete, che è la lettura onesta di "tutti i siti" — utile per una ricerca a livello di rete, meno così per una dashboard che media diverse reti non correlate.

Un perno proviene dall'indirizzo del sito, che è geocodificato tramite Nominatim quando lo si salva. Quando l'indirizzo non può essere trovato, o il pin atterra nel posto sbagliato, modificare il sito e impostare **Mappa posizione** voi stessi: digita una latitudine e longitudine ( `51.5072, -0.1276`, come la maggior parte dei siti di mappa li copia), o premere **Scegli sulla mappa** e cliccare su dove si trova il sito. Una posizione impostata in questo modo vince sopra l'indirizzo, e **rimuovere il perno** toglie il sito dalla mappa.

**Mappa zoom** imposta quanto si apre la mappa del sito, da 1 (il mondo intero) a 19 (un singolo edificio); 12 è circa il livello di strada. Blank si adatta alla mappa di quello che c'e' sopra, come prima. È usato:

- dalla mappa del cruscotto, quando i dispositivi su di esso che hanno un sito sono tutti in questo (i dispositivi senza un sito non contano), incentrata sul perno del sito quando ne ha uno;
- da una mappa del dispositivo, per i dispositivi in questo sito;
- dalla mappa dei siti quando è il sito predefinito e ha un pin (la mappa si apre su di esso), o quando è l'unico sito con un perno;
- e per **Scegli sulla mappa**. Durante la raccolta, **Utilizzare lo zoom della mappa** prende lo zoom a cui hai zoomato il raccoglitore.

Se **Impostazioni → Modalità Dark Site → Mappe e ricerca indirizzo** è spento, non viene fatta richiesta di geocodifica o piastrelle e la mappa è nascosta; gli indirizzi e le posizioni digitate sono ancora memorizzati.

## Indirizzo del sito e posizioni dei dispositivi {#site-address-and-device-locations}

Un dispositivo utilizza l'indirizzo del suo sito a meno che non abbia la sua posizione. Che copre la mappa del cruscotto, il filtro posizione Dispositivi e la variabile SNMP `{location}`. Impostare la posizione di un dispositivo sotto **Panoramica → Dettagli fisici** solo quando non è all'indirizzo del sito, per esempio un altro edificio. Cancellalo per tornare all'indirizzo del sito.

Nulla viene copiato nei dispositivi, quindi cambiare l'indirizzo di un sito aggiorna ogni dispositivo che lo utilizza.

## Accesso per sito {#per-site-access}

Un account può essere limitato a siti particolari, con il proprio ruolo in ciascuno: **admin**, **operatore** o **Visualizzatore**. Tutti gli altri mantengono l'accesso a livello di rete sotto il loro ruolo normale, che è ogni conto fino a quando non lo cambi, così l'aggiornamento non cambia nulla.

Impostarlo sotto **Impostazioni → Utenti e ruoli**: fare clic sull'icona del globo su un utente, scegliere **Siti specifici** (**Gruppi e siti specifici** una volta che ci sono gruppi), e scegliere un ruolo per ciascuno. Un ruolo in un gruppo raggiunge ogni sito in esso, compresi i siti aggiunti al gruppo in seguito; un sito raggiunto entrambi i modi ottiene il più alto dei due ruoli. **Tutta la rete** lo annulla. Si applica sulla prossima richiesta del conto; nessuno deve firmare di nuovo. Non è possibile limitare il proprio account, quindi c'è sempre un amministratore dei dispositivi.

Un account con accesso limitato vede solo i siti autorizzati.

- **Visibilità.** Il selettore elenca solo i siti autorizzati. **Tutti i miei siti** li include tutti. Dispositivi, client, eventi, backup, topologia, ricerca e [analisi del traffico](traffic.md) sono limitati a questi siti. Le richieste per dispositivi di altri siti restituiscono «non trovato». I tag sono condivisi, ma il conteggio include solo i dispositivi visibili.
  Se un avviso deve indicare un dispositivo gestito di un altro sito, ad esempio prima di disconnettere una sessione, la console mostra «altro dispositivo gestito» senza il nome. Per un vicino o un controller di un altro sito mostra l'indirizzo MAC.
- **Le modifiche rimangono nei suoi siti.** Rinominando un cliente, impostando la sua categoria o modificando le sue note cambia solo i record nei suoi siti, anche se la stessa MAC è registrata altrove.
- **E' nel posto giusto.** Un account con un sito si apre su quel sito; uno con diversi si apre su "Tutti i miei siti". Un sito lasciato selezionato nel browser da qualcun altro che l'ha usato non porta sopra, e se un sito viene rimosso mentre l'account è firmato, l'interfaccia scende ai suoi siti rimanenti piuttosto che mostrare una pagina vuota.
- **Il suo ruolo, sito per sito.** Un operatore in un sito e uno spettatore in un altro può cambiare i dispositivi nel primo e solo guardare al secondo. I controlli di scrittura seguono il sito selezionato.
- **Amministratori del sito** può fare tutto ciò che un operatore può nei loro siti, oltre ad azioni di dispositivo a livello di amministratore, come la fiducia di un certificato modificato. Non possono gestire utenti, SSO, avvisi, token API, crittografia o altre impostazioni dei dispositivi, e le preset di credenziali a livello dei dispositivi di admin sono così chiuse a loro come ad un operatore. Gestiscono le credenziali dei propri siti sotto **Operazioni → Credenziali**.
- I comandi **Lavori ingombranti all'interno dei suoi siti.** Bulk (solo amministratori del sito) e i rollout del firmware sono disponibili solo se ogni dispositivo in essi si trova nei siti dell'account. "Applica a tutte le azioni" (SNMP, LLDP, Backup all) saltano i siti dove è solo uno spettatore.
- **Terminal e aggiornamenti dal vivo** seguire le stesse regole: una shell si apre solo su un dispositivo in un sito in cui l'account è un amministratore, e gli eventi live-update per altri siti non lo raggiungono mai.

Non disponibile per i conti limitati dal sito, perché ogni riguarda l'intera rete:

- Avviso regole, canali e storia; Impostazioni diverse da **La mia password**.
- Creazione o cancellazione di siti, modifica di modelli di comando condivisi, salute del poller e disdegnando intuizioni.

Spostare un dispositivo tra i siti ha bisogno di amministratore in entrambi, dal momento che cambia chi può raggiungere il dispositivo. Aggiungendo un dispositivo che è già gestito in un sito l'account non può vedere è rifiutato, senza dire quale dispositivo o sito è.

I gettoni API rimangono a livello di rete e solo gli amministratori dei dispositivi possono crearli. I conti da SSO sono di tutto il parco veicoli sotto il loro ruolo mappato fino a quando un amministratore non assegna loro siti.

## Quali siti di portata, e che cosa non fanno {#what-sites-scope-and-what-they-do-not}

Scoperto al sito selezionato:

- Dispositivi, client, eventi, topologia, ricerca
- Intuizioni di Dashboard e Operazioni, Riepilogo metriche
- Wireless (AP, CAPsMAN, canali RF e segnali)
- Backup, firmware, comandi Bulk

Avvicinato anche: il feed Operazioni (Pensi a gestire, Attività recenti, capacità), risultati di Config Health, rilevamento di anomalia, il grafico Client Connesso e analisi del traffico.

Il licenziamento di un'intuizione lo nasconde nel punto di vista è stato respinto in: un sito, o tutti i siti. Un ritrovamento con la stessa formulazione in un altro sito mostra ancora. (Dismissals fatto prima 0.24.47 non applicare da nessuna parte e semplicemente riapparire.)

La raccolta mantiene anche i siti separati. Topologia collega un vicino a un dispositivo gestito solo nello stesso sito, un MAC la scansione riempie in indirizzi client solo nel suo sito, e NetFlow corrisponde agli indirizzi client all'interno del sito dell'esportatore, quindi sovrapposizione dei piani di indirizzo (due client sul default RouterOS 192.168.88.0 /24) non unire due reti.

Deliberatamente **non** ha per oggetto:

- **Polling.** Collection attraversa sempre tutta la rete. I siti sono una vista sui dati già raccolti, non una modifica a come è raccolto — un dispositivo non smette di essere monitorato perché si sta guardando un altro sito.
- **Il registro dell'audit**, in Attività Recente. Audit record righe che ha cambiato l'installazione; non portano alcun dispositivo e così non appartengono a nessun sito. Ripetire "admin cambiato un'impostazione" in ogni sito sarebbe errato, quindi il feed di audit appare solo nella vista di tutti i siti.
- **NetFlow salute del collettore**, che è un servizio per l'installazione. I conti limitati dal sito vedono solo i propri esportatori in esso.
- **Rilevamento di Rogue AP.** Le scansioni sono site-scoped, ma il set "questi punti di accesso sono nostri" rimane a livello dei dispositivi. Un tuo AP in un altro sito è ancora tuo, e scoping che set riferirebbe il tuo hardware come un rogue. Il vostro SSID, d'altra parte, sono abbinati per sito: un vicino a un sito che trasmette "Guest" non è segnalato perché un AP gestito in un altro sito è anche chiamato "Guest". Uno dei tuoi indirizzi AP sentiti su un canale che la radio non sta usando è contrassegnato come una probabile spoof.
- **Configurazione a livello di installazione**: utenti, regole di avviso, webhook, modelli di configurazione, preset di credenziali a livello di rete, tag, finestre di manutenzione e impostazioni. Una preimpostazione delle credenziali può anche appartenere a un sito (vedere [credenziali del dispositivo](devices.md#device-credentials)).

Azioni Bulk — Backup all, Sync all, check-all firmware, comandi di massa — obbedire al selettore. Un'operazione di massa che silenziosamente ha abbracciato due client è proprio il raggio di esplosione le guardie di gruppo e halt-on-failure esistono per contenere.

## Cancellare un sito {#deleting-a-site}

Cancellare un sito non cancella mai i dispositivi in esso. Se i dispositivi rimangono, la cancellazione viene rifiutata e ti viene chiesto di spostarli prima, quindi la loro destinazione è una decisione piuttosto che un effetto collaterale.

Cancellare un sito, o un gruppo, che è l'unico accesso di un account è rifiutato troppo, nominando i conti: un account senza siti o gruppi lasciati sarebbe altrimenti diventare flotte-wide. Dagli l'accesso altrove, o rimuoverli, prima. Un conto il cui unico gruppo non ha ancora siti in esso non vede nulla, mai tutta la rete.

## API {#api}

Il sito attivo viaggia come intestazione `X-Site-Id`, o un parametro di query `?site_id=`.

```bash
curl -H "Authorization: Bearer $TOKEN" -H "X-Site-Id: 2" https://mtm.example.com/api/devices
```

**Omettendo l'intestazione significa non aggrottato**, riportando l'intera rete esattamente come l'API ha fatto prima che i siti esistessero. Gli script esistenti e i token API continuano a funzionare intatti. Per un account limitato al sito, omettendo significa tutti i propri siti, e nominando un sito non può vedere restituisce `403` con `code: "site_forbidden"`. Le caratteristiche a livello di rete rifiutano tali account con `403` e `code: "fleet_only"`.

Un gruppo viaggia come `X-Site-Group: <id>` e fa riferimento alla richiesta ai suoi siti; un gruppo senza siti non corrisponde a nulla. Per un account limitato al sito copre i siti del gruppo che sono propri, e un gruppo che non detiene nessuno di loro restituisce `403` `site_forbidden`. `X-Site-Id` vince quando entrambi vengono inviati.

L'accesso al sito è impostato sull'utente, come liste di siti e gruppi; entrambi vuoti rende il conto a livello dei dispositivi:

```bash
curl -X PUT -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  https://mtm.example.com/api/settings/users/12 \
  -d '{"site_roles":[{"site_id":2,"role":"operator"}],"group_roles":[{"group_id":3,"role":"viewer"}]}'
```

`GET /api/settings/users` restituisce `site_roles` e `group_roles` di ogni account.

L'aggiunta di un dispositivo (`POST /api/devices`X, o gli elementi di una massa aggiunta) può nominare il suo sito: `site_id`, o `site_name` per utilizzare o fare un sito per nome, con `group_name` per il gruppo un nuovo sito va in.

| Metodo | Percorso | Oggetto |
|---|---|---|
| `GET` | `/api/sites` | Elenca siti con conteggi di dispositivo |
| `POST` | `/api/sites` | Creare un sito |
| `PUT` | `/api/sites/:id` | Rinomina, indirizzo, note o `group_id` |
| `DELETE` | `/api/sites/:id` | Eliminare (rifiutato mentre i dispositivi rimangono, o se è l'unico accesso di un account) |
| `POST` | `/api/sites/:id/devices` | Spostare i dispositivi nel sito |
| `GET` | `/api/site-groups` | Elenca gruppi con i loro siti e conteggi di dispositivi |
| `POST` | `/api/site-groups` | Crea un gruppo: `name`, opzionale `site_ids` |
| `PUT` | `/api/site-groups/:id` | Rinominare o sostituire i suoi siti con `site_ids` |
| `DELETE` | `/api/site-groups/:id` | Elimina; i suoi siti rimangono, senza un gruppo |

## Il grafico dei client collegati {#the-connected-clients-chart}

I totali del cliente sono deduplicati — un cliente visto da due punti di accesso è un cliente — quindi il grafico non può essere una somma di serie per dispositivo. Una serie per-site deduplicated è registrata a fianco di quella a livello dei dispositivi, e inizia ad accumularsi dall'aggiornamento.

Ciò avrebbe costato ogni esistente installare la sua storia del grafico, quindi c'è una scorciatoia, ed è un'identità piuttosto che un'approssimazione: **quando un sito contiene ogni dispositivo, il suo totale è il totale dei dispositivi**, e il grafico legge la serie dei dispositivi con tutta la sua storia. Le installazioni monosito quindi non perdono nulla. Una volta che si divide veramente la rete, ogni grafico del sito costruisce la sua storia da quel punto.

## Una nota sui conti dei client {#a-note-on-client-counts}

Un cliente è contato in un sito quando un dispositivo in quel sito l'ha visto. Su reti realmente separate i siti non si sovrappongono. Se due siti condividono un dominio di trasmissione — comune in un laboratorio — lo stesso MAC è legittimamente visto da hardware in entrambi, e appare in entrambi i conti.
