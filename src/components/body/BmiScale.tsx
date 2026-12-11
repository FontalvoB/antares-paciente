/** Banda de referencia y extremos visibles de la escala. */
const BMI_REF_LO = 18.5;
const BMI_REF_HI = 24.9;
const BMI_SCALE_MIN = 15;
const BMI_SCALE_MAX = 35;
const portion = (bmi: number) => (bmi - BMI_SCALE_MIN) / (BMI_SCALE_MAX - BMI_SCALE_MIN) * 100;

export function BmiScale({ bmi, locale, referenceLabel }: { bmi: number; locale: string; referenceLabel?: string }) {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  return (
    <div className="bp-bmi-scale" aria-hidden="true">
      <div className="bp-bmi-track">
        <span className="bp-bmi-healthy" style={{ left: `${portion(BMI_REF_LO)}%`, width: `${portion(BMI_REF_HI) - portion(BMI_REF_LO)}%` }} />
        <span className="bp-bmi-pin" style={{ left: `${Math.min(100, Math.max(0, portion(bmi)))}%` }} />
      </div>
      <div className="bp-bmi-legend">
        <span>{number.format(BMI_SCALE_MIN)}</span>
        <span>{referenceLabel && `${referenceLabel} `}{number.format(BMI_REF_LO)}–{number.format(BMI_REF_HI)}</span>
        <span>{number.format(BMI_SCALE_MAX)}</span>
      </div>
    </div>
  );
}
