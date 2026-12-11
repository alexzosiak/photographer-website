export async function readAdminApiResponse<T>(response: Response): Promise<T> {
    const fallback = response.status === 401
        ? 'Your session has expired. Sign in again.'
        : response.status === 413
            ? 'The server rejected this upload because it is too large. Try a smaller photo.'
            : response.status === 404
                ? 'The requested API endpoint was not found. Check the website deployment.'
                : `The server returned an unexpected response (HTTP ${response.status}). Please try again. If this continues, check the server logs.`;

    if (response.redirected || !response.headers.get('content-type')?.toLowerCase().includes('application/json')) {
        throw new Error(fallback);
    }

    let data: unknown;
    try { data = await response.json(); }
    catch { throw new Error(fallback); }

    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error(fallback);
    if (!response.ok) {
        const error = 'error' in data ? data.error : undefined;
        throw new Error(typeof error === 'string' && error.trim() ? error : fallback);
    }
    return data as T;
}
