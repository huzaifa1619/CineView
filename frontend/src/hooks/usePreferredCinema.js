import { createContext, useContext, useSyncExternalStore } from 'react';

export const PreferredCinemaContext = createContext(null);

// Keep legacy browser selections available to guests only.
const key = 'cineview.preferredCinemaId';
const changeEvent = 'cineview:preferred-cinema';
let memoryValue = null;

export function getGuestPreference() {
  try {
    const value = localStorage.getItem(key);
    return /^\d+$/.test(value ?? '') && Number(value) > 0 && Number(value) <= 2147483647 ? Number(value) : null;
  } catch {
    return memoryValue;
  }
}

export function setGuestPreference(id) {
  memoryValue = id;
  try {
    if (id === null) localStorage.removeItem(key);
    else localStorage.setItem(key, String(id));
  } catch {
    // Keep the preference available for this tab when storage is blocked.
  }
  window.dispatchEvent(new Event(changeEvent));
}

function subscribe(onChange) {
  const onStorage = (event) => { if (event.key === key || event.key === null) onChange(); };
  window.addEventListener('storage', onStorage);
  window.addEventListener(changeEvent, onChange);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(changeEvent, onChange);
  };
}

export function useGuestPreference() {
  return useSyncExternalStore(subscribe, getGuestPreference, () => null);
}

export function usePreferredCinema() {
  return useContext(PreferredCinemaContext);
}
