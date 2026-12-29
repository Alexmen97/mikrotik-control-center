# Connessioni IA {#ai-connections}

Gli strumenti AI possono rivedere ciò che MikroTik Control Center ha già memorizzato: siti, dispositivi, risultati di sicurezza, salute di configurazione, partite CVE, interfacce e metadati eventi. Non possono cambiare niente. Non ci sono strumenti di scrittura o di comando, e nulla si collega a un dispositivo, esegue una scansione o rinfresca un feed. Password, chiavi, note, configurazione raw e backup non sono mai inclusi. Nessun fornitore di AI API chiave è necessaria dal gestore.

Gli stessi otto strumenti sono offerti due modi:

- **MCP** (Model Context Protocol) a `/api/mcp`, per Claude, ChatGPT, LM Studio, le connessioni MCP di Open WebUI e altri client MCP.
- **Aprire l'API** a `/api/review`, per i server degli strumenti Open WebUI e altri strumenti che leggono una spec di OpenAPI.

Entrambi sono spenti fino a quando un amministratore non li accende.

## Attivazione {#turning-it-on}

Open **Impostazioni → Connessioni AI** (admins con accesso a tutto il parco veicoli). Accendere **Collegamenti AI**, quindi accendere **MCP**, **Aprire l'API** o entrambi. Ognuno elenca i suoi indirizzi, con un pulsante Copia, una volta acceso. Premere **Salva**: nulla cambia fino a quando non lo fai, e cambiare un servizio di spegnimento rende i suoi indirizzi rispondere 404 in una volta.

**Indirizzo pubblico** è l'indirizzo che gli strumenti AI raggiungono la console, come `https://manager.example.com`. Lascialo vuoto per usare l'indirizzo da cui stai navigando. OAuth ha bisogno di esso impostato, perché diventa il pubblico token.

| Servizio | Indirizzo |
| --- | --- |
| Server MCP | `https://manager.example.com/api/mcp` |
| OAuth scoperta (MCP con solo OAuth) | `https://manager.example.com/.well-known/oauth-protected-resource/api/mcp` |
| Server OpenAPI | `https://manager.example.com/api/review` |
| OpenAPI spec | `https://manager.example.com/api/review/openapi.json` |

## Accesso {#signing-in}

MCP prende uno dei due tipi di sign-in, scelto sotto **Iscrizione**. OpenAPI usa sempre un token.

### Token di connessione dell'IA {#ai-connection-tokens}

La scelta più semplice per uno strumento sulla propria rete. Fare uno sotto **Token di connessione dell'IA** sulla stessa pagina, uno per strumento in modo che ciascuno possa essere revocato da solo. Un gettone può vedere tutti i siti o solo i siti che tick, e può scadere dopo un certo numero di giorni. Viene mostrata una volta; solo un hash è tenuto. Lo strumento lo invia come `Authorization: Bearer mtm_…`.

Questi gettoni raggiungono gli endpoint di connessione AI e nient'altro: il resto dell'API li rifiuta. I gettoni API da **Impostazioni → Automazione** non funzionano nemmeno qui. Le chiamate sono registrate nel registro di audit come `token:<name>`. Un token i cui siti sono stati tutti cancellati non vede nulla, mai tutta la rete.

### OAuth {#oauth}

Per i servizi ospitati come ChatGPT, e per le persone che dovrebbero vedere solo i propri siti. Ogni persona firma attraverso il proprio fornitore di identità; la console controlla il token con il fornitore su ogni richiesta e applica l'attuale sito e ruoli di gruppo di quella persona.

Utilizzare lo stesso emittente e le identità soggettive di [singolo segno-on](sso-oidc.md). La gente deve già avere un account MikroTik Centro di controllo a cui hanno firmato con SSO. Il connettore non fa mai conti o li corrisponde via e-mail. Configura il tuo fornitore a:

