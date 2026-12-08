import { Authenticator } from 'remix-auth';
import { FormStrategy } from 'remix-auth/form';
import type { Strategy } from 'remix-auth/strategy';
import type { UsersService } from '../users/UsersService.server';
import { credentialsSchema } from './credentials-schema.server';
import type { SessionData } from './session-context';

export const CREDENTIALS_STRATEGY = 'credentials';

export type AuthStrategies = Record<string, Strategy<SessionData, any>>;

function getAuthStrategies(usersService: UsersService): AuthStrategies {
  return {
    // Add strategy to login via credentials form
    [CREDENTIALS_STRATEGY]: new FormStrategy(async ({ form }): Promise<SessionData> => {
      const { username: providedUsername, password } = credentialsSchema.parse({
        username: form.get('username'),
        password: form.get('password'),
      });

      const { publicId, displayName, role, username, tempPassword } = await usersService.getUserByCredentials(
        providedUsername,
        password,
      );
      return { publicId, displayName, role, username, tempPassword };
    }),

    // TODO Add other strategies, like oAuth for SSO
  };
}

export function createAuthenticator(usersService: UsersService): Authenticator<AuthStrategies> {
  const strategies = getAuthStrategies(usersService);
  const authenticator = new Authenticator({ strategies });

  return authenticator;
}
