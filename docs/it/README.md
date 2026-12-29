# Documentazione di MikroTik Control Center

Queste guide sono rivolte a chi usa già la piattaforma. Per installarla, consulta il [README del progetto](https://github.com/Alexmen97/mikrotik-control-center/blob/main/README.md).

| Guida | Argomenti |
|---|---|
| [Note di rilascio](release-notes.md) | Novità e compatibilità |
| [Configurazione](configuration.md) | Variabili d'ambiente, gestione dei segreti e rotazione delle chiavi |
| [Dispositivi](devices.md) | Elenco, schede, porte, VLAN e strumenti per ogni dispositivo |
| [Client](clients.md) | Origine dei dati, identificazione, cronologia e client per porta |
| [Topologia](topology.md) | Rilevamento dei collegamenti, spanning tree, client, nodi personalizzati e collegamenti manuali |
| [Analisi del traffico](traffic.md) | Raccolta NetFlow, principali sorgenti di traffico, distribuzione per applicazione e conservazione dei dati |
| [Log del firewall](firewall-events.md) | Eventi strutturati di RouterOS e monitoraggio per regola |
| [Sessioni](sessions.md) | Connessioni NetFlow, client, server, NAT, byte per direzione e motivo di chiusura |
| [Reti wireless](wireless.md) | Radio, SSID, stato RF, bande, access point non autorizzati e Wi-Fi per gli ospiti |
| [Allineamento delle antenne](antenna-aligner.md) | Sistemi wireless, segnale in tempo reale alle due estremità di un collegamento PTP e segnale acustico |
| [Servizi di rete](network-services.md) | DHCP, DNS, NTP, WireGuard, routing, tunnel, PPP, MLAG, Netinstall, log, rilevamento e SNMP |
| [Adozione dei dispositivi](adoption.md) | Aggiunta di dispositivi già configurati e configurazione dei dispositivi alle impostazioni di fabbrica |
| [Siti](sites.md) | Raggruppamento dei dispositivi, cambio di sito e ambito delle impostazioni |
| [Change Guard e integrità della configurazione](change-guard.md) | Funzionamento, impostazioni e intervento delle protezioni |
| [Sicurezza](security.md) | Stato del firewall, certificati e vulnerabilità note (CVE) delle versioni di RouterOS in uso |
| [Avvisi](alerting.md) | Regole, canali di notifica, webhook, rapporti programmati e finestre di manutenzione |
| [Accesso unico (OIDC)](sso-oidc.md) | Provider di identità, associazione dei gruppi ai ruoli e accesso di emergenza |
| [CAPsMAN](capsman.md) | Gestione centralizzata degli access point e limiti attuali |
| [User Manager](user-manager.md) | Server RADIUS di RouterOS, sessioni, utenti, gruppi, attributi e chiusura di sessioni bloccate |
| [Rete cellulare (LTE)](cellular.md) | Segnale, operatori, cambio di cella e SMS per il ripristino della soglia dati |
| [Chiavi SSH](ssh-keys.md) | Chiavi per dispositivo, rotazione e conseguenze dell'installazione |
| [Host intermedi SSH](jump-hosts.md) | Accesso tramite un router intermedio e gestione delle interruzioni |
| [Comandi in blocco](commands.md) | Esecuzione di comandi su gruppi di dispositivi |
| [Aggiornamenti del firmware](firmware.md) | Aggiornamenti per gruppi, fasi e impatto delle operazioni simultanee |
| [Backup](backups.md) | Ricerca, lettura, confronto ed eliminazione dei backup delle configurazioni |
| [Backup di MikroTik Control Center](platform-backup.md) | Pianificazione, destinazioni e ripristino della console |
| [Certificati dei dispositivi](certificates.md) | CA della console, emissione e rinnovo, attendibilità della CA e proxy inverso |
| [Polling e scalabilità](scaling.md) | Stato del servizio di polling, capacità disponibile, ottimizzazione e smaltimento della coda |
| [API e automazione](api.md) | Token, autenticazione e controllo tramite script |
| [Connessioni IA](ai-connections.md) | Consultazione in sola lettura tramite MCP o OpenAPI con un token o un provider di identità |
| [Architettura](architecture.md) | Struttura del sistema per chi contribuisce al progetto |

## Convenzioni {#conventions-used-here}

- Le **impostazioni dell'interfaccia** sono salvate nel database e si applicano senza riavvio.
- Le **variabili d'ambiente** si trovano in `.env`. Per applicare le modifiche riavvia il container.
- Le operazioni in *sola lettura* non modificano i dispositivi.

## A quale versione si riferisce la guida? {#which-version-is-this}

La versione è indicata nell'intestazione. Se la guida differisce dall'interfaccia, verifica che la versione installata coincida con quella selezionata.