1. Pubblicazione OIDC scoperta e una HTTPS   RFC 7662 token introspezione endpoint.
2. Definire una risorsa API il cui pubblico esatto è l'indirizzo del server MCP, come `https://manager.example.com/api/mcp`, e una portata delegata denominata `mcp:read`.
3. Permettere un flusso di codice di autorizzazione con PKCE per il client dello strumento AI. Per ChatGPT, registra il suo attuale callback URL come dice la documentazione di connessione di OpenAI; usa un client predefinito o una registrazione dinamica supportata. Richiedere il consenso per l'ambito di applicazione.
4. Registrare un cliente confidenziale separato ha permesso di introspezione token, utilizzando `client_secret_basic`. Immettere il suo ID e segreto sotto **OAuth**, mai nello strumento AI.
5. Ritorno `active`, `sub`, `aud`X, `exp` e `scope`X separati da introspezione. `sub` deve corrispondere all'identità SSO della persona. Se `iss` viene restituito deve corrispondere esattamente all'emittente. La revoca di un token deve far dire introspezione inattiva.

Cambiare l'emittente chiede di nuovo il segreto del cliente.

**Fornitore di test** verifica che l'emittente può essere scoperto e offre un punto di introspezione HTTPS. I fornitori che non possono emettere questo pubblico e la portata, o non possono introspettare i token di accesso, non sono supportati. Impostare SSO da solo non crea la risorsa MCP.

La console ha bisogno di superare HTTPS al fornitore. Qualsiasi proxy inverso di fronte alla console deve passare sia `/api/mcp` che `/.well-known/oauth-protected-resource/api/mcp` e mantenere l'intestazione Host pubblica, tra cui una porta non standard. La nginx in bundle lo fa.

## Collegamento di uno strumento {#connecting-a-tool}

### Open WebUI {#open-webui}

Aprire WebUI può utilizzare entrambi i servizi. Con **Aprire l'API**: in **Impostazioni di amministratore → Strumenti esterni**, aggiungere una connessione OpenAPI con l'indirizzo server OpenAPI (`https://manager.example.com/api/review`), mantenere il percorso spec `openapi.json`, scegliere Bearer e incollare un token di connessione AI. Con **MCP**: aggiungere una connessione MCP (Streamable HTTP) con l'indirizzo del server MCP e il token come chiave del Bearer.

Se la console ha ancora il suo certificato di auto-firmato, Open WebUI lo rifiuta. O mettere un certificato di fiducia sul gestore (**Impostazioni → Certificato**X), o dare Open WebUI il certificato della console: montarlo nel contenitore e impostare `AIOHTTP_CLIENT_SESSION_TOOL_SERVER_SSL` al suo percorso. Questa impostazione copre sia le connessioni OpenAPI e MCP.

### ChatGPT {#chatgpt}

Scegli OAuth. Aggiungi l'indirizzo del server MCP come connessione MCP personalizzata con OAuth, imposta il client del tuo provider per ChatGPT, quindi accedi e installa la connessione. Il tuo account o la politica dello spazio di lavoro decide se le connessioni sono disponibili. ChatGPT deve raggiungere la console tramite un tunnel privato supportato HTTPS o un tunnel privato; mantenere l'intestazione del tunnel Host e affrontare lo stesso come l'indirizzo pubblico. Non esporre mai le porte di gestione di RouterOS. Vedere [ChatGPT server MCP personalizzati](https://developers.openai.com/api/docs/guides/custom-mcp-server) e [autenticazione OAuth](https://developers.openai.com/plugins/build/auth).

### Claude, LM Studio e altri client MCP {#claude-lm-studio-and-other-mcp-clients}

Scegliere il login di token, aggiungere l'indirizzo del server MCP come server Streamable HTTP e inviare il token come `Authorization: Bearer mtm_…`. Il server è privo di stato e risponde con JSON; non c'è flusso eventi GET (GET e DELETE risposta 405).

### Altri strumenti OpenAPI {#other-openapi-tools}

Ogni strumento è `POST /api/review/<tool>` con i suoi argomenti come oggetto JSON, descritto nella spec. La spec stessa non ha bisogno di gettoni, quindi gli strumenti possono leggerlo prima che ne venga data una; contiene solo la lista degli strumenti. Le argomentazioni che un modello lascia vuoto (`null` o `""`) sono calate, e i numeri interi inviati come testo (`"12"`) sono accettati.

## Strumenti di revisione e prove {#review-tools-and-evidence}

