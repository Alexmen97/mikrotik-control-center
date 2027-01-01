# MikroTik Control Center - Companion v1.0.3

**v1.0.3 BETA** per Windows e macOS. Il numero di versione coincide con quello del servizio.
Per passare da **Italiano** a **English**, usa il selettore in basso nella schermata
di accesso o **Impostazioni → Aspetto → Lingua**. Il cambio è immediato e conserva la
sessione e i campi compilati. Ogni computer ricorda la lingua anche dopo **Dimentica server**.

## Prova su Mac

Estrai l’archivio **macOS Universal** sul Mac e trascina **MikroTik Control Center - Companion.app**
in **Applicazioni**. Lo stesso pacchetto contiene le versioni Apple Silicon e Intel,
il runtime .NET e l’interfaccia condivisa con Windows. La finestra usa AppKit e WebKit.
Questa beta ha una firma ad hoc per i test locali. Non è firmata con Developer ID né
notarizzata da Apple e macOS potrebbe bloccarne l’apertura. La sezione sulla compilazione
spiega come creare una copia locale dai sorgenti.

## Prova su Windows

Avvia **MikroTik Control Center - Companion.exe** e seleziona **Esplora la demo offline**.
L’eseguibile per Windows x64 include .NET e usa Microsoft Edge WebView2 Runtime.
È una build di sviluppo senza firma digitale. Non occorre avviare Docker per la demo.

- La demo contiene 8 apparati e 48 client simulati. Non richiede credenziali.
- Cerca `Gateway` con **Ctrl K** su Windows o **⌘ K** sul Mac.
- Seleziona un apparato per vedere i dettagli. In **Traffico** cambia l’intervallo.
- In **Impostazioni → Aspetto** puoi scegliere **Sistema**, **Chiaro** o **Scuro**.
- Per tornare all’accesso seleziona **Modalità demo** nella barra laterale.

## Tema dell’app

Per impostazione predefinita **Sistema** segue il tema di Windows o macOS e si aggiorna
anche quando l’app è aperta. **Chiaro** e **Scuro** mantengono l’aspetto selezionato.
La scelta si applica anche alla schermata di accesso e alla demo. L’app desktop la ricorda
tra gli avvii, anche se scegli **Dimentica server**.

## Animazioni

All’accesso, due brevi segnali luminosi percorrono i collegamenti dell’illustrazione.
Nella panoramica i riquadri compaiono in sequenza e il grafico si disegna da sinistra
a destra. Passa il puntatore sul grafico per leggere subito un campione. I valori
visualizzati restano quelli dei dati ricevuti o della demo.

Passa il puntatore sulle voci della barra laterale oppure selezionale con **Tab**.
Le icone si animano una volta, anche sulla pagina già selezionata. I testi restano fermi.

In **Dispositivi** e **Client** l’animazione interessa la riga intera. Le colonne
compaiono insieme anche nelle righe che diventano visibili durante lo scorrimento.

Le animazioni seguono la preferenza di movimento del sistema anche ad app aperta.
Per ridurle, disattiva gli effetti di animazione in Windows oppure attiva **Riduci
movimento** su macOS.

## Collegamento alla console

Indica l’indirizzo base HTTPS della console MikroTik Control Center, ad esempio
`https://console.example.com:8443`, e l’account della console. L’indirizzo e le credenziali
di RouterOS non servono. L’app supporta password e codice TOTP di sei cifre.
Per SSO e cambio password obbligatorio usa la console web.

Per impostazione predefinita il client verifica i certificati tramite il sistema operativo.
Rifiuta i reindirizzamenti e conserva il token solo in memoria. Per revocare la sessione usa
**Disconnetti** dal menu dell’account prima di chiudere l’app.

### Certificato locale autofirmato

1. Inserisci l’indirizzo HTTPS e spunta **Usa certificato locale**. L’app legge il certificato
   senza inviare credenziali e mostra l’impronta SHA-256 e la scadenza.
