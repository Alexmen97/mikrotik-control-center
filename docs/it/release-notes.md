# MikroTik Control Center

## v1.0.2

- **Accesso limitato ai siti autorizzati.** La console nasconde i nomi dei dispositivi di altri siti nei client RADIUS, nei server dei pacchetti, negli avvisi di disconnessione PPP e Wi-Fi, in MLAG, nell'utilizzo dei canali Wi-Fi, nella dashboard e nei controlli di integrità della configurazione. Per i client RADIUS e gli avvisi PPP, a parità di indirizzo la console cerca prima nel sito corrente.
- **Aggiornamenti in tempo reale.** La libreria `ws` 8.23.4 corregge due problemi che potevano esaurire la memoria del server o interromperne il funzionamento.
- **Firmware.** Per i dispositivi che scaricano i pacchetti del mirror in RAM, la console riserva il 15% della memoria totale, con un minimo di 16 MB.
- **Sicurezza RouterOS.** Ogni ora la console verifica se mancano le note di rilascio del ramo in uso e le recupera per riconoscere le vulnerabilità già corrette.

L'aggiornamento non richiede migrazioni del database. Le correzioni provengono da [MikroTik Manager 1.1.51–1.1.54](https://github.com/2GT-Media-Group-LLC/mikrotik-manager/compare/d75a47a7...a37f9a36).

## v1.0.1

- **Una modifica alla volta anche dopo una disconnessione.** Se chiudi la scheda o scade il tempo di attesa, il server mantiene il blocco del dispositivo fino al termine dell'operazione. Così evita modifiche simultanee e il rischio che il dispositivo resti occupato per altri dieci minuti.
- **Più tempo per completare le modifiche.** Le richieste di modifica attendono fino a quattro minuti per impostazione predefinita. Per le letture e l'accesso il limite resta di 30 secondi. Se una richiesta specifica un limite diverso, prevale quello.
- **Avviso nel monitoraggio del firewall.** Se la console non riceve risposta, attendi un minuto e aggiorna la pagina per verificare lo stato della regola prima di riprovare.

L'aggiornamento non richiede migrazioni del database. Le correzioni provengono da [MikroTik Manager 1.1.50](https://github.com/2GT-Media-Group-LLC/mikrotik-manager/releases/tag/v1.1.50).

## v1.0.0

Modificato il 29 dicembre 2026 da Alessandro Striano.

- L'accesso tramite l'API legacy di RouterOS ora si completa anche quando la richiesta di autenticazione arriva nel primo messaggio di completamento.
- Sono disponibili le immagini del backend e di Nginx per Linux AMD64 e ARM64. L'immagine Nginx include l'interfaccia web.
- Inizia la serie 1.0.0. Il ripristino rifiuta i backup della piattaforma creati con versioni successive.

[Versione e istruzioni di installazione](https://github.com/Alexmen97/mikrotik-control-center/releases/tag/v1.0.0)
