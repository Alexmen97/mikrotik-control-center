# Reti wireless {#wireless}

All'aperto PTP /PtMP bridge e CPE può usare **Sistemi wireless** categoria dispositivo. La [allineatore antenna](antenna-aligner.md) è disponibile solo su dispositivi Wireless Systems; queste radio rimangono visibili anche nelle pagine di gestione wireless condivise.

Radio, SSID, salute RF e accesso agli ospiti. Sia il pacchetto RouterOS 7 `wifi` e il pacchetto legacy `wlan` sono supportati; la piattaforma rileva quale dispositivo utilizza.

**Quali dispositivi contano.** Le pagine wireless coprono qualsiasi dispositivo con radio proprie, qualsiasi tipo è stato aggiunto come. I router all-in-one come l'hAP ac2 (RBD52G) sono solitamente aggiunti come router, e ottengono la loro scheda **Radio**, un posto sulle pagine wireless e statistiche radio dal vivo come qualsiasi punto di accesso. Anche i controllori CAPsMAN sono coperti, ma un controller senza radio non è considerato come punto di accesso ([CAPsMAN](capsman.md)). La console controlla se un dispositivo ha radio quando lo vede prima, e controlla un dispositivo con nessuno di nuovo circa una volta al giorno e su un manuale **Traduzione:**, quindi CAPsMAN ha cambiato
più tardi si trova. Un controllo che le volte fuori, o che il dispositivo taglia, non è registrato, e un dispositivo che aveva un ruolo perde solo quando due controlli di fila concordano. Si guarda in entrambi i luoghi: le radio sotto il pacchetto legacy `/interface/wireless`, o sotto `/interface/wifi`, che ogni dispositivo RouterOS 7.13+ ha perché CAPsMAN è costruito in. Un dispositivo conta solo se una di queste interfacce elenca. Molti router RouterOS 6 hanno il pacchetto legacy e nessuna radio, e un hAP ac2 sul pacchetto legacy non elenca nulla sotto `/interface/wifi`.

## Radio e SSID {#radios-and-ssids}

**Wireless → Radios & SSID** gestisce interfacce wireless e profili di sicurezza: creare, modificare, abilitare, disabilitare e rimuovere SSID, con profili WPA2 e WPA3. Un SSID può essere utilizzato in molti punti di accesso in un'azione piuttosto che configurato per dispositivo.

Ogni nuovo SSID è virtuale su una radio: scegli la radio per un punto di accesso. Per diversi, scegliere quali radio (ogni radio, 2.4 GHz o 5 GHz) e MTM mette la SSID su ogni radio corrispondente di ogni AP, saltando le radio CAPsMAN disposizioni e le radio in modalità stazione.

Banda, frequenza, larghezza del canale, potenza e paese appartengono alla radio, non la SSID: ogni SSID su una radio li condivide. RouterOS consente di impostarli su un SSID virtuale e li ignora lì, quindi MTM li offre solo quando si modifica la radio stessa (su Radios & SSID, o **Configurazione** sulla scheda **Radio** del dispositivo). Ogni elenco contiene solo i valori che il pacchetto accetta, e sul pacchetto wifi solo ciò che l'hardware della radio può fare:

| Impostazione | pacchetto wifi (RouterOS 7) | legacy wireless |
|---|---|---|
| Band | `2ghz-g/n/ax/be`, `5ghz-a/an/ac/ax/be`, `6ghz-ax/be` | `2ghz-b/g/n`, `2ghz-onlyn`, `5ghz-a/n/ac`,... (stessa banda come scheda) |
| Larghezza | 20, fino a 40 (o 40 sopra/sotto), fino a 80, fino a 160 MHz | lo stesso, con i canali di estensione denominati (`20/40mhz-XX`), più 10 e 5 MHz |
| Frequenza | vuoto per la radio di scegliere, uno, o un elenco (`5180,5200`) | vuoto per auto, o uno |
| Modalità di alimentazione TX | nessuno (solo un limite di potenza) | default, carte, tutte le tariffe fisse, tabella manuale |
| Installazione | interno, esterno | interno, esterno, qualsiasi |
| Paese | `United States` | `united states` (MTM risolve il caso per voi) |

Le larghezze "Up to" permettono a un dispositivo che non può fare la larghezza piena connettersi da solo. I dispositivi più vecchi che lottano con qualcosa di più ampio di 20 MHz sono meglio serviti con 20 MHz su quella radio.

La forma mostra a cosa la radio è *set set*. Dove nulla è impostato (il pacchetto wifi predefinito è la larghezza più ampia e più nuovo standard la radio ha), lo dice così, con quello che la radio è in esecuzione in questo momento. L'autenticazione EAP ha bisogno di un server RADIUS, che questo modulo non ha posto, quindi è offerto solo su un SSID che lo utilizza già.

La scheda **Radio** di un dispositivo mostra le stesse interfacce con il canale live, il conteggio client collegato e la distribuzione del segnale per il dispositivo da solo.

Disattivare un'interfaccia wireless, con il pulsante di alimentazione o ticcando **Disabili** quando la modifica, chiede in primo luogo, nominando il SSID: i suoi client saranno disconnessi, e se il dispositivo è gestito su quel collegamento wireless la console può perdere contatto (#294). Permettere che non si chiede.

## Salute RF {#rf-health}

**Wireless → Panoramica** aggrega la rete:

