import { useState, useEffect } from "react";
import { supabase } from "@/api/supabaseClient";

interface AuthContextType {
  loggedIn: boolean;
  userEmail: string;
  isViewer: boolean;
  checkingAuth: boolean;
  login: () => Promise<void>;
  logout: () => Promise<void>;
}

export function useAuth() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [userEmail, setUserEmail] = useState("");
  const [isViewer, setIsViewer] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setLoggedIn(!!session);
      setUserEmail(session?.user?.email || "");
      setIsViewer(session?.user?.user_metadata?.role === "viewer");
      setCheckingAuth(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setLoggedIn(!!session);
      setUserEmail(session?.user?.email || "");
      setIsViewer(session?.user?.user_metadata?.role === "viewer");
    });

    return () => subscription.unsubscribe();
  }, []);

  const login = async () => {
    // This is a helper to force re-check or trigger login flow
    setLoggedIn(true);
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setLoggedIn(false);
    setUserEmail("");
    setIsViewer(false);
  };

  return { loggedIn, userEmail, isViewer, checkingAuth, login, logout };
}
