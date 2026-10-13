// api/jira-proxy.js
import https from 'node:https';

// Allow corporate / internal SSL certificates on port 4169
const agent = new https.Agent({
  rejectUnauthorized: false,
});

export default async function handler(req, res) {
  // Extract target path from query string or URL
  const queryPath = req.query.path;
  const subPath = Array.isArray(queryPath) ? queryPath.join('/') : (queryPath || '');
  
  // Reconstruct target Jira URL preserving query parameters
  const targetUrl = new URL(`https://jira.mynagad.com:4169/${subPath}`);
  
  // Forward all query parameters (like jql, fields, expand, maxResults)
  for (const [key, value] of Object.entries(req.query)) {
    if (key !== 'path') {
      targetUrl.searchParams.set(key, String(value));
    }
  }

  const token = process.env.VITE_JIRA_PAT || '';
  const authHeader = req.headers['authorization'] || (token ? `Bearer ${token}` : '');

  return new Promise((resolve) => {
    const proxyReq = https.request(
      targetUrl.toString(),
      {
        method: req.method || 'GET',
        agent,
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          ...(authHeader ? { 'Authorization': authHeader } : {}),
        },
      },
      (proxyRes) => {
        // Pass through Jira response status and headers
        res.writeHead(proxyRes.statusCode || 200, {
          'Content-Type': proxyRes.headers['content-type'] || 'application/json',
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        });

        proxyRes.pipe(res);
        proxyRes.on('end', () => resolve());
      }
    );

    proxyReq.on('error', (err) => {
      console.error('Jira Proxy Connection Error:', err.message);
      res.status(502).json({
        error: 'Cannot reach Jira instance from Vercel.',
        details: err.message,
      });
      resolve();
    });

    if (req.body) {
      proxyReq.write(typeof req.body === 'string' ? req.body : JSON.stringify(req.body));
    }
    proxyReq.end();
  });
}