import { shell, systemPreferences } from 'electron';
import { permissionStatusFor } from '../core/permissions';
import type { PermissionChecker } from '../ports';

const MAC_ACCESSIBILITY_SETTINGS_URL =
  'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility';

/**
 * Checagem nativa de Acessibilidade no macOS (`isTrustedAccessibilityClient`).
 * No Windows/Linux retorna sempre concedido.
 */
export function createPermissionChecker(platform: NodeJS.Platform = process.platform): PermissionChecker {
  return {
    check(prompt = false) {
      if (platform !== 'darwin') return permissionStatusFor(platform, true);
      const trusted = systemPreferences.isTrustedAccessibilityClient(prompt);
      return permissionStatusFor(platform, trusted);
    },
    openSettings() {
      if (platform === 'darwin') {
        void shell.openExternal(MAC_ACCESSIBILITY_SETTINGS_URL);
      }
    }
  };
}
