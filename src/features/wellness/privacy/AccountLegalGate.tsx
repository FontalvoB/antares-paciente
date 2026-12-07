import { IonButton, IonCheckbox, IonSpinner } from "@ionic/react";
import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Screen, Scroll } from "../../../components/Screen";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import { ApiError, apiFetch } from "../../../utils/apiClient";
import { getAccessToken } from "../../../utils/authApi";
import { createConsentRequestKey } from "../../../utils/legalConsents";
import { sessionUserId } from "../../../utils/sessionIdentity";

interface AccountDocument {
  scope: "account-terms" | "account-privacy";
  document: { versionId: string; version: string; title: string; content: string; locale: "es" | "en" };
  receiptId: string | null;
  acceptedAt: string | null;
}

interface AccountLegalStatus {
  locale: "es" | "en";
  enforcementEnabled: boolean;
  acceptanceRequired: boolean;
  documents: AccountDocument[];
}

const path = "/api/v1/me/account-legal-consents";
export const AccountLegalStatusContext = createContext<AccountLegalStatus | null>(null);

const unavailableCode = "ACCOUNT_LEGAL_DOCUMENT_UNAVAILABLE";
const errorCode = (error: unknown) =>
  typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
const allAccepted = (status: AccountLegalStatus) =>
  status.documents.length > 0 && status.documents.every(item => Boolean(item.receiptId));

/**
 * `membership`: cuenta con membresía pagada vinculada. Se exige aceptar los
 * documentos publicados aunque el flag global de este build esté apagado, y
 * nunca se entra sin un recibo por documento (si faltan documentos, se espera).
 */
export function useAccountLegalAccess(active: boolean, membership = false) {
  const { lang } = useI18n();
  const enabled = active && (membership || import.meta.env.VITE_ENFORCE_ACCOUNT_LEGAL_CONSENTS === "true");
  const accountId = enabled ? sessionUserId(getAccessToken()) : null;
  const status = useQuery({
    queryKey: ["account-legal-consents", accountId, lang],
    enabled: enabled && Boolean(accountId),
    retry: false,
    staleTime: 0,
    queryFn: ({ signal }) => apiFetch<AccountLegalStatus>(path + "?locale=" + lang, {
      expectedUserId: accountId ?? undefined, signal,
    }),
  });

  const verified = status.isFetchedAfterMount && !status.isError ? status.data : undefined;
  const accepted = verified !== undefined && !verified.acceptanceRequired && (!membership || allAccepted(verified));
  const loading = Boolean(accountId) && (status.isFetching || status.isPending);
  return {
    accountId,
    membership: enabled && membership,
    status: enabled ? verified ?? null : null,
    canEnter: !enabled || accepted,
    loading,
    // Documentos sin publicar: el servidor lo indica, o una membresía recibe un estado sin documentos pendientes.
    unavailable: enabled && !loading && (errorCode(status.error) === unavailableCode
      || membership && verified !== undefined && !accepted && !verified.documents.some(item => !item.receiptId)),
    reload: status.refetch,
  };
}

type Access = ReturnType<typeof useAccountLegalAccess>;

export function AccountLegalPrompt({ access }: { access: Access }) {
  const { logout } = useApp();
  const { t } = useI18n();
  const title = useRef<HTMLHeadingElement>(null);
  const pending = access.status?.documents.filter(item => !item.receiptId) ?? [];
  const pendingVersions = pending.map(item => item.document.versionId).join(",");
  useEffect(() => { title.current?.focus(); }, [pendingVersions]);

  return (
    <Screen hideNav>
      <Scroll className="wellness-privacy-scroll" noNav>
        <main className="wellness-privacy">
          <h1 ref={title} tabIndex={-1}>
            {access.membership ? t("Tu membresía está activa") : t("Documentos de la cuenta")}
          </h1>
          {access.membership && !access.unavailable && (
            <p>{t("Antes de empezar tu cuestionario, revisa y acepta los Términos y la Política de privacidad.")}</p>
          )}
          {pending.length > 0 && access.accountId && access.status ? (
            <PendingDocuments
              key={access.accountId + ":" + pendingVersions}
              items={pending}
              locale={access.status.locale}
              accountId={access.accountId}
              reload={access.reload}
            />
          ) : access.loading ? (
            <p role="status"><IonSpinner name="crescent" /> {t("Comprobando los documentos de tu cuenta…")}</p>
          ) : access.membership && access.unavailable ? (
            <>
              <p role="status">{t("Tu cuenta ya está vinculada a tu membresía.")}</p>
              <p>{t("Los Términos y la Política de privacidad todavía no están disponibles. Cuando se publiquen podrás aceptarlos y empezar tu cuestionario.")}</p>
              <IonButton onClick={() => void access.reload()}>{t("Reintentar")}</IonButton>
            </>
          ) : (
            <>
              <p role="alert">{t("No pudimos comprobar los documentos de tu cuenta. Intenta de nuevo.")}</p>
              {access.accountId && <IonButton onClick={() => void access.reload()}>{t("Reintentar")}</IonButton>}
            </>
          )}
          <IonButton fill="clear" onClick={() => void logout()}>{t("Cerrar sesión")}</IonButton>
        </main>
      </Scroll>
    </Screen>
  );
}

