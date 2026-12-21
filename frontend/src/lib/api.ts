export const API = (
  import.meta.env.VITE_API_BASE_URL ||
  "https://lamichhaneprabal--nepali-sign-recognition-api.us-east.modal.run"
).replace(/\/$/, "");
export async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${API}${path}`, init);
  if (!response.ok) {
    const text = await response.text();
    throw new Error(
      `API ${response.status}${response.status === 422 ? ": input rejected" : ""}${text.length < 150 ? ` — ${text}` : ""}`,
    );
  }
  return response.json();
}
