import { firebaseConfig } from './firebase-config';

/**
 * Shows the sign-in screen, and calls start once someone has signed in. Both games use it:
 * the main game (src/gate.ts) and the Unity edition (src/unity-gate.ts).
 */
export function requireSignIn(begin: () => void): void {
  let started = false;
  const startGame = (): void => {
    if (started) return;
    started = true;
    document.getElementById('gate')?.remove();
    begin();
  };

  // Login is on only in the published build (the publish workflow sets VITE_REQUIRE_LOGIN).
  const loginOn = import.meta.env.VITE_REQUIRE_LOGIN === '1' && firebaseConfig.apiKey !== '';

  // read by the check of the published site, which cannot play past the sign-in screen
  document.documentElement.dataset.login = loginOn ? 'on' : 'off';

  if (!loginOn) startGame();
  else void showGate(startGame);
}

async function showGate(startGame: () => void): Promise<void> {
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
    'position:fixed;inset:0;z-index:9999;display:none;align-items:center;justify-content:center;padding:24px;' +
    'background:radial-gradient(ellipse at 50% 30%,#3a2412 0%,#120d09 70%);color:#f3ead6;font:16px/1.5 system-ui,sans-serif';
  const field = 'padding:13px 14px;font:inherit;color:#f3ead6;background:#1d150e;border:1px solid #6b5333;border-radius:8px';
  const main = 'padding:13px;font:inherit;font-weight:600;color:#1a1007;background:#e9a23b;border:0;border-radius:8px;cursor:pointer';
  const second = 'padding:12px;font:inherit;color:#f3ead6;background:transparent;border:1px solid #e9a23b;border-radius:8px;cursor:pointer';
  gate.innerHTML = `
    <form style="display:grid;gap:12px;width:min(100%,360px)">
      <h1 style="margin:0;font:400 34px/1.1 Georgia,'Noto Serif','Times New Roman',serif;letter-spacing:.06em;text-align:center">GANDIVA</h1>
      <p style="margin:0 0 8px;text-align:center;opacity:.8">Sign in to take up the bow</p>
      <input name="email" type="email" placeholder="Email" autocomplete="email" required style="${field}">
      <input name="password" type="password" placeholder="Password (6 or more characters)" autocomplete="current-password" minlength="6" required style="${field}">
      <button name="signin" type="submit" style="${main}">Sign in</button>
      <button name="signup" type="button" style="${second}">Create account</button>
      <button name="reset" type="button" style="background:none;border:0;color:inherit;text-decoration:underline;font:inherit;font-size:15px;cursor:pointer">Forgot password</button>
      <p role="alert" style="margin:0;min-height:1.5em;text-align:center;color:#ffb38a"></p>
      <a href="../privacy.html" style="color:inherit;font-size:14px;opacity:.75;text-align:center">What we keep when you sign in</a>
    </form>`;
  document.body.appendChild(gate);

  const form = gate.querySelector('form') as HTMLFormElement;
  const msg = gate.querySelector('p[role=alert]') as HTMLParagraphElement;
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
    const platform = window.matchMedia('(pointer: coarse)').matches ? 'mobile' : 'web';
    const entry = { uid: user.uid, email: user.email, at: fs.serverTimestamp(), platform, device: navigator.userAgent };
    Promise.all([
      fs.setDoc(fs.doc(db, 'users', user.uid), { email: user.email, lastLogin: fs.serverTimestamp(), lastPlatform: platform }, { merge: true }),
      fs.addDoc(fs.collection(db, 'logins'), entry),
    ]).catch(() => { /* a failed log entry must not stop play */ });
    const tally = fs.doc(db, 'stats', 'arrows');
    globalThis.__gandivaTally = {
      add: (n) => fs.setDoc(tally, { count: fs.increment(n) }, { merge: true }),
      read: () => fs.getDoc(tally).then((d) => { const c = d.data()?.count; return typeof c === 'number' ? c : 0; }),
    };
    startGame();
  });
}
