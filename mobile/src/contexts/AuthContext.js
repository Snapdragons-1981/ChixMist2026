import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../utils/firebase';

const AuthContext = createContext(null);

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  async function signIn(email, password) {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    const snap = await getDoc(doc(db, 'users', cred.user.uid));
    if (snap.exists()) {
      setUserProfile({ id: snap.id, ...snap.data() });
    }
    return cred;
  }

  async function signUp(email, password, profile = {}) {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    const uid = cred.user.uid;
    const role = profile.role || 'operator';

    await setDoc(doc(db, 'users', uid), {
      username: email,
      first_name: profile.firstName || profile.first_name || '',
      last_name: profile.lastName || profile.last_name || '',
      contact_number: profile.contactNumber || profile.contact_number || '',
      role,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
      deleted: false,
    });

    if (role === 'driver') {
      await setDoc(doc(db, 'drivers', uid), {
        name: `${profile.firstName || profile.first_name || ''} ${profile.lastName || profile.last_name || ''}`.trim(),
        email,
        phone: profile.contactNumber || profile.contact_number || '',
        contact: profile.contactNumber || profile.contact_number || '',
        employee_id: profile.employee_id || '',
        assigned_truck_id: profile.assigned_truck_id || '',
        user_id: uid,
        address: profile.address || '',
        age: parseInt(profile.age) || 0,
        id_no: profile.idNo || profile.id_no || '',
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
        deleted: false,
      });
    }

    setUserProfile({
      id: uid,
      username: email,
      first_name: profile.firstName || profile.first_name || '',
      last_name: profile.lastName || profile.last_name || '',
      contact_number: profile.contactNumber || profile.contact_number || '',
      role,
      ...profile,
    });
    return cred;
  }

  function signOut() {
    setUserProfile(null);
    return firebaseSignOut(auth);
  }

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        const snap = await getDoc(doc(db, 'users', user.uid));
        if (snap.exists()) {
          setUserProfile({ id: snap.id, ...snap.data() });
        } else {
          setUserProfile(null);
        }
      } else {
        setUserProfile(null);
      }
      setLoading(false);
    });
    return unsub;
  }, []);

  const value = {
    currentUser,
    userProfile,
    isAdmin: userProfile?.role === 'admin' || userProfile?.role === 'bf_staff',
    isDriver: userProfile?.role === 'driver',
    isOperator: userProfile?.role === 'operator' || userProfile?.role === 'admin' || userProfile?.role === 'bf_staff',
    signIn,
    signUp,
    signOut,
    loading,
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
}
