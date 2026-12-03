#!/usr/bin/env python3
"""Place title/outro cards around a screen capture and add a local voice track."""

from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
from fractions import Fraction
from pathlib import Path


def probe_duration(path: Path, ffprobe: str) -> float:
    result = subprocess.run(
        [ffprobe, "-v", "error", "-show_entries", "format=duration", "-of", "json", str(path)],
        check=True,
        capture_output=True,
        text=True,
    )
    metadata = json.loads(result.stdout)
    try:
        duration = float(metadata["format"]["duration"])
        if duration > 0:
            return duration
    except (KeyError, TypeError, ValueError):
        pass

    # MediaRecorder's WebM output commonly omits container duration metadata.
    packet_result = subprocess.run(
        [
            ffprobe,
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "packet=pts_time,duration_time",
            "-show_packets",
            "-of",
            "json",
            str(path),
        ],
        check=True,
        capture_output=True,
        text=True,
    )
    packets = json.loads(packet_result.stdout).get("packets", [])
    timed_packets: list[tuple[float, float]] = []
    for packet in packets:
        try:
            pts = float(packet["pts_time"])
            packet_duration = float(packet.get("duration_time", "0"))
            timed_packets.append((pts, max(packet_duration, 0.0)))
        except (KeyError, TypeError, ValueError):
            continue
    if timed_packets:
        last_pts, last_duration = max(timed_packets, key=lambda item: item[0])
        if last_duration <= 0:
            earlier_pts = [pts for pts, _ in timed_packets if pts < last_pts]
            if earlier_pts:
                last_duration = last_pts - max(earlier_pts)
        if last_pts + last_duration > 0:
            return last_pts + last_duration

    counted = subprocess.run(
        [
            ffprobe,
            "-v",
            "error",
            "-count_frames",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=avg_frame_rate,nb_read_frames",
            "-of",
            "json",
            str(path),
        ],
        check=True,
        capture_output=True,
        text=True,
    )
    streams = json.loads(counted.stdout).get("streams", [])
    if streams:
        frames = int(streams[0].get("nb_read_frames", "0"))
        try:
            rate = Fraction(streams[0].get("avg_frame_rate", "0/1"))
        except (ValueError, ZeroDivisionError):
            rate = Fraction(0, 1)
        if frames > 0 and rate > 0:
            return float(Fraction(frames, 1) / rate)
    raise ValueError(f"could not read a positive duration from {path}")


