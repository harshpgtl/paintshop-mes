import argparse
import os

os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = "rtsp_transport;tcp|buffer_size;2048000|max_delay;500000"

import signal
import sys
import time
import threading
from pathlib import Path
from typing import Optional
import cv2
import numpy as np

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from core.config import settings

class SegmentedStreamRecorder:
    def __init__(
        self,
        camera_id: str,
        name: str,
        rtsp_url: str,
        view: str,
        rotation: int = 270,
        segment_seconds: int = 900,
        out_root: Optional[Path] = None,
        session_token: str = ""
    ):
        """Segmented RTSP stream recorder with coordinator-driven synchronized rotation support."""
        self.camera_id = camera_id
        self.name = name
        self.rtsp_url = rtsp_url
        self.view = view
        self.rotation = rotation
        self.segment_seconds = segment_seconds
        self.session_token = session_token or time.strftime("%Y%m%d_%H%M%S")
        self._pending_rotation_token: str = ""

        paths = settings.storage.resolve_paths()
        self.recording_dir = (out_root or paths["root"]) / "01_recording"
        self.ready_dir = (out_root or paths["root"]) / "02_ready"
        self.recording_dir.mkdir(parents=True, exist_ok=True)
        self.ready_dir.mkdir(parents=True, exist_ok=True)

        self.running = False
        self.thread: Optional[threading.Thread] = None
        self.active_writer: Optional[cv2.VideoWriter] = None
        self.current_temp_path: Optional[Path] = None
        self.current_ready_path: Optional[Path] = None
        self.segment_index = 1
        self.segment_start_time = 0.0

    def start(self):
        """Starts asynchronous segmented recording loop."""
        self.running = True
        self.thread = threading.Thread(target=self._run_record, daemon=True)
        self.thread.start()

    def stop(self):
        """Stops recorder and cleanly finalizes the active segment container."""
        self.running = False
        if self.thread and self.thread.is_alive():
            self.thread.join(timeout=2.0)
        self._close_active_segment()

    def request_rotation(self, token: str):
        """Signals capture thread to rotate segment on next frame using provided shared token."""
        self._pending_rotation_token = token

    def _rotate_frame(self, frame: np.ndarray) -> np.ndarray:
        """Applies configured rotation to orient video in portrait mode."""
        if self.rotation == 90:
            return cv2.rotate(frame, cv2.ROTATE_90_CLOCKWISE)
        elif self.rotation == 180:
            return cv2.rotate(frame, cv2.ROTATE_180)
        elif self.rotation == 270:
            return cv2.rotate(frame, cv2.ROTATE_90_COUNTERCLOCKWISE)
        return frame

    def _open_new_segment(self, w: int, h: int, fps: float, token: str = ""):
        """Initializes a new temporary video segment file using the provided or fallback timestamp token."""
        now_str = token if token else time.strftime("%Y%m%d_%H%M%S")
        stem = f"rec_{now_str}_seg{self.segment_index:03d}_{self.view}"
        self.current_temp_path = self.recording_dir / f"{stem}.tmp.mp4"
        self.current_ready_path = self.ready_dir / f"{stem}.mp4"

        fourcc = cv2.VideoWriter_fourcc(*"mp4v")
        self.active_writer = cv2.VideoWriter(
            str(self.current_temp_path), fourcc, fps, (w, h)
        )
        self.segment_start_time = time.time()
        self.segment_index += 1

    def _close_active_segment(self):
        """Closes video writer and moves completed segment to ready directory."""
        if self.active_writer is not None:
            self.active_writer.release()
            self.active_writer = None

        if self.current_temp_path and self.current_temp_path.exists():
            dest = self.current_ready_path
            if dest:
                self.current_temp_path.replace(dest)

        self.current_temp_path = None
        self.current_ready_path = None

    def _run_record(self):
        """Continuously captures RTSP frames and rotates segments via coordinator signal with internal fallback."""
        while self.running:
            cap = cv2.VideoCapture(self.rtsp_url, cv2.CAP_FFMPEG)
            cap.set(cv2.CAP_PROP_BUFFERSIZE, 30)

            if not cap.isOpened():
                time.sleep(1.0)
                continue

            fps = cap.get(cv2.CAP_PROP_FPS) or 20.0
            if fps <= 0 or fps > 60:
                fps = 20.0

            try:
                while self.running:
                    ret, frame = cap.read()
                    if not ret or frame is None:
                        break

                    oriented = self._rotate_frame(frame)
                    h, w = oriented.shape[:2]

                    if self.active_writer is None:
                        self._open_new_segment(w, h, fps, self.session_token)

                    self.active_writer.write(oriented)

                    pending = self._pending_rotation_token
                    if pending:
                        self._pending_rotation_token = ""
                        self._close_active_segment()
                        self._open_new_segment(w, h, fps, pending)
                    elif (time.time() - self.segment_start_time) >= (self.segment_seconds + 2.0):
                        self._close_active_segment()
                        self._open_new_segment(w, h, fps, "")

            finally:
                cap.release()
                time.sleep(0.5)


