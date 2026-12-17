import { firebaseConfig } from './firebase-config';

let started = false;
function startGame(): void {
  if (started) return;
  started = true;
  document.getElementById('gate')?.remove();
  void import('./main');
}

// Login is on only in the published build, and only once the web settings are filled in.
const loginOn = import.meta.env.VITE_REQUIRE_LOGIN === '1' && firebaseConfig.apiKey !== '' && firebaseConfig.appId !== '';

if (!loginOn) startGame();
else void showGate();

async function showGate(): Promise<void> {
  const [{ initializeApp }, authMod, fs] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
    import('firebase/firestore/lite'),
  ]);
  const { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail } = authMod;
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = fs.getFirestore(app);

  const gate = document.createElement('div');
  gate.id = 'gate';
  gate.style.cssText =
    'position:fixed;inset:0;z-index:9999;display:none;align-items:center;justify-content:center;' +
    'background:#120b06;color:#f3e7d0;font:16px/1.5 system-ui,sans-serif';
  gate.innerHTML = `
    <form style="display:grid;gap:12px;width:min(90vw,340px)">
      <h1 style="margin:0;font-size:24px">GANDIVA · Sign in</h1>
      <input name="email" type="email" placeholder="Email" autocomplete="email" required style="padding:12px;font:inherit">
      <input name="password" type="password" placeholder="Password (6+ characters)" autocomplete="current-password" minlength="6" required style="padding:12px;font:inherit">
      <button name="signin" type="submit" style="padding:12px;font:inherit">Sign in</button>
      <button name="signup" type="button" style="padding:12px;font:inherit">Create account</button>
      <button name="reset" type="button" style="background:none;border:0;color:inherit;text-decoration:underline;font:inherit">Forgot password</button>
      <p role="alert" style="margin:0;min-height:1.5em;color:#ffb38a"></p>
    </form>`;
  document.body.appendChild(gate);

  const form = gate.querySelector('form') as HTMLFormElement;
  const msg = gate.querySelector('p') as HTMLParagraphElement;
  const email = (): string => (form.elements.namedItem('email') as HTMLInputElement).value.trim();
  const password = (): string => (form.elements.namedItem('password') as HTMLInputElement).value;
  const fail = (e: unknown): void => {
    const code = (e as { code?: string }).code ?? '';
    msg.textContent =
      code === 'auth/email-already-in-use' ? 'That email already has an account. Use Sign in.' :
      code === 'auth/weak-password' ? 'Use a password of 6 or more characters.' :
      code === 'auth/invalid-email' ? 'That email address is not valid.' :
      code === 'auth/too-many-requests' ? 'Too many tries. Wait a few minutes.' :
      'Wrong email or password.';
  };

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    msg.textContent = '';
    signInWithEmailAndPassword(auth, email(), password()).catch(fail);
  });
  (form.elements.namedItem('signup') as HTMLButtonElement).addEventListener('click', () => {
    if (!form.reportValidity()) return;
    msg.textContent = '';
    createUserWithEmailAndPassword(auth, email(), password()).catch(fail);
  });
  (form.elements.namedItem('reset') as HTMLButtonElement).addEventListener('click', () => {
    if (!email()) { msg.textContent = 'Type your email first.'; return; }
    sendPasswordResetEmail(auth, email())
      .then(() => { msg.textContent = 'If that email has an account, a reset link is on its way.'; })
      .catch(fail);
  });

  onAuthStateChanged(auth, (user) => {
    if (!user) { gate.style.display = 'flex'; return; }
    const entry = { uid: user.uid, email: user.email, at: fs.serverTimestamp(), device: navigator.userAgent };
    Promise.all([
      fs.setDoc(fs.doc(db, 'users', user.uid), { email: user.email, lastLogin: fs.serverTimestamp() }, { merge: true }),
      fs.addDoc(fs.collection(db, 'logins'), entry),
    ]).catch(() => { /* a failed log entry must not stop play */ });
    startGame();
  });
}
