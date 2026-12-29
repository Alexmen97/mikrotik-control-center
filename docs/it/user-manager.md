# User Manager {#user-manager}

[← Indice della documentazione](README.md)

User Manager è il server RADIUS di RouterOS. Molte reti lo eseguono su un CHR o un router in modo che gli switch, i firewall e i punti di accesso (MikroTik o non) autenticano i login contro un posto. La pagina **Gestione utente**, sotto i Servizi, lo mostra per l'intera rete (#251). È nella barra laterale solo una volta che un dispositivo nel sito selezionato viene trovato in esecuzione.

## Quali dispositivi sono mostrati {#which-devices-are-shown}

Ogni dispositivo viene controllato una volta al giorno per User Manager: il pacchetto `user-manager` installato e acceso. Dispositivi senza costo una chiamata al giorno. Un dispositivo trovato in esecuzione ottiene un badge **Gestione utente** sulla sua pagina, che si collega qui. Se l'hai appena acceso, premi **Traduzione:** sulla pagina del dispositivo: Sync controlla sempre, e il distintivo e il collegamento della barra laterale appaiono quando è fatto.

Con più di un server (due per ridondanza, o uno per sito), un picker all'inizio passa tra loro. L'elenco segue il sito selezionato nella parte superiore della barra laterale.

## Che cosa mostra {#what-it-shows}

Leggete il live dal server quando la pagina si apre, e ogni minuto mentre è aperta. Niente che detiene viene copiato nel database della console.

- Sessioni attive **In questo momento sono stati recuperati:**: utente, dispositivo che hanno effettuato l'accesso (collegato quando si tratta di un dispositivo che la console gestisce), da dove, quando e traffico.
- Nome **Utenti:**, gruppo, quante sessioni ciascuna possono avere contemporaneamente, e qualsiasi attributo impostato sull'utente stesso.
- **Gruppi:** il RADIUS attributi ogni gruppo invia, indicato come `name value` coppie. Questi sono ciò che i firewall e gli switch autorizzano, ad esempio `Cisco-AVPair shell:priv-lvl=15` o `PaloAlto-Admin-Role superuser`.
- **Dispositivi che autenticano contro di esso:** ogni client RADIUS, il suo indirizzo, e se è un dispositivo nel gestore (collegato) o no.
- **Sessioni recenti:** le ultime 100 che hanno terminato, con il perché (`user-request`, un limite di sessione, un timeout).

**Password e segreti non lasciano mai il server.** Le password dell'utente, i segreti OTP e i segreti condivisi dei dispositivi vengono lasciati da ogni lettura, sul backend, qualunque sia il ritorno di RouterOS. Le modifiche le scrivono e non le leggono mai indietro.

## Cancellare una sessione bloccata {#clearing-a-stuck-session}

Una sessione rimane aperta in User Manager quando il dispositivo non segnala mai il logout (è riavviato, o contatto perso). Per un utente ha consentito solo una sessione, che blocca il prossimo login. **Cancellazione** nella sessione rimuove il record da User Manager. Non estrae nessuno dal dispositivo stesso. Ha bisogno di accesso dell'operatore o sopra.

## Utenti {#users}

Gli amministratori (del sito del server) possono aggiungere, modificare, disabilitare e rimuovere gli utenti (#360): nome utente, password, gruppo, quante sessioni contemporaneamente, un commento e attributi RADIUS. Le password sono scritte al server e non vengono mai riviste; lasciare il campo vuoto durante la modifica per tenerlo.

**VLAN per 802.1** mette l'utente in una VLAN quando accede ad una porta 802.1: imposta i tre attributi di lettura 802.1 di RouterOS (`Tunnel-Type:13`, `Tunnel-Medium-Type:6`, `Tunnel-Private-Group-ID:<vlan>`) accanto ad altri.

## 802.1 con User Manager {#8021x-with-user-manager}

**Utilizzare per un interruttore 802.1**, sotto i dispositivi che autenticano contro di esso, collega un commutatore gestito o un router in un passo. Un nuovo segreto condiviso casuale è impostato su entrambe le estremità:

- User Manager accetta l'interruttore, al suo indirizzo di gestione a meno che non ne dia un altro. Un interruttore già elencato a quell'indirizzo ottiene il nuovo segreto.
- L'interruttore ottiene un server RADIUS per 802.1 all'indirizzo di gestione di User Manager (o quello che si dà), o la sua entrata esistente là prende il nuovo segreto. Questo funziona sotto la Guardia del Cambiamento.

Quindi accendere 802.1 per le porte dell'interruttore sulla sua [802.1 scheda](devices.md#8021x). Dare ad ogni indirizzo come l'altro fine lo vede: quando l'interruttore raggiunge User Manager attraverso NAT o un'altra interfaccia, immettere quell'indirizzo.

## Limiti {#limits}

- I gruppi e i loro attributi sono in sola lettura qui; modificarli in RouterOS.
- I login non vengono visualizzati qui: User Manager non li tiene come record di sessione, solo nel registro del server.
