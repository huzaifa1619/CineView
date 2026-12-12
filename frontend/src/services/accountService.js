import { apiRequest } from './api';

export function fetchAccount(signal) {
  return apiRequest('/account', { signal });
}

export function accountRequest(binding, path, method, body) {
  return apiRequest('/account' + path, {
    method,
    headers: { 'X-Account-Session': binding },
    body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
  });
}
