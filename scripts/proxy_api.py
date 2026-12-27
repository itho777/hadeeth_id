"""Static server for the hadeeth.id search worktree plus a pass-through for
POST /api/search to the live Worker, so semantic mode can be exercised locally.

The page calls `/api/search` relative to its own origin; production serves that
route from the Cloudflare Worker, a plain static server does not. Proxy it.
"""
import http.server
import os
import socketserver
import urllib.error
import urllib.request

ROOT = 'G:/hadeeth_id_search'
UPSTREAM = 'https://hadeeth.id/api/search'
PORT = 8898


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def do_POST(self):
        if not self.path.startswith('/api/search'):
            self.send_error(404)
            return
        length = int(self.headers.get('Content-Length') or 0)
        body = self.rfile.read(length)
        req = urllib.request.Request(
            UPSTREAM, data=body,
            headers={
                'Content-Type': 'application/json',
                # Cloudflare answers python-urllib with 1010 ("banned browser
                # signature"). Any explicit browser UA passes.
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0 Safari/537.36',
                'Accept': 'application/json',
                'Origin': 'https://hadeeth.id',
                'Referer': 'https://hadeeth.id/',
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=40) as resp:
                payload, code = resp.read(), resp.status
        except urllib.error.HTTPError as exc:
            payload, code = exc.read(), exc.code
        except Exception as exc:  # network
            payload, code = str(exc).encode(), 502
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, *args):
        pass


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True


if __name__ == '__main__':
    os.chdir(ROOT)
    with Server(('127.0.0.1', PORT), Handler) as httpd:
        print('serving', ROOT, 'on', PORT, flush=True)
        httpd.serve_forever()
