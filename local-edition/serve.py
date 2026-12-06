"""MYGSIS (Local) static server - Python stdlib only, binds 127.0.0.1 only.

Serves the built SPA from ./dist on 127.0.0.1:5190 with history fallback to index.html.
Same-origin bridges (so the browser needs no CORS and the gateway cookie stays first-party):
  /api/v1/*  -> shared GSIS gateway   http://127.0.0.1:8770/api/v1/*
  /ollama/*  -> local Ollama          http://127.0.0.1:11434/*
Nothing here stores data; the gateway owns the database and files.
"""
import http.client
import http.server
import os
import sys
from urllib.parse import urlsplit

HOST = '127.0.0.1'
PORT = int(os.environ.get('MYGSIS_PORT', '5190'))
GATEWAY = ('127.0.0.1', int(os.environ.get('GSIS_GATEWAY_PORT', '8770')))
OLLAMA = ('127.0.0.1', int(os.environ.get('OLLAMA_PORT', '11434')))
ROOT = os.path.abspath(os.environ.get('MYGSIS_DIST', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'dist')))
HOP = {'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailers',
       'transfer-encoding', 'upgrade', 'host', 'content-length'}


class Handler(http.server.SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, fmt, *args):
        sys.stderr.write('%s %s\n' % (self.log_date_time_string(), fmt % args))

    # ---- proxy ----
    def _proxy(self, target, path):
        length = int(self.headers.get('Content-Length') or 0)
        body = self.rfile.read(length) if length else None
        headers = {k: v for k, v in self.headers.items() if k.lower() not in HOP}
        headers['Host'] = '%s:%d' % target
        if body is not None:
            headers['Content-Length'] = str(len(body))
        try:
            conn = http.client.HTTPConnection(*target, timeout=600)
            conn.request(self.command, path, body=body, headers=headers)
            resp = conn.getresponse()
            data = resp.read()
        except OSError as exc:
            msg = ('{"error":"upstream_unreachable","upstream":"%s:%d","detail":"%s"}'
                   % (target[0], target[1], str(exc).replace('"', "'"))).encode()
            self.send_response(502)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(msg)))
            self.end_headers()
            self.wfile.write(msg)
            return
        self.send_response(resp.status, resp.reason)
        for k, v in resp.getheaders():
            if k.lower() not in HOP:
                self.send_header(k, v)
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(data)
        conn.close()

    def _route(self):
        path = self.path
        if path.startswith('/api/v1/') or path == '/api/v1':
            return self._proxy(GATEWAY, path)
        if path.startswith('/ollama/'):
            return self._proxy(OLLAMA, path[len('/ollama'):])
        if path == '/__mygsis_local_health':
            msg = b'{"ok":true,"app":"mygsis-local"}'
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(msg)))
            self.end_headers()
            self.wfile.write(msg)
            return None
        if self.command not in ('GET', 'HEAD'):
            self.send_error(405)
            return None
        # static with SPA fallback
        rel = urlsplit(path).path.lstrip('/')
        full = os.path.normpath(os.path.join(ROOT, rel))
        if not full.startswith(ROOT) or not os.path.isfile(full):
            self.path = '/index.html'
        return super().do_GET() if self.command == 'GET' else super().do_HEAD()

    def end_headers(self):
        if not self.path.startswith('/api/') and self.path.endswith('index.html'):
            self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    do_GET = do_HEAD = do_POST = do_PATCH = do_PUT = do_DELETE = _route


def main():
    if not os.path.isfile(os.path.join(ROOT, 'index.html')):
        sys.exit('dist/index.html not found under %s' % ROOT)
    srv = http.server.ThreadingHTTPServer((HOST, PORT), Handler)
    print('MYGSIS (Local) serving %s on http://%s:%d (gateway %s:%d)' % (ROOT, HOST, PORT, *GATEWAY), flush=True)
    srv.serve_forever()


if __name__ == '__main__':
    main()
