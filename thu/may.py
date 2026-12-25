import http.server, sys, os, ssl
os.chdir(sys.argv[1]); LOG = open(sys.argv[2], 'a', buffering=1)
class H(http.server.SimpleHTTPRequestHandler):
    def do_POST(self):
        body = self.rfile.read(int(self.headers.get('content-length') or 0)).decode('utf-8', 'replace'); LOG.write(body + '\n'); self.send_response(204); self.end_headers()
    def log_message(self, *a): pass
    def end_headers(self): self.send_header('Cache-Control', 'no-store'); super().end_headers()
server = http.server.ThreadingHTTPServer(('0.0.0.0', int(sys.argv[3])), H)
if len(sys.argv) > 5:
    c = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); c.load_cert_chain(sys.argv[4], sys.argv[5]); server.socket = c.wrap_socket(server.socket, server_side=True)
server.serve_forever()
