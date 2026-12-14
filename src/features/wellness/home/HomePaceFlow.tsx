import { useEffect, useRef, useState } from "react";
import { HomePaceSheet } from "./HomePaceSheet";
import { useMotorPace } from "./useMotorPace";

type Props = {
  open: boolean;
  owner: string | null;
  onClose: () => void;
  onLogWeight: () => void;
  onChangeGoal: () => void;
  onViewPlan: () => void;
};

/**
 * Hoja de Acelerar lista para cualquier pantalla: lee el ritmo solo cuando se
 * abre y navega después de cerrarse, para no desmontar el modal a medias.
 */
export function HomePaceFlow({ open, owner, onClose, onLogWeight, onChangeGoal, onViewPlan }: Props) {
  const [opened, setOpened] = useState(false);
  const { state, reload } = useMotorPace(owner, opened);
  const after = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!open) return;
    // La primera apertura activa la lectura; las siguientes la repiten.
    if (opened) reload();
    else setOpened(true);
    // `opened` no es dependencia: activarlo no debe lanzar una segunda lectura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, reload]);

  const leaveFor = (action: () => void) => () => {
    after.current = action;
    onClose();
  };

  return (
    <HomePaceSheet open={open} owner={owner} state={state} onRetry={reload} onClose={onClose}
      onDidDismiss={() => {
        onClose();
        const action = after.current;
        after.current = null;
        action?.();
      }}
      onLogWeight={leaveFor(onLogWeight)} onChangeGoal={leaveFor(onChangeGoal)} onViewPlan={leaveFor(onViewPlan)} />
  );
}
