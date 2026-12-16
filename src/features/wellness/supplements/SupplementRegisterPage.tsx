import { useQueryClient } from "@tanstack/react-query";
import { ScreenState } from "../../../components/shell/ScreenState";
import { useApp } from "../../../context/AppContext";
import { useMedicationCapabilities } from "../../../hooks/useMedicationCapabilities";
import { useI18n } from "../../../i18n/I18nContext";
import { HomeActionPage } from "../home/HomeActionPage";
import { SupplementRegisterForm } from "./SupplementRegisterSheet";
import { supplementCopy } from "./supplement-form";
import "./supplements.css";

/**
 * Registrar suplemento (P2 · 14, AWA-209) como vista completa: se abre desde
 * Suplementos y su volver regresa allí. Al guardar refresca las tomas (la misma
 * consulta que lee Inicio), confirma con un aviso y vuelve. Sin permiso del
 * módulo solo lo explica.
 */
export function SupplementRegisterPage() {
  const { t } = useI18n();
  const { goBack, showToast } = useApp();
  const queryClient = useQueryClient();
  const { canManage, owner, isLoading } = useMedicationCapabilities();
  if (!canManage || !owner) {
    return (
      <HomeActionPage
        kind="supplement-register"
        title={t("Registrar suplemento")}
      >
        {isLoading ? (
          <ScreenState kind="loading" rows={2} />
        ) : (
          <p className="sp-card sp-quiet" role="status">
            {t("No tienes acceso a este módulo.")}
          </p>
        )}
      </HomeActionPage>
    );
  }
  return (
    <SupplementRegisterForm
      key={owner}
      owner={owner}
      onSaved={async (productType) => {
        await queryClient.invalidateQueries({
          queryKey: ["medications", "workspace", owner],
        });
        showToast(t(supplementCopy(productType).saved), "ok");
        goBack();
      }}
      frame={({ body, footer, title }) => (
        <HomeActionPage
          kind="supplement-register"
          title={title}
          footer={footer}
        >
          {body}
        </HomeActionPage>
      )}
    />
  );
}
