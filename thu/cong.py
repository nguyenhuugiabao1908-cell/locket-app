# cong.py <chứng chỉ> <khóa> <nhật ký> <tên miền> : cổng https trước máy chủ thử 8787, chèn thêm /thu.js vào trang chính và ghi nhật ký trang gửi về
import http.client, http.server, os, ssl, sys
CERT, KEY, LOG, HOST = sys.argv[1:5]; here = os.path.dirname(os.path.abspath(__file__)); log = open(LOG, 'a', buffering=1)
context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); context.load_cert_chain(CERT, KEY)
SKIP = {'host', 'connection', 'accept-encoding', 'content-length', 'transfer-encoding', 'keep-alive', 'upgrade'}
class Gate(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    timeout = 60
    def reply(self, status, headers, body):
        self.send_response(status)
        for name, value in headers: self.send_header(name, value)
        self.send_header('content-length', str(len(body))); self.end_headers()
        if self.command != 'HEAD': self.wfile.write(body)
    def go(self):
        body = self.rfile.read(int(self.headers.get('content-length') or 0))
        if self.path == '/thu-log': log.write(body.decode('utf-8', 'replace') + '\n'); return self.reply(204, [], b'')
        if self.path == '/thu.js': return self.reply(200, [('content-type', 'text/javascript'), ('cache-control', 'no-store')], open(here + '/thu.js', 'rb').read())
        link = http.client.HTTPConnection('127.0.0.1', 8787, timeout=50)
        headers = {k: v.replace(f'https://{HOST}', 'http://localhost:8787') for k, v in self.headers.items() if k.lower() not in SKIP}
        link.request(self.command, self.path, body or None, {**headers, 'host': 'localhost:8787'})
        answer = link.getresponse(); data = answer.read()
        if (answer.getheader('content-type') or '').startswith('text/html') and b'js/native.js' in data: data = data.replace(b'<script type="module" src="js/native.js">', b'<script src="/thu.js"></script>\n<script type="module" src="js/native.js">', 1)
        self.reply(answer.status, [(k, v) for k, v in answer.getheaders() if k.lower() not in SKIP], data)
    do_GET = do_POST = do_HEAD = do_PUT = do_DELETE = go
    def log_message(self, *a): pass
class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True
    def finish_request(self, request, address):  # bắt tay TLS trong luồng riêng, một máy treo không chặn các máy khác
        request.settimeout(30); super().finish_request(context.wrap_socket(request, server_side=True), address)
    def handle_error(self, request, address): pass
Server(('0.0.0.0', 443), Gate).serve_forever()
