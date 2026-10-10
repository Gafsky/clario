// An error whose message was written for the person using the app. Anything
// else (bugs, library errors) is shown as a plain, generic message instead of
// leaking technical text onto the screen.
export class UserFacingError extends Error {}

export function messageFor(error: unknown, fallback = 'Something went wrong. Pull down or try again.'): string {
  if (error instanceof UserFacingError) return error.message;
  console.warn('[error]', error);
  return fallback;
}
