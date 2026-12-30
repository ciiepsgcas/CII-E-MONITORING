// Where the records are kept.
// - firebase-applet-config.json filled in: Firestore, shared, with Google sign-in.
// - left empty: this browser only, so the app can be tried before Firebase is connected.
import config from '../firebase-applet-config.json';

const shared = Boolean(config.apiKey && config.projectId);
let user = null, waiting = false, auth = null, fb = null;

export const isShared = () => shared;
export const needsSignIn = () => waiting;
export const who = () => user?.email || '';

export function saveFile({ filename, data }) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: 'application/octet-stream' }));
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

export async function signIn() {
  const google = new fb.GoogleAuthProvider();
  google.setCustomParameters({ prompt: 'select_account' });
  await fb.signInWithPopup(auth, google);
  location.reload();
}
export async function signOutNow() {
  await fb.signOut(auth);
  location.reload();
}

export async function openStore(onProblem) {
  return shared ? openFirestore(onProblem) : openLocal();
}

async function openFirestore(onProblem) {
  const [app, au, fs] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')]);
  fb = au;
  const a = app.initializeApp(config);
  auth = au.getAuth(a);
  const db = fs.getFirestore(a, config.firestoreDatabaseId || '(default)');
  await auth.authStateReady();
  user = auth.currentUser;
  if (!user) {
    waiting = true;
    onProblem('Use the Google account that has been given access to this app.');
    return null;
  }
  // The app understands these two codes; everything else reads as a connection problem.
  const fail = e => { throw { code: { 'permission-denied': 'invalid_argument', 'resource-exhausted': 'quota_exceeded' }[e.code] || 'unavailable' }; };
  const online = () => { if (!navigator.onLine) throw { code: 'unavailable' }; };
  return {
    doc: path => ({
      set: async body => { online(); await fs.setDoc(fs.doc(db, path), body).catch(fail); },
      delete: async () => { online(); await fs.deleteDoc(fs.doc(db, path)).catch(fail); },
    }),
    collection: name => query(parts => (next, error) => fs.onSnapshot(
      fs.query(fs.collection(db, name), ...(parts.order ? [fs.orderBy(...parts.order)] : []), fs.limit(parts.max)),
      snap => next({ docs: snap.docs.map(d => ({ id: d.id, data: () => d.data() })) }),
      e => {
        error(e);
        if (e.code === 'permission-denied') {
          waiting = true;
          onProblem(`${user.email} does not have access. Ask the app owner to add this address, or sign in with another account.`);
        }
      })),
  };
}

function openLocal() {
  const KEY = 'ciie-monitoring', listeners = [];
  let all = {};
  try { all = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* starts empty */ }
  const write = next => {
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { throw { code: 'quota_exceeded' }; }
    all = next;
    listeners.forEach(f => f());
  };
  addEventListener('storage', e => { if (e.key === KEY) { all = JSON.parse(e.newValue || '{}'); listeners.forEach(f => f()); } });
  return {
    doc: path => ({
      set: async body => write({ ...all, [path]: body }),
      delete: async () => { const { [path]: _, ...rest } = all; write(rest); },
    }),
    collection: name => query(() => next => {
      const send = () => next({ docs: Object.keys(all).filter(k => k.startsWith(name + '/')).map(k => ({ id: k.slice(name.length + 1), data: () => all[k] })) });
      listeners.push(send);
      setTimeout(send);
    }),
  };
}

function query(subscribe, parts = { max: 1000 }) {
  return {
    orderBy: (...order) => query(subscribe, { ...parts, order }),
    limit: max => query(subscribe, { ...parts, max }),
    onSnapshot: (next, error) => subscribe(parts)(next, error),
  };
}
