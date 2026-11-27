// 화면에서 서버 API에 쓰기 요청을 보낼 때의 공용 규칙 (Task 90, Task 92).
// - 응답을 받지 못하면 예외 대신 noResponse를 돌려준다(화면이 한국어 문구·보관함을 정한다).
// - 본문이 JSON이 아니거나 비어 있어도 예외 없이 빈 객체로 읽는다(2xx면 저장된 것으로 본다).

export type ApiPayload = Record<string, unknown>;

export type ApiResponse =
  | { kind: "response"; ok: boolean; status: number; payload: ApiPayload }
  | { kind: "noResponse" };

export async function requestApi(url: string, init: RequestInit): Promise<ApiResponse> {
  let response: Response;

  try {
    response = await fetch(url, init);
  } catch {
    return { kind: "noResponse" };
  }

  return { kind: "response", ok: response.ok, status: response.status, payload: await readApiPayload(response) };
}

export function jsonRequest(method: string, body: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

/** 서버가 보낸 오류 문구. 없으면 화면의 기본 문구. */
export function apiErrorMessage(payload: ApiPayload, fallback: string) {
  return typeof payload.error === "string" && payload.error ? payload.error : fallback;
}

/** 조회 결과를 성공 본문으로 받는다. 응답이 없으면 화면 문구, 실패 응답이면 서버 문구(없으면 화면 문구)로 예외를 던진다. */
export function okPayloadOrThrow(result: ApiResponse, fallback: string): ApiPayload {
  if (result.kind === "noResponse") throw new Error(fallback);
  if (!result.ok) throw new Error(apiErrorMessage(result.payload, fallback));
  return result.payload;
}

/** 응답 본문을 JSON 객체로 읽는다. 읽을 수 없으면 빈 객체(예외 없음). */
export async function readApiPayload(response: Response): Promise<ApiPayload> {
  try {
    const payload: unknown = await response.json();
    return payload && typeof payload === "object" ? payload as ApiPayload : {};
  } catch {
    return {};
  }
}
