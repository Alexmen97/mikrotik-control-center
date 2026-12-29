# Adozione dei dispositivi {#adopting-devices}

Due cose molto diverse sono chiamate "aggiunta di un dispositivo", e la piattaforma decide quale è necessario piuttosto che chiedervi di risolverlo.

**Un dispositivo già configurato** — il caso solito, e quello che si applica quando si punta la console in una rete esistente. Ha un indirizzo, è raggiungibile, e non ha bisogno di nulla tranne le credenziali. Niente sul dispositivo è cambiato.

**Un dispositivo fuori dalla sua scatola.** RouterOS navi su `192.168.88.1/24` con nessun client DHCP e nessun percorso predefinito, quindi un nuovo interruttore è visibile nel momento in cui è collegato - si annuncia oltre MNDP e ogni vicino gestito lo riferisce - ma nulla può raggiungerlo. Finora significava Winbox e un indirizzo MAC. La piattaforma ora può configurarla per voi.

Entrambi iniziano allo stesso modo: **Dispositivi → Scopri**, poi **Adottare il dispositivo** sulla riga.

## Cosa rileva, e come {#what-it-detects-and-how}

La scoperta di vicinato espone due cose prima di tutto si collega: l'indirizzo e l'identità di sistema. Sia essendo di default di fabbrica significa un nuovo dispositivo; né significa uno già in servizio.

| Segnali | Il verdetto |
|---|---|
| Su `192.168.88.1` **e** identità è `MikroTik` o solo il nome del prodotto (`hAP`) | Nuovo dispositivo |
| Né | Già configurato |
| Uno ma non l'altro | Nuovissimo, segnalato come incerto |

La finestra di dialogo afferma cosa ha trovato e che cosa farà su di esso, con un link a disaccordo. La raggiungibilità è volutamente **non** utilizzata per decidere: un interruttore configurato in una VLAN la console non può effettuare un percorso per essere completamente configurato non raggiungibile *e*, e adottandolo riscriverebbe l'indirizzo che sta già usando.

!!! warning "L'assegno che conta viene eseguito più tardi"
    Il verdetto di cui sopra è un'ipotesi da due campi. Dopo l'autenticazione e **prima di scrivere qualcosa**, il dispositivo viene ispezionato correttamente — l'identità, ogni indirizzo, ogni account utente — e l'adozione si ferma se non guarda intatto. Sovrascrivendo la finestra di dialogo non disabilita che; è ciò che protegge un interruttore dal vivo da una scelta sbagliata.

## Quello che ti serve {#what-you-need}

**La password stampata sull'unità.** Modern MikroTik hardware navi con una password unica su un adesivo piuttosto che uno vuoto, quindi non c'è nulla da pre-riempire e niente da indovinare. Non c'è nessun default e l'API rifiuta la richiesta senza di essa.

**Un dispositivo gestito sullo stesso dominio di trasmissione.** La console non ha percorso un dispositivo di fabbrica, ma un vicino lo fa. Uno viene preso in prestito per circa un minuto. Qualsiasi dispositivo che possa vedere il nuovo è offerto; scegli quello che preferisci toccare.

## Indirizzo {#addressing}

Scegli come viene indirizzato il dispositivo. Nessuno di esso è inferred, perché un prefisso errato o gateway blocca il dispositivo su entrambe le reti contemporaneamente.

| Opzione | Osservazioni |
|---|---|
| **Statistiche** | Indirizzo, prefisso e gateway. Il prefisso non si presume sia /24, il gateway non si presume che finisca in `.1`, e il gateway viene controllato per essere raggiungibile dall'indirizzo |
| **DHCP** | Viene aggiunto un cliente e il contratto di locazione torna a leggere per sapere dove il dispositivo è atterrato. |
| **Gestione VLAN** | O opzione, su un taggato VLAN. `bridge-vlanN` sub-interfaccia è creato per trasportare l'indirizzo, e mettere nella stessa lista di interfaccia come il bridge ( LAN, sulla configurazione di fabbrica), in modo che il firewall di fabbrica consente la gestione in esso |

Un indirizzo statico viene controllato prima contro la rete, utilizzando sia ARP che ping dal vicino preso in prestito. Né è sufficiente da solo: un indirizzo può rispondere a ping pur essendo assente dalla cache ARP, e una voce ARP può essere un record di una ricerca *fallito* piuttosto che un host live. L'adozione si ferma piuttosto che consegnare un interruttore un indirizzo che altro sta usando.

