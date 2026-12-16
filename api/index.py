"""Vercel Python Function: all public routes use the existing HTTP handler."""
import os
from functools import lru_cache

from app import BillRequestHandler
from bill_analyzer.db import init_db


@lru_cache(maxsize=1)
def prepare_database(url):
    init_db(url)


class handler(BillRequestHandler):
    cloud = True

    def surge_request(self):
        return (self.path.startswith("/api/") and
                self.headers.get("Origin") == "https://neewii-bill.surge.sh")

    def end_headers(self):
        if self.surge_request():
            self.send_header("Access-Control-Allow-Origin", "https://neewii-bill.surge.sh")
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Expose-Headers", "Content-Disposition")
        super().end_headers()

    def do_OPTIONS(self):
        if not self.surge_request():
            self.send_error_json("来源未授权", 403)
            return
        self.send_response(204)
        self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE")
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Filename")
        self.send_header("Access-Control-Max-Age", "600")
        self.end_headers()

    @property
    def db_path(self):
        return os.environ.get("DATABASE_URL", "")

    def prepare(self):
        if not self.check_access(require_cloud=True):
            return False
        try:
            prepare_database(self.db_path)
            return True
        except Exception:
            self.send_error_json("云数据库连接或初始化失败，请检查 Neon 连接设置", 503)
            return False

    def do_GET(self):
        if self.prepare():
            super().do_GET()

    def do_POST(self):
        if self.prepare():
            super().do_POST()

    def do_DELETE(self):
        if self.prepare():
            super().do_DELETE()