def resolve_record_urls(stream_mode: str = "main"):
    """Resolves recording RTSP URLs strictly for main (1080p) or sub (substream) without fallback."""
    if stream_mode == "sub":
        if not settings.cam1.sub_rtsp_url or not settings.cam2.sub_rtsp_url:
            raise ValueError("Substream sub_rtsp_url must be configured for both cameras.")
        return settings.cam1.sub_rtsp_url, settings.cam2.sub_rtsp_url
    if not settings.cam1.main_rtsp_url or not settings.cam2.main_rtsp_url:
        raise ValueError("Main stream main_rtsp_url must be configured for both cameras; no fallback allowed.")
    return settings.cam1.main_rtsp_url, settings.cam2.main_rtsp_url


def main():
    """Runs headless continuous or timed recording across dual RTSP camera streams."""
    parser = argparse.ArgumentParser(description="Flume Headless Segmented Video Recorder")
    parser.add_argument("--segment-mins", type=float, default=15.0, help="Duration of each segment in minutes")
    parser.add_argument("--duration-mins", type=float, default=0.0, help="Total recording duration in minutes (0 = continuous)")
    parser.add_argument("--duration-secs", type=int, default=0, help="Total recording duration in seconds (0 = continuous)")
    parser.add_argument("--out-dir", type=str, default="", help="Custom output directory")
    parser.add_argument("--stream", type=str, default="main", choices=["main", "sub"], help="Stream quality to record: main (1080p) or sub (substream)")
    args = parser.parse_args()

    out_path = Path(args.out_dir) if args.out_dir else None

    total_secs = 0.0
    if args.duration_secs > 0:
        total_secs = float(args.duration_secs)
    elif args.duration_mins > 0:
        total_secs = float(args.duration_mins * 60)

    seg_seconds = int(args.segment_mins * 60)
    if total_secs > 0 and total_secs < seg_seconds:
        seg_seconds = int(total_secs)

    seg_seconds = max(10, seg_seconds)
    rotation_fire_at = max(5.0, float(seg_seconds) - 2.0)

    if total_secs > 0:
        print(f"Starting Flume Timed Recorder: total duration {total_secs:.0f}s ({seg_seconds}s segment cap)")
    else:
        print(f"Starting Flume Continuous Recorder: {args.segment_mins:.1f}-minute segments (continuous)")

    session_token = time.strftime("%Y%m%d_%H%M%S")

    rec1_url, rec2_url = resolve_record_urls(args.stream)
    rec1 = SegmentedStreamRecorder("cam1", settings.cam1.name, rec1_url, "front", settings.cam1.rotation, seg_seconds, out_path, session_token)
    rec2 = SegmentedStreamRecorder("cam2", settings.cam2.name, rec2_url, "back", settings.cam2.rotation, seg_seconds, out_path, session_token)

    rec1.start()
    rec2.start()

    stop_event = threading.Event()

    def handle_sig(sig, sigframe):
        print("\nStopping recording gracefully...")
        stop_event.set()

    signal.signal(signal.SIGINT, handle_sig)
    signal.signal(signal.SIGTERM, handle_sig)
    if hasattr(signal, "SIGBREAK"):
        signal.signal(signal.SIGBREAK, handle_sig)

    t_start = time.time()
    last_rotation_at = t_start

    try:
        while not stop_event.is_set():
            time.sleep(1.0)
            elapsed = time.time() - t_start

            if (time.time() - last_rotation_at) >= rotation_fire_at:
                rotation_token = time.strftime("%Y%m%d_%H%M%S")
                rec1.request_rotation(rotation_token)
                rec2.request_rotation(rotation_token)
                last_rotation_at = time.time()

            if total_secs > 0:
                pct = min(100.0, (elapsed / total_secs) * 100.0)
                rem = max(0.0, total_secs - elapsed)
                sys.stdout.write(f"\r[RECORDING] Elapsed: {elapsed:04.1f}s / {total_secs:04.1f}s ({pct:.0f}%) | Remaining: {rem:04.1f}s   ")
                sys.stdout.flush()
                if elapsed >= total_secs:
                    print(f"\n[DONE] Target duration of {total_secs:.0f} seconds reached.")
                    break
            else:
                sys.stdout.write(f"\r[RECORDING] Elapsed: {elapsed:04.1f}s | Rolling continuous segments   ")
                sys.stdout.flush()
    finally:
        print("\nFinalizing video files...")
        rec1.stop()
        rec2.stop()
        print("All recording writers flushed and sealed to 02_ready/.")


if __name__ == "__main__":
    main()