2. Confronta l’intera impronta con quella ottenuta direttamente dal server tramite un canale
   affidabile. Nell’installazione Docker standard puoi eseguire dalla cartella del servizio
   `docker compose exec -T nginx openssl x509 -in /certs/server.crt -noout -fingerprint -sha256`.
3. Solo se coincidono, inserisci le credenziali e seleziona **Fidati e accedi**.

La conferma vale solo per quel certificato, indirizzo e porta, anche quando il certificato
riporta solo `localhost`. L’app non installa certificati nel sistema operativo.

### Server salvato

Dopo un accesso riuscito, inclusa l’eventuale verifica a due fattori, l’app salva l’ultimo
indirizzo HTTPS e, se hai scelto **Usa certificato locale**, l’impronta SHA-256 confermata.
L’accesso a un altro server sostituisce la scelta precedente. Il profilo resta sul computer
anche dopo la disconnessione. Il salvataggio delle credenziali è facoltativo e
disattivato al primo accesso.

Alla riapertura trovi il server già compilato. Per un certificato locale già confermato
basta selezionare **Accedi** dopo aver inserito le credenziali. Prima di inviarle l’app
controlla che il certificato sia valido e che l’impronta corrisponda. Se il certificato
cambia, l’accesso viene bloccato. Verifica il motivo della sostituzione sul server prima
di rimuovere il profilo e confermare la nuova impronta.

Per cancellare indirizzo, impronta ed eventuali credenziali scegli **Dimentica server**.
Con l’accesso automatico disattivato, l’apertura dell’app non contatta il server.
La demo funziona sempre offline.

### Credenziali salvate

Se usi un computer personale, puoi spuntare **Ricorda nome utente e password** prima di
accedere. Chi usa la tua sessione sul computer potrà avviare l’accesso con le tue credenziali.
Il salvataggio avviene solo dopo l’autenticazione completa. Windows protegge il profilo
con DPAPI per l’utente corrente. Su macOS l’app usa il Portachiavi. Codici a due fattori
e token di sessione non vengono salvati.

Alla riapertura trovi il nome utente e la dicitura **Password salvata**. Seleziona
**Accedi** e, se richiesto, inserisci il codice a sei cifre. La password salvata è associata
all’indirizzo HTTPS, alla porta e all’eventuale impronta confermata. L’app non la mostra.

- Per sostituire la password scegli **Cambia**, inserisci quella nuova e accedi con la spunta attiva.
- Per cancellare solo le credenziali togli la spunta nella schermata di accesso del server salvato.
- **Disconnetti** chiude la sessione e conserva le preferenze per l’accesso successivo.

### Accesso automatico

Seleziona **Ricorda nome utente e password** e poi **Accedi automaticamente all’avvio**.
Con credenziali nuove completa il primo accesso per salvare entrambe le scelte. Se hai
già salvato le credenziali, la nuova spunta viene memorizzata subito. Attivala solo sul tuo
computer personale, perché chi apre l’app nella tua sessione può avviare il collegamento.

All’avvio successivo l’app tenta l’accesso una sola volta. Se l’account richiede il secondo
fattore, inserisci il codice di sei cifre. L’app continua a verificare il certificato prima
di inviare le credenziali. Se la password viene rifiutata, disattiva l’accesso automatico
per evitare altri tentativi agli avvii successivi.

Per disattivare la funzione scegli **Disconnetti** e togli la spunta **Accedi automaticamente
all’avvio**. Nome utente, password e server rimangono salvati. L’app non riprova a collegarsi
dopo la disconnessione o l’annullamento della verifica a due fattori.

### Dati disponibili

L’accesso ai dati è in sola lettura. **Aggiorna** ricarica tutti i dati e aggiorna la lista
delle interfacce. La vista mostra fino
a 500 client attivi, 50 eventi recenti e 50 record di backup. Non scarica il contenuto dei backup.
Il simbolo **—** indica un valore mancante. La demo e i dati della console sono separati.

### Topologia

