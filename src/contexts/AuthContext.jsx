import { createContext, useContext, useState, useEffect } from 'react'
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  createUserWithEmailAndPassword
} from 'firebase/auth'
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore'
import { auth, db } from '../firebase'

const AuthContext = createContext(null)

export function useAuth() {
  return useContext(AuthContext)
}

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null)
  const [userProfile, setUserProfile] = useState(null)
  const [loading, setLoading] = useState(true)

  async function signIn(email, password) {
    const cred = await signInWithEmailAndPassword(auth, email, password)
    // Fetch role from users collection
    const snap = await getDoc(doc(db, 'users', cred.user.uid))
    if (snap.exists()) {
      setUserProfile({ id: snap.id, ...snap.data() })
    }
    return cred
  }

  async function signUp(email, password, profile) {
    const cred = await createUserWithEmailAndPassword(auth, email, password)
    await setDoc(doc(db, 'users', cred.user.uid), {
      username: email,
      first_name: profile.firstName || '',
      last_name: profile.lastName || '',
      contact_number: profile.contactNumber || '',
      role: profile.role || 'driver',
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
      deleted: false,
    })
    setUserProfile({ id: cred.user.uid, ...profile, role: profile.role || 'driver' })
    return cred
  }

  function signOut() {
    setUserProfile(null)
    return firebaseSignOut(auth)
  }

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user)
      if (user) {
        const snap = await getDoc(doc(db, 'users', user.uid))
        if (snap.exists()) {
          setUserProfile({ id: snap.id, ...snap.data() })
        }
      } else {
        setUserProfile(null)
      }
      setLoading(false)
    })
    return unsub
  }, [])

  const value = {
    currentUser,
    userProfile,
    isAdmin: userProfile?.role === 'admin' || userProfile?.role === 'bf_staff',
    isDriver: userProfile?.role === 'driver',
    signIn,
    signUp,
    signOut,
    loading,
  }

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  )
}
