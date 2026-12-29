# CAPsMAN {#capsman}

[← Indice della documentazione](README.md)

Un punto di accesso fornito da CAPsMAN non possiede nessuna configurazione wireless propria — il controller lo possiede. Leggendo l'AP ritorna direttamente vuoto SSID, sicurezza e banda, che rende un punto di accesso perfettamente sano aspetto rotto.

La piattaforma modella invece il rapporto del controller.

## ruoli del dispositivo {#device-roles}

Ogni dispositivo è classificato da `/interface/wifi/capsman` e `/interface/wifi/cap`, e per CAPsMAN legacy da `/caps-man/manager` e `/interface/wireless/cap` (vedere [Legacy CAPsMAN](#legacy-capsman)):

| Role | Significato |
|---|---|
| `standalone` | Ha le radio, le gestisce da solo |
| `cap` | Le radio sono fornite da un controller |
| `controller` | Esegue CAPsMAN; non ha radio proprie |
| `controller_cap` | Esegue CAPsMAN **e** ha radio proprie: sotto di sé (una disposizione MikroTik supportata), o impostata localmente su un punto di accesso che è anche un controller |
| `none` | Nessun hardware wireless |

Il ruolo viene rilevato, non dedotto da `device_type`. Ciò conta perché un controller dedicato è solitamente classificato come router, e `device_type` è un'etichetta un tipo umano piuttosto che un fatto sull'hardware. La scheda Radio e la sezione wireless seguono il ruolo rilevato.

Un dispositivo che non ha un ruolo wireless (`none`X) viene controllato di nuovo circa una volta al giorno, e su un manuale **Traduzione:**, quindi un router in cui CAPsMAN viene acceso dopo che è stato aggiunto diventa un controller (#365). Un controllo in cui il dispositivo non ha risposto, o ha risposto con un errore diverso da "nessun tale comando", non è registrato.

Un ruolo registrato cambia solo quando due controlli di fila concordano. Fino ad allora il dispositivo mantiene il suo ruolo, e un controller mantiene la sua lista di CAPs e radio. Una cattiva lettura dopo un riavvio trasformato controller di lavoro in `none` e spostato i loro client indietro su di loro (#365). Un controller in cui CAPsMAN è veramente spento mostra come `none` dopo il prossimo sondaggio lento (circa 5 minuti), o un secondo **Traduzione:**.

## Come CAPs sono abbinati ai dispositivi {#how-caps-are-matched-to-devices}

Il controller enumera ogni radio che gestisce — locale e remoto — attraverso `/interface/wifi/radio`, ciascuno con una `radio-mac`. Quelle MACs sono abbinate a ogni interfaccia MAC nella rete.

MAC piuttosto che l'indirizzo IP, deliberatamente: una MAC è l'identità hardware e la rete unica, mentre un indirizzo è unico solo all'interno di un dominio di trasmissione. Un'installazione con diversi segmenti che riutilizzano lo stesso indirizzo avrebbe altrimenti attribuito una radio al dispositivo sbagliato completamente.

Due raffinazioni provengono da vere distribuzioni:

- Un controller **rispecchia ogni interfaccia di CAP localmente**, quindi la radio MAC di CAP appare in modo autentico su due dispositivi. Una radio che il controller segnala come `local: false` vive su una CAP per definizione, quindi il controller non è mai una risposta valida per esso.
- Una radio MAC spesso differisce dall'interfaccia del dispositivo MAC nell'ottavo finale, quindi la ricerca rientra in un prefisso a cinque ottetti mantenendo l'esatta OUI.

Una CAP che è **non** nella rete è di superficie come non gestita piuttosto che nascosta — che è di solito il motivo per cui un punto di accesso sembra mancare.

## Che cosa si ottiene {#what-you-get}

La **Pannello CAPsMAN** sulla pagina Wireless elenca ogni controller con i punti di accesso che esso prevede, una riga per radio: l'AP vive su (collegato), nome dell'interfaccia, fornito SSID, canale operativo, client connessi e stato.

Due dettagli sono letti dal controller piuttosto che dalla CAP, perché la CAP non li conosce:

- **SSID** — tenuto sullo mirror del controller dell'interfaccia.
- **Conti dei client** — una tabella di registrazione propria di CAP è vuota quando il traffico viene elaborato centralmente. I conti provengono dalla tabella di registrazione con ogni cliente attribuito alla sua radio seguendo `master-interface`, dal momento che i client si registrano sulla AP virtuale che trasporta la SSID piuttosto che sulla radio fisica.

**I client sono visualizzati sul punto di accesso a cui sono collegati**, anche quando il controller è quello che li elenca (#365). Con il traffico elaborato sul controller, la sua tabella di registrazione nomina ogni CAP radio dalla copia del controller (`WAP-5Ghz`). L'elenco client, i dettagli del cliente, il grafico della densità AP e la mappa della topologia mettono il client sulla CAP che la radio vive, sulla propria interfaccia CAP per esso (`wifi2_5Ghz`), con la via CAP come percorso di connessione. Un client su un AP virtuale, come un guest SSID, si sposta anche alla CAP e mantiene il nome dell'interfaccia del controller. Se la CAP non è una
dispositivo gestito, il cliente rimane sul controller.

Un controller con radio proprie (`controller_cap`) è elencato con i propri client. Le sue copie delle sue interfacce CAPs tengono i client CAPs, e quelle sono contate sulla CAPs.

**Un controller senza radio non è un punto di accesso.** Ha una sua sezione sulla pagina Wireless, e non è contata in **Totale AP** o elencata nella tabella **Punti di accesso**. In **Utilizzo del canale**, la copia del controller di una radio CAP viene lasciata fuori quando la CAP è un dispositivo gestito, dal momento che l'entrata di CAP mostra quella radio. Se la CAP non è gestita, la copia è l'unica vista di quella radio, quindi rimane, raggruppata sotto il suo controller.

## Protezione della scrittura {#write-protection}

Una radio provvista è di proprietà del controller, quindi una scrittura locale a esso è o respinta o silenziosamente sostituita alla prossima disposizione — mentre l'API segnala il successo.

Cinque percorsi rifiutano o saltano le radio provviste, nominando il controller nell'errore: la distribuzione di massa SSID, l'interfaccia creano, la modifica dell'interfaccia, l'eliminazione dell'interfaccia e la configurazione della rete degli ospiti.

## Impostare CAPsMAN {#set-up-capsman}

**Impostare CAPsMAN** sulla pagina Wireless rende un dispositivo un controller con una SSID, su entrambe le bande o una, dalla richiesta di Ron in #438. Scegliere il dispositivo, quindi inserire:

- **SSID** e **password** (WPA2, più WPA3 su wifi);
- i client Wi-Fi **bridge** si uniscono, sul controller e su ogni AP, quindi ogni AP ha bisogno di un bridge con questo nome;
- la **Paese**, opzionale, come RouterOS lo chiama (`United States`; MTM imposta il caso ogni CAPsMAN vuole);
- **radio**: **2.4 GHz e 5 GHz**, **2.4 GHz solo** o **5 GHz solo**. Con entrambi, tick **Un diverso SSID su 5 GHz** per dare 5 GHz radio un nome proprio, con la stessa password;
- **ruolo**: **Controller e AP**, dove le sue radio trasmettono anche la SSID (solo lalegacy CAPsMAN, vedi sotto), o **Controller solo**.

Funziona sia su CAPsMAN, e chiede quale quando il dispositivo ha entrambi. Un controller wifi gestisce solo wifi-package AP, e un'eredità unica wireless AP.

Cosa fa sul dispositivo:

| Passo | wifi | legacy |
|---|---|---|
| Una configurazione di nome `mtm-capsman` con la SSID, password e bridge | `/interface wifi configuration` | `/caps-man configuration`, con inoltro locale |
| Una regola di provisioning, ha commentato `mtm capsman`, che lo dà ad ogni radio, o di una band's | `/interface wifi provisioning`, abbinamento `supported-bands` | `/caps-man provisioning`, abbinamento `hw-supported-modes` |
| Una diversa SSID su 5 GHz solo: una seconda configurazione, `mtm-capsman-5ghz` e regola, ha commentato `mtm capsman 5ghz`, per 5 radio GHz; la prima regola poi prende 2.4 GHz | gli stessi menu | gli stessi menu |
| CAPOMANO | `/interface wifi capsman` | `/caps-man manager` |
| Controller e AP solo: il proprio CAP, appuntito a `127.0.0.1` | (non offerto) | `/interface wireless cap`, con i wlan della band scelta |

L'esecuzione di nuovo sullo stesso dispositivo cambia gli stessi elementi. Lasciare la password vuota per mantenere l'unica impostata. Passando a **Controller solo** si spegne la sua CAP, e le sue radio tornano alle proprie impostazioni. Il cambiamento viene eseguito sotto [Cambia la guardia](change-guard.md), e **Cambiamenti di recensione** mostra prima le scritture.

- Altri AP si uniscono accendendo la loro CAP, con scoperta sulla stessa rete. Il mago non li cambia.
- RouterOS utilizza la prima regola di provisioning che corrisponde a una radio. Con entrambe le bande, il dispositivo è già arrivato prima del nuovo, e il modulo lo dice. Con una band, la nuova regola va prima, in modo che le radio della band prendano la SSID e l'altra band continua a corrispondere le regole già lì. In questo modo si può provare una rete 5 GHz senza toccare la 2.4 GHz.
- Con una band e **Controller e AP** su CAPsMAN legacy, solo i wlans propri del dispositivo di quella band si uniscono al controller. I wlan dell'altra band tengono le loro impostazioni.
- Con una diversa SSID su 5 GHz, entrambe le regole vanno prima del dispositivo. Slegarlo, o scegliere una banda, rimuove nuovamente la regola e la configurazione 5 GHz.
- RouterOS applica regole di provisioning quando una radio si unisce. Su CAPsMAN legacy, quando le regole cambiano, la configurazione prevede le radio che hanno già aderito di nuovo, in modo da prendere la nuova SSID; i loro client ricollegano. Su wifi CAPsMAN, i punti di accesso che hanno già aderito prendono le nuove regole quando si collegano successivo.
- Un controller legacy che serve anche le proprie radio li conta come propri sulla pagina Wireless, i client inclusi, e Impostazioni wireless segna quei wlans **CAPsMAN** con la SSID il controller mette in aria.

## Limiti attuali {#current-limits}

**Sul CAPsMAN wifi, il controller non serve le proprie radio.** Un controller wifi non può gestire le proprie radio attraverso la propria CAP (la documentazione wifi di MikroTik dice così). RouterOS offre solo un modo per fornirli, `/interface wifi radio provision`. Questo sostituisce le impostazioni di ogni radio, il suo virtuale AP incluso, e non ritornano quando la regola va: su un test wAP ax, hanno dovuto essere ricostruiti da un backup. Così il mago offre solo **Controller solo** sul wifi. Per mettere le proprie radio del controller sulla SSID, impostarle a mano. Altri AP si uniscono come al solito,
E CAPsMAN non e' interessato.

**Modificare il provisioning, le configurazioni e le interfacce di un controller esistente non è offerto**, a parte la configurazione sopra. Una configurazione CAPsMAN si applica ad ogni punto di accesso legato ad esso contemporaneamente — la versione a livello dei dispositivi del fallimento [Cambia la guardia](change-guard.md) esiste per prevenire.

## Legacy CAPsMAN {#legacy-capsman}

Anche il CAPsMAN originale (`/caps-man`X, dal pacchetto `wireless`) è supportato (#250). Più vecchi 802.11n e 802.11ac gruppo 1 punti di accesso (RB951, hAP ac lite, cAP ac e simili) possono essere solo CAPs di questo, spesso gestiti da un CHR.

- **Controllore:** un dispositivo con `/caps-man manager` abilitato è un controller, anche quando ha anche il nuovo menu `wifi`, come ogni dispositivo RouterOS 7.24. Un controller può eseguire sia CAPsMANs subito (più recente AP su uno, eredità AP sull'altro); entrambi sono letti, e le loro radio e client sono elencati insieme.
- **Radio e AP:** letto da `/caps-man interface` e abbinato ai punti di accesso di MAC, allo stesso modo del nuovo CAPsMAN. La pagina Wireless e il pannello CAPsMAN li mostrano senza alcuna differenza.
- **Client:** in base a CAPsMAN legacy solo il controller elenca i client (`/caps-man registration-table`); la tabella del punto di accesso rimane vuota. Sono letti dal controller con il loro segnale, il traffico e l'ultimo indirizzo conosciuto, chiamato dal commento dato loro quando DHCP non li nomina. Un cliente su una delle radio di un punto di accesso gestito viene mostrato su quel punto di accesso. Uno su un'interfaccia virtuale, o su un punto di accesso che non è gestito, è mostrato sul controller.
- **La CAP:** un punto di accesso il cui `/interface wireless cap` è abilitato è un CAP. Le interfacce che porta al controller sono contrassegnate come gestite da CAPsMAN e mostrano la SSID dal controller piuttosto che le impostazioni proprie, inutilizzate dell'AP.

I dispositivi classificati prima di questo è stato aggiunto vengono controllati ancora una volta, quindi un controller legacy esistente viene trovato dopo l'aggiornamento.

Sviluppato contro #250 Il giornalista CHR e RB951Ui-2HnD uscita (RouterOS 7.24.5 ). Non e' stato eseguito contro RouterOS 6.

## Storia del roaming {#roaming-history}

La storia dell'associazione del cliente viene ricostruita dai registri dei punti di accesso a `GET /api/clients/:mac/roaming?range=24h`, e mostrata nella pagina dei dettagli del cliente.

Roaming avviene tra sondaggi, quindi una vista basata su sondaggio non può mai vederlo — il registro è l'unico record che un cliente si è mosso, quando, e a quale segnale. Le sessioni sono ricostruite dalle linee di RouterOS, tra cui ogni gruppo o cambiamento AP e la ragione di disconnessione.

Le sessioni con sei o più roam all'ora sono contrassegnate. Un client che rimbalza tra le radio di solito indica le soglie di roaming piuttosto che un cliente difettoso: le celle sovrapposte a segnale simile non danno alcun motivo per preferire uno.

Nulla di nuovo è raccolto — questo legge gli eventi già raccolti, quindi funziona retroattivamente su qualsiasi storia di registro esiste. Richiede l'accesso alle associazioni per poter essere abilitato sui punti di accesso.
