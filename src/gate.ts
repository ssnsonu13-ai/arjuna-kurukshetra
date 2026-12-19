import './core/tally';
import { requireSignIn } from './signin';

requireSignIn(() => void import('./main'));
