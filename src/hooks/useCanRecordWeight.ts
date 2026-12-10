import { useEffect, useState } from "react";
import { getAccessToken, getMe } from "../utils/authApi";

/**
 * Autorización vigente para registrar peso (misma regla en Avatar, Perfil
 * corporal e Inicio): solo con sesión y rol confirmado por `/me`. Se reinicia en
 * `false` al cambiar de sesión o de `refreshKey`, y descarta respuestas de una
 * sesión anterior.
 */
export function useCanRecordWeight(ready: boolean, refreshKey?: unknown): boolean {
  const [canRecordWeight, setCanRecordWeight] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const token = getAccessToken();
    setCanRecordWeight(false);
    if (ready && token)
      void getMe().then((me) => {
        if (!cancelled && token === getAccessToken())
          setCanRecordWeight(me?.roles.includes("Admin") === true);
      });
    return () => {
      cancelled = true;
    };
  }, [ready, refreshKey]);
  return canRecordWeight;
}
