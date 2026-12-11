type ContactResponse = {
    success?: boolean;
    error?: string;
    errors?: Record<string, string>;
};

export async function readContactResponse(response: Response): Promise<ContactResponse> {
    const fallback = `Your message could not be sent (HTTP ${response.status}). Please try again later or contact me on Instagram.`;
    let data: unknown;
    try { data = await response.json(); }
    catch { throw new Error(fallback); }
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error(fallback);
    const result = data as ContactResponse;
    if (result.error !== undefined && typeof result.error !== 'string') throw new Error(fallback);
    if (result.errors !== undefined && (!result.errors || typeof result.errors !== 'object' ||
        Array.isArray(result.errors) || Object.values(result.errors).some((value) => typeof value !== 'string'))) {
        throw new Error(fallback);
    }
    return result;
}
