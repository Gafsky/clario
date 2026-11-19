// A link that opened Clario (from a reminder, a message, a notification) is
// remembered while the app signs in and loads the business, then opened.
// Only Clario's own screens are allowed, so a link can't send the app anywhere odd.

const SCREENS = /^(debts|debt\/[\w-]+|product\/[\w-]+|entry\/[\w-]+|reports|exports|staff|plus|account|stock|activity|assistant|join)$/;

// "clario://debt/123?x=1", "https://…/debt/123" or "/debt/123" → "/debt/123", or null.
export function screenFromLink(link: string | null | undefined): string | null {
  if (!link) return null;
  const path = link
    .replace(/^https?:\/\/[^/]*/i, '') // a web link: drop the site
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, '') // clario://debt/1: the screen starts right after the scheme
    .replace(/^\/+/, '')
    .split(/[?#]/)[0]
    .replace(/\/+$/, '');
  return SCREENS.test(path) ? `/${path}` : null;
}
