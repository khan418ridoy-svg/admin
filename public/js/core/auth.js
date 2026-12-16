import { state } from './state.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';

let auth = null;

export async function initAuth() {
  const res = await fetch('/api/config');
  const { firebase, lowStock } = await res.json();
  if (lowStock) state.lowStock = lowStock;
  if (!firebase?.apiKey) throw new Error('Firebase web config নেই');
  auth = getAuth(initializeApp(firebase));
}

export const login = (email, password) => signInWithEmailAndPassword(auth, email, password);
export const logout = () => signOut(auth);
export const onAuth = (cb) => onAuthStateChanged(auth, cb);
export const getToken = async () => (auth?.currentUser ? auth.currentUser.getIdToken() : null);
