import { IonIcon } from "@ionic/react";
import type { ReactNode } from "react";

export function HomeSectionTitle({ id, icon, children }: {
  id: string;
  icon: string;
  children: ReactNode;
}) {
  return (
    <h2 className="hm2-section-title" id={id}>
      <IonIcon icon={icon} aria-hidden="true" />
      {children}
    </h2>
  );
}
