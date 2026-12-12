const prefix = 'cv_idem_';

const keyFor = (userId, reservationId) => `${prefix}${userId}_${reservationId}`;

export function checkoutAttempt(userId, reservationId, value) {
  const key = keyFor(userId, reservationId);
  try {
    if (value === null) sessionStorage.removeItem(key);
    else if (value) sessionStorage.setItem(key, value);
    else return sessionStorage.getItem(key);
  } catch { /* The server also enforces one booking per reservation. */ }
  return null;
}

export function clearCheckoutAttempts() {
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const key = sessionStorage.key(i);
      if (key.startsWith(prefix)) sessionStorage.removeItem(key);
    }
  } catch { /* An unavailable browser store has no accessible attempts. */ }
}
