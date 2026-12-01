const $ = id => document.getElementById(id);
const kindNames = {
  'meal-photo': 'Meal photo', 'nutrition-label': 'Nutrition label', 'typed-meal': 'Typed meal',
  journal: 'Food and workout entries', 'progress-photo': 'Progress photo',
};
export const cloudMode = document.body.dataset.cloud === 'on';
let clerk;
let userId;
let revision;
let pending;
let syncing;
let blocked = false;
let signingOut = false;
let stopSessionListener;

function signInRequired() {
  return Object.assign(new Error('Sign in again to continue.'), { status: 401 });
}

export async function accountFetch(url, options = {}, freshToken = false) {
  if (!cloudMode) return fetch(url, options);
  const session = clerk?.session;
  if (!session || session.user.id !== userId) throw signInRequired();
  const token = await session.getToken(freshToken ? { skipCache: true } : undefined);
  if (!token || clerk.session?.user.id !== userId) throw signInRequired();
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${token}`);
  return fetch(url, { ...options, headers, cache: 'no-store' });
}

async function result(path, details, freshToken) {
  const response = await accountFetch('/api/account/' + path, details, freshToken);
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error || 'Something went wrong. Try again.');
    error.status = response.status;
    throw error;
  }
  return data;
}

const send = (method, data) => ({
  method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
});
const status = (message, id = 'account-status') => {
  $(id).textContent = message;
  $(id).hidden = !message;
};

export function syncJournal(journal) {
  pending = journal;
  return flush();
}

function flush() {
  if (syncing) return syncing;
  syncing = (async () => {
    try {
      while (pending && !blocked) {
        const snapshot = pending;
        const saved = await result('journal', send('PUT', { revision, journal: snapshot }));
        revision = saved.revision;
        if (pending === snapshot) pending = null;
      }
      if (blocked) return false;
      $('retry-sync').hidden = true;
      return true;
    } catch (error) {
      blocked = error.status === 409;
      const message = blocked ? error.message : 'New journal changes are waiting to sync. Open Account to retry.';
      status(message, 'storage-error');
      status(message);
      $('retry-sync').hidden = blocked;
      return false;
    }
  })().finally(() => { syncing = null; });
  return syncing;
}

function loadScript(url, data = {}) {
  return new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement('script'), { src: url, crossOrigin: 'anonymous' });
    Object.assign(script.dataset, data);
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
}

function mountAccountEntry() {
  const signup = new URLSearchParams(location.search).get('auth') === 'sign-up';
  const entry = $('account-sign-in');
  const options = {
    routing: 'hash',
    fallbackRedirectUrl: '/',
    appearance: { options: { unsafe_disableDevelopmentModeWarnings: true } },
  };
  status('Sign in to open your private journal.', 'account-gate-status');
  $('account-gate-retry').hidden = true;
  if (signup) {
    clerk.mountSignUp(entry, { ...options, signInUrl: '/', signInFallbackRedirectUrl: '/' });
  } else {
    clerk.mountSignIn(entry, { ...options, signUpUrl: '/?auth=sign-up', signUpFallbackRedirectUrl: '/' });
  }
  stopSessionListener?.();
  stopSessionListener = clerk.addListener(({ session }) => { if (session) location.reload(); });
}

async function leaveAccount() {
  const redirectUrl = new URL('/?auth=sign-in', location.origin).href;
  signingOut = true;
  try {
    if (clerk.session) await clerk.signOut({ redirectUrl });
    if (clerk.session) throw new Error('The session is still active.');
    userId = undefined;
    $('profile-dialog').close();
    $('journal-tools-dialog').close();
    document.body.classList.remove('account-ready');
    if (location.href === redirectUrl) mountAccountEntry();
    else location.replace(redirectUrl);
  } finally {
    signingOut = false;
  }
}

async function recoverAccountEntry() {
  const retry = $('account-gate-retry');
  retry.disabled = true;
  status('Refreshing your sign-in…', 'account-gate-status');
  try {
    await leaveAccount();
  } catch {
    status('Couldn’t reset your sign-in. Try again.', 'account-gate-status');
    retry.textContent = 'Try sign-in again';
    retry.onclick = recoverAccountEntry;
    retry.hidden = false;
  } finally {
    retry.disabled = false;
  }
}

export async function initializeAccount({ onJournal, importJournal, makeJpeg }) {
  const gate = $('account-gate-status');
  try {
    const config = await fetch('/api/account/config', { cache: 'no-store' });
    if (!config.ok) throw new Error('Accounts are temporarily unavailable.');
    const { publishableKey, issuer, progressPhotos } = await config.json();
    const domain = new URL(issuer);
    if (domain.protocol !== 'https:' || domain.origin !== issuer) throw new Error('Sign-in is temporarily unavailable.');
    await loadScript(domain.origin + '/npm/@clerk/ui@1/dist/ui.browser.js');
    await loadScript(domain.origin + '/npm/@clerk/clerk-js@6/dist/clerk.browser.js', { clerkPublishableKey: publishableKey });
    clerk = window.Clerk;
    await clerk.load({
      ui: { ClerkUI: window.__internal_ClerkUICtor },
      appearance: {
        variables: {
          colorPrimary: 'var(--accent-ink)', colorPrimaryForeground: 'var(--dark-ink)',
          colorBackground: 'var(--paper)', colorForeground: 'var(--ink)',
          colorMutedForeground: 'var(--muted)', colorInput: 'var(--sheet)',
          colorInputForeground: 'var(--ink)', colorRing: 'var(--focus)',
          fontFamily: 'var(--sans)', borderRadius: 'var(--control)',
        },
      },
    });
    if (!clerk.session) {
      mountAccountEntry();
      return;
    }
    userId = clerk.session.user.id;
    showAccountName(clerk.session.user);
    stopSessionListener = clerk.addListener(({ session }) => {
      if (signingOut || session === undefined) return;
      if (session?.user.id === userId) {
        showAccountName(session.user);
        return;
      }
      document.body.classList.remove('account-ready');
      location.reload();
    });
    const data = await result('journal').catch(error => {
      if (error.status !== 401) throw error;
      return result('journal', undefined, true);
    });
    if (clerk.session?.user.id !== userId) return;
    revision = data.revision;
    bindAccount({ owner: data.owner, progressPhotos, importJournal, makeJpeg });
    document.body.classList.add('account-ready');
    onJournal(data.journal);
  } catch (error) {
    if (error.status === 401 && clerk) {
      await recoverAccountEntry();
      return;
    }
    gate.textContent = error instanceof Error ? error.message : 'Sign-in couldn’t open. Refresh and try again.';
    const retry = $('account-gate-retry');
    retry.onclick = () => location.reload();
    retry.hidden = false;
  }
}

function showAccountName(user) {
  const name = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
  const button = $('open-profile');
  $('profile-trigger-label').textContent = name || 'Your profile';
  button.setAttribute('aria-label', name ? `Open profile for ${name}` : 'Open your profile');
  button.title = name;
}

export function getProfileAccountName() {
  const user = clerk.session?.user;
  if (!user || user.id !== userId) return { firstName: '', lastName: '' };
  return { firstName: user.firstName ?? '', lastName: user.lastName ?? '' };
}

export async function saveProfileAccountName({ firstName, lastName }) {
  const user = clerk.session?.user;
  if (!user || user.id !== userId || signingOut) throw signInRequired();
  const current = getProfileAccountName();
  if (current.firstName === firstName && current.lastName === lastName) return;
  const updated = await user.update({ firstName, lastName });
  showAccountName(updated);
}

function node(tag, text) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  return element;
}

function action(text, run) {
  const button = node('button', text);
  button.type = 'button';
  button.addEventListener('click', async () => {
    button.disabled = true;
    try { await run(); } catch (error) { status(error.message, 'journal-tools-status'); }
    finally { button.disabled = false; }
  });
  return button;
}

async function imageElement(path, description) {
  const response = await accountFetch('/api/account/' + path);
  if (!response.ok) throw new Error('This photo is no longer available.');
  const url = URL.createObjectURL(await response.blob());
  const image = node('img');
  image.alt = description;
  image.src = url;
  image.onload = image.onerror = () => URL.revokeObjectURL(url);
  return image;
}

function downloadFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(node('a'), { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function bindAccount({ owner, progressPhotos, importJournal, makeJpeg }) {
  const dialog = $('journal-tools-dialog');
  const toolsStatus = message => status(message, 'journal-tools-status');
  let photoPage = 0;
  let sharePage = 0;
  let ownerPage = 0;
  const selected = new Set();
  const date = value => new Date(value).toLocaleDateString();

  async function photos(append = false) {
    if (!append) {
      photoPage = 0;
      selected.clear();
      $('progress-photos').replaceChildren();
    }
    const { photos } = await result(`photos?page=${photoPage}`);
    $('more-photos').hidden = photos.length < 25;
    for (const photo of photos) {
      const figure = node('figure');
      const caption = node('figcaption', date(photo.created));
      const review = photo.review;
      const compare = action('Show photo', async () => {
        if (selected.has(photo.id)) {
          selected.delete(photo.id);
          figure.querySelector('img')?.remove();
          compare.textContent = 'Show photo';
          return;
        }
        if (selected.size >= 2) return toolsStatus('Hide one photo to compare a different one.');
        selected.add(photo.id);
        try { figure.prepend(await imageElement('photos/' + photo.id, `Progress photo from ${date(photo.created)}`)); }
        catch (error) { selected.delete(photo.id); throw error; }
        compare.textContent = 'Hide photo';
      });
      figure.append(caption, compare);
      if (review) figure.append(node('p', `${review.score == null ? 'No score' : `Visible muscle balance ${review.score}/5`} · ${review.confidence} confidence. ${review.observation}`));
      figure.append(action('Delete photo', async () => {
        if (!confirm('Delete this progress photo and its review?')) return;
        await result('photos/' + photo.id, { method: 'DELETE' });
        selected.delete(photo.id);
        figure.remove();
        toolsStatus('Photo deleted.');
      }));
      $('progress-photos').append(figure);
    }
  }

  async function contributions(ownerView, append = false) {
    const list = $(ownerView ? 'owner-contributions' : 'training-contributions');
    if (!append) {
      if (ownerView) ownerPage = 0;
      else sharePage = 0;
      list.replaceChildren();
    }
    const { items } = await result(`training?owner=${ownerView ? 1 : 0}&page=${ownerView ? ownerPage : sharePage}`);
    $(ownerView ? 'more-owner' : 'more-contributions').hidden = items.length < 25;
    for (const item of items) {
      const line = node('li');
      line.append(node('strong', kindNames[item.kind] || 'Training item'), node('p', date(item.created)));
      if (ownerView) {
        const details = node('details');
        details.append(node('summary', 'View submitted data'), node('pre', JSON.stringify(item.details, null, 2)));
        line.append(details);
        line.append(action('Download data', () => {
          const blob = new Blob([JSON.stringify(item, null, 2)], { type: 'application/json' });
          downloadFile(blob, `fittrack-training-${item.id}.json`);
        }));
        if (item.image) line.append(action('View image', async () => {
          if (!line.querySelector('img')) line.append(await imageElement('training/' + item.id, 'Contributed image'));
        }), action('Download image', async () => {
          const response = await accountFetch('/api/account/training/' + item.id);
          if (!response.ok) throw new Error('This photo is no longer available.');
          downloadFile(await response.blob(), `fittrack-training-${item.id}.jpg`);
        }));
      } else {
        line.append(action('Withdraw', async () => {
          await result('training/' + item.id, { method: 'DELETE' });
          line.remove();
          toolsStatus('Contribution withdrawn.');
        }));
      }
      list.append(line);
    }
  }

  $('owner-training').hidden = !owner;
  $('progress-photo-tools').hidden = progressPhotos !== true;
  $('open-journal-tools').onclick = () => {
    dialog.showModal();
    Promise.all([
      contributions(false), ...(progressPhotos ? [photos()] : []), ...(owner ? [contributions(true)] : []),
    ]).catch(error => toolsStatus(error.message));
  };
  $('close-journal-tools').onclick = () => dialog.close();
  $('retry-sync').onclick = async () => { if (await flush()) { status('Your journal is up to date.'); status('', 'storage-error'); } };
  $('account-sign-out').onclick = async () => {
    const button = $('account-sign-out');
    button.disabled = true;
    let unsynced;
    try {
      if (!await flush() && !confirm('Sign out and discard changes that haven’t synced?')) return;
      unsynced = pending;
      pending = null;
      status('Signing out…');
      await leaveAccount();
    } catch {
      pending = unsynced ?? pending;
      status('Couldn’t sign out. Try again.');
    } finally {
      button.disabled = false;
    }
  };
  $('import-device').onclick = () => importJournal().catch(error => toolsStatus(error.message));
  $('import-journal').onchange = async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (file) try { await importJournal(file); } catch (error) { toolsStatus(error.message); }
  };
  $('more-photos').onclick = () => photos(++photoPage > 0).catch(error => { photoPage--; toolsStatus(error.message); });
  $('more-contributions').onclick = () => contributions(false, ++sharePage > 0).catch(error => { sharePage--; toolsStatus(error.message); });
  $('more-owner').onclick = () => contributions(true, ++ownerPage > 0).catch(error => { ownerPage--; toolsStatus(error.message); });
  $('share-journal-form').onsubmit = async event => {
    event.preventDefault();
    if (!await flush()) return;
    try {
      await result('journal/share', send('POST', { trainingConsent: true }));
      event.target.reset();
      toolsStatus('Your food and workout entries were shared.');
      await contributions(false);
    } catch (error) { toolsStatus(error.message); }
  };
  $('progress-form').onsubmit = async event => {
    event.preventDefault();
    const form = event.target;
    const file = $('progress-file').files[0];
    if (!file) return;
    const adult = $('progress-adult').checked;
    const reviewConsent = $('progress-review').checked;
    const trainingConsent = $('progress-share').checked;
    if ((reviewConsent || trainingConsent) && !adult) return toolsStatus('Confirm you’re 18 or older and this is your photo.');
    const save = form.querySelector('button');
    save.disabled = true;
    toolsStatus('Saving progress photo…');
    try {
      const image = await makeJpeg(file);
      const upload = await result('photos', send('POST', { image, adult, reviewConsent, trainingConsent }));
      form.reset();
      toolsStatus(`Progress photo saved.${reviewConsent && !upload.review ? ' The review was unavailable.' : ''}${trainingConsent && !upload.shared ? ' It wasn’t shared for training.' : ''}`);
      await photos();
      if (trainingConsent) await contributions(false);
    } catch (error) { toolsStatus(error.message); }
    finally { save.disabled = false; }
  };
  window.addEventListener('beforeunload', event => { if (pending) { event.preventDefault(); event.returnValue = ''; } });
}
