import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ComSidebar } from '../ComSidebar'

const app = vi.hoisted(() => ({ navigate: vi.fn(), moduleReturnTo: 'prof' }))
vi.mock('../../../context/AppContext', () => ({ useApp: () => app }))
vi.mock('../../../i18n/I18nContext', () => ({ useI18n: () => ({ t: (s: string) => s }) }))

describe('ComSidebar (KAN-135)', () => {
  it('vuelve a la pantalla que abrió Comunidad, no siempre a Inicio', () => {
    render(<ComSidebar me={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Volver a la app' }))
    expect(app.navigate).toHaveBeenCalledWith('prof')
  })
})
