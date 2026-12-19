import { requireSignIn } from './signin';

// The Unity edition's page (unity/index.html) defines startUnity; it loads the engine once someone has signed in.
requireSignIn(() => (window as unknown as { startUnity: () => void }).startUnity());
