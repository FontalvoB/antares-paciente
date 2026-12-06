import type { ReactNode, Ref } from "react";
import { BackButton } from "./BackButton";

/**
 * Cabecera común de pantalla (aw-ux-base): volver opcional, título `h1` y
 * acciones. La safe-area superior la aplica el marco `app-safe-viewport`.
 */
export function AppHeader({
  title,
  back,
  actions,
  titleRef,
}: {
  title: string;
  back?: { label: string; onBack: () => void };
  actions?: ReactNode;
  titleRef?: Ref<HTMLHeadingElement>;
}) {
  return (
    <header className="ui-header">
      {back && <BackButton label={back.label} onBack={back.onBack} />}
      <h1
        className="ui-header-title"
        ref={titleRef}
        tabIndex={titleRef ? -1 : undefined}
      >
        {title}
      </h1>
      {actions && <div className="ui-header-actions">{actions}</div>}
    </header>
  );
}
