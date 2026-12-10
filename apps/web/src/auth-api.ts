export function postAuth(path: string, payload: object = {}) {
  return fetch(`/api/auth/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export const authUnavailable = 'Chưa kết nối được. Bạn thử lại nhé.';
const authRateLimited = 'Bạn thử hơi nhiều lần. Đợi một lát rồi thử lại nhé.';

export function authResponseError(response: Response, fallback = authUnavailable) {
  return response.status === 429 ? authRateLimited : fallback;
}