Apri **Topologia** oppure seleziona **Apri mappa** nella Panoramica. La stessa funzione
usata dalla console web dispone gli apparati per livelli in base ai collegamenti, alle
indicazioni del server sul dispositivo a monte e ai dati dello spanning tree. Se mancano
indicazioni certe, la posizione è una stima. I dispositivi isolati compaiono a parte.
L’app usa la disposizione automatica e lascia inalterate le posizioni salvate sul server.

- Il punto è verde per gli apparati online, rosso per quelli offline, grigio se lo stato
  è sconosciuto. Seleziona un apparato gestito per aprire i dettagli.
- Gli impulsi luminosi aiutano a seguire i rami della mappa e dell’anteprima. Sono
  un effetto grafico indipendente dalle misure di traffico. I collegamenti segnalati
  come inattivi o bloccati e quelli verso apparati offline restano fermi.
- Passa il puntatore su un apparato oppure raggiungilo con **Tab** per evidenziare
  il percorso verso la radice. Il pulsante **Pausa animazioni** ferma gli impulsi
  anche nella Panoramica. **Riprendi animazioni** li riattiva.
- Passa il mouse sull’apparato per leggere le porte. Il simbolo **×2** indica due
  collegamenti allo stesso apparato a monte. I percorsi alternativi vengono evidenziati
  con una linea tratteggiata anche quando ti sposti con **Tab**.
- Espandi **Collegamenti e porte** per consultare i dettagli, compresi i collegamenti
  ridondanti. La mappa rispetta i collegamenti nascosti nella console web.
- Usa **+** e **−** per lo zoom, la percentuale per tornare al 100% e **Adatta** per
  vedere l’intera mappa. Per spostarti puoi trascinare lo sfondo.

L’anteprima segue gli aggiornamenti della Panoramica. Nella mappa completa il pulsante
**Aggiorna** rilegge i dati della console.

### Aggiornamento automatico della Panoramica

Quando la **Panoramica** è visibile, l’app aggiorna dispositivi, stato e uptime, CPU e memoria,
client connessi e Wi-Fi, eventi e collegamenti. Attende 10 secondi dopo ogni risposta prima
di ripetere la lettura. Se rientri dopo più di 10 secondi, l’aggiornamento parte subito.
L’orario in fondo alla barra laterale indica l’ultimo aggiornamento della Panoramica.
La ricerca, il dispositivo aperto e le selezioni del grafico restano attivi.
Per ricaricare anche l’elenco dei backup usa **Aggiorna**.

Se una lettura fallisce, un avviso indica quali dati risalgono a un controllo precedente.
L’app riprova al ciclo successivo. Nella demo la CPU e la latenza cambiano ogni 10 secondi.

### Traffico automatico

In **Panoramica** e **Traffico**, l’app controlla il traffico ogni 10 secondi dopo la
risposta precedente. Il dispositivo, l’interfaccia e l’intervallo selezionati restano
invariati. Nella demo il grafico cambia ogni 3 secondi.

L’orario accanto ad **Auto** indica l’ultimo controllo riuscito. Passaci sopra con il
mouse per leggere anche la data e l’ora del campione restituito dal server. La frequenza
di raccolta del servizio e l’intervallo scelto determinano quando cambiano i valori.

In caso di errore l’app mantiene l’ultimo grafico e riprova dopo 20, 40 e poi 60 secondi.
Le richieste si fermano quando passi a una sezione senza grafico, quando la finestra
segnala che la pagina è nascosta o quando esci dalla sessione.

## Compilazione dai sorgenti

I comandi seguenti partono dalla cartella in cui si trova questo file.
Le due app usano gli stessi file in `ui/`. Per provare soltanto la demo nel browser apri
`ui/index.html`. Il motore della mappa è incluso in `ui/topology-graph.js`. Dopo una modifica
alla logica web, esegui `npm ci` in `frontend/` e poi `node desktop/build-topology.cjs` dalla
radice del repository per rigenerarlo. L’opzione `--check` verifica il file senza riscriverlo.

### Release su GitHub

