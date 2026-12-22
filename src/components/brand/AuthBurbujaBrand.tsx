import { BRAND_DESCRIPTOR, BRAND_NAME } from "../../utils/brand";
import burbujaSrc from "../../assets/home-v2/pearl-home.webp";

/**
 * Marca del acceso: la orbe "Orbe A · Burbuja" (Perla Viva) sin rostro, con el
 * nombre del producto y, en la versión héroe, el descriptor. Usa `pearl-home.webp`, el mismo motivo que el export de
 * Figma del insight (`vita-insight-pearl@3x.png`) pero a mayor resolución
 * (esfera de 156 px frente a 95 px), para que el héroe crezca sin verse
 * borroso. La esfera ocupa x 60–215 y y 101–256 de 318×359; el CSS
 * (`.auth-burbuja-*` en `global.css`) la recentra y la hace flotar despacio,
 * sin animación con `prefers-reduced-motion`.
 *
 * La comparten el acceso (`LoginPage`: héroe en el panel de acceso, compacta en
 * activación y recuperación) y el splash de arranque/sesión (`AuthSplash` en
 * `App.tsx`), para que la carga y el acceso muestren la misma Burbuja. El resto
 * de la app conserva `BrandWordmark`. Decorativa (`aria-hidden`); el nombre se
 * lee como texto.
 *
 * Excepción Ionic-first justificada: ilustración de marca, sin equivalente
 * Ionic (skill `ionic-components` §Excepciones).
 */
export function AuthBurbujaBrand({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const classes = ["auth-burbuja-brand"];
  if (compact) classes.push("is-compact");
  if (className) classes.push(className);
  return (
    <div className={classes.join(" ")}>
      <span className="auth-burbuja" aria-hidden="true">
        <span className="auth-burbuja-float">
          <span className="auth-burbuja-aura" />
          <img
            className="auth-burbuja-img"
            src={burbujaSrc}
            alt=""
            width={318}
            height={359}
            draggable={false}
            decoding="async"
          />
        </span>
      </span>
      {compact ? (
        <strong className="auth-burbuja-name">{BRAND_NAME}</strong>
      ) : (
        // Lockup del héroe: nombre + descriptor. La versión compacta conserva
        // solo el nombre porque la cabecera del cuestionario lo coloca en su
        // grid con `display: contents`.
        <span className="auth-burbuja-lockup">
          <strong className="auth-burbuja-name">{BRAND_NAME}</strong>
          <span className="auth-burbuja-descriptor">{BRAND_DESCRIPTOR}</span>
        </span>
      )}
    </div>
  );
}