/**
 * AWA-110: todos los documentos pendientes en una sola pantalla. Cada uno se
 * lee completo, tiene su propia casilla y genera su propio recibo versionado.
 */
function PendingDocuments({ items, locale, accountId, reload }: {
  items: AccountDocument[];
  locale: AccountLegalStatus["locale"];
  accountId: string;
  reload: Access["reload"];
}) {
  const { t } = useI18n();
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const idempotencyKeys = useRef(new Map<string, string>());
  const accepted = useRef(new Set<string>());
  const currentRequest = useRef<AbortController | null>(null);
  const allChecked = items.every(item => checked[item.document.versionId]);
  useEffect(() => () => currentRequest.current?.abort(), []);

  const accept = async () => {
    if (currentRequest.current || !allChecked) return;
    const request = new AbortController();
    currentRequest.current = request;
    setSaving(true);
    setError(false);
    try {
      for (const { document } of items) {
        // Tras un fallo parcial, un documento ya aceptado no se vuelve a enviar.
        if (accepted.current.has(document.versionId)) continue;
        const key = idempotencyKeys.current.get(document.versionId) ?? createConsentRequestKey();
        idempotencyKeys.current.set(document.versionId, key);
        await apiFetch(path + "/acceptances", {
          body: { versionId: document.versionId, locale, idempotencyKey: key },
          expectedUserId: accountId, signal: request.signal,
        });
        accepted.current.add(document.versionId);
      }
      await reload();
    } catch (failure) {
      if (request.signal.aborted) return;
      if (failure instanceof ApiError && failure.code === "ACCOUNT_LEGAL_VERSION_CHANGED") {
        // La nueva versión llega con otra clave de componente y casillas vacías.
        await reload();
      } else {
        setError(true);
      }
    } finally {
      currentRequest.current = null;
      if (!request.signal.aborted) setSaving(false);
    }
  };

  return (
    <>
      {items.map(({ document, scope }) => (
        <section key={document.versionId} className="wellness-privacy-card" aria-labelledby={"account-legal-" + scope}>
          <h2 id={"account-legal-" + scope}>{document.title}</h2>
          <p>{t("Versión {version}", { version: document.version })}</p>
          <div lang={document.locale} style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{document.content}</div>
          <IonCheckbox
            checked={Boolean(checked[document.versionId])}
            disabled={saving}
            aria-describedby={"account-legal-" + scope}
            onIonChange={event => {
              const value = event.detail.checked;
              setChecked(previous => ({ ...previous, [document.versionId]: value }));
            }}
          >
            {t("He leído y acepto el documento mostrado.")}
          </IonCheckbox>
        </section>
      ))}
      <IonButton expand="block" disabled={!allChecked || saving} onClick={() => void accept()}>
        {t(saving ? "Guardando…" : "Aceptar y continuar")}
      </IonButton>
      {error && <p role="alert">{t("No pudimos guardar tu decisión. Intenta de nuevo.")}</p>}
    </>
  );
}

export function AccountLegalSummary() {
  const status = useContext(AccountLegalStatusContext);
  const { lang, t } = useI18n();
  if (!status?.enforcementEnabled) return null;
  const displayDate = new Intl.DateTimeFormat(lang, { dateStyle: "medium" });
  return (
    <section className="wellness-privacy-card">
      <h2>{t("Documentos de la cuenta")}</h2>
      {status.documents.map(({ scope, document, acceptedAt }) => (
        <div className="wellness-privacy-choice" key={scope}>
          <p>{document.title}</p>
          <p>{t("Versión {version}", { version: document.version })}</p>
          {acceptedAt ? (
            <time dateTime={acceptedAt}>{t("Aceptado el {date}", { date: displayDate.format(new Date(acceptedAt)) })}</time>
          ) : <p>{t("Pendiente de aceptación.")}</p>}
        </div>
      ))}
    </section>
  );
}
