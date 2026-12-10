import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { IonButton, IonSpinner } from "@ionic/react";
import { EmergencyContactsForm } from "../components/EmergencyContactsForm";
import { Screen, Scroll } from "../components/Screen";
import { PatientLayout } from "../components/PatientLayout";
import { useApp } from "../context/AppContext";
import { PaidJourneyMasthead } from "../features/wellness/components/PaidJourneyMasthead";
import { PilotAnalyticsConsent } from "../features/wellness/privacy/PilotAnalyticsConsent";
import { ObjectiveWizard } from "../features/wellness/components/objective";
import type { WizardExtraSection } from "../features/wellness/components/objective/ObjectiveWizard";
import { emergencyContactSteps } from "../features/wellness/components/objective/contactSteps";
import { EMPTY_OBJECTIVE_DRAFT } from "../features/wellness/domain";
import type { ObjectiveDraft } from "../features/wellness/domain";
import { journeyGenerationKey } from "../features/wellness/generation/journey-generation-key";
import {
  latestJourneyGeneration,
  retryJourneyGeneration,
  submitJourneyGoal,
  type JourneyGeneration,
  type PaidGeneration,
  type JourneyStatus,
} from "../features/wellness/generation/wellness-journey-api";
import { useI18n } from "../i18n/I18nContext";
import { ApiError } from "../utils/apiClient";
import {
  emergencyContactsError,
  emptyEmergencyContact,
  trimEmergencyContact,
} from "../utils/emergencyContacts";
import {
  fetchMyPatientProfile,
  updateMyEmergencyContacts,
  type PatientEmergencyContact,
  type PatientSelfProfileDto,
} from "../utils/patientProfileApi";
import "../features/wellness/wellness.css";
import "../features/wellness/paid-journey.css";
import "../features/wellness/paid-journey-setup.css";
import { notePilotSignupStart } from "../features/wellness/analytics/pilot-analytics";

function isPreparing(status: JourneyStatus | undefined) {
  return status === "pending" || status === "running";
}

const CONTACTS_UNAVAILABLE =
  "No pudimos cargar tus contactos de emergencia. Intenta de nuevo.";

/** AWA-110: el contacto principal es obligatorio. Uno ya guardado no se vuelve a pedir. */
function hasPrimaryContact(profile: PatientSelfProfileDto) {
  return Boolean(profile.emergencyName?.trim() && profile.emergencyPhone?.trim());
}

function savedContacts(profile: PatientSelfProfileDto | undefined) {
  const secondary = profile?.secondaryEmergencyContact;
  return {
    primary: {
      name: profile?.emergencyName ?? "",
      relationship: profile?.emergencyRelationship ?? "",
      phone: profile?.emergencyPhone ?? "",
      email: profile?.emergencyEmail ?? "",
    },
    secondary: secondary
      ? {
          name: secondary.name ?? "",
          relationship: secondary.relationship ?? "",
          phone: secondary.phone ?? "",
          email: secondary.email ?? "",
        }
      : emptyEmergencyContact(),
  };
}

