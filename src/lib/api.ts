export const NO_CONNECTION = "No connection. Please check your internet and try again.";

export interface ApiReply {
  ok: boolean;
  status: number;
  data: any;
  json: () => Promise<any>;
}

const reply = (ok: boolean, status: number, data: any): ApiReply => ({ ok, status, data, json: async () => data });

export function createApi(getToken: () => string) {
  async function send(method: string, path: string, body?: unknown): Promise<ApiReply> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const token = getToken();
    if (token) headers.Authorization = "Bearer " + token;
    try {
      const r = await fetch(path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      try {
        return reply(r.ok, r.status, (await r.json()) ?? {});
      } catch {
        return reply(false, r.status, {});
      }
    } catch {
      return reply(false, 0, { error: NO_CONNECTION });
    }
  }
  return {
    get: (path: string) => send("GET", path),
    post: (path: string, body: unknown) => send("POST", path, body),
    put: (path: string, body: unknown) => send("PUT", path, body),
    patch: (path: string, body: unknown) => send("PATCH", path, body),
    del: (path: string, body: unknown) => send("DELETE", path, body)
  };
}
