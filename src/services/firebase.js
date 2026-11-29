import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyCXCSegFmW7CZcTlnryXp5YCV7bc4mxrss',
  authDomain: 'rise-515012.firebaseapp.com',
  projectId: 'rise-515012',
  storageBucket: 'rise-515012.firebasestorage.app',
  messagingSenderId: '1013151979499',
  appId: '1:1013151979499:web:b52e883198ece78b2aebae',
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
export const db = getFirestore(app);
