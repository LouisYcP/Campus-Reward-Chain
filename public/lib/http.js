export async function api(path, options = {}) {
  const authToken = window.sessionStorage.getItem("crc-auth-token");
  const request = {
    method: options.method || "GET",
    headers: {
      "Content-Type": "application/json"
    }
  };

  if (authToken) {
    request.headers.Authorization = `Bearer ${authToken}`;
  }

  if (options.body) {
    request.body = JSON.stringify(options.body);
  }

  const response = await fetch(path, request);
  const payload = await response.json();

  if (!response.ok || payload.success === false) {
    throw new Error(payload.error || "요청을 처리하지 못했습니다.");
  }

  return payload.data;
}