- **Utilizzo del canale** attraverso 2.4, 5 e 6 GHz, con sovrapposizione co-canale evidenziata. Overlap è contato solo tra le radio che possono sentirsi: ogni controllore CAPsMAN radio sono una posizione, e ogni sito standalone AP sono un altro. L'avviso **sovrapposizione cocanale** del cruscotto utilizza la stessa analisi.
- **densità di distribuzione AP** — il conteggio del cliente complottato contro il segnale, quindi un AP che serve molti client a segnale povero è visibile come un cluster nell'angolo sbagliato.
- **TX-ricerca istogramma**, derivato da per-client CCQ. Solo un'eredità `wireless` radio che non è gestito dai rapporti CAPsMAN CCQ. `wifi` (Wi-Fi 6/7) le radio non lo fanno, e nemmeno una radio legacy sotto CAPsMAN: i suoi client mostrano solo nel controller `/caps-man registration-table`, che non ha CCQ ( #470 ). Senza CCQ per leggere, il pannello dice così piuttosto che mostrare un grafico vuoto.
- **DHCP Uso della pool**: come è pieno ogni pool di indirizzi (vedere [DHCP](network-services.md#dhcp)). Ha sostituito l'imbuto "WiFi" derivato dal log, che ha contato scollegamenti ordinari come guasti (#156). Una pool esausta è il tranquillo fallimento che vale la pena di guardare: i client si connettono e non hanno un indirizzo.

## Qualità dei segnali {#signal-quality}

Le bande sono **−70 / −55 / −45 dBm**:

| Band | Gamma di intervallo |
|---|---|
| Povero | sotto −70 |
| Fiera | −70 a −55 |
| Bene. | −55 a −45 |
| Ottimo | sopra −45 |

Un telefono medio scende da una rete intorno a −75 dBm e −85 è effettivamente il pavimento del rumore, quindi la band Poor è veramente povera piuttosto che semplicemente imprevedibile.

Le radio dedicate a punti — SXTsq, GrooveA e simili — funzionano normalmente intorno a −80 dBm e leggeranno Scarsa qui. Una scala non può servire entrambi i lavori.

## Rogue e vicino AP {#rogue-and-neighbour-aps}

I risultati della scansione sono memorizzati e interrotti contro la propria SSID e la radio MACs. Una BSSID straniera che trasmette una delle tue SSID è contrassegnata come un gemello malvagio.

Le scansioni vengono eseguite su richiesta o su un programma; le scansioni spettrali sono configurate per radio.

Con il nuovo pacchetto **wifi** una sicurezza della rete mostra i suoi tipi di autenticazione (ad esempio `wpa2-psk,wpa3-psk`). Il vecchio pacchetto **wireless wireless** dice solo se una rete è crittografata, quindi le sue reti mostrano **protetto** o **aperto**.

Alcuni router sul vecchio pacchetto lasciano che la bandiera fuori dalla risposta API della scansione: un hAP ac2 restituisce l'indirizzo, il canale, SSID, il segnale, il rumore e SNR, e nulla circa la privacy (#295), anche se la stessa scansione nel terminale ha esso. Su questi, MikroTik Control Center esegue la scansione come script, come il terminale avrebbe, e legge la bandiera dalla sua uscita; una volta che un router è noto per aver bisogno di questo, le scansioni successive vanno dritto allo script. La prima scansione di un tale router dopo l'avvio della console viene eseguito due volte, e una scansione brevemente toglie la radio dai suoi client, come qualsiasi scansione sul pacchetto precedente.

Dove anche questo non funziona (RouterOS 6, che non può restituire l'output di uno script sul API, o un utente API senza permesso di eseguire script), le reti mostrano **sconosciuto sconosciuto**, con una spiegazione su hover, piuttosto che essere indovinato aperto o protetto; le beta prima che 0.73.0 li mostrasse come aperti, che era sbagliato.

Le note di log backend, per ogni scansione, quale percorso ha preso e quali campi sono tornati, nomi solo (`[ap-scan] <device> <radio> (legacy wireless…): 179 rows, fields: …`), quindi un rapporto come questo può essere risolto da una riga.

Una scansione toglie la radio dal suo canale: i suoi client cadono per alcuni secondi, e così il proprio link della radio se è collegato a un altro punto di accesso (un collegamento wireless, ad esempio). Evitare di scansione di una radio la console raggiunge il dispositivo attraverso.

## CAPsMAN {#capsman}

I punti di accesso a disposizione centrale sono modellati separatamente — vedi [CAPsMAN](capsman.md). **Impostare CAPsMAN** rende un dispositivo un controller con un SSID; vedi [Impostare CAPsMAN](capsman.md#set-up-capsman).

## Ospite WiFi {#guest-wifi}

**Wireless → Ospiti WiFi** costruisce una portale in cattività in un unico passaggio: un guest SSID su ogni radio, VLAN segregazione, un pool di indirizzi, DHCP, un profilo hotspot, un profilo utente limitato alla larghezza di banda e facoltativamente NAT.

Su un punto di accesso le cui radio non sono aggiunte le disposizioni del controller CAPsMAN (incluso un'eredità CAP), l'ospite SSID non è aggiunto a quelle radio, dal momento che il controller possiede la loro SSID: la configurazione li salta e lo dice, o si ferma se ogni radio è del controller.

Fornisce anche buoni lotti con fogli stampabili, un tavolo live guest-online e un editor di giardino a parete.

Poiché si scrive in una sola volta su diversi sottosistemi, rivedere il passo di sintesi prima di applicare.
