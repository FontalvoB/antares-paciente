import { IonButton, IonIcon } from '@ionic/react'
import { arrowBackOutline } from 'ionicons/icons'
import { useApp } from '../../context/AppContext'
import type { Profile } from '../../graphql/community'
import { useI18n } from '../../i18n/I18nContext'
import { PERLA_MARK_SRC } from "../brand/assets";

export function ComSidebar({hidden = false}: {me: Profile | null; hidden?: boolean}) {
  // KAN-135: vuelve a la pantalla que abrió Comunidad (perfil, plan o menú).
  const {navigate, moduleReturnTo} = useApp()
  const {t} = useI18n()
  if (hidden) return null
  return <IonButton fill="clear" className="com-app-return com-app-return-compact" onClick={() => navigate(moduleReturnTo)} aria-label={t('Volver a la app')} title={t('Volver a la app')}>
    <IonIcon icon={arrowBackOutline} aria-hidden="true" />
    <img src={PERLA_MARK_SRC} alt="" />
  </IonButton>
}