Per una nuova versione stabile aggiorna insieme la versione del servizio, entrambi
i file `ControlCenter.csproj`, `macos/Info.plist`, `ui/index.html` e questa guida.
Dalla radice del repository esegui `node --test desktop/version.test.cjs`.
Il workflow **Release** su `main` verifica la corrispondenza delle versioni e compila
le app su Windows e macOS. Per un nuovo tag allega alla release del server i due
pacchetti, i sorgenti desktop e le impronte SHA-256. Se il tag esiste già, le nuove
build restano tra gli artefatti di Actions e la release pubblica rimane invariata.

### Windows x64

Con .NET SDK 10 e PowerShell esegui `.\windows\build.ps1`. La prima compilazione ripristina
i pacchetti NuGet. Il risultato è `dist\1.0.3\Windows-x64\MikroTik Control Center - Companion.exe`.
Per creare lo ZIP con le licenze esegui `python windows/package.py`.
Esegui `.\windows\build.ps1 -Test` per le richieste simulate e le prove TLS su loopback.
Con l’eseguibile già compilato, Node, Playwright e OpenSSL disponibili, esegui
`node windows-tests/Profile.e2e.cjs` per provare l’accesso automatico tra riavvii, la verifica
a due fattori, il rifiuto della password, la sostituzione del certificato e la rimozione
delle credenziali e del server. Il test usa un profilo temporaneo isolato e un server
HTTPS di prova su `127.0.0.1`. Verifica anche il tema dopo il riavvio e simula i cambi
di aspetto direttamente nella WebView, senza modificare le preferenze di Windows.
Il primo avvio controlla l’aggiornamento automatico della Panoramica e del grafico su HTTPS
locale dopo 10 secondi e verifica che l’elenco dei backup venga richiesto una sola volta.

### macOS Universal

Con .NET SDK 10, Python 3.10 o successivo e gli strumenti da riga di comando di Xcode,
esegui `python3 macos-dotnet/build.py` sul Mac. Lo script compila le due architetture,
crea una firma ad hoc con `codesign`, verifica il pacchetto e prova l’avvio in modalità
isolata prima di generare `dist/1.0.3/MikroTik-Control-Center-Companion-1.0.3-macOS-Universal.zip`.
Per ripetere la prova su un Mac con l’app in Applicazioni usa il comando seguente.

```sh
"/Applications/MikroTik Control Center - Companion.app/Contents/MacOS/ControlCenter" --smoke-test
```

La prova verifica il caricamento dell’interfaccia e la comunicazione con WebKit senza
leggere il profilo o il Portachiavi e senza contattare server. L’app si chiude da sola.

Per creare il pacchetto su Windows usa `python macos-dotnet/build.py --rcodesign "percorso\rcodesign.exe"`
con apple-codesign 0.29.0. Su Windows lo script verifica i file e i due eseguibili incorporati.
Per controllare la firma ad hoc dopo l’estrazione usa `python macos-dotnet-tests/verify_macos.py "percorso\MikroTik Control Center - Companion.app"`.
L’avvio nativo richiede sempre un Mac. Per le prove con Portachiavi simulato esegui
`dotnet run --project macos-dotnet-tests/StoreTests.csproj -c Release`.

### Variante macOS in Swift

Servono macOS 13 o successivo e gli strumenti da riga di comando di Xcode con Swift.
Mantieni le cartelle `ui` e `macos` affiancate.

1. Esegui `bash macos/build.command --test` per verificare il codice e il trasporto simulato.
2. Esegui `bash macos/build.command` per compilare e aprire l’app sull’architettura locale.
3. Il risultato è `macos/dist/MikroTik Control Center - Companion.app`. La firma ad hoc è per prove locali.

### Test dell’interfaccia

