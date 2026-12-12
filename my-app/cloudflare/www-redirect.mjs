export function wwwRedirect(request) {
    const url = new URL(request.url);
    if (url.hostname !== 'www.viktoriamokina.com') return null;
    url.protocol = 'https:';
    url.host = 'viktoriamokina.com';
    url.port = '';
    return Response.redirect(url.toString(), 301);
}
