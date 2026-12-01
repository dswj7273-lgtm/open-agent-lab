#!/usr/bin/env python3
"""Exercise the learning and content workflows on a fresh Compose test database."""

import argparse
import base64
import http.cookiejar
import io
import json
import os
import time
import urllib.error
import urllib.request
from urllib.parse import quote
import uuid
import zipfile

ACCOUNT = {"username": "smoke-test", "password": "isolated-smoke-fixture-2026"}
LESSON = "embedding-basics"
DOCUMENT = "smoke-learning-check"
NOTE = "仅在个人学习数据库中保存的验收笔记"
PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jORUAAAAASUVORK5CYII="
)


class Platform:
    def __init__(self, base_url):
        self.url = base_url.rstrip("/")
        self.cookies = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.cookies))

    def call(self, path, method="GET", value=None, *, files=None, fields=None,
             expected=200, mutation_header=True, raw=False):
        headers = {}
        body = None
        if method != "GET" and mutation_header:
            headers["X-OAL-Request"] = "open-agent-lab"
        if files:
            boundary = uuid.uuid4().hex
            lines = []
            for name, text in (fields or {}).items():
                lines.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{text}\r\n'.encode())
            for name, filename, MIME, contents in files:
                lines.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"; filename="{filename}"\r\n'
                             f'Content-Type: {MIME}\r\n\r\n'.encode() + contents + b"\r\n")
            body = b"".join(lines) + f"--{boundary}--\r\n".encode()
            headers["Content-Type"] = "multipart/form-data; boundary=" + boundary
        elif value is not None:
            body = json.dumps(value).encode()
            headers["Content-Type"] = "application/json"
        endpoint = self.url + ("/api" + path if path else "/")
        request = urllib.request.Request(endpoint, data=body, headers=headers, method=method)
        try:
            response = self.opener.open(request, timeout=12)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            payload = response.read()
            if response.status != expected:
                raise AssertionError(f"{method} {path}: expected {expected}, got {response.status}: {payload[:500]!r}")
            return payload if raw else json.loads(payload) if payload else None

    def ready(self):
        deadline = time.monotonic() + 90
        while True:
            try:
                return self.call("/auth/status")
            except (AssertionError, OSError):
                if time.monotonic() >= deadline:
                    raise
                time.sleep(2)


def archive(entries):
    result = io.BytesIO()
    with zipfile.ZipFile(result, "w", compression=zipfile.ZIP_DEFLATED) as bundle:
        for name, value in entries.items():
            data = value if isinstance(value, bytes) else json.dumps(value, ensure_ascii=False).encode()
            bundle.writestr(name, data)
    return result.getvalue()


def upload(platform, data, expected=200):
    return platform.call("/admin/packages", "POST",
                         files=[("file", "smoke-package.zip", "application/zip", data)], expected=expected)


def manifest(package_id, version):
    return {
        "packageId": package_id, "name": "验收学习资源", "version": version, "edition": "custom",
        "language": "zh-CN", "author": "smoke-test", "schemaVersion": 1, "description": "",
    }


def lesson_url(lesson=LESSON):
    return "/knowledge/" + lesson


def persisted(platform):
    lesson = platform.call(lesson_url())
    assert lesson["status"] == "COMPLETED" and lesson["note"] == NOTE and lesson["bookmarked"]
    assert "导入升级验证" in lesson["markdown"]
    assert platform.call("/me/stats")["totalMinutes"] == 25
    plans = platform.call("/study")["plans"]
    assert next(task for plan in plans for task in plan["tasks"] if task["id"] == "task-01")["completed"]
    installed = platform.call("/admin/packages")["installed"]
    assert any(item["id"] == "smoke-update" and item["version"] == "1.0.1" for item in installed)


