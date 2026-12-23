'use strict';

function classifyConsoleMessage(type, message) {
  const text = String(message || '');
  if (/Download the React DevTools/i.test(text)) return 'REACT_DEV_TOOLING';
  if (type === 'error' && /Failed to load resource: the server responded with a status of 503 \(Service Unavailable\)/i.test(text)) return 'EXPECTED_SYNTHETIC_SERVICE_UNAVAILABLE';
  if (/favicon\.ico|net::ERR_ABORTED|ResizeObserver loop/i.test(text)) return 'BROWSER_NOISE';
  if (type === 'warning' && /Warning: React|Each child in a list|validateDOMNesting|hydration/i.test(text)) return 'REACT_WARNING';
  if (type === 'warning') return 'APPLICATION_WARNING';
  if (type === 'error') return 'APPLICATION_ERROR';
  return 'INFO';
}

function classifyRequestFailure(url, errorText) {
  if (String(url).startsWith('blob:') && /ERR_ABORTED|aborted/i.test(String(errorText))) return 'EXPECTED_BLOB_ABORT';
  if (/ERR_ABORTED|aborted/i.test(String(errorText))) return 'NAVIGATION_ABORT';
  return 'NETWORK_FAILURE';
}

function isExpectedNetworkStatus(url, status) {
  if (Number(status) === 401 && /\/api\/auth\/me(?:\?|$)/u.test(String(url))) return true;
  if (Number(status) === 400) {
    try {
      const parsed = new URL(String(url));
      if (
        parsed.pathname.endsWith('/api/public/busqueda') &&
        Number(parsed.searchParams.get('page')) === 999999
      ) return true;
      if (
        parsed.pathname.endsWith('/api/public/busqueda') &&
        (parsed.searchParams.get('q') || '').length > 512
      ) return true;
    } catch {
      // The request URL can be malformed in synthetic browser failures.
    }
  }
  if (Number(status) === 503) {
    try {
      const parsed = new URL(String(url));
      if (
        parsed.pathname.endsWith('/api/public/busqueda') &&
        parsed.searchParams.get('q') === 'UX_QA_SERVICE_UNAVAILABLE'
      ) return true;
    } catch {
      // The request URL can be malformed in synthetic browser failures.
    }
  }
  return Number(status) >= 400 && /\.map(?:\?|$)|favicon\.ico/i.test(String(url));
}

module.exports = { classifyConsoleMessage, classifyRequestFailure, isExpectedNetworkStatus };
