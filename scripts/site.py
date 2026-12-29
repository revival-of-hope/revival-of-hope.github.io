"""Build/serve Hugo with automatic music discovery. Python and Hugo are required."""
from __future__ import annotations

import argparse
import importlib.util
import os
import subprocess
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("prepare_media", ROOT / "scripts/prepare-media.py")
media = importlib.util.module_from_spec(spec)
spec.loader.exec_module(media)


def snapshot():
    return [(p.relative_to(ROOT).as_posix(), p.stat().st_size, p.stat().st_mtime_ns)
            for p in sorted((ROOT / "musics").rglob("*"))
            if p.is_file() and p.suffix.lower() in media.AUDIO_EXTENSIONS]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["build", "serve"], nargs="?", default="build")
    args, extra = parser.parse_known_args()
    local_sass = ROOT / ".cache/tools/dart-sass"
    if local_sass.is_dir():
        os.environ["PATH"] = str(local_sass) + os.pathsep + os.environ.get("PATH", "")
    media.prepare(ROOT)
    stop = threading.Event()
    if args.command == "serve":
        def watch():
            previous = snapshot()
            while not stop.wait(2):
                try:
                    current = snapshot()
                    if current != previous:
                        media.prepare(ROOT)
                        previous = current
                except OSError as error:
                    print(f"Music folder changed during scan; retrying: {error}")
        threading.Thread(target=watch, daemon=True).start()
    try:
        return subprocess.call(["hugo"] + (["server", "--disableFastRender"] if args.command == "serve" else []) + extra, cwd=ROOT)
    except KeyboardInterrupt:
        return 0
    finally:
        stop.set()


if __name__ == "__main__":
    raise SystemExit(main())
