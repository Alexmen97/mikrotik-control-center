# API e automazione {#api-and-automation}

[← Indice della documentazione](README.md)

Il web UI è un cliente della stessa REST API è possibile guidare da soli. Tutto ciò che l'interfaccia fa è disponibile per uno script.

## Token Scoped API {#scoped-api-tokens}

Token di emissione sotto **Impostazioni → Automazione**.

- Prefisso `mtm_…`, con portata **Leggi il testo** o **Scrivi un commento** e una scadenza facoltativa
- Shown **una volta sola** sulla creazione, soltanto SHA -256 hash è memorizzato
- Mapped sul modello di ruolo: nessun token può eseguire azioni di amministratore o gestire altri gettoni, indipendentemente dalla portata

```bash
curl -sk https://manager.example.com/api/devices \
  -H "Authorization: Bearer mtm_your_token_here"
```

Un token con portata `read` viene respinto su qualsiasi richiesta mutante, quindi un'integrazione di monitoraggio non può cambiare la rete anche se il token perde. Viene anche rifiutato su richieste che rendono un dispositivo fare qualcosa, come un controllo del firmware o una scansione wireless, e ottiene i segreti del dispositivo mascherato (vedi sotto).

### Che accesso solo in lettura può vedere {#what-read-only-access-can-see}

Gli spettatori e i token `read` vedono la configurazione, ma non i segreti all'interno. Le chiavi Wi-Fi, le chiavi private WireGuard, le comunità SNMP e le password degli utenti hotspot ritornano come `••••••••`, così come Slack e Discord webhook URLs per tutti. Gli operatori e gli amministratori ottengono i valori reali, perché i moduli di modifica ne hanno bisogno.

## Autenticazione sessione {#session-authentication}

L'UI autentica con una JWT ottenuta da `/api/auth/login`, a scelta seguita da `/api/auth/totp/verify` quando due fattori sono abilitati. I gettoni sono credenziali del portatore e vengono inviati nella stessa intestazione `Authorization`. Il token di breve durata `/login` restituisce mentre in attesa del codice a due fattori funziona solo per `/api/auth/totp/verify`; non è una sessione. Un account ottiene 5 codici errati per 15 minuti, da qualsiasi indirizzo, e ogni segno di codice in una sola volta; prima 1.0.1 solo il limite di per-indirizzo applicato.

Impostare nuovamente due fattori (`/api/auth/totp/setup`) non tocca l'autenticazione in uso: il nuovo segreto lo sostituisce solo quando `/api/auth/totp/confirm` accetta un codice da esso. Prima della configurazione di inizio 0.24.50 e l'abbandono bloccato l'utente fuori.

Per lo scripting, preferi un token API — è oggetto, revocabile, e non influenzato da modifiche di password o 2FA.

## Punti finali che vale la pena conoscere {#endpoints-worth-knowing}

