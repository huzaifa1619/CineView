import { apiRequest } from './api';

export async function registerUser({ fullName, email, password, confirmPassword }) {
  return apiRequest('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ fullName, email, password, confirmPassword }),
  });
}

export async function loginUser({ email, password }) {
  return apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function logoutUser() {
  return apiRequest('/auth/logout', {
    method: 'POST',
  });
}

export async function fetchCurrentUser() {
  return apiRequest('/auth/me', {
    method: 'GET',
  });
}
