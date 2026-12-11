// The Core PwcError (Core §10), as it travels inside the extension and as a page receives it (BROWSER §4.2).

export type PwcErrorData = { code: string; message: string; details?: unknown; retryable?: boolean };

export type PwcErrorObject = Error & PwcErrorData;

/** An Error named "PwcError" with the Core members. */
export function pwcError(data: PwcErrorData): PwcErrorObject {
  const error = new Error(data.message) as PwcErrorObject;
  error.name = "PwcError";
  error.code = data.code;
  if (data.details !== undefined) {
    error.details = data.details;
  }
  if (data.retryable !== undefined) {
    error.retryable = data.retryable;
  }
  return error;
}

export function unavailable(message: string): PwcErrorObject {
  return pwcError({ code: "PROVIDER_UNAVAILABLE", message, retryable: true });
}

/** The PwcError of anything thrown: the wallet's and the library's as they are, nothing else with its text. */
export function errorData(thrown: unknown): PwcErrorData {
  const e = thrown instanceof Error ? (thrown as Error & { code?: unknown; details?: unknown; retryable?: unknown }) : undefined;
  if (e?.name === "PwcError" && typeof e.code === "string") {
    return {
      code: e.code,
      message: e.message,
      ...(e.details !== undefined ? { details: e.details } : {}),
      ...(typeof e.retryable === "boolean" ? { retryable: e.retryable } : {}),
    };
  }
  if (e?.name === "ClientError" && e.code === "closed") {
    return { code: "PROVIDER_UNAVAILABLE", message: "The pairing with this wallet has ended.", retryable: true };
  }
  return { code: "INTERNAL_ERROR", message: "The extension could not perform the request." };
}