| Punto di arrivo | Oggetto |
|---|---|
| `GET /api/devices` | Inventario dei dispositivi con stato, modello, versioni e seriali |
| `POST /api/devices/:id/sync` | Forzare una collezione completa immediata per un dispositivo |
| `GET /api/devices/:id/management-path` | Come la console raggiunge un dispositivo, con la ragione di ogni hop |
| `POST /api/devices/:id/preflight` | Analizzare un cambiamento **senza applicarlo** |
| `POST /api/devices/:id/change-guard/check` | Può questo braccio dispositivo auto-revertire ora? (`ready`, `reason`) |
| `POST /api/devices/:id/change-guard/probe` | Segnala quali meccanismi di sicurezza il dispositivo supporta |
| `GET /api/devices/:id/config-health` | Ultimi risultati dell'audit permanente |
| `POST /api/devices/:id/check-api` | Per un dispositivo aggiunto tramite SSH solo: l'API risponde ora? Se così diventa un dispositivo ordinario (`api: true`); altrimenti `reason`X dice perché |
| `GET /api/devices/:id/l3hw` | Stato di scarico dell'hardware L3, instradato VLAN e contatori di chip ( `supported: false` su dispositivi senza chip capace) |
| `PUT /api/devices/:id/l3hw` | Spegnere il caricamento su o fuori (`{"enabled": true}`X) sotto Change Guard; restituisce 409 con `needs_acknowledgement` quando le regole in avanti o NAT sarebbero bypassate, quindi rivendere con `"acknowledge_firewall": true` |
| `GET /api/topology` | Grafico di dispositivi, collegamenti, nodi esterni e identificatori diffidenti |
| `POST /api/operations/backup-all` | Torna su ogni dispositivo online in ambito, alcuni alla volta. Risposte quando tutto è fatto con `total` e `results` ( `id`, `name`, `ok`, `error` ), che può richiedere minuti. Con `{"background": true}` risponde `202` subito con una `run_id` |
| `GET /api/operations/backup-all/:runId` | Un percorso di sfondo è iniziato: `running`, `done` e `total`, e `results` una volta che finisce. |
| `GET /api/operations/insights` | Il cruscotto è "cose da gestire" |
| `GET /api/sites` | Siti con conta dispositivi (vedere [Siti](sites.md)) |
| `GET /api/metrics/resources/latest` | Nuovo CPU e punto di memoria per dispositivo: `{"devices": {"<deviceId>": {"cpu_load", "memory_used", "memory_total", "time"}}}`. `cpu_load` è una percentuale, la memoria è in byte, `time` è ISO 8601. Dispositivi senza punto negli ultimi 15 minuti sono omessi. `503` se il database delle metriche non può essere letto. |
| `GET /api/metrics/interfaces/latest` | Nuovi contatori byte per dispositivo e interfaccia: `{"devices": {"<deviceId>": {"<interface>": {"rx_bytes", "tx_bytes", "time"}}}}`. Vedi [Contatori di interfaccia](#interface-counters). Ritorna `503` se il database metriche non può essere letto. |

### Contatori di interfaccia {#interface-counters}

`rx_bytes` e `tx_bytes` da `/api/metrics/interfaces/latest` sono il router **contatori cumulativi** (`rx-byte` / `tx-byte`X da `/interface/print stats`X), non per-interval deltas. Essi crescono solo e si resettano a zero quando il dispositivo si riavvia o l'interfaccia è ricreata. Ogni valore è il campione più recente negli ultimi 15 minuti, e `time` è quando il campione è stato raccolto.

Per ottenere un tasso, sondare il punto finale, mantenere il precedente `rx_bytes` e `time` per ogni interfaccia, e calcolare `(rx_now - rx_prev) / seconds_between_times`. Prendere l'intervallo dai due valori `time`, non da quando si è inquinato, e se il contatore è andato giù trattarlo come un reset e scartare quell'intervallo. Multiply di 8 per bit al secondo.

### Scopando una richiesta a un sito {#scoping-a-request-to-one-site}

Gli endpoint della collezione accettano un intestazione `X-Site-Id` (o `?site_id=`) che limita la risposta ai dispositivi in quel sito:

```bash
curl -H "Authorization: Bearer $TOKEN" -H "X-Site-Id: 2" \
     https://mtm.example.com/api/devices
```

**Ometterlo significa non appariscente**, restituire l'intera rete esattamente come prima che i siti esistessero — gli script esistenti e i gettoni non hanno bisogno di modifiche. I endpoint per dispositivo (`/api/devices/:id/...`) sono già oggetto del dispositivo stesso e ignorano l'intestazione.

Una cosa da sapere se si crea dispositivi tramite l'API: un dispositivo si unisce al sito la richiesta è stata portata a, rientrando nel sito predefinito. Un dispositivo che appartiene a nessun sito è invisibile ogni volta che un sito è selezionato, quindi questo è impostato piuttosto che lasciato nullo.

`preflight` è l'utile per l'automazione: restituisce lo stesso verdetto che mostra l'interfaccia utente, in modo che una pipeline può rifiutare il proprio cambiamento prima di toccare il dispositivo. Vedi [Cambia la guardia](change-guard.md#lockout-prediction).

## Applicare una modifica protetta da uno script {#applying-a-guarded-change-from-a-script}

Gli endpoint controllati ritornano **409** con `lockout: true` e un verdetto quando si prevede un cambiamento per la gestione dei dati. Per procedere comunque, si rivende con `confirm_lockout: true` — il cambiamento poi corre sotto Change Guard, quindi un errore si riprende ancora.

```bash
# Refused, with an explanation
curl -sk -X PUT https://manager.example.com/api/devices/8/ports/ether1/vlan \
  -H "Authorization: Bearer mtm_…" -H 'Content-Type: application/json' \
  -d '{"pvid":99,"tagged_vlans":[],"untagged_vlans":[99]}'

# Accepted, relying on auto-revert
curl -sk -X PUT https://manager.example.com/api/devices/8/ports/ether1/vlan \
  -H "Authorization: Bearer mtm_…" -H 'Content-Type: application/json' \
  -d '{"pvid":99,"tagged_vlans":[],"untagged_vlans":[99],"confirm_lockout":true}'
```

Un override confermato richiede un auto-ritorno. Se il dispositivo non può bracciolo, la richiesta non funziona con **422** e `code: "guard_required"`, e nulla viene applicato. Lo stesso vale quando la previsione ha contrassegnato un avviso o non ha potuto leggere il dispositivo.

Per una DELETE, che non ha corpo, inviare `?confirm_lockout=true` invece.

Scrive a un dispositivo eseguire uno alla volta. Mentre un altro cambiamento allo stesso dispositivo viene applicato o verificato, una scrittura restituisce **409** con `code: "device_busy"`; riprovare dopo pochi secondi. Viene detto a parte un blocco di `code`, e un blocco porta sempre `lockout: true`.

`POST /api/devices/:id/routing` prende `dst_address`, `gateway`, opzionale `distance`, `comment` e `routing_table`. `routing_table`X deve essere una tabella che esiste sul dispositivo (`/routing/table`X); ometterlo per la tavola `main`. Le righe `GET /api/devices/:id/routing` includono `routing-table`, `vrf-interface`X e `type`X.

Firewall, NAT, elenco degli indirizzi, routing e WireGuard scrive restituire un breve `message` e il `guard` blocco piuttosto che la tabella aggiornata; leggere di nuovo la tabella con l'abbinamento GET.

Un cambiamento custodito di successo restituisce un blocco `guard` che descrive ciò che è successo: `confirmed`, `auto_reverting`, un `unprotected_reason` quando un cambiamento di routine è andato senza la rete di sicurezza, o `revert_may_fire_at` quando il cambiamento è stato mantenuto, ma la sua riverte non poteva essere confermato rimosso. Controllalo piuttosto che contare sullo stato HTTP da solo.

I Ripristini (`POST /api/backups/:id/restore`X, e il rollback di storia di conflitto) restituiscono un `status` di `applied`, `reverting`X, `nothing_applied` o `partial`, con una `message`. Gli ultimi due sono arrivati con HTTP 422, più `failedLine` e `error` dicendo dove RouterOS si è fermato. Vedi [Backup → Restauro](backups.md#restoring).

## Anteprima di una modifica {#previewing-a-change}

Invia una richiesta di modifica con l'intestazione `X-Preview-Changes: 1` per vedere cosa farebbe senza applicarla. Questo è ciò che il pulsante [Cambiamenti di recensione](change-guard.md#reviewing-a-change-before-applying-it) utilizza. La richiesta viene validata e viene eseguita contro il dispositivo live come al solito, ma nessuna scrittura RouterOS viene inviata e nulla viene salvato. La risposta è:

```json
{
  "preview": {
    "steps": [
      {
        "action": "set",
        "path": "/ip/dns",
        "host": "192.168.0.51",
        "params": { "servers": "1.1.1.1,9.9.9.9" },
        "target": { "servers": "172.24.1.15,172.24.1.16", "allow-remote-requests": "false" },
        "changes": [{ "field": "servers", "from": "172.24.1.15,172.24.1.16", "to": "1.1.1.1,9.9.9.9" }],
        "unchanged": [],
        "cli": "/ip dns set servers=1.1.1.1,9.9.9.9"
      }
    ],
    "verdict": null
  }
}
```

`verdict` porta la previsione di blocco di Change Guard per i cambiamenti che analizza, tra cui una `critical`, che un'anteprima riporta piuttosto che rifiutarsi. I segreti ritornano come `(hidden)`. Una richiesta non valida restituisce il suo solito errore. Richieste che non possono essere previste, perché agiscono piuttosto che configurare (riavviare, scaricare, strumenti) o non passare attraverso il RouterOS API, restituire 400 con `code: "preview_unsupported"`.

```bash
curl -sk -X PUT 'https://manager.example.com/api/network-services/dns?deviceId=8' \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -H 'X-Preview-Changes: 1' \
  -d '{"servers":["1.1.1.1","9.9.9.9"]}'
```

## Webhooks {#webhooks}

Per spinta piuttosto che sondaggio, vedere [Alerting → webhook in uscita](alerting.md#outbound-webhooks). Le consegne sono HMAC-SHA256 firmate e rispettano le regole di allarme, i rinfreschi e le finestre di manutenzione.
