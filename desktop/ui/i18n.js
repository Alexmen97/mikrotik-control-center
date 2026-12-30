'use strict';

// Only product labels are registered. User names, inventory fields, server
// responses and input values are deliberately outside the translation table.
function tr(italian, english) {
  return document.documentElement.lang === 'en' ? english : italian;
}

const i18n = (() => {
  const english = new Map([
    ['Lingua', 'Language'],
    ['Accedi alla console', 'Sign in to the console'],
    ['Dopo l’accesso l’app ricorderà il server su questo computer.', 'The app will remember this server after you sign in.'],
    ['Indirizzo del server', 'Server address'],
    ['Dimentica server', 'Forget server'],
    ['Rimuovi il server, l’impronta e le credenziali salvate', 'Remove the saved server, fingerprint and credentials'],
    ['Usa certificato locale', 'Use local certificate'],
    ['Nome utente', 'Username'],
    ['Mostra', 'Show'], ['Nascondi', 'Hide'], ['Cambia', 'Change'],
    ['Password salvata', 'Saved password'],
    ['Ricorda nome utente e password', 'Remember username and password'],
    ['Accedi automaticamente all’avvio', 'Sign in automatically at startup'],
    ['Richiede il salvataggio di nome utente e password', 'Requires a saved username and password'],
    ['Codice a 6 cifre', '6-digit code'],
    ['Accedi', 'Sign in'], ['Torna all’accesso', 'Back to sign-in'],
    ['Esplora la demo offline', 'Explore the offline demo'],
    ['Chiudi anteprima', 'Close preview'], ['Riduci a icona', 'Minimise'], ['Ingrandisci o ripristina', 'Maximise or restore'],
    ['Nascondi barra laterale', 'Hide sidebar'], ['Mostra barra laterale', 'Show sidebar'],
    ['Sezioni', 'Sections'], ['Impostazioni', 'Settings'], ['Eventi', 'Events'],
    ['Cerca', 'Search'], ['Cerca dispositivi, client o sezioni', 'Search devices, clients or sections'],
    ['Aggiorna dati demo', 'Refresh demo data'], ['Apri MikroTik Control Center - Companion', 'Open MikroTik Control Center - Companion'],
    ['Indica l’indirizzo HTTPS della console, senza percorso o credenziali.', 'Enter the HTTPS address of the console without a path or credentials.'],
    ['Il certificato del server non è attendibile o la connessione TLS non è riuscita.', 'The server certificate is not trusted or the TLS connection failed.'],
    ['Certificato locale non valido. Verifica che sia autofirmato e in corso di validità.', 'Invalid local certificate. Check that it is self-signed and within its validity period.'],
    ['Il certificato non corrisponde o non è più valido. Verifica di nuovo l’impronta sul server.', 'The certificate has changed or is no longer valid. Check the fingerprint on the server again.'],
    ['Impossibile leggere il server salvato. Puoi rimuoverlo con “Dimentica server” e inserirlo di nuovo.', 'Cannot read the saved server. Select “Forget server” and enter the address again.'],
    ['Password salvata non disponibile. Inseriscila di nuovo per accedere.', 'Saved password unavailable. Enter your password again to sign in.'],
    ['Il server non ha risposto in tempo. Riprova.', 'The server timed out. Try again.'],
    ['Il server richiede un reindirizzamento. Inserisci l’indirizzo HTTPS definitivo.', 'The server requested a redirect. Enter the final HTTPS address.'],
    ['Risposta non valida. Verifica che il server sia MikroTik Control Center.', 'Invalid response. Check that the server is running MikroTik Control Center.'],
    ['Server non raggiungibile. Verifica l’indirizzo e la connessione.', 'The server is unreachable. Check the address and your connection.'],
    ['Codice non valido o scaduto. Riprova o torna all’accesso.', 'Invalid or expired code. Try again or go back to sign-in.'],
    ['Nome utente o password non validi.', 'Incorrect username or password.'],
    ['Accesso negato. Per gli account con accesso SSO usa la console web.', 'Access denied. Use the web console for single sign-on.'],
    ['Troppi tentativi. Attendi prima di riprovare.', 'Too many attempts. Wait before trying again.'],
    ['Accesso non riuscito. Controlla il server e riprova.', 'Sign-in failed. Check the server and try again.'],
    ['Impronta SHA-256 salvata', 'Saved SHA-256 fingerprint'],
    ['SHA-256 · Scadenza ', 'SHA-256 · Expires '],
    ['L’app verificherà questa impronta prima di inviare le credenziali.', 'The app will check this fingerprint before sending your credentials.'],
    ['Confronta l’impronta con quella sul server. L’app la salverà dopo l’accesso.', 'Compare this fingerprint with the one on the server. It will be saved after you sign in.'],
    ['Fidati e accedi', 'Trust and sign in'],
    ['Server salvato su questo computer.', 'Server saved on this computer.'],
    ['Impossibile aggiornare l’accesso automatico. Riprova.', 'Could not change automatic sign-in. Try again.'],
    ['L’app si collegherà al server dal prossimo avvio.', 'The app will connect automatically the next time it opens.'],
    ['Accesso automatico disattivato. Le credenziali restano salvate.', 'Automatic sign-in is off. Your credentials are still saved.'],
    ['Non è stato possibile rimuovere le credenziali salvate. Riprova.', 'Could not remove the saved credentials. Try again.'],
    ['Non è stato possibile rimuovere il server salvato. Riprova.', 'Could not remove the saved server. Try again.'],
    ['Lettura certificato…', 'Reading certificate…'],
    ['Verifica a due fattori', 'Two-factor verification'],
    ['Inserisci il codice generato dalla tua app di autenticazione.', 'Enter the code from your authenticator app.'],
    ['Verifica', 'Verify'], ['Connessione…', 'Connecting…'],
    ['Accesso automatico attivo dal prossimo avvio.', 'Automatic sign-in is on for the next launch.'],
    ['Togli la spunta “Ricorda” per eliminare le credenziali salvate.', 'Clear “Remember username and password” to remove your saved credentials.'],
    ['Sessione chiusa sul computer. Il server non ha confermato la disconnessione.', 'Signed out on this computer. The server did not confirm sign-out.'],
    ['La sessione è scaduta. Accedi di nuovo.', 'Your session has expired. Sign in again.'],
    ['Cambia la password nella console web prima di accedere all’app.', 'Change your password in the web console before signing in to the app.'],
    ['Inserisci le sei cifre del codice.', 'Enter all six digits of the code.'],
    ['Indirizzo cambiato. Controlla il certificato del nuovo server.', 'The address has changed. Check the new server certificate.'],
    ['Inserisci nome utente e password.', 'Enter your username and password.'],
    ['Accesso automatico in corso…', 'Signing in automatically…'],
    ['Verifica certificato…', 'Checking certificate…'],
    ['Accesso automatico interrotto.', 'Automatic sign-in stopped.'],
    ['Nome utente o password non validi. Accesso automatico disattivato.', 'Incorrect username or password. Automatic sign-in has been turned off.'],
    ['Nome utente o password non validi. Non è stato possibile disattivare l’accesso automatico.', 'Incorrect username or password. Could not turn off automatic sign-in.'],
    ['Caricamento dispositivi…', 'Loading devices…'],
    ['Impossibile leggere i dispositivi. Verifica i permessi e riprova.', 'Could not load devices. Check your permissions and try again.'],
  ]);

  const root = document.documentElement;
  const labels = new Map();
  function label(node, text, property = 'textContent', suffix = '') {
    labels.set(node, { property, text, suffix });
    node[property] = tr(text, english.get(text) ?? text) + suffix;
  }

  function selector(id) {
    return `<select id="${id}" class="language-select" aria-label="${tr('Lingua','Language')}">
      <option lang="it" value="it" ${tr('selected','')}>Italiano</option>
      <option lang="en" value="en" ${tr('','selected')}>English</option>
    </select>`;
  }

  root.lang = window.__mccLanguage === 'en' ? 'en' : 'it';
  document.querySelector('#login-locale').innerHTML = selector('login-language');
  // Capture static controls before the application renders any account data.
  for (const control of document.querySelectorAll('#login label,#forget-server,#offline,#back,#sidebar [data-page=settings],#restore')) {
    for (const node of control.childNodes) {
      if (node.nodeType === Node.TEXT_NODE && english.has(node.nodeValue.trim())) {
        label(node, node.nodeValue.trim(), 'nodeValue');
      }
    }
  }
  const attributes = [];
  for (const el of document.querySelectorAll('[title],[aria-label],[placeholder]')) {
    for (const name of ['title','aria-label','placeholder']) {
      const original = el.getAttribute(name);
      if (english.has(original)) attributes.push({ el, name, original });
    }
  }
  function apply(lang) {
    root.lang = lang;
    for (const { el, name, original } of attributes) el.setAttribute(name, tr(original, english.get(original)));
    for (const [node, { property, text, suffix }] of labels) {
      node[property] = tr(text, english.get(text) ?? text) + suffix;
    }
    for (const select of document.querySelectorAll('.language-select')) {
      select.value = lang;
      select.setAttribute('aria-label', tr('Lingua','Language'));
    }
  }
  apply(root.lang);
  document.addEventListener('change', async event => {
    if (!event.target.matches('.language-select')) return;
    const lang = event.target.value;
    if (lang !== 'it' && lang !== 'en') return;
    const id = event.target.id;
    apply(lang);
    document.dispatchEvent(new Event('languagechange'));
    document.getElementById(id)?.focus({ preventScroll: true });
    const saved = await session.setLanguage(lang);
    if (root.lang === lang) {
      const warning = document.querySelector('#language-warning');
      warning.textContent = saved ? '' : tr('Lingua applicata solo per questa sessione.', 'Language changed for this session only.');
      warning.hidden = saved;
    }
  });
  return { get lang() { return root.lang; }, get locale() { return tr('it-IT','en-GB'); }, selector, label };
})();
