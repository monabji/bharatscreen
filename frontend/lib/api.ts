import type { JobResponse } from "./types";

export const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001"
).replace(/\/$/, "");

export class ApiClientError extends Error {
  code: string;
  status: number;

  constructor(code: string, status: number, message: string) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function parseError(response: Response): Promise<ApiClientError> {
  let code = "INTERNAL";
  let message = "The request failed. Try again.";
  try {
    const body = (await response.json()) as { error?: string; message?: string };
    code = body.error ?? code;
    message = body.message ?? message;
  } catch {
    // Keep the generic message.
  }
  return new ApiClientError(code, response.status, message);
}

export async function createJob(
  fasta: string,
  filename: string,
  signal?: AbortSignal,
): Promise<{ jobId: string; pollUrl: string; deduplicated?: boolean }> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/jobs`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ fasta, filename }),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiClientError(
      "NETWORK",
      0,
      "Could not reach the screening service. Check that the API is running.",
    );
  }
  if (!response.ok) throw await parseError(response);
  return (await response.json()) as { jobId: string; pollUrl: string; deduplicated?: boolean };
}

export async function getJob(jobId: string, signal?: AbortSignal): Promise<JobResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/jobs/${encodeURIComponent(jobId)}`, {
      cache: "no-store",
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiClientError("NETWORK", 0, "Lost connection to the screening service.");
  }
  if (!response.ok) throw await parseError(response);
  return (await response.json()) as JobResponse;
}

export async function getReportUrl(
  jobId: string,
): Promise<{ url: string; expiresIn: number }> {
  const response = await fetch(`${API_BASE}/jobs/${encodeURIComponent(jobId)}/report`, {
    cache: "no-store",
  });
  if (!response.ok) throw await parseError(response);
  return (await response.json()) as { url: string; expiresIn: number };
}

export async function checkHealth(): Promise<{ status: string }> {
  const response = await fetch(`${API_BASE}/health`, { cache: "no-store" });
  if (!response.ok) throw await parseError(response);
  return (await response.json()) as { status: string };
}
