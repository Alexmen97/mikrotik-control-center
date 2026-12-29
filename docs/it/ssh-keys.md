# Chiavi SSH {#ssh-keys}

[← Indice della documentazione](README.md)

Puoi assegnare a ogni dispositivo una coppia di chiavi SSH per eseguire backup, esportare la configurazione e inviare comandi in blocco senza salvare una password.

## Prima di installare una chiave {#read-this-before-installing-one}

**L'installazione di una chiave disabilita l'accesso SSH con password per quell'utente.** RouterOS associa la chiave all'account e rifiuta l'autenticazione con password. Le prove su hardware hanno confermato che la rimozione della chiave ripristina subito l'accesso con password.

- Colleghi, script e strumenti che usano una password per accedere tramite SSH **non potranno più collegarsi**.
- **L'API binaria e WinBox continuano a funzionare** e consentono di accedere al dispositivo.
- **Se il server perde il database o `ENCRYPTION_KEY`, perdi anche la chiave privata.** Per ripristinare l'accesso SSH dovrai usare l'API o WinBox, perché RouterOS rifiuterà la password.
- Revocando la chiave ripristini l'accesso SSH con password.

Se più persone gestiscono i dispositivi, avvisale prima di installare le chiavi.

## Come si installano le chiavi {#how-deployment-works}

La console prova prima ad accedere tramite l'API. Se il tentativo fallisce, interrompe l'installazione. L'API serve anche a rimuovere la chiave (vedi [Recupero](#recovery)). Senza accesso all'API rischi di perdere definitivamente l'accesso SSH. Correggi le credenziali dell'API prima di procedere. Prima della versione 0.24.49 questo controllo era assente.

1. La console genera una coppia di chiavi per ogni dispositivo. Una chiave condivisa esporrebbe tutti i dispositivi in caso di compromissione e impedirebbe di sostituirla su un solo dispositivo. Da RouterOS 7.12 la console usa **Ed25519**. Per le versioni precedenti, inclusa tutta la serie 6, usa **RSA** a 3072 bit. Le versioni anteriori alla 7.12 accettano l'importazione di una chiave Ed25519 senza errori ma non la registrano.
2. La console carica e importa la chiave pubblica tramite la sessione autenticata con password. Il percorso con spazi (`/user ssh-keys import`) funziona su RouterOS 6 e 7. RouterOS 6 rifiuta la forma `/user/ssh-keys/import`.
3. La console apre **una nuova connessione** e si autentica con la nuova chiave.
4. Solo dopo la verifica salva i dati.

Se la verifica fallisce, la console **rimuove la chiave appena installata** per evitare di lasciare il dispositivo con credenziali inutilizzabili.

## Rotazione {#rotation}

La console si autentica con la chiave *esistente*. Installa e verifica la nuova chiave prima di rimuovere quella precedente, così almeno una chiave resta utilizzabile. Ogni chiave ha un commento univoco che permette di rimuoverla individualmente.

## Recupero {#recovery}

**Usa l'API binaria per recuperare l'accesso.** L'API può rimuovere una chiave in qualsiasi momento, indipendentemente dallo stato delle chiavi SSH.

La revoca elimina *tutte* le chiavi installate dalla console per quel dispositivo, incluse le chiavi rimaste dopo una rotazione incompleta. Queste chiavi altrimenti continuerebbero a impedire l'accesso SSH con password.

Se l'installazione fallisce per un errore di autenticazione, il messaggio indica l'eventuale presenza di chiavi residue.


## Credenziali per installare la chiave {#which-login-installs-the-key}

Per installare la prima chiave la console accede via SSH con una password.

- Se sono salvati nome utente e password SSH, usa quelli.
- Se **non ci sono credenziali SSH**, usa la coppia di credenziali dell'API, come per i backup e i comandi in blocco.
- Se il nome utente SSH coincide con quello dell'API e manca la password SSH, usa la password dell'API per lo stesso account.
- Negli altri casi, ad esempio un utente SSH diverso senza password, la console salta il dispositivo e spiega il motivo. Non combina le credenziali di account diversi.

La chiave viene associata all'utente usato per l'accesso, che perde la possibilità di accedere via SSH con password.

## Distribuzione su più dispositivi {#fleet-wide-deployment}

Gli amministratori possono installare le chiavi per il sito corrente da **Impostazioni → Chiavi SSH**, eventualmente filtrando per tag. La scheda delle chiavi SSH del dispositivo contiene il collegamento. L'anteprima mostra:

- quanti dispositivi riceveranno una chiave, quanti ne hanno già una e quali saranno esclusi con il motivo
- quali account perderanno l'accesso SSH con password e su quanti dispositivi

Dopo la conferma la console procede in background, un dispositivo alla volta. Puoi lasciare la pagina. L'operazione si interrompe dopo 5 errori consecutivi, che di solito indicano un problema comune a più dispositivi. In caso di errore il dispositivo resta nello stato precedente. Il registro di audit riporta il risultato per ogni dispositivo.

API riservate agli amministratori:

| Metodo | Percorso | Funzione |
|---|---|---|
| `GET` | `/api/ssh-keys/fleet/preview?tag_ids=1,2` | Anteprima dell’esecuzione |
| `POST` | `/api/ssh-keys/fleet/jobs` | `{"device_ids": [...], "confirm": true}` |
| `GET` | `/api/ssh-keys/fleet/jobs/:id` | Avanzamento e risultati per dispositivo |
| `POST` | `/api/ssh-keys/fleet/jobs/:id/cancel` | Si ferma prima del dispositivo successivo |

Il precedente endpoint `POST /api/devices/ssh-keys/deploy-all` continua a funzionare con le stesse regole. Esegue tutto in una sola richiesta e può superare il tempo massimo su reti di grandi dimensioni.

## Operazioni che usano la chiave {#what-uses-a-key}

Per backup ed esportazione della configurazione la console preferisce una chiave verificata. In sua assenza usa la password. Lo stesso vale per i [comandi in blocco](commands.md).

La console usa solo chiavi *verificate*. Generare o caricare una chiave senza provare l'autenticazione non dimostra che il dispositivo la accetti.
