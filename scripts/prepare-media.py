"""Scan user-owned audio. No online lookup; metadata failures fall back to filenames."""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import shutil
import subprocess
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[1]
AUDIO_EXTENSIONS = {".mp3", ".m4a", ".aac", ".flac", ".ogg", ".opus", ".wav"}


def inspect_audio(path: Path) -> tuple[dict, dict]:
    try:
        result = subprocess.run(
            ["ffprobe", "-v", "error", "-show_format", "-show_streams", "-of", "json", str(path)],
            capture_output=True, encoding="utf-8", errors="replace", timeout=30, check=True,
        )
        info = json.loads(result.stdout)
        tags = {}
        for stream in info.get("streams", []):
            if stream.get("codec_type") == "audio":
                tags.update({k.lower(): str(v) for k, v in stream.get("tags", {}).items()})
        tags.update({k.lower(): str(v) for k, v in info.get("format", {}).get("tags", {}).items()})
        return info, tags
    except (OSError, subprocess.SubprocessError, ValueError) as error:
        print(f"Audio metadata unavailable: {path.name} ({type(error).__name__}); using filename.")
        return {}, {}


def prepare(root: Path) -> list[dict]:
    music_dir = root / "musics"
    music_dir.mkdir(exist_ok=True)
    files = sorted((p for p in music_dir.rglob("*") if p.is_file()
                    and p.suffix.lower() in AUDIO_EXTENSIONS
                    and not any(part.startswith(".") for part in p.relative_to(music_dir).parts)),
                   key=lambda p: p.relative_to(music_dir).as_posix().casefold())
    if files and not shutil.which("ffprobe"):
        print("ffprobe not found: filenames will be used; install FFmpeg for tags and covers.")
    covers_dir = root / "assets/generated/music-covers"
    covers_dir.mkdir(parents=True, exist_ok=True)
    used_covers = set()
    tracks = []
    for path in files:
        relative = path.relative_to(music_dir).as_posix()
        info, tags = inspect_audio(path)
        track = {"id": relative, "src": "musics/" + quote(relative, safe="/"),
                 "title": tags.get("title") or path.stem,
                 "artist": tags.get("artist") or tags.get("album_artist", ""),
                 "album": tags.get("album", ""), "cover": "", "duration": 0}
        try:
            track["duration"] = round(float(info.get("format", {}).get("duration", 0)), 3)
        except (ValueError, TypeError):
            pass
        if not math.isfinite(track["duration"]) or track["duration"] < 0:
            track["duration"] = 0
        # Only extract an attached picture, never a video stream or external artwork.
        picture = next((s for s in info.get("streams", [])
                        if s.get("disposition", {}).get("attached_pic")), None)
        if picture and shutil.which("ffmpeg"):
            signature = f"{relative}:{path.stat().st_size}:{path.stat().st_mtime_ns}"
            cover = covers_dir / (hashlib.sha256(signature.encode()).hexdigest()[:20] + ".jpg")
            try:
                if not cover.exists():
                    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(path),
                                    "-map", f"0:{picture['index']}", "-frames:v", "1",
                                    "-vf", "scale=480:480:force_original_aspect_ratio=decrease",
                                    str(cover)], capture_output=True, timeout=30, check=True)
                track["cover"] = "generated/music-covers/" + cover.name
                used_covers.add(cover.name)
            except (OSError, subprocess.SubprocessError):
                print(f"Cover unavailable: {path.name}; using default artwork.")
        tracks.append(track)
    # This directory is reserved exclusively for generated covers.
    for cover in covers_dir.glob("*.jpg"):
        if cover.name not in used_covers:
            cover.unlink()
    output = root / "data/generated/music.json"
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = root / ".cache/music-library.json.tmp"
    temporary.parent.mkdir(parents=True, exist_ok=True)
    temporary.write_text(json.dumps({"tracks": tracks}, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    temporary.replace(output)
    print(f"Prepared {len(tracks)} tracks.")
    return tracks


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT)
    prepare(parser.parse_args().root.resolve())
