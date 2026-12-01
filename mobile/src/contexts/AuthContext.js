import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '../utils/supabase';

const AuthContext = createContext(null);

export function useAuth() {
  return useContext(AuthContext);
}

function withUid(user) {
  return user ? { ...user, uid: user.id } : null;
}

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  async function loadProfile(user) {
    if (!user) {
      setUserProfile(null);
      return null;
    }
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();
    if (error) {
      console.warn('[profiles] load error:', error.message);
      setUserProfile(null);
      return null;
    }
    setUserProfile(data ?? null);
    return data;
  }

  async function signIn(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw new Error(error.message);
    if (data.user) {
      setCurrentUser(withUid(data.user));
      await loadProfile(data.user);
    }
    return data;
  }

  async function signUp(email, password, profile = {}) {
    const fullName = `${profile.firstName || ''} ${profile.lastName || ''}`.trim();
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: fullName },
      },
    });
    if (error) throw new Error(error.message);

    if (data.user && data.session) {
      await supabase
        .from('profiles')
        .update({
          full_name: fullName || null,
          contact_number: profile.contactNumber || null,
        })
        .eq('id', data.user.id);
      setCurrentUser(withUid(data.user));
      await loadProfile(data.user);
    }
    return data;
  }

  async function updateProfile(updates) {
    if (!currentUser) throw new Error('Not signed in');
    const { data, error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', currentUser.id)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    setUserProfile(data);
    return data;
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
    setCurrentUser(null);
    setUserProfile(null);
  }

  useEffect(() => {
    let active = true;

    supabase.auth
      .getSession()
      .then(async ({ data: { session }, error }) => {
        if (!active) return;
        if (error) console.warn('[auth] getSession:', error.message);
        const user = session?.user ?? null;
        setCurrentUser(withUid(user));
        if (user) await loadProfile(user);
        if (active) setLoading(false);
      })
      .catch((err) => {
        if (active) {
          console.warn('[auth] session error:', err.message);
          setLoading(false);
        }
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user ?? null;
      setCurrentUser(withUid(user));
      if (user) {
        setTimeout(() => {
          if (active) loadProfile(user);
        }, 0);
      } else {
        setUserProfile(null);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const value = {
    currentUser,
    userProfile,
    isAdmin: userProfile?.role === 'admin',
    isStaff: userProfile?.role === 'admin' || userProfile?.role === 'operator',
    isDriver: userProfile?.role === 'driver',
    isOperator:
      userProfile?.role === 'operator' ||
      userProfile?.role === 'admin' ||
      userProfile?.role === 'driver',
    signIn,
    signUp,
    signOut,
    updateProfile,
    loading,
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
}
