# Accesso unico (OIDC) {#single-sign-on-oidc}

[← Indice della documentazione](README.md)

Puoi usare qualsiasi provider conforme a OpenID Connect, tra cui Microsoft Entra ID, Okta, Google Workspace, Keycloak e Authentik.

La piattaforma usa il flusso con codice di autorizzazione e PKCE. Il server convalida il token ID verificando la firma tramite JWKS e i campi `iss`, `aud`, `exp` e `nonce`. Poi crea una sessione standard, come per gli utenti locali.

**La configurazione avviene nell'interfaccia** senza variabili d'ambiente o nuova distribuzione. La piattaforma conserva il segreto del client in forma cifrata.

## 1. Registrare l'applicazione con il vostro fornitore {#1-register-the-application-with-your-provider}

Creare una OIDC/OAuth **applicazione web** e nota:

- **URL del provider** — la base che serve `/.well-known/openid-configuration`
- **ID cliente**
- **Segreto del cliente** — facoltativo; client pubblici senza lavoro segreto tramite PKCE. Cambiare l'emittente lo chiede di nuovo, quindi un segreto salvato non viene mai inviato a un altro fornitore

Impostare il redirect / callback URI a:

```
https://<your-host>/api/auth/oidc/callback
```

Il valore esatto è mostrato nel pannello delle impostazioni, che vale la pena copiare da piuttosto che digitare.

## 2. Configurarlo nell'app {#2-configure-it-in-the-app}

Come amministratore, vai a **Impostazioni → SSO / OIDC**.

| Campo di applicazione | Oggetto |
|---|---|
| **URL del provider** | La base del tuo fornitore URL. **Prova di scoperta** deve essere l'emittente i nomi del fornitore nel suo documento di scoperta; un slash trailing in entrambi i modi non importa, e il pieno `/.well-known/openid-configuration`   URL funziona anche. |
| **ID client / Segreto** | Dal punto 1. Il segreto è solo di scrittura — lasciare vuoto per mantenere quello esistente. |
| **Uscite** | Predefinito `openid profile email`. Aggiungere un campo di applicazione di gruppi se il vostro IdP ha bisogno di uno per emettere l'appartenenza di gruppo. |
| **Nome utente** | Predefinito `preferred_username` |
| **Richiesta di email** | Predefinito `email` |
| **Reclamazioni di gruppi** | Predefinito `groups` |
| **Gruppo → mappatura del ruolo** | Mappa I gruppi IdP per admin / operatore / viewer, ad esempio `net-admins → admin`. |
| **Ruolo predefinito** | Per gli utenti che non corrispondono a mappatura. **Visualizzatore**. |
| **Autoprovvisione** | Creare un utente locale automaticamente sul primo accesso. |
| **Link tramite e-mail verificata** | Attaccare un'identità SSO a un account locale esistente quando l'IDP `email_verified` corrisponde. |
| **Domini e-mail consentiti** | Elenco di permessi facoltativo che limita chi può firmare. |
| **Base pubblica URL** | Pin il redirect URI quando il vostro esterno URL differisce da quello che il backend vede. |
| **Etichetta del pulsante** | Testo sul pulsante di accesso, ad esempio "Sign in with Okta". |

Abilita e salva. Nella pagina di login viene visualizzato un pulsante **Accedi con SSO**.

## Comportamento e sicurezza {#behaviour-and-safety}

**Fornitura e collegamento.** Prima firma-in crea un utente quando l'auto-provisione è attiva, o i collegamenti a un account locale esistente quando `email_verified` corrisponde — nessun account duplicato. Gli utenti SSO non hanno password locale e sono etichettati con un badge **SSO** sotto gli utenti & Roles.

**I ruoli sono risolti lato server** ad ogni segnale. Con una mappatura di gruppo configurata, il provider di identità decide: un ruolo dell'utente è quello a cui i loro gruppi mappano, o il ruolo predefinito se nessuno lo fa, in modo da rimuovere qualcuno dal gruppo di amministrazione prende effetto al loro prossimo accesso. L'unica eccezione è l'ultimo account di amministrazione, che non è mai stato demolito, quindi un provider di cattiva configurazione non può lasciare l'installazione senza amministratore. Senza mappatura di gruppo configurata, i ruoli sono gestiti qui sotto Utenti e ruoli e SSO non li cambia mai. (Prima di 0.24.50 un utente ha mantenuto un ruolo mappato dopo aver lasciato il gruppo.)

**I domini e-mail consentiti hanno bisogno di un'e-mail verificata.** Un nuovo utente viene ammesso da dominio solo quando il provider dice che l'indirizzo è verificato (`email_verified: true`). Un indirizzo non verificato è quello che l'utente ha digitato, in modo da non poter garantire per un dominio. Alcuni provider, Microsoft Entra ID tra di loro, non inviare `email_verified`; lì, ammettere gli utenti con una mappatura di gruppo invece di un elenco di dominio. Gli utenti già collegati alla loro identità SSO non sono interessati.

**L'accesso è legato al browser.** Avviare un sign-in imposta un cookie di breve durata che solo gli endpoint SSO ricevono, e il sign-in può essere finito solo nel browser che lo tiene. Il reindirizzamento del fornitore riporta un codice una volta, non una sessione; l'app lo scambia per la sessione immediatamente e lo rimuove dalla barra degli indirizzi. Quindi un link di accesso non può essere utilizzato per accedere a qualcun altro sul tuo account, e nessun token di sessione è lasciato nella cronologia del browser. Un sign-in iniziato prima che un amministratore giri SSO off viene rifiutato quando ritorna.

**Quando il segnale fallisce.** La pagina di login mostra un breve motivo. Il log backend ha quello completo, a partire da `[OIDC] sign-in failed:`, incluso l'errore del provider in cui ha dato uno (ad esempio `invalid_client` per un segreto client sbagliato).

**Occhiali da rottura.** Nome utente locale e password di accesso soggiorni disponibili a meno che non si spenga (sotto). L'amministratore locale semenzato può sempre entrare, anche se l'IDP è configurato male, scaduto, o non raggiungibile. Non eliminare l'account.

**SSO-solo segno-in.** Set `PASSWORD_LOGIN=false` in `.env` e riavviare per rendere SSO l'unico modo in cui. La pagina di login poi mostra solo il pulsante SSO, e la password di accesso, le modifiche di password e la configurazione di due fattori sono rifiutati; **Il mio account** scompare da Impostazioni. I gettoni API continuano a funzionare. Ci vuole solo l'effetto mentre SSO è configurato, quindi un errore di battitura non può bloccare tutti. Se SSO si rompe, impostare `PASSWORD_LOGIN=true`X, riavviare, e firmare con l'amministratore locale: cioè il vetro di rottura, e nulla all'interno dell'app può spegnerlo.

**Spegnere SSO mentre si firma attraverso di esso.** Un amministratore firmato attraverso SSO non ha password locale, quindi l'applicazione rifiuta di disattivare SSO, o di indicarlo a un fornitore diverso, da quella sessione: li chiuderebbe al loro prossimo accesso. Fai quel cambiamento da un account di amministrazione locale.

**Dietro un proxy inverso.** Il redirect URI è derivato dall'host e dallo schema della richiesta. Dietro un proxy impostato come in [Dietro un proxy inverso](configuration.md#behind-a-reverse-proxy) che è il vostro esterno URL. Se differisce ancora (un tunnel, un proxy che riscrive l'host), impostare **Base pubblica URL** per pin esso, o il provider respingerà il callback.
