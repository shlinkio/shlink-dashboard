import type { Session, SessionStorage } from 'react-router';
import { redirect } from 'react-router';
import type { Authenticator } from 'remix-auth';
import type { AuthStrategies } from './auth.server';
import { CREDENTIALS_STRATEGY } from './auth.server';
import type { SessionData, ShlinkSessionData } from './session-context';

/**
 * Wraps a SessionStorage and Authenticator to perform common authentication and session checking/commiting/destroying
 * operations
 */
export class AuthHelper {
  readonly #authenticator: Authenticator<AuthStrategies>;
  readonly #sessionStorage: SessionStorage<ShlinkSessionData>;

  constructor(authenticator: Authenticator<AuthStrategies>, sessionStorage: SessionStorage<ShlinkSessionData>) {
    this.#authenticator = authenticator;
    this.#sessionStorage = sessionStorage;
  }

  async login(request: Request, url: URL): Promise<Response> {
    const [sessionData, session] = await Promise.all([
      this.#authenticator.authenticate(CREDENTIALS_STRATEGY, request),
      this.sessionFromRequest(request),
    ]);
    session.set('sessionData', sessionData);

    const redirectTo = url.searchParams.get('redirect-to');
    const successRedirect = redirectTo && !redirectTo.toLowerCase().startsWith('http') ? redirectTo : '/';

    return redirect(successRedirect, {
      headers: { 'Set-Cookie': await this.#sessionStorage.commitSession(session) },
    });
  }

  async logout(request: Request): Promise<Response> {
    const session = await this.sessionFromRequest(request);
    return redirect('/login', {
      headers: { 'Set-Cookie': await this.#sessionStorage.destroySession(session) },
    });
  }

  async getSession(request: Request, url: URL): Promise<SessionData | undefined>;
  async getSession(request: Request, url: URL, onMissingSessionRedirectTo: string): Promise<SessionData>;
  async getSession(request: Request, url: URL, onMissingSessionRedirectTo?: string): Promise<SessionData | undefined> {
    const [sessionData] = await this.sessionAndData(request);
    if (onMissingSessionRedirectTo && !sessionData) {
      throw redirect(onMissingSessionRedirectTo);
    }

    // Redirect logged-in users with a temp password to the change-password form, unless that's already the active route
    if (sessionData?.tempPassword && url.pathname !== '/change-password') {
      throw redirect('/change-password');
    }

    return sessionData;
  }

  /**
   * Refresh an active session expiration, to avoid expiring cookies for users which are active in the app
   * @todo Return a response with the cookie already set, as login and logout methods do
   */
  async refreshSessionExpiration(request: Request): Promise<string | undefined> {
    return this.updateSession(request, {});
  }

  /**
   * Update and commit current session, if any, with the changed information
   * @todo Return a response with the cookie already set, as login and logout methods do
   */
  async updateSession(request: Request, newSessionData: Partial<SessionData>): Promise<string | undefined> {
    const [sessionData, session] = await this.sessionAndData(request);
    if (sessionData) {
      session.set('sessionData', { ...sessionData, ...newSessionData });
      return await this.#sessionStorage.commitSession(session);
    }

    return undefined;
  }

  private sessionFromRequest(request: Request): Promise<Session<ShlinkSessionData>> {
    return this.#sessionStorage.getSession(request.headers.get('cookie'));
  }

  private async sessionAndData(request: Request): Promise<[SessionData | undefined, Session<ShlinkSessionData>]> {
    const session = await this.sessionFromRequest(request);
    return [session.get('sessionData'), session];
  }

  async isAuthenticated(request: Request, url: URL): Promise<boolean> {
    const sessionData = await this.getSession(request, url);
    return !!sessionData;
  }
}
