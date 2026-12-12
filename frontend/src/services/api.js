class ApiClientError extends Error {
  constructor(message, status, errors = null) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

async function apiRequest(endpoint, options = {}) {
  const { headers = {}, ...rest } = options;
  const isFormData = typeof FormData !== 'undefined' && rest.body instanceof FormData;

  const response = await fetch(`/api${endpoint}`, {
    credentials: 'include',
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      'X-Requested-With': 'XMLHttpRequest',
      ...headers,
    },
    ...rest,
  });

  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await response.json();
  }

  if (!response.ok) {
    throw new ApiClientError(
      data?.message || 'Request failed. Please try again.',
      response.status,
      data?.errors || null
    );
  }

  return data;
}

function isRequestUnavailable(error) {
  return !error.status || error.status >= 500;
}

export { ApiClientError, apiRequest, isRequestUnavailable };
