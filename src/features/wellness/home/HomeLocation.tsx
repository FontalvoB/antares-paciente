import { Capacitor, registerPlugin } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";
import { IonButton, IonIcon, IonSkeletonText } from "@ionic/react";
import { useEffect, useState } from "react";
import { locationOutline } from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import { getAccessToken } from "../../../utils/authApi";
import { sessionUserId } from "../../../utils/sessionIdentity";
import {
  isPrecise, placeLabel, readCachedPlace, shouldLocate, shouldResolve, writeCachedPlace, type PlaceParts,
} from "./home-place";

type Place = { latitude: number; longitude: number; language: string };
type LocationState = { kind: "loading" | "prompt" | "hidden" | "retry" } | { kind: "ready"; name: string };
// Geocodificador del sistema (Apple): gratis, sin clave. Ver HomeGeocoderPlugin.swift.
const HomeGeocoder = registerPlugin<{ resolvePlace(options: Place): Promise<PlaceParts> }>("HomeGeocoder");
const pendingPlaces = new Map<string, Promise<LocationState>>();
// Una posición de hasta 5 min sirve; la alta precisión permite mostrar la calle.
const positionOptions = { enableHighAccuracy: true, timeout: 10_000, maximumAge: 5 * 60_000 };

const placeOwner = () => sessionUserId(getAccessToken());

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

async function reverseGeocode({ latitude, longitude, language }: Place, accuracyM: number | null) {
  if (Capacitor.getPlatform() === "ios") {
    // Apple recibe la posición a ~10 m para poder nombrar la calle.
    const parts = await HomeGeocoder.resolvePlace({
      latitude: Number(latitude.toFixed(4)), longitude: Number(longitude.toFixed(4)), language,
    });
    return placeLabel(parts, accuracyM);
  }
  // Fuera de iOS, el servicio gratuito sin clave solo nombra la ciudad: recibe una posición aproximada.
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

/**
 * Lugar de Inicio, pedido de vez en cuando: la dirección guardada se usa tal
 * cual por 15 min; después se mira el GPS y solo se vuelve a pedir la dirección
 * si la persona se movió, si la posición ahora es precisa o si pasó un día.
 */
function loadPlace(language: string, requestPermission = false): Promise<LocationState> {
  const owner = placeOwner();
  const key = `${owner ?? ""}.${language}`;
  const pending = pendingPlaces.get(key);
  if (pending) return pending;
  const task = (async (): Promise<LocationState> => {
    const cache = readCachedPlace(owner, language);
    const now = Date.now();
    if (cache && !shouldLocate(cache, now)) return { kind: "ready", name: cache.label };
    try {
      if (requestPermission && Capacitor.isNativePlatform()) {
        const { coarseLocation } = await Geolocation.requestPermissions({ permissions: ["coarseLocation"] });
        if (coarseLocation !== "granted") return { kind: "hidden" };
      }
      const { coords: { latitude, longitude, accuracy } } = await currentPosition();
      const accuracyM = Number.isFinite(accuracy) ? accuracy : null;
      const here = { latitude, longitude, precise: isPrecise(accuracyM) };
      if (cache && !shouldResolve(cache, here, now)) {
        writeCachedPlace(owner, language, { ...cache, checkedAt: now });
        return { kind: "ready", name: cache.label };
      }
      const name = (await reverseGeocode({ latitude, longitude, language }, accuracyM)).trim();
      if (!name) return cache ? { kind: "ready", name: cache.label } : { kind: "retry" };
      writeCachedPlace(owner, language, {
        label: name, latitude, longitude, checkedAt: now, resolvedAt: now, precise: here.precise,
      });
      return { kind: "ready", name };
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      const blocked = code === 1 || code === "OS-PLUG-GLOC-0003" || code === "OS-PLUG-GLOC-0007" || code === "OS-PLUG-GLOC-0008";
      if (blocked) return { kind: "hidden" };
      return cache ? { kind: "ready", name: cache.label } : { kind: "retry" };
    }
  })().finally(() => pendingPlaces.delete(key));
  pendingPlaces.set(key, task);
  return task;
}

export function HomeLocation() {
  const { t, lang } = useI18n();
  // La última dirección guardada se ve al instante; la actualización llega después si hace falta.
  const [state, setState] = useState<LocationState>(() => {
    const cached = readCachedPlace(placeOwner(), lang);
    return cached ? { kind: "ready", name: cached.label } : { kind: "loading" };
  });
  useEffect(() => {
    let active = true;
    const update = (next: LocationState) => { if (active) setState(next); };
    void locationPermission().then(async (permission) => {
      if (!active) return;
      if (permission === "denied") return update({ kind: "hidden" });
      if (permission !== "granted") return update({ kind: "prompt" });
      update(await loadPlace(lang));
    }).catch(() => update({ kind: "hidden" }));
    return () => { active = false; };
  }, [lang]);

  if (state.kind === "hidden") return <div className="hm2-location" />;
  if (state.kind === "loading") {
    return <div className="hm2-location" role="status" aria-label={t("Cargando ubicación…")}><IonSkeletonText /></div>;
  }
  if (state.kind === "ready") {
    return (
      <div className="hm2-location" aria-label={t("Ubicación: {place}", { place: state.name })} title={state.name}>
        <IonIcon icon={locationOutline} aria-hidden="true" />
        <span className="hm2-location-name" aria-hidden="true">{state.name}</span>
      </div>
    );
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
