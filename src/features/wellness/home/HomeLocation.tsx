import { Capacitor, registerPlugin } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";
import { IonButton, IonIcon, IonSkeletonText } from "@ionic/react";
import { useEffect, useState } from "react";
import { locationOutline } from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";

type Place = { latitude: number; longitude: number; language: string };
type LocationState = { kind: "loading" | "prompt" | "hidden" | "retry" } | { kind: "ready"; name: string };
const HomeGeocoder = registerPlugin<{ resolvePlace(options: Place): Promise<{ name: string }> }>("HomeGeocoder");
const sessionPlaces = new Map<string, string>();
const pendingPlaces = new Map<string, Promise<LocationState>>();
const positionOptions = { enableHighAccuracy: false, timeout: 8_000, maximumAge: 0 };

async function locationPermission() {
  if (Capacitor.isNativePlatform()) return (await Geolocation.checkPermissions()).coarseLocation;
  if (!navigator.geolocation) return "denied";
  try {
    return (await navigator.permissions?.query({ name: "geolocation" }))?.state ?? "prompt";
  } catch {
    return "prompt";
  }
}

function currentPosition() {
  if (Capacitor.isNativePlatform()) return Geolocation.getCurrentPosition(positionOptions);
  return new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, positionOptions);
  });
}

async function reverseGeocode({ latitude, longitude, language }: Place) {
  if (Capacitor.getPlatform() === "ios") {
    return (await HomeGeocoder.resolvePlace({ latitude, longitude, language })).name;
  }
  const query = new URLSearchParams({
    latitude: latitude.toFixed(2), longitude: longitude.toFixed(2), localityLanguage: language,
  });
  const response = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?${query}`, {
    credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) return "";
  const data = await response.json();
  return [data.city, data.locality].find((value): value is string => typeof value === "string" && Boolean(value.trim())) ?? "";
}

function loadPlace(language: string, requestPermission = false): Promise<LocationState> {
  const pending = pendingPlaces.get(language);
  if (pending) return pending;
  const task = (async (): Promise<LocationState> => {
    try {
      if (requestPermission && Capacitor.isNativePlatform()) {
        const { coarseLocation } = await Geolocation.requestPermissions({ permissions: ["coarseLocation"] });
        if (coarseLocation !== "granted") return { kind: "hidden" };
      }
      const { coords: { latitude, longitude } } = await currentPosition();
      // Inicio solo necesita una localidad. Ambos geocodificadores reciben coordenadas aproximadas.
      const name = (await reverseGeocode({
        latitude: Number(latitude.toFixed(2)), longitude: Number(longitude.toFixed(2)), language,
      })).trim();
      if (!name) return { kind: "retry" };
      sessionPlaces.set(language, name);
      return { kind: "ready", name };
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      const blocked = code === 1 || code === "OS-PLUG-GLOC-0003" || code === "OS-PLUG-GLOC-0007" || code === "OS-PLUG-GLOC-0008";
      return { kind: blocked ? "hidden" : "retry" };
    }
  })().finally(() => pendingPlaces.delete(language));
  pendingPlaces.set(language, task);
  return task;
}

export function HomeLocation() {
  const { t, lang } = useI18n();
  const [state, setState] = useState<LocationState>({ kind: "loading" });
  useEffect(() => {
    let active = true;
    const update = (next: LocationState) => { if (active) setState(next); };
    void locationPermission().then(async (permission) => {
      if (!active) return;
      if (permission === "denied") {
        sessionPlaces.clear();
        return update({ kind: "hidden" });
      }
      if (permission !== "granted") return update({ kind: "prompt" });
      const name = sessionPlaces.get(lang);
      update(name ? { kind: "ready", name } : await loadPlace(lang));
    }).catch(() => update({ kind: "hidden" }));
    return () => { active = false; };
  }, [lang]);

  if (state.kind === "hidden") return <div className="hm2-location" />;
  if (state.kind === "loading") {
    return <div className="hm2-location" role="status" aria-label={t("Cargando ubicación…")}><IonSkeletonText /></div>;
  }
  if (state.kind === "ready") {
    return <div className="hm2-location"><IonIcon icon={locationOutline} aria-hidden="true" /><span>{state.name}</span></div>;
  }
  return (
    <div className="hm2-location">
      <IonButton fill="clear" onClick={() => {
        setState({ kind: "loading" });
        void loadPlace(lang, state.kind === "prompt").then(setState);
      }}>
        <IonIcon slot="start" icon={locationOutline} aria-hidden="true" />
        {state.kind === "prompt" ? t("Activar ubicación") : t("Reintentar ubicación")}
      </IonButton>
    </div>
  );
}
