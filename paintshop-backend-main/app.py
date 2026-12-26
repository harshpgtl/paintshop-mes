import os

os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = "rtsp_transport;tcp|stimeout;3000000"

import argparse
import multiprocessing
import sys
import uvicorn
from core.setup import ensure_storage_setup
from core.config import settings

def run_headless_production():
    """Executes continuous production inference loop headlessly without web server."""
    import time
    import signal
    from mes.pipeline import InspectionCoordinator
    pipe = InspectionCoordinator()
    pipe.production_enabled = True

    def _shutdown(signum, frame):
        raise KeyboardInterrupt

    signal.signal(signal.SIGINT, _shutdown)
    signal.signal(signal.SIGTERM, _shutdown)
    if hasattr(signal, "SIGBREAK"):
        signal.signal(signal.SIGBREAK, _shutdown)

    pipe.start()
    print("\n============================================================")
    print("         Flume Vision MES Station - Headless Mode")
    print("============================================================")
    print("Production Inference: ACTIVE")
    print("Storage Logging:      ACTIVE")
    print("Press Ctrl+C to stop.\n")
    try:
        while True:
            time.sleep(2.0)
            h = pipe.get_health()
            print(f"[PROD] CAM1: {h.cam1.fps:.1f} FPS | CAM2: {h.cam2.fps:.1f} FPS | VRAM: {h.gpu_vram_mb} MB | Status: {h.status.upper()}")
    except KeyboardInterrupt:
        print("\nStopping Flume MES Station...")
        pipe.stop()
        print("Shutdown complete.")

def main():
    """Launches the Flume vision station server or headless recording CLI."""
    ensure_storage_setup(interactive=True)
    parser = argparse.ArgumentParser(description="Flume Vision Platform Launcher")
    subparsers = parser.add_subparsers(dest="command")

    record_parser = subparsers.add_parser("record", help="Run headless segmented stream recorder")
    record_parser.add_argument("--segment-mins", type=float, default=15.0, help="Duration of each video segment in minutes")
    record_parser.add_argument("--duration-mins", type=float, default=0.0, help="Total recording duration in minutes (0 = continuous)")
    record_parser.add_argument("--duration-secs", type=int, default=0, help="Total recording duration in seconds (0 = continuous)")
    record_parser.add_argument("--out-dir", type=str, default="", help="Custom output directory")
    record_parser.add_argument("--stream", type=str, default="main", choices=["main", "sub"], help="Stream quality to record: main (1080p) or sub (substream)")

    subparsers.add_parser("headless", help="Run headless production inference without web server")

    undistort_parser = subparsers.add_parser("undistort", help="Undistort pre-extracted images inside a folder")
    undistort_parser.add_argument("folder", type=str, help="Path to batch folder (containing frames/) or frames folder directly")
    undistort_parser.add_argument("--cam", type=str, default="auto", choices=["auto", "cam1", "cam2", "front", "back"], help="Calibration profile to apply")
    undistort_parser.add_argument("--out-dir", type=str, default="", help="Optional output folder (defaults to in-place)")

    infer_parser = subparsers.add_parser("infer", help="Run active YOLO model inference on a folder of images")
    infer_parser.add_argument("folder", type=str, help="Path to images folder (or batch folder containing frames/)")
    infer_parser.add_argument("--model", type=str, default="", help="Optional .pt weights path")
    infer_parser.add_argument("--conf", type=float, default=-1.0, help="Optional confidence threshold")
    infer_parser.add_argument("--out-dir", type=str, default="", help="Optional output folder (defaults to <folder>/infer_out)")

    parser.add_argument("--headless", action="store_true", help="Run headless production inference without web server")
    parser.add_argument("--production", action="store_true", default=False, help="Run webview with 24/7 background production inference")
    parser.add_argument("--no-production", action="store_true", default=False, help="Run webview without background production inference")
    parser.add_argument("--stream-only", action="store_true", default=False, help="Run webview without background production inference")
    parser.add_argument("--host", type=str, default=settings.server.host, help="Server host bind address")
    parser.add_argument("--port", type=int, default=settings.server.port, help="Server port")
    args = parser.parse_args()

    if args.command == "record":
        from tools.record import main as record_main
        sys.argv = ["record.py", "--segment-mins", str(args.segment_mins)]
        if args.duration_mins > 0:
            sys.argv.extend(["--duration-mins", str(args.duration_mins)])
        if args.duration_secs > 0:
            sys.argv.extend(["--duration-secs", str(args.duration_secs)])
        if args.out_dir:
            sys.argv.extend(["--out-dir", args.out_dir])
        sys.argv.extend(["--stream", args.stream])
        record_main()
    elif args.command == "undistort":
        from pathlib import Path
        from tools.undistort import undistort_folder
        out_path = Path(args.out_dir) if args.out_dir.strip() else None
        undistort_folder(Path(args.folder), cam=args.cam, out_dir=out_path)
    elif args.command == "infer":
        from pathlib import Path
        from tools.infer import infer_folder
        infer_folder(
            folder=Path(args.folder),
            model_path=Path(args.model) if args.model.strip() else None,
            conf=args.conf if args.conf >= 0.0 else None,
            out_dir=Path(args.out_dir) if args.out_dir.strip() else None
        )
    elif args.command == "headless" or args.headless:
        run_headless_production()
    else:
        if args.stream_only or args.no_production:
            settings.server.run_mode = "stream_only"
        elif args.production:
            settings.server.run_mode = "production"

        prod_active = (settings.server.run_mode != "stream_only")
        local_url = f"http://localhost:{args.port}"
        print(f"\n============================================================")
        print(f"              Flume Vision MES Station Active")
        print(f"============================================================")
        print(f"Local Access:         {local_url}")
        print(f"Network Access:       http://192.168.1.100:{args.port}")
        print(f"Production Inference: {'ACTIVE (24/7 Continuous)' if prod_active else 'OFF (Stream-Only Dev Mode)'}")
        print(f"============================================================\n")
        uvicorn.run("web.server:create_app", factory=True, host=args.host, port=args.port, reload=False)

if __name__ == "__main__":
    multiprocessing.freeze_support()
    main()