def video_filter(
    width: int,
    height: int,
    fps: int,
    start: float = 0.0,
    duration: float | None = None,
    pad_color: str = "black",
) -> str:
    filters = []
    if start > 0 or duration is not None:
        trim = []
        if start > 0:
            trim.append(f"start={start:.3f}")
        if duration is not None:
            trim.append(f"duration={duration:.3f}")
        filters.append("trim=" + ":".join(trim))
    filters.extend(
        [
            "setpts=PTS-STARTPTS",
            f"scale={width}:{height}:force_original_aspect_ratio=decrease",
            f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:color={pad_color}",
            "setsar=1",
            f"fps={fps}",
            "format=yuv420p",
        ]
    )
    return ",".join(filters)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--capture",
        required=True,
        nargs="+",
        type=Path,
        help="One or more browser recordings, in playback order",
    )
    parser.add_argument(
        "--capture-seconds",
        nargs="+",
        type=float,
        help="Optional per-recording duration caps, one value for each capture",
    )
    parser.add_argument(
        "--capture-start-seconds",
        nargs="+",
        type=float,
        help="Optional start offsets for each capture, used to skip reviewed idle footage",
    )
    parser.add_argument("--intro", required=True, type=Path)
    parser.add_argument("--before-demo-slide", type=Path, help="Optional still card after the title")
    parser.add_argument("--after-demo-slide", type=Path, help="Optional still card before the closing card")
    parser.add_argument("--slide-seconds", type=float, default=4)
    parser.add_argument("--outro", required=True, type=Path)
    parser.add_argument("--voiceover", required=True, type=Path, help="Local TTS audio file")
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--limit-seconds", type=float, default=175)
    parser.add_argument("--intro-seconds", type=float, default=4)
    parser.add_argument("--outro-seconds", type=float, default=4)
    parser.add_argument(
        "--voiceover-delay-seconds",
        type=float,
        help="Narration start delay (defaults to the intro card duration)",
    )
    parser.add_argument("--width", type=int, default=1920)
    parser.add_argument("--height", type=int, default=1080)
    parser.add_argument("--fps", type=int, default=30)
    parser.add_argument("--pad-color", default="black", help="Background color around the captured page")
    parser.add_argument(
        "--preset",
        choices=("ultrafast", "superfast", "veryfast", "faster", "fast", "medium", "slow"),
        default="veryfast",
        help="H.264 encoding speed/quality tradeoff (default: veryfast)",
    )
    args = parser.parse_args()

    ffmpeg, ffprobe = shutil.which("ffmpeg"), shutil.which("ffprobe")
    if not ffmpeg or not ffprobe:
        parser.error("ffmpeg and ffprobe must already be installed and available on PATH")
    slide_paths = [path for path in (args.before_demo_slide, args.after_demo_slide) if path]
    inputs = [*args.capture, args.intro, args.outro, args.voiceover, *slide_paths]
    missing = [str(path) for path in inputs if not path.is_file()]
    if missing:
        parser.error("input file(s) not found: " + ", ".join(missing))
    if args.output.exists():
        parser.error(f"output already exists; choose a new path to avoid overwriting it: {args.output}")
    if any(args.output.resolve() == path.resolve() for path in inputs):
        parser.error("output path must differ from every input path")
    if min(args.limit_seconds, args.intro_seconds, args.outro_seconds, args.slide_seconds) <= 0 or args.fps <= 0:
        parser.error("duration and frame-rate values must be positive")
    voiceover_delay = (
        args.intro_seconds
        if args.voiceover_delay_seconds is None
        else args.voiceover_delay_seconds
    )
    if voiceover_delay < 0:
        parser.error("voiceover delay cannot be negative")
    if args.width < 320 or args.height < 180 or args.width % 2 or args.height % 2:
        parser.error("output dimensions must be even and at least 320×180")
    fixed_duration = args.intro_seconds + args.outro_seconds + len(slide_paths) * args.slide_seconds
    if args.limit_seconds <= fixed_duration:
        parser.error("the duration limit must leave time for the website capture")

    try:
        actual_durations = [probe_duration(path, ffprobe) for path in args.capture]
        voice_duration = probe_duration(args.voiceover, ffprobe)
    except (subprocess.CalledProcessError, KeyError, ValueError, json.JSONDecodeError) as error:
        parser.error(f"could not inspect an input file: {error}")

    if args.capture_start_seconds is None:
        capture_starts = [0.0] * len(args.capture)
    else:
        if len(args.capture_start_seconds) != len(args.capture):
            parser.error("--capture-start-seconds must provide one value for every --capture file")
        if any(start < 0 for start in args.capture_start_seconds):
            parser.error("capture start offsets cannot be negative")
        capture_starts = args.capture_start_seconds
    if any(start >= actual for start, actual in zip(capture_starts, actual_durations)):
        parser.error("each capture start offset must be shorter than its recording")

    available_durations = [actual - start for actual, start in zip(actual_durations, capture_starts)]
    if args.capture_seconds is not None:
        if len(args.capture_seconds) != len(args.capture):
            parser.error("--capture-seconds must provide one value for every --capture file")
        if any(duration <= 0 for duration in args.capture_seconds):
            parser.error("capture duration caps must be positive")
        capture_durations = [
            min(actual, requested) for actual, requested in zip(available_durations, args.capture_seconds)
        ]
    else:
        capture_durations = available_durations
    capture_duration = sum(capture_durations)
    available_capture = args.limit_seconds - fixed_duration
    main_duration = min(capture_duration, available_capture)
    total_duration = fixed_duration + main_duration
    if voiceover_delay + voice_duration > total_duration:
        parser.error(
            f"delayed voiceover ends at {voiceover_delay + voice_duration:.1f}s, "
            f"after the {total_duration:.1f}s video; "
            "shorten the narration or increase the limit"
        )
    if capture_duration > main_duration:
        print(
            f"Capture will be trimmed from {capture_duration:.1f}s to {main_duration:.1f}s to fit the limit.",
            file=sys.stderr,
        )

    remaining = main_duration
    segment_durations = []
    for duration in capture_durations:
        if remaining <= 0:
            break
        segment_duration = min(duration, remaining)
        segment_durations.append(segment_duration)
        remaining -= segment_duration

    filters = []
    concat_labels = []
    input_index = 0
    image_specs = [("intro", args.intro, args.intro_seconds)]
    if args.before_demo_slide:
        image_specs.append(("before", args.before_demo_slide, args.slide_seconds))
    for label, path, duration in image_specs:
        filters.append(
            f"[{input_index}:v]{video_filter(args.width, args.height, args.fps, pad_color=args.pad_color)}[{label}]"
        )
        concat_labels.append(f"[{label}]")
        input_index += 1

    for index, duration in enumerate(segment_durations):
        label = f"screen{index}"
        filters.append(
            f"[{input_index}:v]{video_filter(args.width, args.height, args.fps, capture_starts[index], duration, args.pad_color)}[{label}]"
        )
        concat_labels.append(f"[{label}]")
        input_index += 1
    if args.after_demo_slide:
        filters.append(
            f"[{input_index}:v]{video_filter(args.width, args.height, args.fps, pad_color=args.pad_color)}[after]"
        )
        concat_labels.append("[after]")
        input_index += 1
    filters.append(
        f"[{input_index}:v]{video_filter(args.width, args.height, args.fps, pad_color=args.pad_color)}[outro]"
    )
    concat_labels.append("[outro]")
    audio_index = input_index + 1
    filters.extend(
        [
            f"{''.join(concat_labels)}concat=n={len(concat_labels)}:v=1:a=0[video]",
            f"[{audio_index}:a]aresample=48000,adelay={round(voiceover_delay * 1000)}:all=1,"
            f"apad,atrim=duration={total_duration:.3f}[audio]",
        ]
    )
    filter_graph = ";".join(filters)
    command = [
        ffmpeg,
        "-hide_banner",
        "-loglevel",
        "error",
        "-filter_complex_threads",
        "1",
        "-progress",
        "pipe:2",
        "-stats_period",
        "10",
        *[
            item
            for _, path, duration in image_specs
            for item in ("-loop", "1", "-framerate", str(args.fps), "-t", f"{duration:.3f}", "-thread_queue_size", "1024", "-i", str(path))
        ],
        *[
            item
            for capture in args.capture[: len(segment_durations)]
            for item in ("-thread_queue_size", "1024", "-i", str(capture))
        ],
        *(
            ["-loop", "1", "-framerate", str(args.fps), "-t", f"{args.slide_seconds:.3f}", "-thread_queue_size", "1024", "-i", str(args.after_demo_slide)]
            if args.after_demo_slide
            else []
        ),
        "-loop",
        "1",
        "-framerate",
        str(args.fps),
        "-t",
        f"{args.outro_seconds:.3f}",
        "-thread_queue_size",
        "1024",
        "-i",
        str(args.outro),
        "-thread_queue_size",
        "1024",
        "-i",
        str(args.voiceover),
        "-filter_complex",
        filter_graph,
        "-map",
        "[video]",
        "-map",
        "[audio]",
        "-c:v",
        "libx264",
        "-preset",
        args.preset,
        "-crf",
        "20",
        "-pix_fmt",
        "yuv420p",
        "-r",
        str(args.fps),
        "-c:a",
        "aac",
        "-b:a",
        "160k",
        "-movflags",
        "+faststart",
        "-t",
        f"{total_duration:.3f}",
        str(args.output),
    ]
    args.output.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(command, check=True)
    final_duration = probe_duration(args.output, ffprobe)
    if final_duration > args.limit_seconds + 0.1:
        args.output.unlink(missing_ok=True)
        parser.error(f"rendered video exceeded its limit ({final_duration:.2f}s)")
    print(f"Created {args.output} ({final_duration:.1f}s)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
