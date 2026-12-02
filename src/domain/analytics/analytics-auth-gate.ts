import type { CachedUserProfile, UserRole } from '../../auth/saas-auth-service.js';

export type AnalyticsAuthStatus = 'unauthenticated' | 'forbidden' | 'authorized';

export interface AnalyticsGateSession {
  userId: string;
  email: string;
  displayName: string;
  role: UserRole;
  authToken?: string;
  isSandbox?: boolean;
}

export type AnalyticsAccessResolution =
  | { status: 'unauthenticated' }
  | { status: 'forbidden'; email: string; reason: string }
  | { status: 'authorized'; session: AnalyticsGateSession };

export interface LoginCredentialValidation {
  valid: boolean;
  errors: {
    identifier?: string;
    password?: string;
  };
}

/**
 * Valida os campos de login do portal de analytics antes do envio à API.
 */
export function validateAnalyticsLoginCredentials(input: {
  identifier?: string;
  password?: string;
}): LoginCredentialValidation {
  const identifier = String(input.identifier || '').trim();
  const password = String(input.password || '');
  const errors: LoginCredentialValidation['errors'] = {};

  if (!identifier) {
    errors.identifier = 'Informe o e-mail ou usuário administrador.';
  } else if (identifier.length < 3) {
    errors.identifier = 'Informe um identificador válido.';
  }

  if (!password) {
    errors.password = 'Informe a senha de acesso.';
  } else if (password.length < 4) {
    errors.password = 'A senha deve ter ao menos 4 caracteres.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Resolve o estado de autorização do portal `/analytics.html` a partir do perfil autenticado.
 */
export function resolveAnalyticsAccess(
  profile: Pick<CachedUserProfile, 'userId' | 'email' | 'displayName' | 'role'> | null | undefined,
  options: { authToken?: string; isSandbox?: boolean } = {}
): AnalyticsAccessResolution {
  if (!profile || !profile.userId) {
    return { status: 'unauthenticated' };
  }

  if (profile.role !== 'admin') {
    return {
      status: 'forbidden',
      email: profile.email || '',
      reason: 'Sua conta não possui permissão de administrador para acessar este painel.',
    };
  }

  return {
    status: 'authorized',
    session: {
      userId: profile.userId,
      email: profile.email || '',
      displayName: profile.displayName || profile.email || 'Administrador',
      role: profile.role,
      authToken: options.authToken,
      isSandbox: Boolean(options.isSandbox),
    },
  };
}
