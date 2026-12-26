import argparse
import os
import socket
import time
import cv2

os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = "rtsp_transport;tcp"

def probe_network_port(host: str, port: int = 554, timeout: float = 1.0) -> bool:
    """Tests basic TCP socket reachability on target camera host and port."""
    t0 = time.time()
    try:
        with socket.create_connection((host, port), timeout=timeout):
            elapsed = round((time.time() - t0) * 1000, 1)
            print(f"[OK] {host}:{port} is reachable ({elapsed} ms)")
            return True
    except OSError as err:
        print(f"[FAIL] Cannot connect to {host}:{port}: {err}")
        return False

def probe_rtsp_stream(rtsp_url: str):
    """Verifies RTSP stream decoding, resolution, and frame delivery."""
    print(f"Connecting to RTSP URL: {rtsp_url}...")
    cap = cv2.VideoCapture(rtsp_url, cv2.CAP_FFMPEG)
    if not cap.isOpened():
        print("[FAIL] Could not open RTSP stream.")
        return

    w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    fps = cap.get(cv2.CAP_PROP_FPS) or 0.0

    ret, frame = cap.read()
    cap.release()

    if ret and frame is not None:
        print(f"[OK] Stream active: {w}x{h} @ {fps:.1f} FPS (Frame successfully captured)")
    else:
        print("[FAIL] Opened connection but failed to read initial frame.")

def main():
    """Diagnostic tool to verify camera IP and RTSP connectivity."""
    parser = argparse.ArgumentParser(description="Flume Camera Network Diagnostic Tool")
    parser.add_argument("--ip", type=str, required=True, help="Camera IP address")
    parser.add_argument("--port", type=int, default=554, help="RTSP network port")
    parser.add_argument("--rtsp", type=str, default="", help="Complete RTSP stream URL to test")
    args = parser.parse_args()

    reachable = probe_network_port(args.ip, args.port)
    if reachable and args.rtsp:
        probe_rtsp_stream(args.rtsp)

if __name__ == "__main__":
    main()