def exercise(platform):
    state = platform.ready()
    assert not state["initialized"], "The smoke test requires a fresh, isolated database"
    assert b"open-agent-lab" in platform.call("", raw=True)
    platform.call("/dashboard", expected=401)
    setup = dict(ACCOUNT, displayName="学习验收", setupToken=os.environ.get("APP_SETUP_TOKEN", ""))
    platform.call("/auth/setup", "POST", setup, expected=403, mutation_header=False)
    assert platform.call("/auth/setup", "POST", setup)["role"] == "ADMIN"
    assert platform.call("/auth/me")["username"] == ACCOUNT["username"]
    assert platform.call("/auth/login", "POST", dict(ACCOUNT, password="wrong-pass"), expected=401)
    platform.call("/auth/setup", "POST", setup, expected=409)
    start = platform.call("/dashboard")
    assert start["total"] == 29 and start["completed"] == 0 and len(start["todayTasks"]) == 5
    assert any(task["id"] == "python-week-1-day-1" for task in start["todayTasks"])
    plans = platform.call("/study")["plans"]
    for week in (1, 2):
        plan = next(item for item in plans if item["week"] == week)
        python_tasks = [task for task in plan["tasks"] if task["id"].startswith("python-")]
        assert [task["day"] for task in python_tasks] == [1, 2, 3, 4, 5]
        for task in python_tasks:
            lesson = platform.call(lesson_url(task["knowledgeIds"][0]))
            assert "Python" in lesson["tags"] and "~~~python" in lesson["markdown"]
    platform.call("/me/tasks/python-week-1-day-1", "PUT", {"completed": True})
    assert next(task for task in platform.call("/dashboard")["todayTasks"]
                if task["id"] == "python-week-1-day-1")["completed"]
    platform.call("/me/tasks/python-week-1-day-1", "PUT", {"completed": False})
    assert len(platform.call("/roadmaps/python-agent")["stages"]) == 8
    assert platform.call("/knowledge?q=" + quote("归一化"))
    assert platform.call("/openapi")["paths"]["/api/knowledge"]
    assert platform.call("/playground/python/status")["available"]
    py_ok = platform.call("/playground/python", "POST", {
        "code": "import os\nfrom helper import add\nprint(add(1, 2), 'SAFE' if os.environ.get('DATABASE_PASSWORD') is None else 'LEAK')",
        "files": {"helper.py": "def add(a, b):\n    return a + b\n"},
    })
    assert py_ok["exitCode"] == 0 and "3 SAFE" in py_ok["stdout"]
    py_err = platform.call("/playground/python", "POST", {"code": "def broken(:"})
    assert py_err["exitCode"] != 0 and py_err["stderr"]

    platform.call("/me/knowledge/" + LESSON + "/progress", "PUT", {"status": "COMPLETED"})
    platform.call("/me/knowledge/" + LESSON + "/note", "PUT", {"markdown": NOTE})
    platform.call("/me/knowledge/" + LESSON + "/bookmark", "PUT", {"bookmarked": True})
    for _ in range(2):
        platform.call("/me/tasks/task-01", "PUT", {"completed": True})
    platform.call("/me/study-time", "POST", {"minutes": 25})
    assert platform.call("/dashboard")["completed"] == 1
    assert "answer" not in platform.call("/questions")[0]
    assert platform.call("/questions/embedding/answer")["shortAnswer"]
    platform.call("/me/questions/embedding", "PUT", {"mastery": "WRONG"})
    assert platform.call("/questions?due=true")[0]["id"] == "embedding"

    platform.call("/admin/content/assets", "POST", files=[("file", "smoke-pixel.png", "image/png", PNG)])
    assert platform.call("/assets/smoke-pixel.png", raw=True) == PNG
    markdown = "# 批量验收\n\n~~~java\nint x = 1;\n~~~\n\n![验收图片](assets/smoke-pixel.png)"
    imported = platform.call("/admin/content/markdown", "POST",
                             files=[("files", DOCUMENT + ".md", "text/markdown", markdown.encode())],
                             fields={"chapterId": "rag-intro"})
    assert imported["ids"] == [DOCUMENT]
    platform.call(lesson_url(DOCUMENT), expected=404)
    editor = platform.call("/admin/content/knowledge/" + DOCUMENT)
    editor["metadata"]["published"] = True
    platform.call("/admin/content/knowledge", "PUT", editor)
    editor["markdown"] += "\n\n已更新学习内容"
    platform.call("/admin/content/knowledge", "PUT", editor)
    assert len(platform.call("/admin/content/knowledge/" + DOCUMENT + "/revisions")) == 2

    platform.call("/admin/content/roadmaps", "PUT", {
        "id": "smoke-route", "title": "隔离验收路线", "description": "", "audience": "开发者", "position": 30, "published": True})
    platform.call("/admin/content/stages", "PUT", {
        "id": "smoke-stage", "roadmapId": "smoke-route", "title": "验收阶段", "description": "", "position": 1})
    platform.call("/admin/content/chapters", "PUT", {
        "id": "smoke-chapter", "stageId": "smoke-stage", "title": "验收章节", "position": 1})
    platform.call("/admin/content/plans", "PUT", {
        "id": "smoke-plan", "roadmapId": "smoke-route", "title": "隔离验收计划", "description": "验证任务关联", "week": 1, "published": True})
    platform.call("/admin/content/tasks", "PUT", {
        "id": "smoke-task", "planId": "smoke-plan", "day": 1, "title": "读取验收知识点", "kind": "READ",
        "minutes": 10, "instructions": "阅读资料并复述验收条件", "position": 1, "knowledgeIds": [DOCUMENT]})
    assert platform.call("/study?roadmap=smoke-route")["plans"][0]["tasks"][0]["knowledgeIds"] == [DOCUMENT]

    export = platform.call("/admin/packages/export", "POST", manifest("smoke-export", "1.0.0"), raw=True)
    with zipfile.ZipFile(io.BytesIO(export)) as output:
        assert "assets/smoke-pixel.png" in output.namelist() and "knowledge/" + DOCUMENT + ".md" in output.namelist()
        assert all(NOTE.encode() not in output.read(name) for name in output.namelist())
    assert upload(platform, export)["status"] == "IMPORTED"
    assert upload(platform, export)["status"] == "SKIPPED"
    assert sum(item["id"] == DOCUMENT for item in platform.call("/knowledge")) == 1

    knowledge = platform.call("/admin/content/knowledge/" + LESSON)
    new_article = {"knowledge/knowledge.json": [knowledge["metadata"]],
                   "knowledge/" + LESSON + ".md": (knowledge["markdown"] + "\n\n导入升级验证").encode()}
    initial = archive(dict(new_article, **{"manifest.json": manifest("smoke-update", "1.0.0")}))
    assert upload(platform, initial)["status"] == "IMPORTED"
    update = archive(dict(new_article, **{"manifest.json": manifest("smoke-update", "1.0.1")}))
    assert upload(platform, update)["status"] == "IMPORTED"
    upload(platform, initial, expected=409)
    previous_content = platform.call(lesson_url())["markdown"]
    invalid = archive({
        **new_article, "manifest.json": manifest("smoke-update", "1.0.2"),
        "knowledge/" + LESSON + ".md": b"should be rolled back",
        "study-plans/tasks.json": [{"id": "missing-reference", "planId": "missing", "day": 1,
            "title": "Missing", "kind": "READ", "minutes": 20, "instructions": "Check a missing plan",
            "position": 1, "knowledgeIds": []}],
    })
    upload(platform, invalid, expected=400)
    assert platform.call(lesson_url())["markdown"] == previous_content
    assert platform.call("/admin/packages")["history"][0]["status"] == "FAILED"
    persisted(platform)

    platform.call("/auth/logout", "POST", expected=204)
    platform.call("/auth/me", expected=401)
    platform.call("/auth/login", "POST", ACCOUNT)
    persisted(platform)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default="http://127.0.0.1:3081")
    parser.add_argument("--verify-restart", action="store_true")
    arguments = parser.parse_args()
    platform = Platform(arguments.base_url)
    if arguments.verify_restart:
        assert platform.ready()["initialized"]
        platform.call("/auth/login", "POST", ACCOUNT)
        persisted(platform)
        print("PASS: learning records and package versions survived restart")
    else:
        exercise(platform)
        print("PASS: setup, catalog, learning, content management and package round trip")


if __name__ == "__main__":
    main()
