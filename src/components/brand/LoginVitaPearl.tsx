import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { useMotionPrefs } from "../../hooks/useMotionPrefs";
import { AuthBurbujaArt } from "./AuthBurbujaBrand";
import { VitaPearl, type VitaPearlExpression, type VitaPearlHandle } from "./vita-pearl/VitaPearl";

export type LoginPearlField = "email" | "password";

export interface LoginVitaPearlHandle {
  /** Una tecla en un campo: con el correo, Vita atiende mientras se escribe. */
  typed(field: LoginPearlField): void;
  /** Acceso rechazado: gesto cálido y breve, sin alarma. */
  failed(): void;
  /**
   * Acceso confirmado: momento de logro. Devuelve los ms que conviene esperar
   * antes de cambiar de pantalla; 0 si no se vería (sin lienzo vivo, oculta o
   * con Reducir movimiento).
   */
  celebrate(): number;
}

/** El saludo espera a que entre el panel del acceso. */
const GREET_DELAY_MS = 420;
/** Sin teclas durante este tiempo, vuelve al reposo mirando el campo. */
const TYPING_IDLE_MS = 1200;
const CARING_MS = 3200;
/** Agacharse, saltar y aterrizar del logro antes de que cambie la pantalla. */
const CELEBRATION_MS = 560;
/** Pulso de cada tecla: por debajo del umbral de los ecos de voz (0,42). */
const KEY_PULSE = 0.34;
const KEY_PULSE_MS = 260;

/**
 * Hacia dónde mira en reposo: al correo, abajo; con la contraseña, discreta,
 * aparta la mirada.
 */
const GAZE: Record<LoginPearlField, { x: number; y: number }> = {
  email: { x: 0, y: 0.45 },
  password: { x: 0.45, y: -0.32 },
};

/**
 * Vita con rostro en el héroe del acceso: la misma Perla Viva de Inicio
 * (asomos y sonrisa en reposo) en la caja de la Burbuja, que queda de respaldo.
 * Saluda al aparecer, mira el campo enfocado, atiende al escribir el correo,
 * piensa mientras se valida, se entibia ante un error y celebra el acceso.
 * Con Reducir movimiento pinta cuadros quietos y no saluda ni celebra. El
 * bucle duerme solo con la página oculta o el héroe fuera de vista (teclado
 * abierto: `.kb-open` oculta la marca). Decorativa: no cambia el formulario.
 */
export function LoginVitaPearl({
  focus,
  busy,
  ref,
}: {
  focus: LoginPearlField | null;
  busy: boolean;
  ref?: Ref<LoginVitaPearlHandle>;
}) {
  const { reducedMotion } = useMotionPrefs();
  const root = useRef<HTMLSpanElement>(null);
  const pearl = useRef<VitaPearlHandle>(null);
  const [typing, setTyping] = useState(false);
  const [caring, setCaring] = useState(false);
  const keyAt = useRef(0);
  const typingTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const caringTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const reduced = useRef(reducedMotion);
  reduced.current = reducedMotion;

  const expression: VitaPearlExpression = busy
    ? "thinking"
    : caring
      ? "caring"
      : typing && !reducedMotion
        ? "listening"
        : "rest";

  useEffect(() => {
    const greet = setTimeout(() => {
      if (!reduced.current) pearl.current?.greet();
    }, GREET_DELAY_MS);
    return () => {
      clearTimeout(greet);
      clearTimeout(typingTimer.current);
      clearTimeout(caringTimer.current);
    };
  }, []);

  const keyLevel = useCallback(() => {
    const age = performance.now() - keyAt.current;
    return age < KEY_PULSE_MS ? KEY_PULSE * (1 - age / KEY_PULSE_MS) : 0;
  }, []);

  useImperativeHandle(ref, () => ({
    typed(field) {
      clearTimeout(caringTimer.current);
      setCaring(false);
      if (field !== "email" || reduced.current) return;
      keyAt.current = performance.now();
      setTyping(true);
      clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setTyping(false), TYPING_IDLE_MS);
    },
    failed() {
      clearTimeout(typingTimer.current);
      setTyping(false);
      setCaring(true);
      clearTimeout(caringTimer.current);
      caringTimer.current = setTimeout(() => setCaring(false), CARING_MS);
    },
    celebrate() {
      const element = root.current;
      const live = element?.querySelector('[data-pearl="live"]');
      if (reduced.current || !live || !element?.getClientRects().length || document.hidden) return 0;
      pearl.current?.celebrate();
      return CELEBRATION_MS;
    },
  }), []);

  return (
    <span ref={root} className="auth-burbuja-live">
      <VitaPearl
        ref={pearl}
        variant="home"
        expression={expression}
        ambient
        reducedMotion={reducedMotion}
        gaze={() => (focus ? GAZE[focus] : undefined)}
        readInputLevel={expression === "listening" ? keyLevel : undefined}
        fallback={<AuthBurbujaArt />}
      />
    </span>
  );
}
