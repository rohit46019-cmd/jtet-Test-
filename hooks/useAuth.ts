import { useState, useEffect } from 'react';
import { User, signInWithPopup, signInWithRedirect, getRedirectResult, signOut, updateProfile } from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    // Check for cached auth user info from localStorage for instant offline load
    const cachedUser = localStorage.getItem('qf_auth_user');
    const cachedAdmin = localStorage.getItem('qf_is_admin');
    if (cachedUser) {
      try {
        const parsed = JSON.parse(cachedUser);
        setUser(parsed);
      } catch (e) {}
    }
    if (cachedAdmin === 'true') {
      setIsAdmin(true);
    }

    // Check redirect result for mobile/Vercel redirect logins
    getRedirectResult(auth).catch((err) => {
      console.warn("Redirect login check result:", err);
    });

    const unsubscribe = auth.onAuthStateChanged(async (firebaseUser) => {
      if (firebaseUser) {
        setUser(firebaseUser);
        setAuthError(null);
        localStorage.setItem('qf_auth_user', JSON.stringify({
          uid: firebaseUser.uid,
          email: firebaseUser.email,
          displayName: firebaseUser.displayName,
          photoURL: firebaseUser.photoURL
        }));

        const isUserAdmin = firebaseUser.email === 'rohit37816@gmail.com';
        setIsAdmin(isUserAdmin);
        localStorage.setItem('qf_is_admin', isUserAdmin ? 'true' : 'false');

        try {
          // Sync with MongoDB backend server
          const res = await fetch('/api/users/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: firebaseUser.uid,
              email: firebaseUser.email,
              name: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Unknown User',
              role: isUserAdmin ? 'admin' : 'user'
            })
          });
          if (res.ok) {
            const dbUser = await res.json();
            if (dbUser.role === 'admin' || isUserAdmin) {
              setIsAdmin(true);
              localStorage.setItem('qf_is_admin', 'true');
            }
          }
        } catch (e) {
          console.warn("Backend user sync error, using local state:", e);
        }
      } else {
        // If not logged in via Firebase, keep local guest cached user if manually set
        const existingLocal = localStorage.getItem('qf_auth_user');
        if (existingLocal) {
          try {
            const parsed = JSON.parse(existingLocal);
            setUser(parsed);
            if (parsed.email === 'admin@quizflash.com' || localStorage.getItem('qf_is_admin') === 'true') {
              setIsAdmin(true);
            } else {
              setIsAdmin(false);
            }
          } catch {
            setUser(null);
            setIsAdmin(false);
          }
        } else {
          setUser(null);
          setIsAdmin(false);
        }
      }
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const login = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error: any) {
      console.warn("Popup login failed, attempting redirect login:", error);
      
      if (error?.code === 'auth/unauthorized-domain') {
        const domainMsg = `Vercel domain is not authorized in Firebase Console (Authentication > Settings > Authorized Domains). Logged in as Guest user so you can test features.`;
        setAuthError(domainMsg);
        loginAsGuest();
        return;
      }

      try {
        await signInWithRedirect(auth, googleProvider);
      } catch (redirectErr: any) {
        console.error("Redirect login failed:", redirectErr);
        if (redirectErr?.code === 'auth/unauthorized-domain') {
          setAuthError(`Vercel Domain Warning: Please add domain in Firebase Console. Logged in as Guest.`);
        } else {
          setAuthError(`Login notice: ${redirectErr.message || 'Switched to Guest mode'}`);
        }
        loginAsGuest();
      }
    }
  };

  const loginAsGuest = () => {
    // If a saved device/user ID exists, keep the same ID so user doesn't lose data
    const existingId = localStorage.getItem('qf_device_id') || localStorage.getItem('qf_saved_user_id');
    const guestUid = existingId ? (existingId.startsWith('guest_') ? existingId : `guest_${existingId}`) : ('guest_' + Math.random().toString(36).substr(2, 9));
    const savedName = localStorage.getItem('qf_device_user_name') || 'Guest Learner';
    
    const guestUser: any = {
      uid: guestUid,
      email: `${guestUid}@quizflash.app`,
      displayName: savedName,
      photoURL: ''
    };
    setUser(guestUser);
    localStorage.setItem('qf_auth_user', JSON.stringify(guestUser));
    localStorage.setItem('qf_is_admin', 'false');
    localStorage.setItem('qf_saved_user_id', guestUid);
    setIsAdmin(false);
  };

  const loginWithId = async (idOrEmail: string, displayNameInput?: string, passwordOrPin?: string): Promise<{ success: boolean; isAdmin: boolean; error?: string }> => {
    const raw = (idOrEmail || '').trim();
    if (!raw) return { success: false, isAdmin: false, error: 'Please enter a valid User ID, Phone, or Email' };

    // Check if logging in as Admin credentials
    const isTargetAdmin = (raw.toLowerCase() === 'rohit@2026' || raw.toLowerCase() === 'rohit37816@gmail.com' || raw.toLowerCase() === 'admin');
    if (isTargetAdmin) {
      if (passwordOrPin === '821067') {
        const adminUser: any = {
          uid: 'admin_rohit',
          email: raw.includes('@') ? raw.toLowerCase() : 'rohit@2026',
          displayName: 'Rohit (Master Admin)',
          photoURL: ''
        };
        setUser(adminUser);
        setIsAdmin(true);
        localStorage.setItem('qf_auth_user', JSON.stringify(adminUser));
        localStorage.setItem('qf_is_admin', 'true');
        localStorage.setItem('qf_saved_user_id', adminUser.uid);
        return { success: true, isAdmin: true };
      } else if (passwordOrPin) {
        return { success: false, isAdmin: false, error: 'Invalid admin password. PIN is 821067.' };
      }
    }

    // Normal User / Student Login with SAME ID across devices
    const cleanId = raw.replace(/\s+/g, '_');
    const email = cleanId.includes('@') ? cleanId : `${cleanId}@quizflash.app`;
    const resolvedName = (displayNameInput || '').trim() || localStorage.getItem(`qf_name_${cleanId}`) || cleanId;

    const loggedUser: any = {
      uid: cleanId,
      email: email,
      displayName: resolvedName,
      photoURL: ''
    };

    setUser(loggedUser);
    setIsAdmin(false);
    localStorage.setItem('qf_auth_user', JSON.stringify(loggedUser));
    localStorage.setItem('qf_is_admin', 'false');
    localStorage.setItem('qf_saved_user_id', cleanId);
    localStorage.setItem('qf_device_id', cleanId);
    localStorage.setItem(`qf_name_${cleanId}`, resolvedName);
    localStorage.setItem('qf_device_user_name', resolvedName);

    // Sync with backend database so same ID is remembered and progress is saved
    try {
      const res = await fetch('/api/users/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: cleanId,
          email: email,
          name: resolvedName,
          role: 'user'
        })
      });
      if (res.ok) {
        const dbUser = await res.json();
        if (dbUser.role === 'admin') {
          setIsAdmin(true);
          localStorage.setItem('qf_is_admin', 'true');
        }
      }
    } catch (e) {
      console.warn("Backend sync notice for user ID:", e);
    }

    return { success: true, isAdmin: false };
  };

  const loginAsAdmin = (emailInput: string, passwordInput: string): boolean => {
    const raw = emailInput.trim().toLowerCase();
    if ((raw === 'rohit@2026' || raw === 'rohit37816@gmail.com' || raw === 'admin') && passwordInput === '821067') {
      const adminUser: any = {
        uid: 'admin_rohit',
        email: raw.includes('@') ? raw : 'rohit@2026',
        displayName: 'Rohit (Master Admin)',
        photoURL: ''
      };
      setUser(adminUser);
      setIsAdmin(true);
      localStorage.setItem('qf_auth_user', JSON.stringify(adminUser));
      localStorage.setItem('qf_is_admin', 'true');
      localStorage.setItem('qf_saved_user_id', adminUser.uid);
      return true;
    }
    return false;
  };

  const logout = async () => {
    localStorage.removeItem('qf_auth_user');
    localStorage.removeItem('qf_is_admin');
    setUser(null);
    setIsAdmin(false);
    try {
      await signOut(auth);
    } catch {}
  };

  const updateUserProfile = async (displayName: string, photoURL: string) => {
    // If real firebase user
    if (auth.currentUser) {
       try {
         await updateProfile(auth.currentUser, { displayName, photoURL });
       } catch (e) {
         console.warn("Firebase updateProfile failed:", e);
       }
    }
    
    // Update local state
    if (user) {
      const updatedUser: any = { ...user, displayName, photoURL };
      setUser(updatedUser);
      localStorage.setItem('qf_auth_user', JSON.stringify({
          uid: updatedUser.uid,
          email: updatedUser.email,
          displayName: updatedUser.displayName,
          photoURL: updatedUser.photoURL
      }));
    }
  };

  return { user, isAdmin, loading, login, loginAsGuest, loginAsAdmin, loginWithId, logout, authError, updateUserProfile };
}

