"""GoRoBo local build helper. Python 3.9+, arduino-cli and Espressif's esp32:esp32 3.x core.
Run on your computer as a normal user. Compile only sketches you trust.
Stop with Ctrl+C. Never share the session code. No USB or network upload is performed.
"""
import hmac
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import secrets
import shutil
import subprocess
import tempfile
from threading import Lock

ORIGIN = 'https://go-robo.vercel.app'
HOST = '127.0.0.1'
PORT = 8732
TOKEN = secrets.token_hex(12)
BUSY = Lock()


def compile_sketch(source):
    with tempfile.TemporaryDirectory(prefix='gorobo-') as temp:
        sketch = Path(temp) / 'Sketch'
        sketch.mkdir()
        (sketch / 'Sketch.ino').write_bytes(source)
        out = Path(temp) / 'out'
        result = subprocess.run(
            ['arduino-cli', 'compile', '--fqbn', 'esp32:esp32:esp32',
             '--output-dir', str(out), '--jobs', '2', str(sketch)],
            stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
            timeout=240, cwd=temp)
        if result.returncode:
            raise ValueError(result.stdout.decode('utf-8', 'replace')[-6000:].replace(temp, ''))
        binary = out / 'Sketch.ino.merged.bin'
        if not binary.exists():
            raise ValueError('No merged.bin generated. Install Espressif Arduino core 3.x.')
        return binary.read_bytes()


class BuildHandler(BaseHTTPRequestHandler):
    def allowed(self):
        return (self.headers.get('Origin') == ORIGIN and
                self.headers.get('Host') == f'{HOST}:{PORT}' and self.path == '/compile')

    def reply(self, status, data=b''):
        self.send_response(status)
        self.send_header('Access-Control-Allow-Origin', ORIGIN)
        self.send_header('Access-Control-Allow-Methods', 'POST')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, X-GoRoBo-Code')
        self.send_header('Access-Control-Allow-Private-Network', 'true')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Type', 'application/octet-stream' if status == 200 else 'text/plain')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self.reply(204 if self.allowed() else 403)

    def do_POST(self):
        if not self.allowed() or not hmac.compare_digest(self.headers.get('X-GoRoBo-Code', '').encode(), TOKEN.encode()):
            return self.reply(403, b'Check your local helper session code.')
        size = self.headers.get('Content-Length', '')
        if not size.isdigit() or not 0 < int(size) <= 262144:
            return self.reply(413, b'Sketch must be between 1 byte and 256 KB.')
        if not BUSY.acquire(False):
            return self.reply(409, b'Another build is running.')
        try:
            self.connection.settimeout(10)
            data = self.rfile.read(int(size))
            if len(data) != int(size):
                return self.reply(400, b'Incomplete sketch.')
            self.reply(200, compile_sketch(data))
        except subprocess.TimeoutExpired:
            self.reply(408, b'Build exceeded four minutes.')
        except (ValueError, OSError) as error:
            self.reply(422, str(error).encode())
        finally:
            BUSY.release()


if __name__ == '__main__':
    if not shutil.which('arduino-cli'):
        raise SystemExit('Install Arduino CLI and add it to PATH before starting this helper.')
    with ThreadingHTTPServer((HOST, PORT), BuildHandler) as server:
        print('GoRoBo ESP32 helper for', ORIGIN)
        print('Session code:', TOKEN, flush=True)
        print('Use only trusted sketches. Press Ctrl+C to stop.')
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