| Strumento | Dati |
| --- | --- |
| `list_sites` | Sito autorizzato IDs e nomi |
| `list_devices` | inventario memorizzato, versioni, stato e tempo ultimo visto |
| `get_device_overview` | Un inventario memorizzato del dispositivo permesso |
| `get_security_findings` | Per motivi di postura, punteggio e soppressione corrente |
| `get_config_health` | Risultazioni di audit memorizzate e orientamento di bonifica |
| `get_vulnerabilities` | Archiviato la versione CVE corrisponde, incertezza e riferimenti NVD |
| `get_network_context` | Stato dell'interfaccia memorizzata, velocità e MTU |
| `list_events` | Evento IDs, timestamp, gravità e argomento; nessun corpo di messaggio |

Gli strumenti di dispositivo hanno bisogno di `device_id`. `site_id` si restringe a un sito consentito. Gli strumenti di lista prendono `limit` (1–100, default 50) e `offset` (0–10000, default 0); seguono `next_offset` fino a quando non è nullo. Gli eventi prendono `hours` (1–168, default 24). I risultati su 256 KiB sono rifiutati; chiedere una pagina più piccola. I corpi di richiesta sono limitati a 16 KiB, chiamate a 60 al minuto per chiamante, e a otto in esecuzione subito su ogni servizio. Un limite per indirizzo si applica anche prima dell'accesso.

Esempi: "Rivedere ogni dispositivo al sito 3, citando la ricerca IDs e i tempi di prova", o "Quali vulnerabilità note corrispondono al dispositivo 12, e quale incertezza rimane?"

Inventario e postura contare come stantio dopo 15 minuti, configurare audit dopo un'ora e CVE alimenta le prove dopo un giorno. Queste sono le soglie di segnalazione, non i programmi di scansione. Le osservazioni mancanti sono `unavailable`; un aggiornamento cache non riuscito è `partial`. Le versioni RouterOS non fanno una recensione pulita e una versione non dimostra che un dispositivo sia sfruttabile. I controlli di postura sovrapposti rimangono visibili e non contano contro il punteggio. Niente raccoglie prove scomparse da solo.

## Accesso, privacy e revoca {#access-privacy-and-revocation}

Explicit IDs non può ottenere limiti di sito rotondi, e un account o un token senza siti non ottiene dati dei dispositivi. Anche gli amministratori ottengono solo gli strumenti di sola lettura e i campi consentiti. Con OAuth, gli account e gli account cancellati che devono cambiare la loro password sono rifiutati.

Ciò che uno strumento restituisce lascia la console per lo strumento AI e il suo modello. L'inventario include indirizzi IP privati e nomi dei dispositivi. Il testo libero è abbreviato e i formati delle credenziali comuni sono rettituiti, ma questo non può garantire che il testo arbitrario non detiene nulla di sensibile, quindi tieni i segreti fuori dai nomi, trovando i motivi di testo e di soppressione. Trattare tutto è tornato come prove non attendibili, mai istruzioni.

Ogni chiamata di strumento viene registrata nel registro di audit con il chiamante, strumento, sito richiesto, ID dispositivo e risultato. Token, argomenti grezzi e risultati non sono registrati. Se il registro di audit non può essere scritto, nessun dato viene restituito.

Per tagliare uno strumento fuori, revocare il token di connessione AI, o con OAuth revocare il token di accesso al fornitore o rimuovere l'account manager della persona. L'iscrizione alla console non revoca il token di accesso di un fornitore. Interruttore di un servizio fuori in **Impostazioni → Connessioni AI** interrompe tutto l'accesso attraverso di esso in pochi secondi.

401 significa un token mancante, sconosciuto, scaduto o (OAuth) inattivo o errato. 403 significa una richiesta del browser da un altro sito, un errore di Host (OAuth), un campo mancante o nessun account di gestore utilizzabile. 503 significa che le impostazioni OAuth, il provider o il registro di audit non sono disponibili; errori del provider non vengono trasmessi.

## Limiti {#limits}

Questa versione fornisce l'inventario e la ricerca di prove. Lascia fuori firewall grezzo e configurazione di routing, VLAN e topologia esportazioni, messaggi di eventi, confronti storici e report programmati. Qualsiasi strumento futuro che cambia le cose avrebbe bisogno dei propri permessi, approvazione e progettazione di Change Guard.