Con Node, Playwright, Chrome e WebKit disponibili, esegui `node test.cjs` per la demo,
`node session.test.cjs` per l’accesso e la lettura simulati, `node certificate.test.cjs`
per la conferma del certificato, `node credentials.test.cjs` per le credenziali salvate,
`node auto-login.test.cjs` per l’accesso automatico, `node theme.test.cjs` per i temi e
`node language.test.cjs` per il cambio di lingua e la dicitura BETA. Esegui
`node motion.test.cjs` per le animazioni, la navigazione rapida e il movimento ridotto.
`node sidebar.test.cjs` controlla le icone con mouse e tastiera. `node live-traffic.test.cjs`
usa un orologio simulato per verificare aggiornamenti, selezioni, sospensione e ripresa.
`node live-overview.test.cjs` controlla gli aggiornamenti della Panoramica, gli errori
parziali, la ricerca e i dettagli quando cambia l’ordine dei dispositivi.
`node topology.test.cjs` verifica la gerarchia, le porte, gli anelli, i nodi isolati,
lo zoom e l’apertura dei dettagli con una rete simulata su Chromium e WebKit.
`node topology-motion.test.cjs` verifica il movimento degli impulsi, la pausa, il percorso
evidenziato e il movimento ridotto. `node list-motion.test.cjs` controlla la comparsa
delle righe in Dispositivi e Client.
Nel repository, dopo `npm ci` in `frontend/`, esegui
`node --test desktop/model.test.cjs desktop/version.test.cjs` dalla radice per verificare
la conversione delle risposte e l’allineamento delle versioni desktop e servizio.
Nessuno di questi test richiede un server della console.

Il progetto usa la licenza AGPLv3. Il logo deriva da `frontend/public/control-center.svg`.
Le licenze delle icone Lucide sono incluse in `ui/index.html`. Il carattere Inter è
distribuito con la licenza in `ui/OFL.txt`.

## English quick start

Extract the ZIP for your computer. On Windows, run **MikroTik Control Center - Companion.exe**.
On a Mac, move **MikroTik Control Center - Companion.app** to **Applications**. The Universal package
includes Intel and Apple Silicon builds. The Windows beta is unsigned. The Mac beta has an
ad hoc signature for local testing and no Apple notarization. macOS may block it.

Select **English** at the bottom of the sign-in screen or under **Impostazioni → Aspetto →
Lingua**. The app remembers your choice. Select **Explore the offline demo** to try it
without a server. For live data, use the HTTPS address and account for your Control Center
console. Access is read-only. Verify a local certificate’s full SHA-256 fingerprint with
the server administrator before choosing **Trust and sign in**.

**Remember username and password** and **Sign in automatically at startup** are optional.
Choose them only on a personal device. Signing out keeps your preferences. Choose
**Forget server** to remove the saved address, fingerprint and credentials.

Animations follow your computer’s reduced motion preference. Hover over the traffic
chart to inspect any sample immediately, even while the lines are being drawn.
Hover over a sidebar item or focus it with **Tab** to animate its icon.
In **Devices** and **Clients**, all columns in each row appear together as you scroll.

Open **Topology** to see a hierarchical network map. It uses the web console’s automatic
layout, including upstream hints, spanning tree data, manual links and hidden links.
When the server cannot identify the upstream device, placement is an estimate. Saved
positions in the web console stay unchanged. Click a managed device to see details.
Hover or focus a node to highlight redundant paths. **×2** indicates two links to the
same parent. Expand **Links and ports** for the full list. Drag the background to pan,
use **Fit** to see the entire tree, and click the percentage to reset zoom.
Hover or focus a device to highlight its path to the top. Moving pulses help you follow
branches and are independent of measured traffic. **Pause animations** and **Resume
animations** also control the preview in **Overview**.

While **Overview** is visible, the app refreshes devices, status, uptime, CPU and memory,
clients, Wi-Fi, links and events 10 seconds after each response. The sidebar shows the last
overview update. A warning identifies any sections still showing earlier data. Use **Refresh**
to reload backups too. In the demo, CPU and latency change every 10 seconds.

**Overview** and **Traffic** independently check traffic 10 seconds after the
previous response. The offline chart changes every 3 seconds. **Auto** shows the last
successful check. Hover over it to see the timestamp of the most recent server sample.
The chart keeps its last readings during a temporary failure and retries automatically.
