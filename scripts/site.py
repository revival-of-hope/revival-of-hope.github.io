"""Build/serve Hugo with automatic music discovery. Python and Hugo are required."""
from __future__ import annotations

import argparse
import importlib.util
import json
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


def feature_config(command, extra):
    # Query Hugo so CLI options, environment variables, and environment-specific
    # config files follow exactly the same precedence as the real build.
    options = []
    names = {"--environment", "-e", "--config", "--configDir", "--cacheDir"}
    index = 0
    while index < len(extra):
        option = extra[index]
        name = option.split("=", 1)[0]
        if name in names:
            options.append(option)
            if "=" not in option:
                index += 1
                options.append(extra[index])
        index += 1
    if not any(option.split("=", 1)[0] in {"--environment", "-e"} for option in options):
        options += ["--environment", os.environ.get("HUGO_ENVIRONMENT") or ("development" if command == "serve" else "production")]
    result = subprocess.run(["hugo", "config", "--format", "json", *options], cwd=ROOT,
                            capture_output=True, encoding="utf-8", errors="replace", check=True)
    config = json.loads(result.stdout)
    return config.get("params", {}).get("media", {})


def config_snapshot():
    return [(str(p), p.stat().st_mtime_ns) for p in sorted((ROOT / "config").rglob("*")) if p.is_file()]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["build", "serve", "features"], nargs="?", default="build")
    args, extra = parser.parse_known_args()
    local_sass = ROOT / ".cache/tools/dart-sass"
    if local_sass.is_dir():
        os.environ["PATH"] = str(local_sass) + os.pathsep + os.environ.get("PATH", "")
    features = feature_config(args.command, extra)
    if args.command == "features":
        for name in ("music", "gallery"):
            print(f"{name}={str(bool(features.get(name))).lower()}")
        return 0
    if features.get("music"):
        media.prepare(ROOT)
    else:
        print("Music disabled: skipping audio scan and cover extraction.", flush=True)
    stop = threading.Event()
    if args.command == "serve":
        def watch():
            enabled = bool(features.get("music"))
            previous = snapshot() if enabled else None
            previous_config = config_snapshot()
            while not stop.wait(2):
                try:
                    current_config = config_snapshot()
                    if current_config != previous_config:
                        enabled = bool(feature_config(args.command, extra).get("music"))
                        previous_config = current_config
                        previous = None
                    if not enabled:
                        continue
                    current = snapshot()
                    if current != previous:
                        media.prepare(ROOT)
                        previous = current
                except OSError as error:
                    print(f"Music folder changed during scan; retrying: {error}")
        threading.Thread(target=watch, daemon=True).start()
    try:
        return subprocess.call(["hugo"] + (["server", "--disableFastRender"] if args.command == "serve" else []) + ["--cleanDestinationDir"] + extra, cwd=ROOT)
    except KeyboardInterrupt:
        return 0
    finally:
        stop.set()


if __name__ == "__main__":
    raise SystemExit(main())
