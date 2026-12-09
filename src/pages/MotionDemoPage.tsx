import { useState } from "react";
import { IonButton } from "@ionic/react";
import {
  BottomSheet,
  ChipGroup,
  GlassCard,
  ProgressRing,
  ScaleChoice,
  Stepper,
  VitaInsight,
} from "../components/ia";
import type { ScaleChoiceOption } from "../components/ia";
import { useMotionPrefs } from "../hooks/useMotionPrefs";
import { HapticsSwitch } from "../components/HapticsSetting";
import { success } from "../services/haptics";
import "./motion-demo.css";

/**
 * Demo interna de los componentes base IA-native (AWA-204).
 *
 * Solo existe con herramientas de dev (`__DEV_TOOLS__`) y se abre con
 * `?motion-demo`: no está en la navegación, no monta sesión ni consulta
 * datos. Los textos copian los frames de Figma para compararlos a 375 pt;
 * es una página interna, por eso no pasa por i18n.
 */
const MOODS: readonly ScaleChoiceOption<number>[] = [
  { value: 1, label: "Muy mal", face: "very-bad" },
  { value: 2, label: "Mal", face: "bad" },
  { value: 3, label: "Normal", face: "neutral" },
  { value: 4, label: "Bien", face: "good" },
  { value: 5, label: "Genial", face: "great" },
];

const SYMPTOMS = [
  { value: "mareo", label: "Mareo" },
  { value: "fatiga", label: "Fatiga" },
  { value: "hambre", label: "Hambre" },
  { value: "insomnio", label: "Insomnio" },
  { value: "nauseas", label: "Náuseas" },
  { value: "cabeza", label: "Dolor de cabeza" },
  { value: "ninguno", label: "Ninguno" },
] as const;

type Unit = "g" | "mg" | "caps";
const UNITS = [
  { value: "g", label: "g" },
  { value: "mg", label: "mg" },
  { value: "caps", label: "cáps." },
] as const satisfies readonly { value: Unit; label: string }[];

export function MotionDemoPage() {
  const prefs = useMotionPrefs();
  const [mood, setMood] = useState<number>(4);
  const [pain, setPain] = useState(2);
  const [symptoms, setSymptoms] = useState<string[]>(["fatiga"]);
  const [steps, setSteps] = useState(1);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dose, setDose] = useState(5);
  const [unit, setUnit] = useState<Unit>("g");
  const [goals, setGoals] = useState<string[]>(["peso"]);

  return (
    <main className="ia-demo">
      <header className="ia-demo-head">
        <h1>Componentes base</h1>
        <p>AWA-204 · demo interna, sin datos</p>
        <dl className="ia-demo-prefs">
          <div><dt>Reduced motion</dt><dd>{prefs.reducedMotion ? "sí" : "no"}</dd></div>
          <div><dt>Reduced transparency</dt><dd>{prefs.reducedTransparency ? "sí" : "no"}</dd></div>
        </dl>
        <HapticsSwitch label="Háptica (no-op en web)" showLabel />
      </header>

      <GlassCard as="section" className="ia-demo-mood">
        <ScaleChoice label="¿Cómo te sentiste hoy?" options={MOODS} value={mood} onChange={setMood} />
      </GlassCard>

      <div className="ia-demo-pair">
        <GlassCard as="section" className="ia-demo-ring-card">
          <ProgressRing
            value={steps / 5}
            size={92}
            stroke={10}
            label="Pasos del protocolo"
            valueText={`${steps} de 5`}
          >
            <b>{steps}/5</b>
            <small>pasos</small>
          </ProgressRing>
          <IonButton size="small" fill="clear" onClick={() => setSteps((value) => (value % 5) + 1)}>
            Siguiente paso
          </IonButton>
        </GlassCard>
        <GlassCard as="section" className="ia-demo-pain">
          <h2>Dolor</h2>
          <Stepper label="Dolor" size="sm" value={pain} min={0} max={10} format={(value) => `${value} / 10`} onChange={setPain} />
        </GlassCard>
      </div>

      <ChipGroup multiple label="¿Algo más hoy?" options={SYMPTOMS} value={symptoms} onChange={setSymptoms} />

      <GlassCard as="section" className="ia-demo-home-ring">
        <ProgressRing value={0.6} label="Tu día" valueText="3 de 5">
          <b>3/5</b>
        </ProgressRing>
        <div>
          <h2>Tu día</h2>
          <p>Anillo de Inicio v2 (64 pt)</p>
        </div>
      </GlassCard>

      <VitaInsight
        leading="sparkle"
        primaryAction={{ label: "Guardar suplemento", onClick: () => setSheetOpen(true) }}
        secondaryAction={{ label: "Ahora no", onClick: () => undefined }}
      >
        <p>Tu objetivo es subir de peso y aún no tomas la creatina de hoy. ¿La guardo en tu bolsa del día y te aviso a las 17:00?</p>
      </VitaInsight>

      <VitaInsight
        leading="orb"
        primaryAction={{ label: "Añadir", onClick: () => undefined }}
        secondaryAction={{ label: "Otra idea", onClick: () => undefined }}
      >
        <p>Creatina a las 17:00 y te faltan 47 g de proteína. ¿Añado yogur griego?</p>
      </VitaInsight>

      <IonButton expand="block" shape="round" className="ia-demo-cta" onClick={() => setSheetOpen(true)}>
        Abrir sheet
      </IonButton>

      <BottomSheet
        isOpen={sheetOpen}
        onDismiss={() => setSheetOpen(false)}
        title="Registrar suplemento"
        footer={(
          <IonButton
            expand="block"
            shape="round"
            className="ia-demo-cta"
            onClick={() => {
              success();
              setSheetOpen(false);
            }}
          >
            Guardar suplemento
          </IonButton>
        )}
      >
        <p className="ia-demo-field">Dosis</p>
        <div className="ia-demo-dose">
          <Stepper label="Dosis" value={dose} min={1} max={50} onChange={setDose} />
          <ChipGroup label="Unidad" hideLabel options={UNITS} value={unit} onChange={setUnit} className="ia-demo-units" />
        </div>
        <ChipGroup
          multiple
          label="Objetivo relacionado"
          options={[
            { value: "peso", label: "Subir de peso" },
            { value: "fuerza", label: "Fuerza" },
            { value: "recuperacion", label: "Recuperación" },
          ]}
          value={goals}
          onChange={setGoals}
          className="ia-demo-goals"
        />
      </BottomSheet>
    </main>
  );
}
