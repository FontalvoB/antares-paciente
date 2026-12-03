import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { apiFetch } from "./apiClient";

export function requestAccountDeletion(expectedUserId: string) {
  return apiFetch<{ purgeAfter: string | null; retentionDays: number }>("/api/auth/account", {
    method: "DELETE",
    body: { confirmation: "ELIMINAR" },
    expectedUserId,
    cache: "no-store",
  });
}

/** Se ejecuta solo después de que el servidor acepte la solicitud de borrado. */
export function clearDeletedAccountData(): void {
  try { localStorage.clear(); } catch { /* Almacenamiento no disponible. */ }
  try { sessionStorage.clear(); } catch { /* Almacenamiento no disponible. */ }
  if (Capacitor.isNativePlatform()) {
    // La tarjeta de logros es el único archivo privado que se conserva en caché
    // tras compartirlo. Las copias exportadas se retiran al terminar de compartir.
    void Filesystem.deleteFile({ path: "achievement-share.png", directory: Directory.Cache }).catch(() => {});
  }
}
