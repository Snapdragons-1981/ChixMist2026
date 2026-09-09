import { initializeApp } from 'firebase/app';
import { initializeAuth, getReactNativePersistence } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import ReactNativeAsyncStorage from '@react-native-async-storage/async-storage';

const firebaseConfig = {
  apiKey: 'AIzaSyBKTxZcDwxe0aDPR5pfsnwAlvzV4JP3NmI',
  authDomain: 'chixmist.firebaseapp.com',
  projectId: 'chixmist',
  storageBucket: 'chixmist.firebasestorage.app',
  messagingSenderId: '158994829893',
  appId: '1:158994829893:web:d34ff070c8ba1447c5c92c',
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = initializeAuth(app, {
  persistence: getReactNativePersistence(ReactNativeAsyncStorage),
});

export default app;