!!! note "Se VLAN è sbagliato"
    Le operazioni sono additive, quindi l'indirizzo di fabbrica rimane fino a quando il nuovo non è provato. Una gestione VLAN il uplink non trasporta effettivamente mezzi di verifica fallisce e il dispositivo è lasciato esattamente come raggiungibile in quanto era — ancora adottabile, non bloccata.

## Che cosa fa {#what-it-does}

1. Prende il vicino scelto e gli dà un indirizzo temporaneo nella sottorete del bersaglio, sull'interfaccia su cui vede il dispositivo. L'indirizzo temporaneo viene prima controllato per essere inutilizzato
2. Conferma le risposte del dispositivo e autentica con la password fornita
3. Conferma che il dispositivo risponde è quello che hai scelto, dal suo indirizzo MAC
4. Conferma che il dispositivo è davvero di default in fabbrica. Se non riesce a leggere abbastanza da dire, si ferma
5. Controlla l'indirizzo che hai scelto è gratuito
6. Aggiunge l'indirizzo, il percorso predefinito, e l'identità — aggiungendo solo, mai sostituendo
7. Restituisce il vicino a come è stato trovato
8. Conferma che la console può ora raggiungere il dispositivo: direttamente, o attraverso una [SSH ospite di salto](jump-hosts.md) quando il sito ha un valore predefinito, o quando il vicino preso in prestito è raggiunto attraverso uno
9. Rimuove l'indirizzo della fabbrica `192.168.88.1`, se hai lasciato quel ticked
10. Registra il dispositivo come un router, un interruttore o un punto di accesso, da quello che segnala, e inizia a inquinarlo, raggiunto lo stesso modo in cui è stato controllato

Ogni passo viene segnalato come accade, quindi un fallimento dice quale e perché.

La rimozione dell'indirizzo di fabbrica è raccomandata e per impostazione predefinita: due dispositivi non adottati rispondono entrambi `192.168.88.1` si scontrava.

## Il dispositivo preso in prestito {#the-borrowed-device}

Si ottiene un indirizzo IP temporaneo, e questo è tutto. Viene rimosso su ogni percorso fuori dall'operazione, compresi i fallimenti e i rifiuti. Qualsiasi cosa temporanea è contrassegnata, così gli avanzi possono essere spazzati se il processo mai essere ucciso mid-flight: un operatore o un amministratore con accesso a livello di rete può chiamare `POST /api/adoption/cleanup` (non c'è ancora alcun pulsante per esso).

## Sicurezza {#security}

La password viene inviata sopra la semplice HTTP. Le unità di fabbrica spediscono con HTTPS **disabili**, quindi non c'è un percorso crittografato a un dispositivo in quello stato. Viaggia solo tra il vicino preso in prestito e il nuovo dispositivo, sul vostro segmento locale, per la durata dell'adozione.

Cambiare la password in seguito vale la pena di fare indipendentemente: la fabbrica è stampata sul telaio e conosciuta a chiunque abbia accesso fisico.

## Risoluzione dei problemi {#troubleshooting}

| Sintomo | Causa |
|---|---|
| "Non autenticare" | Password sbagliata. È sull'adesivo, non vuoto |
| "non sembra fabbrica-default" | Il dispositivo è in servizio. Aggiungerlo normalmente con le sue credenziali. Confermare che è fabbrica-default nella finestra di dialogo sovrascrive solo l'ipotesi fatta prima di connettersi, non questo controllo |
| "non è *MAC*" | Un altro dispositivo ha risposto su quell'indirizzo, spesso una seconda unità non adottata su `192.168.88.1`. |
| "non è libero" | C'è già qualcosa che risponde a quel indirizzo |
| "nessun contratto d'affitto è arrivato" | DHCP scelto senza server su quel segmento |
| "non rispondere alla API dal manager" | Configurato, ma irraggiungibile — di solito un gateway sbagliato o un VLAN il uplink non trasporta. |
| Dispositivo non elencato | Possono essere adottati solo i vicini MikroTik. Eseguire **Scopri di più** e confermare un dispositivo gestito può vederlo |

## Che cosa non fa {#what-it-does-not-do}

Non configura nulla oltre l'indirizzo e l'identità — no VLAN, no porte, no regole firewall, oltre a mettere una gestione VLAN nelle liste di interfaccia del bridge. Utilizzare [modelli](commands.md#templates) e [comandi di massa](commands.md) una volta che il dispositivo è in gestione.