export function WellnessJourneyPage({
  userId,
  children,
}: {
  userId: string;
  children: (generation: PaidGeneration) => ReactNode;
}) {
  const { t, lang } = useI18n();
  const { user, logout, applyPatientProfile } = useApp();
  const client = useQueryClient();
  const generationKey = journeyGenerationKey(userId, lang);
  const generation = useQuery({
    queryKey: generationKey,
    queryFn: ({ signal }) => latestJourneyGeneration(userId, signal),
    placeholderData: keepPreviousData,
    staleTime: 0,
    retry: false,
    refetchInterval: (query) =>
      isPreparing(query.state.data?.status) ? 1000 : false,
  });
  const questionnaire = !generation.isPending && generation.data == null;
  // AWA-170: sin generación previa, abrir el cuestionario es el inicio del registro con sesión.
  useEffect(() => {
    if (questionnaire) notePilotSignupStart(userId);
  }, [questionnaire, userId]);
  const profileKey = ["wellness-journey-profile", userId];
  // El alta crea el perfil sin contacto; se lee antes de pedirlo para no
  // sobrescribir uno guardado desde otro dispositivo o desde Perfil.
  const profile = useQuery({
    queryKey: profileKey,
    // Ligada a la cuenta del cuestionario: no se lee el perfil de otra sesión.
    queryFn: ({ signal }) => fetchMyPatientProfile(signal, userId),
    enabled: questionnaire,
    staleTime: Infinity,
    retry: 1,
  });
  const contactsPrefix = useId();
  const [contactEdits, setContactEdits] = useState<{
    primary?: PatientEmergencyContact;
    secondary?: PatientEmergencyContact;
  }>({});
  const saved = savedContacts(profile.data);
  const primaryContact = contactEdits.primary ?? saved.primary;
  const secondaryContact = contactEdits.secondary ?? saved.secondary;
  const needsContacts = !profile.data || !hasPrimaryContact(profile.data);
  const [edits, setEdits] = useState<Partial<ObjectiveDraft>>({});
  // El perfil puede llegar después del vínculo. Conserva las respuestas
  // explícitas del usuario, incluso si decide borrar un valor precargado.
  const draft = {
    ...EMPTY_OBJECTIVE_DRAFT,
    name: user.nombre,
    email: user.email,
    ...edits,
  };
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<
    "submit" | "retry" | "contacts" | null
  >(null);
  const locked = useRef(false);
  // Al cerrar el cuestionario (cambio de cuenta, logout) se cancela el guardado
  // pendiente de contactos para que no termine ni se reintente en otra sesión.
  const contactsSave = useRef<AbortController | null>(null);
  useEffect(() => () => contactsSave.current?.abort(), []);
  const submissionId = useRef<string | null>(null);
  const job = generation.data;

  const changeDraft = (patch: Partial<ObjectiveDraft>) => {
    submissionId.current = null;
    setActionError(null);
    setEdits((previous) => ({ ...previous, ...patch }));
  };

  async function updateGeneration(action: "submit" | "retry") {
    if (locked.current) return;
    locked.current = true;
    setSaving(true);
    setActionError(null);
    try {
      let next: JourneyGeneration;
      if (action === "submit") {
        if (needsContacts) {
          if (
            !profile.data ||
            emergencyContactsError(primaryContact, secondaryContact)
          ) {
            setActionError("contacts");
            return;
          }
          const save = new AbortController();
          contactsSave.current = save;
          try {
            const updated = await updateMyEmergencyContacts(
              trimEmergencyContact(primaryContact),
              trimEmergencyContact(secondaryContact),
              { expectedUserId: userId, signal: save.signal },
            );
            if (save.signal.aborted) return;
            client.setQueryData(profileKey, updated);
            // El SOS lee el user de sesión: sin esto, «Llamar a mi contacto»
            // quedaba deshabilitado hasta la próxima lectura del perfil.
            applyPatientProfile(updated, userId);
          } catch {
            if (save.signal.aborted) return;
            setActionError("contacts");
            return;
          } finally {
            if (contactsSave.current === save) contactsSave.current = null;
          }
        }
        submissionId.current ??= crypto.randomUUID();
        // Ante una respuesta perdida, el mismo borrador conserva su identidad.
        next = await submitJourneyGoal(userId, submissionId.current, draft);
      } else {
        if (!job) return;
        next = await retryJourneyGeneration(userId, job);
      }
      await client.cancelQueries({ queryKey: generationKey, exact: true });
      client.setQueryData(generationKey, next);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        const current = await generation.refetch();
        if (current.data) return;
      }
      setActionError(action);
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }

  // Un 404 significa «todavía no hay plan» (no_generation / journey_unavailable):
  // es el estado normal de un usuario que ya pagó y aún no respondió el cuestionario.
  // Solo un 403 (membership_inactive / consent_required) debe bloquear con el aviso de membresía.
  const noJourneyYet =
    generation.error instanceof ApiError && generation.error.status === 404;
  const changeContact =
    (slot: "primary" | "secondary") => (value: PatientEmergencyContact) => {
      setActionError(null);
      setContactEdits((previous) => ({ ...previous, [slot]: value }));
    };
  const contactsSection: WizardExtraSection | undefined = !needsContacts
    ? undefined
    : {
        title: "Contactos de emergencia",
        intro: "Una persona de confianza para avisarte si usas el SOS.",
        error: profile.data
          ? emergencyContactsError(primaryContact, secondaryContact)
          : CONTACTS_UNAVAILABLE,
        // Paso a paso en el cuestionario: una pantalla corta por contacto y sus datos opcionales.
        steps: profile.data
          ? emergencyContactSteps({
              prefix: contactsPrefix,
              primary: primaryContact,
              secondary: secondaryContact,
              onPrimaryChange: changeContact("primary"),
              onSecondaryChange: changeContact("secondary"),
              disabled: saving,
            })
          : undefined,
        content: profile.data ? (
          <EmergencyContactsForm
            prefix={contactsPrefix}
            primary={primaryContact}
            secondary={secondaryContact}
            onPrimaryChange={changeContact("primary")}
            onSecondaryChange={changeContact("secondary")}
            disabled={saving}
          />
        ) : profile.isError ? (
          <>
            <p className="wl-note wl-note-danger" role="alert">
              {t(CONTACTS_UNAVAILABLE)}
            </p>
            <IonButton
              fill="outline"
              disabled={profile.isFetching}
              onClick={() => void profile.refetch()}
            >
              {t("Reintentar")}
            </IonButton>
          </>
        ) : (
          <p role="status">
            <IonSpinner name="crescent" aria-hidden="true" /> {t("Cargando…")}
          </p>
        ),
      };
  if (job == null && (!generation.isError || noJourneyYet)) {
    return (
      <PatientLayout guidedModule="goal">
        <Screen className="journey-page journey-setup" hideNav>
          <Scroll className="journey-scroll" noNav>
            <PaidJourneyMasthead subtitle={t("Flujo de prueba")} variant="questionnaire" />
            <div className="onb-stack">
              <ObjectiveWizard
                presentation="paid"
                draft={draft}
                onChange={changeDraft}
                gate={null}
                generating={saving}
                onGenerate={() => void updateGeneration("submit")}
                extraSection={contactsSection}
              />
              {/* AWA-170: opcional; no bloquea ni retrasa el envío del cuestionario. */}
              <PilotAnalyticsConsent context="journey" />
              {actionError === "contacts" && (
                <p className="wl-note wl-note-danger" role="alert">
                  {t(
                    "No pudimos guardar tus contactos de emergencia. Revisa los datos e intenta de nuevo.",
                  )}
                </p>
              )}
              {actionError === "submit" && (
                <p className="wl-note wl-note-danger" role="alert">
                  {t(
                    "No pudimos guardar tu cuestionario. Revisa tus respuestas e intenta de nuevo.",
                  )}
                </p>
              )}
            </div>
          </Scroll>
        </Screen>
      </PatientLayout>
    );
  }

  if (job)
    return children({
      job,
      retry: () => void updateGeneration("retry"),
      retrying: saving,
      retryError: actionError === "retry",
    });

  return (
    <Screen className="journey-page" hideNav>
      <Scroll className="journey-scroll" noNav>
        {generation.isPending && (
          <div className="journey-status" role="status">
            <IonSpinner name="crescent" aria-hidden="true" />{" "}
            {t("Consultando tu plan…")}
          </div>
        )}
        {generation.isError && (
          <div className="journey-status" data-status="failed">
            <p role="alert">
              {generation.error instanceof ApiError &&
              [
                "journey_unavailable",
                "consent_required",
                "membership_inactive",
              ].includes(generation.error.code ?? "")
                ? t(
                    "Confirma tu membresía y acepta la versión vigente de los documentos para continuar.",
                  )
                : t("No pudimos consultar tu plan. Intenta de nuevo.")}
            </p>
            <IonButton
              fill="outline"
              disabled={generation.isFetching}
              onClick={() => void generation.refetch()}
            >
              {t("Reintentar conexión")}
            </IonButton>
            <IonButton fill="clear" onClick={logout}>
              {t("Cerrar sesión")}
            </IonButton>
          </div>
        )}
      </Scroll>
    </Screen>
  );
}
