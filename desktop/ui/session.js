'use strict';

// Windows correlates WebView2 messages by id. WebKit supplies a promise per call.
// The native host owns both the bearer token and the pending TOTP challenge.
function desktopTransport() {
  const win = window.chrome?.webview;
  if (win) {
    document.documentElement.classList.add('native', 'windows');
    document.querySelector('.search kbd').textContent = 'Ctrl K';
    let sequence = 0;
    const pending = new Map();
    win.addEventListener('message', ({ data }) => {
      pending.get(data.id)?.(data.response);
      pending.delete(data.id);
    });
    return body => new Promise(resolve => {
      const id = ++sequence;
      pending.set(id, resolve);
      win.postMessage({ ...body, id });
    });
  }
  const mac = window.webkit?.messageHandlers?.mcc;
  if (mac) {
    document.documentElement.classList.add('native');
    return body => mac.postMessage(body);
  }
  return null;
}

function createSession() {
  const transport = desktopTransport();
  const login = $('#login');
  const error = $('#login-error');
  const local = $('#local-cert');
  const serverField = $('#server');
  const forget = $('#forget-server');
  const usernameField = $('#username');
  const passwordField = $('#password');
  const remember = $('#remember-credentials');
  const autoLogin = $('#auto-login');
  const reveal = $('#reveal');
  const defaultHint = $('#login-hint').textContent;
  const validPin = value => typeof value === 'string' && /^[0-9A-F]{64}$/.test(value);
  let inspection = 0;
  let certificate;
  let savedLogin;
  let useSaved = false;
  let verify = false;
  let generation = 0;
  let closing = false;

  async function send(body) {
    try {
      return await transport(body);
    } catch {
      return { status: 0, error: 'network' };
    }
  }

  function message(reply) {
    const errors = {
      invalid_server: 'Indica l’indirizzo HTTPS della console, senza percorso o credenziali.',
      tls: 'Il certificato del server non è attendibile o la connessione TLS non è riuscita.',
      invalid_certificate: 'Certificato locale non valido. Verifica che sia autofirmato e in corso di validità.',
      certificate_changed: 'Il certificato non corrisponde o non è più valido. Verifica di nuovo l’impronta sul server.',
      storage: 'Impossibile leggere il server salvato. Puoi rimuoverlo con “Dimentica server” e inserirlo di nuovo.',
      credentials_unavailable: 'Password salvata non disponibile. Inseriscila di nuovo per accedere.',
      timeout: 'Il server non ha risposto in tempo. Riprova.',
      redirect: 'Il server richiede un reindirizzamento. Inserisci l’indirizzo HTTPS definitivo.',
      invalid_response: 'Risposta non valida. Verifica che il server sia MikroTik Control Center.',
      network: 'Server non raggiungibile. Verifica l’indirizzo e la connessione.',
    };
    if (reply.error && Object.hasOwn(errors, reply.error)) return errors[reply.error];
    if (reply.status === 401) return verify
      ? 'Codice non valido o scaduto. Riprova o torna all’accesso.'
      : 'Nome utente o password non validi.';
    if (reply.status === 403) return 'Accesso negato. Per gli account con accesso SSO usa la console web.';
    if (reply.status === 429) return 'Troppi tentativi. Attendi prima di riprovare.';
    return 'Accesso non riuscito. Controlla il server e riprova.';
  }

  function report(text = '') {
    error.hidden = !text;
    i18n.label(error, text);
  }

  function validServer(server) {
    try {
      const url = new URL(server);
      return /^https:\/\/[^\s\\/?#@]+\/?$/i.test(server) && !url.username && !url.password && url.pathname === '/';
    } catch { return false; }
  }

  function resetCertificate(notify = true) {
    inspection++;
    certificate = undefined;
    local.checked = false;
    $('#cert-info').hidden = true;
    $('#fingerprint').textContent = '';
    $('#submit').disabled = false;
    i18n.label($('#submit'), 'Accedi');
    if (notify) void send({ action: 'forgetCertificate' });
  }

  function showCertificate(server, fingerprint, expires) {
    const saved = !expires;
    certificate = { server, fingerprint, saved };
    local.checked = true;
    i18n.label($('#cert-expiry'), saved ? 'Impronta SHA-256 salvata' : 'SHA-256 · Scadenza ',
      'textContent', saved ? '' : expires.split('-').reverse().join('/'));
    $('#fingerprint').textContent = fingerprint.match(/.{32}/g)
      .map(line => line.match(/.{4}/g).join(' ')).join('\n');
    i18n.label($('#cert-help'), saved
      ? 'L’app verificherà questa impronta prima di inviare le credenziali.'
      : 'Confronta l’impronta con quella sul server. L’app la salverà dopo l’accesso.');
    $('#cert-info').hidden = false;
    $('#submit').disabled = false;
    i18n.label($('#submit'), saved ? 'Accedi' : 'Fidati e accedi');
  }

  async function inspect(server) {
    const reply = await send({ action: 'inspectCertificate', server });
    if (reply.status !== 200) return reply;
    const data = reply.data;
    if (!validPin(data?.fingerprint) || !validServer(data.server) ||
        new URL(data.server).origin !== new URL(server).origin ||
        !/^\d{4}-\d{2}-\d{2}$/.test(data.expires)) {
      return { status: 0, error: 'invalid_certificate' };
    }
    return reply;
  }

  // Only a reference to the saved login is available here. The native host
  // checks its origin and certificate before using the password.
  function passwordMode(saved) {
    useSaved = saved;
    passwordField.type = 'password';
    passwordField.toggleAttribute('data-saved', saved);
    i18n.label(passwordField, saved ? 'Password salvata' : 'Password', 'placeholder');
    i18n.label(reveal, saved ? 'Cambia' : 'Mostra');
  }

  function clearLoginChoice() {
    if (savedLogin && !verify) i18n.label($('#login-hint'), 'Server salvato su questo computer.');
    savedLogin = undefined;
    remember.checked = false;
    autoLogin.checked = false;
    autoLogin.disabled = true;
    passwordMode(false);
  }

  // An existing profile can opt in or out without logging in again. Bind the
  // change to this exact account in case another window changed the profile.
  async function saveAutoLogin(enabled) {
    const { server, username, fingerprint } = savedLogin;
    const request = { action: 'setAutoLogin', server, username, autoLogin: enabled };
    if (fingerprint) request.certificate = fingerprint;
    const result = await send(request);
    if (result.status !== 200) return false;
    savedLogin.autoLogin = enabled;
    return true;
  }

  autoLogin.onchange = async () => {
    if (!remember.checked) {
      autoLogin.checked = false;
      return;
    }
    // For new or replacement credentials, save the choice only after login.
    if (!savedLogin || (!useSaved && autoLogin.checked)) return;
    report();
    busy(true);
    const saved = await saveAutoLogin(autoLogin.checked);
    busy(false);
    autoLogin.checked = savedLogin.autoLogin;
    if (!saved) return report('Impossibile aggiornare l’accesso automatico. Riprova.');
    i18n.label($('#login-hint'), autoLogin.checked
      ? 'L’app si collegherà al server dal prossimo avvio.'
      : 'Accesso automatico disattivato. Le credenziali restano salvate.');
  };

  usernameField.addEventListener('input', () => {
    if (savedLogin) clearLoginChoice();
  });
  passwordField.addEventListener('input', () => {
    if (useSaved) passwordMode(false);
  });
  remember.onchange = async () => {
    autoLogin.disabled = !remember.checked;
    if (!remember.checked) autoLogin.checked = false;
    if (remember.checked || !savedLogin) return;
    report();
    busy(true);
    const reply = await send({ action: 'forgetCredentials' });
    busy(false);
    if (reply.status !== 200) {
      remember.checked = true;
      autoLogin.disabled = false;
      autoLogin.checked = savedLogin.autoLogin;
      return report('Non è stato possibile rimuovere le credenziali salvate. Riprova.');
    }
    if (useSaved) usernameField.value = '';
    clearLoginChoice();
    usernameField.focus();
  };

  serverField.addEventListener('input', () => {
    if (local.checked) resetCertificate();
    if (savedLogin) usernameField.value = '';
    if (!forget.hidden) passwordField.value = '';
    clearLoginChoice();
    forget.hidden = true;
    i18n.label($('#login-hint'), defaultHint);
    report();
  });
  forget.onclick = async () => {
    resetCertificate();
    busy(true);
    const result = await send({ action: 'forgetServer' });
    busy(false);
    if (result.status !== 200) {
      await welcome('Non è stato possibile rimuovere il server salvato. Riprova.');
      return;
    }
    forget.hidden = true;
    serverField.value = usernameField.value = '';
    step(false);
    serverField.focus();
  };
  local.onchange = async () => {
    report();
    if (savedLogin) clearLoginChoice();
    if (!local.checked) return resetCertificate();
    const server = serverField.value.trim();
    if (!validServer(server)) {
      resetCertificate(false);
      serverField.focus();
      return report(message({ error: 'invalid_server' }));
    }

    const request = ++inspection;
    $('#submit').disabled = true;
    i18n.label($('#submit'), 'Lettura certificato…');
    const reply = await inspect(server);
    if (request !== inspection) return;
    if (reply.status !== 200) {
      resetCertificate(false);
      return report(message(reply));
    }
    showCertificate(server, reply.data.fingerprint, reply.data.expires);
  };

  function step(secondFactor) {
    verify = secondFactor;
    clearLoginChoice();
    $('#credentials').hidden = $('#offline').hidden = verify;
    $('#challenge').hidden = $('#back').hidden = !verify;
    i18n.label($('#login-title'), verify ? 'Verifica a due fattori' : 'Accedi alla console');
    i18n.label($('#login-hint'), verify
      ? 'Inserisci il codice generato dalla tua app di autenticazione.'
      : defaultHint);
    $('#otp').value = passwordField.value = '';
    i18n.label($('#submit'), verify ? 'Verifica' : 'Accedi');
    report();
  }

  function busy(value) {
    for (const field of login.elements) field.disabled = value;
    autoLogin.disabled = value || !remember.checked;
    const confirm = certificate && !certificate.saved;
    i18n.label($('#submit'), value ? 'Connessione…' : (verify ? 'Verifica' : confirm ? 'Fidati e accedi' : 'Accedi'));
  }

  // Only startup can initiate a sign-in. Logout, TOTP cancellation, session
  // expiry and certificate errors all return to the local form without retrying.
  async function start() {
    await welcome();
    if (useSaved && autoLogin.checked) await signIn(true);
  }

  async function welcome(reason = '', keepAddress = false) {
    resetCertificate(false);
    step(false);
    forget.hidden = true;
    $('#welcome').hidden = false;
    busy(true);
    const { status, data } = await send({ action: 'loadServer' });
    busy(false);
    if (status !== 200 || (data != null && (!validServer(data.server) ||
        (data.fingerprint != null && !validPin(data.fingerprint)) ||
        (data.hasCredentials === true && (typeof data.username !== 'string' || !data.username.trim()))))) {
      forget.hidden = false;
      reason ||= message({ error: 'storage' });
    } else if (data && (!keepAddress || data.server === serverField.value.trim())) {
      if (serverField.value !== data.server) usernameField.value = '';
      serverField.value = data.server;
      forget.hidden = false;
      i18n.label($('#login-hint'), 'Server salvato su questo computer.');
      if (data.fingerprint) showCertificate(data.server, data.fingerprint);
      if (data.hasCredentials === true) {
        savedLogin = { server: data.server, username: data.username, fingerprint: data.fingerprint ?? undefined,
          autoLogin: data.autoLogin === true };
        usernameField.value = data.username;
        remember.checked = true;
        autoLogin.disabled = false;
        autoLogin.checked = savedLogin.autoLogin;
        passwordMode(true);
        i18n.label($('#login-hint'), autoLogin.checked
          ? 'Accesso automatico attivo dal prossimo avvio.'
          : 'Togli la spunta “Ricorda” per eliminare le credenziali salvate.');
      }
    }
    report(reason);
    (useSaved ? $('#submit') : serverField.value ? usernameField : serverField).focus();
  }

  async function logout(reason = '') {
    if (closing) return;
    closing = true;
    generation++;
    const connected = !!account;
    clearDisplay();
    step(false);
    $('#welcome').hidden = false;
    busy(true);
    if (connected) {
      const reply = await send({ action: 'logout' });
      if (reply.status !== 401 && !(reply.status >= 200 && reply.status < 300)) {
        reason = reason || 'Sessione chiusa sul computer. Il server non ha confermato la disconnessione.';
      }
    }
    await welcome(reason);
    closing = false;
  }

  async function read(resource, params = {}, denied) {
    const current = generation;
    const reply = await send({ action: 'read', resource, ...params });
    if (generation !== current) return;
    if (reply.error === 'certificate_changed') {
      void logout(message(reply));
      return;
    }
    if (reply.status === 401) {
      void logout('La sessione è scaduta. Accedi di nuovo.');
      return;
    }
    if (reply.data?.code === 'password_change_required') {
      void logout('Cambia la password nella console web prima di accedere all’app.');
      return;
    }
    if (reply.status === 200) return reply.data;
    if (reply.status === 403 || reply.status === 404) denied?.add(resource);
  }

  async function snapshot(previous) {
    const keys = ['devices','clients','resources','topology','events'];
    if (!previous) keys.push('backups');
    const denied = new Set();
    const entries = await Promise.all(keys.map(async key => [key, await read(key, {}, denied)]));
    const data = Object.fromEntries(entries);
    return previous ? model.overview(data, previous, denied) : model.snapshot(data);
  }

  reveal.onclick = () => {
    if (useSaved) {
      passwordMode(false);
      passwordField.focus();
      return;
    }
    const visible = passwordField.type === 'text';
    passwordField.type = visible ? 'password' : 'text';
    i18n.label(reveal, visible ? 'Mostra' : 'Nascondi');
  };
  $('#back').onclick = async () => {
    busy(true);
    await send({ action: 'cancel' });
    await welcome('', true);
    if (!useSaved) passwordField.focus();
  };
  $('#offline').onclick = () => {
    if (local.checked) resetCertificate();
    step(false);
    enterApp(null, site);
  };
  login.onsubmit = e => {
    e.preventDefault();
    void signIn(false);
  };
  async function signIn(automatic) {
    if (!transport || $('#submit').disabled) return;
    const server = serverField.value.trim();
    const username = usernameField.value.trim();
    const password = passwordField.value;
    const code = $('#otp').value.trim();
    if (verify) {
      if (!/^\d{6}$/.test(code)) return report('Inserisci le sei cifre del codice.');
    } else {
      if (!validServer(server)) return report(message({ error: 'invalid_server' }));
      if (local.checked && certificate?.server !== server) {
        resetCertificate();
        return report('Indirizzo cambiato. Controlla il certificato del nuovo server.');
      }
      if (useSaved && (!remember.checked || password || savedLogin?.server !== server ||
          savedLogin.username !== username || savedLogin.fingerprint !== certificate?.fingerprint)) {
        clearLoginChoice();
        return report(message({ error: 'credentials_unavailable' }));
      }
      if (!username || (!password && !useSaved)) return report('Inserisci nome utente e password.');
    }

    report();
    busy(true);
    if (automatic) i18n.label($('#login-hint'), 'Accesso automatico in corso…');
    passwordField.value = $('#otp').value = '';
    const body = verify ? { action: 'verify', code } : { action: 'login', server, username };
    if (!verify) {
      if (remember.checked) body.rememberCredentials = true;
      if (remember.checked && autoLogin.checked) body.autoLogin = true;
      if (automatic) body.automatic = true;
      if (useSaved) body.useSavedCredentials = true;
      else body.password = password;
    }
    if (!verify && local.checked) {
      body.certificate = certificate.fingerprint;
      if (certificate.saved) {
        // The native login also checks the inspected certificate on its own
        // TLS connection. A rotation between inspection and login must fail.
        i18n.label($('#submit'), 'Verifica certificato…');
        const probe = await inspect(server);
        if (probe.status !== 200 || probe.data.fingerprint !== body.certificate) {
          await send({ action: 'forgetCertificate' });
          busy(false);
          if (automatic) i18n.label($('#login-hint'), 'Accesso automatico interrotto.');
          report(message(probe.status === 200 ? { error: 'certificate_changed' } : probe));
          (useSaved ? $('#submit') : passwordField).focus();
          return;
        }
      }
    }
    const reply = await send(body);
    if (reply.status !== 200) {
      let reason = message(reply);
      if (automatic) {
        i18n.label($('#login-hint'), 'Accesso automatico interrotto.');
        if (reply.status === 401) {
          if (await saveAutoLogin(false)) {
            autoLogin.checked = false;
            reason += ' Accesso automatico disattivato.';
          } else {
            reason += ' Non è stato possibile disattivare l’accesso automatico.';
          }
        }
      }
      if (useSaved && (reply.status === 401 || reply.error === 'credentials_unavailable')) {
        passwordMode(false);
      }
      if (['certificate_changed','invalid_certificate'].includes(reply.error)) {
        if (verify) await send({action:'cancel'});
        if (verify || certificate?.saved) {
          await send({ action: 'forgetCertificate' });
          return welcome(message(reply), true);
        }
        resetCertificate();
        step(false);
      }
      busy(false);
      report(reason);
      $(verify ? '#otp' : '#password').focus();
      return;
    }
    if (reply.data?.requires_totp) {
      resetCertificate(false);
      step(true);
      busy(false);
      $('#otp').focus();
      return;
    }
    resetCertificate(false);
    if (!reply.data?.user || reply.data.user.must_change_password) {
      await send({action:'logout'});
      step(false);
      busy(false);
      report(reply.data?.user ? 'Cambia la password nella console web prima di accedere all’app.' : message({error:'invalid_response'}));
      return;
    }
    const current = ++generation;
    account = reply.data;
    i18n.label($('#submit'), 'Caricamento dispositivi…');
    try {
      const state = await snapshot();
      if (current !== generation) return;
      step(false);
      busy(false);
      enterApp(reply.data, state);
    } catch {
      if (current === generation) await logout('Impossibile leggere i dispositivi. Verifica i permessi e riprova.');
    }
  }

  async function setTheme(theme) {
    if (!transport) return true;
    const reply = await send({ action: 'setTheme', theme });
    return reply?.status === 200;
  }

  async function setLanguage(language) {
    if (!transport) return true;
    const reply = await send({ action: 'setLanguage', language });
    return reply?.status === 200;
  }

  return { native: !!transport, start, logout, snapshot, read, setTheme, setLanguage };
}
