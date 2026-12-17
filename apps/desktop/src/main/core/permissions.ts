import type { PermissionStatus } from '../ports';

/** Texto orientativo aprovado (idêntico nos dois modos). */
export const MAC_PERMISSION_GUIDANCE =
  "O macOS precisa de permissão para o SlideHub funcionar. Abra Ajustes do Sistema › Privacidade e Segurança e ative o SlideHub em: " +
  "Acessibilidade (ou 'Ignorar Proteção do Sistema e dos Apps' nas versões recentes do macOS) e Monitoração de Entrada. " +
  'Depois, feche e abra o SlideHub novamente.';

export function permissionStatusFor(platform: string, trusted: boolean): PermissionStatus {
  if (platform !== 'darwin' || trusted) return { granted: true, guidance: null };
  return { granted: false, guidance: MAC_PERMISSION_GUIDANCE };
}
