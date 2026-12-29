# QuantRounds accounts

All practice pages work as a guest. The account button appears in the site header and the editor. With no provider configured it shows guest mode. With either credential pair configured, it offers the available sign-in methods. Signed-in drafts, bookmarks, practice and [submission history](progress.md) belong to the account. Guest data stays in the browser profile unless you choose drafts to copy from the dashboard.

## Configure a development provider

1. Pick a single browser origin. The examples use `http://127.0.0.1:3000`. Use that origin in the browser, in `APP_PUBLIC_URL` and in the provider configuration. Do not switch between `localhost` and `127.0.0.1` during sign-in.
2. Register a [GitHub OAuth app](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps) or a [Google web application client](https://developers.google.com/identity/openid-connect/openid-connect). Use the exact callback in the table below. For Google, configure the consent screen and add any required test users.
3. Supply both settings for each enabled provider. Compose reads the root `.env` and passes credentials only to the API. For a direct Java launch, set the environment variables on the Java process. A missing identifier or secret disables that provider.
4. Restart the API, or run `docker compose up -d --build api`. Open [QuantRounds](http://127.0.0.1:3000), choose **Sign in**, and select the provider.

| Provider | Callback on the frontend | API environment variables |
| --- | --- | --- |
| GitHub | `http://127.0.0.1:3000/login/oauth2/code/github` | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` |
| Google | `http://127.0.0.1:3000/login/oauth2/code/google` | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |

Keep credentials in server-side configuration. Exclude them from the repository and client bundles. For an HTTPS deployment, use its HTTPS origin, change the provider callbacks and set `SESSION_COOKIE_SECURE=true`. Keep OAuth callback query strings out of access logs.

## Account and session model

Spring Security validates the provider response. GitHub's numeric ID and Google's OIDC subject are scoped to their respective providers. First sign-in creates a UUID account and a separate provider identity together. Repeat sign-ins update the display name. The same name or email on two providers never merges accounts. The database does not store access tokens, email addresses or passwords for users.

Next.js forwards a small set of same-origin requests to Spring Boot. The Java service holds the session in memory, with a 30-minute idle timeout. An API restart invalidates active sessions but preserves accounts in PostgreSQL. The browser receives an HTTP-only `QRSESSION` cookie with `SameSite=Lax`.

| Request | Expected behavior |
| --- | --- |
| `GET /api/session` | Returns a nullable user, available providers and a CSRF token. This response must stay private and uncached. |
| `GET /api/me` | Returns the account ID and display name or 401 for guests. |
| `GET /oauth2/authorization/{provider}` | Starts the authorization-code flow for a configured provider. |
| `GET /login/oauth2/code/{provider}` | Handles the callback and returns to the home page. A denied or failed login displays a retry message. |
| `POST /api/logout` | Requires the current session’s `X-CSRF-TOKEN`. A successful request invalidates the session and returns 204. |

The [Spring Security OAuth setup](https://docs.spring.io/spring-security/reference/servlet/oauth2/login/core.html) and [CSRF reference](https://docs.spring.io/spring-security/reference/servlet/exploits/csrf.html) explain the provider and request handling used here.

## Smoke test

Start with a fresh browser session. Confirm you can open a problem without signing in. After signing in, open the account menu and check the display name. Verify that `/api/me` returns the same account ID when you sign out and back in through the same provider. After sign-out, `/api/me` should return 401. Canceling consent should leave the practice workspace accessible.

The automated backend suite exercises PostgreSQL and local provider responses. A live sign-in smoke test still requires a configured client for each provider.
