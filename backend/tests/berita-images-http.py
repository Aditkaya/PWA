"""Run the real image router against a controlled AYPSIS HTTP fixture."""
import base64
import http.server
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1cAAAAASUVORK5CYII=')


class Source(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == '/uploads/redirect.png':
            self.send_response(302)
            self.send_header('Location', '/uploads/html.png')
            self.end_headers()
            return
        valid = self.path in ['/uploads/pamflet/test.png', '/storage/test.png', '/uploads/pamflet/test%20image.png']
        self.send_response(200 if valid or self.path == '/uploads/html.png' else 404)
        self.send_header('Content-Type', 'image/png' if valid else 'text/html')
        self.end_headers()
        self.wfile.write(PNG if valid else b'<html>Missing image or login page</html>')

    def log_message(self, *_):
        pass


with http.server.ThreadingHTTPServer(('127.0.0.1', 0), Source) as source, tempfile.TemporaryDirectory(prefix='pwa-image-http-') as temp:
    threading.Thread(target=source.serve_forever, daemon=True).start()
    origin = f'http://127.0.0.1:{source.server_port}'
    subprocess.run(['php', 'backend/tests/berita-images.php', origin], cwd=ROOT, check=True)
    subprocess.run(['php', '-d', 'disable_functions=curl_init', 'backend/tests/berita-images.php', origin], cwd=ROOT, check=True)
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    env = dict(os.environ, AYPSIS_BASE_URL=origin, AYPSIS_PUBLIC_DIR=temp + '/source', UPLOAD_BASE_DIR=temp + '/backend', PWA_BACKEND_UPLOADS_DIR=temp + '/uploads')
    with open(temp + '/router.log', 'w+') as log:
        server = subprocess.Popen(['php', '-S', f'127.0.0.1:{port}', 'backend/routes/api.php'], cwd=ROOT, env=env, stdout=log, stderr=log, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        try:
            for _ in range(50):
                try:
                    with socket.create_connection(('127.0.0.1', port), timeout=.1):
                        break
                except OSError:
                    time.sleep(.1)
            for path in ['/uploads/pamflet/test.png', '/storage/test.png', '/uploads/pamflet/test%20image.png']:
                for _ in range(2):  # first request downloads; second serves the local cache
                    with urllib.request.urlopen(f'http://127.0.0.1:{port}{path}') as response:
                        assert response.status == 200
                        assert response.headers['Content-Type'] == 'image/png'
                        assert response.read() == PNG
            for path in ['/uploads/missing.png', '/uploads/html.png', '/uploads/redirect.png']:
                try:
                    urllib.request.urlopen(f'http://127.0.0.1:{port}{path}')
                    raise AssertionError('Expected image HTTP 404')
                except urllib.error.HTTPError as error:
                    assert error.code == 404
            log.flush()
            log.seek(0)
            assert 'download_failed' in log.read()
            print('HTTP router checks passed: download, cache, storage, encoded paths, failed sources, error logging')
        finally:
            server.terminate()
            server.wait(timeout=10)
            source.shutdown()
