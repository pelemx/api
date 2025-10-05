// api/proxy.js
import fetch from 'node-fetch';

export default async function handler(request, response) {
  const targetUrl = request.query.url;

  // 1. Validate that a URL was provided
  if (!targetUrl) {
    return response.status(400).send('Error: The "url" parameter is missing.');
  }

  let decodedUrl;
  try {
    decodedUrl = decodeURIComponent(targetUrl);
  } catch (e) {
    return response.status(400).send('Error: Invalid URL encoding.');
  }

  // 2. Security Check: Only allow requests to specific hosts
  const allowedHosts = [
    'upos-bstar1-mirrorakam.akamaized.net',
    'upos-sz-mirrorcosbstar1.bilivideo.com'
  ];
  const host = new URL(decodedUrl).hostname;

  if (!allowedHosts.includes(host)) {
    return response.status(403).send('Error: Host is not allowed.');
  }

  // 3. Prepare headers to send to the target video server
  const headersToServer = {
    'Origin': 'https://www.bilibili.tv',
    'Referer': 'https://www.bilibili.tv/',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  };

  // Pass along the Range header from the client if it exists (for video seeking)
  if (request.headers.range) {
    headersToServer['Range'] = request.headers.range;
  }

  try {
    // 4. Fetch the video stream from the target URL
    const targetResponse = await fetch(decodedUrl, {
      headers: headersToServer,
      redirect: 'follow'
    });

    if (!targetResponse.ok) {
      return response.status(targetResponse.status).send(`Target server error: ${targetResponse.statusText}`);
    }

    // 5. Forward the essential response headers from the video server back to the client
    const headersToClient = [
      'content-type',
      'content-length',
      'content-range',
      'accept-ranges',
      'etag'
    ];
    
    headersToClient.forEach(headerName => {
      const headerValue = targetResponse.headers.get(headerName);
      if (headerValue) {
        response.setHeader(headerName, headerValue);
      }
    });

    // 6. Set the correct HTTP status (e.g., 206 Partial Content for video streams)
    response.status(targetResponse.status);
    
    // 7. Pipe the video data directly to the client. This is the core of streaming.
    targetResponse.body.pipe(response);

  } catch (error) {
    console.error('Proxy internal error:', error);
    response.status(500).send('Internal Server Error');
  }
}

