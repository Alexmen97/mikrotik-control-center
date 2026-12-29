# Sessioni {#sessions}

**Sicurezza → Sessioni** elenca connessioni, una riga ciascuna, costruite da NetFlow. Si legge come il registro del traffico su un Palo Alto o Check Point firewall. Ogni riga mostra:

- quando la connessione è iniziata e finita, e quale router l'ha visto
- il client e il server, con le porte, il nome del client quando MikroTik Centro di controllo lo sa, e gli indirizzi NAT cambiato
- protocollo e applicazione
- byte e pacchetti in ogni modo
- come è finita

Completa [Log del firewall](firewall-events.md). Una linea di log del firewall è un pacchetto che una regola di registrazione corrisponde, spesso una goccia. Una sessione è un'intera connessione che il router ha visto, dal primo pacchetto all'ultimo, sia che qualsiasi regola lo registri.

## Attivazione {#turning-it-on}

Sessioni su [Analisi del traffico](traffic.md), quindi il router deve esportare NetFlow a MikroTik Prima il Centro di Controllo. Poi, su **Servizi di rete → NetFlow**, accendere **Sessioni** per ogni router che si desidera registrare. Nulla cambia sul router; MikroTik Control Center mantiene solo più di ciò che il router già invia. Operatori e amministratori possono accenderlo nei loro siti.

Un router occupato può fare molte sessioni al secondo, quindi inizia. Le sessioni sono tenute per **3 giorni** (`retention_sessions_days`, sotto **Impostazioni → General → Retenzione dei dati**).

## Come si riunisce una sessione {#how-a-session-is-put-together}

RouterOS invia ogni direzione di una connessione come proprio record di flusso. Una lunga connessione ottiene anche una nuova coppia ogni timeout attivo, che MikroTik Control Center imposta a un minuto. Le sessioni sono pari alle due direzioni, aggiunge ogni minuto alla stessa riga, e orienta la riga dal client al server:

- **Attraverso NAT.** Il disco che esce attraverso la maschera porta l'indirizzo pubblico del cliente, e il record che ritorna trasporta il cliente. Entrambi diventano una sessione, con l'indirizzo pubblico indicato sotto il client come **NAT**. Una porta avanti funziona allo stesso modo, con l'indirizzo indicato dal client sotto il server **via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via via**.
- **Client e server.** Una porta di servizio nota (443, 53, 22) segna il server, poi una porta sotto 1024, poi una sotto la gamma effimera. Quando i porti non si accontentano, il lato che ha inviato per primo è il cliente. Una TCP SYN senza risposta è sempre quella del cliente.
- **Collegamenti lunghi.** Una riga appare circa 10 secondi dopo l'arrivo dei record del primo minuto, e il suo tempo finale, byte e fine vengono aggiornati ogni minuto dopo.

## Come è finita {#how-it-ended}

| Shown | Mezzi di trasporto |
|---|---|
| **Chiuso** | A TCP FIN: la connessione chiusa normalmente |
| **Ripristino dal client** / **Ripristino dal server** | A TCP RST da quel lato |
| **Nessuna risposta** | Il traffico è andato solo in un modo: nulla ha risposto, o era una trasmissione |
| **Aged out** | È andato tranquillo senza una chiusura: un timeout inattivo, o una connessione lunga che è ancora aperta |

Passare oltre la fine per vedere le bandiere TCP ogni lato inviato.

## Filtri {#filters}

Indirizzo (tacca il client, il server, o indirizzo NAT, quindi un indirizzo pubblico trova il client dietro masquerade), porta, protocollo, fine, dispositivo e intervallo di tempo. Fare clic su qualsiasi indirizzo nella tabella per filtrare da esso.

## Router dietro NAT {#routers-behind-nat}

Quando NAT si trova tra i router e MikroTik Control Center, ogni flusso di router arriva dallo stesso indirizzo (vedere [Flussi da esportatori non identificati](traffic.md#flows-from-unidentified-exporters)). Il MikroTik Control Center ancora li dice a parte quando ciascuno ha avviato: ogni pacchetto NetFlow porta quel tempo, e l'inquinante lo registra per ogni dispositivo. Così si applica il proprio interruttore **Sessioni** di ogni router, e il suo traffico è anche contato sotto il suo nome sulla pagina NetFlow.

Due router che si sono avviati entro 10 secondi l'uno dall'altro, dopo un taglio di potenza per esempio, non possono essere distinguiti. Per quelli c'è **Tenere sessioni da esportatori non identificati**. Le loro sessioni mostrano sotto l'indirizzo sorgente invece di un nome del dispositivo, e solo con tutti i siti selezionati.

## Limiti {#limits}

- Nessuna regola. RouterOS non dice a NetFlow quale regola del firewall ha superato una connessione, quindi le sessioni non hanno un tag di regola. Usa [Log del firewall](firewall-events.md#which-rule-logged-it) per questo.
- Sampling. Con il campionamento NetFlow, i conti byte sono un campione.
- Carico. Il collezionista scrive al massimo 5.000 sessioni ogni 5 secondi. Oltre a questo, le sessioni sono contate come calate nella pagina NetFlow piuttosto che conservate.
