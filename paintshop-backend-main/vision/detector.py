import gc
import multiprocessing
from multiprocessing import shared_memory
import queue
import threading
import time
from pathlib import Path
from typing import List, Dict, Any, Optional
import numpy as np
from core.types import Detection

def _detector_process_worker(
    model_path_str: str,
    device_str: str,
    req_q: multiprocessing.Queue,
    res_q: multiprocessing.Queue
):
    """Background worker process executing YOLO inference isolated from thread state."""
    import torch
    from ultralytics import YOLO

    resolved_dev = device_str
    if resolved_dev == "auto":
        resolved_dev = "cuda:0" if torch.cuda.is_available() else "cpu"

    model = None
    names = {}
    from core.config import resolve_model_path, settings
    p = resolve_model_path(model_path_str)

    if not p.exists():
        candidates = []
        if p.parent.exists():
            candidates = list(p.parent.glob("*.pt"))
        elif str(p.parent) in ("models", ".", ""):
            default_models = settings.storage.resolve_paths()["models"]
            if default_models.exists():
                candidates = list(default_models.glob("*.pt"))
        if candidates:
            by_name = {c.name.lower(): c for c in candidates}
            if "best.pt" in by_name:
                p = by_name["best.pt"]
            elif "model.pt" in by_name:
                p = by_name["model.pt"]
            else:
                p = max(candidates, key=lambda f: f.stat().st_mtime)

    if p.exists():
        try:
            model = YOLO(str(p))
            names = getattr(model, "names", {})
            dummy = np.zeros((640, 640, 3), dtype=np.uint8)
            try:
                model.predict(source=dummy, conf=0.25, verbose=False, device=resolved_dev)
            except Exception:
                pass
            res_q.put(("init", True, resolved_dev, names, None, str(p)))
        except Exception as e:
            res_q.put(("init", False, resolved_dev, {}, str(e), str(p)))
    else:
        err = f"No model weights found at '{model_path_str}'. Operating in stream-only mode."
        res_q.put(("init", False, resolved_dev, {}, err, model_path_str))

    shm_cache: Dict[str, shared_memory.SharedMemory] = {}
    while True:
        try:
            msg = req_q.get()
            if msg is None:
                break
            cmd = msg[0]
            if cmd in ("predict", "predict_shm"):
                if cmd == "predict_shm":
                    shm_name, shape, dtype_str, threshold = msg[1], msg[2], msg[3], msg[4]
                    shm_obj = shm_cache.get(shm_name)
                    if shm_obj is None:
                        for old_shm in shm_cache.values():
                            try:
                                old_shm.close()
                            except Exception:
                                pass
                        shm_cache.clear()
                        shm_obj = shared_memory.SharedMemory(name=shm_name, create=False)
                        shm_cache[shm_name] = shm_obj
                    frame = np.ndarray(shape, dtype=np.dtype(dtype_str), buffer=shm_obj.buf).copy()
                else:
                    frame, threshold = msg[1], msg[2]
                if model is None or frame is None:
                    res_q.put(("predict_res", []))
                    continue
                try:
                    results = model.predict(source=frame, conf=threshold, verbose=False, device=resolved_dev)
                except Exception:
                    res_q.put(("predict_res", []))
                    continue
                if not results:
                    res_q.put(("predict_res", []))
                    continue
                detections = []
                obb = getattr(results[0], "obb", None)
                if obb is not None and len(obb) > 0:
                    for item in obb:
                        conf = float(item.conf[0].item())
                        if conf < threshold:
                            continue
                        xyxy = item.xyxy[0].detach().cpu().numpy().astype(int).tolist()
                        corners = item.xyxyxyxy[0].detach().cpu().numpy().astype(int).tolist()
                        cls_id = int(item.cls[0].item())
                        class_name = names.get(cls_id, str(cls_id))
                        detections.append(Detection(bbox=xyxy, confidence=round(conf, 4), class_name=class_name, obb_corners=corners))
                elif results[0].boxes is not None:
                    for box in results[0].boxes:
                        conf = float(box.conf[0].item())
                        if conf < threshold:
                            continue
                        xyxy = box.xyxy[0].detach().cpu().numpy().astype(int).tolist()
                        cls_id = int(box.cls[0].item())
                        class_name = names.get(cls_id, str(cls_id))
                        detections.append(Detection(bbox=xyxy, confidence=round(conf, 4), class_name=class_name))
                res_q.put(("predict_res", detections))
            elif cmd == "swap":
                new_path = msg[1]
                p_new = Path(new_path)
                if not p_new.exists():
                    res_q.put(("swap_res", {"success": False, "error": f"File not found: {new_path}"}))
                    continue
                t0 = time.time()
                try:
                    new_model = YOLO(str(p_new))
                    dummy = np.zeros((640, 640, 3), dtype=np.uint8)
                    new_model.predict(source=dummy, conf=0.25, verbose=False, device=resolved_dev)
                    t_swap = time.perf_counter()
                    old_model = model
                    model = new_model
                    names = getattr(new_model, "names", {})
                    swap_us = round((time.perf_counter() - t_swap) * 1_000_000, 2)
                    if old_model is not None:
                        del old_model
                        gc.collect()
                        if torch.cuda.is_available():
                            torch.cuda.empty_cache()
                    total_ms = round((time.time() - t0) * 1000, 2)
                    res_q.put(("swap_res", {"success": True, "path": new_path, "swap_us": swap_us, "total_ms": total_ms, "names": names}))
                except Exception as err:
                    res_q.put(("swap_res", {"success": False, "error": str(err)}))
        except Exception:
            break
    for shm_obj in shm_cache.values():
        try:
            shm_obj.close()
        except Exception:
            pass
    shm_cache.clear()


class YOLODetector:
    def __init__(
        self,
        model_path: str = "models/best.pt",
        confidence_threshold: float = 0.25,
        device: str = "auto",
        warmup_iterations: int = 2
    ):
        self.model_path = model_path
        self.confidence_threshold = confidence_threshold
        self.requested_device = device
        self.device = device
        self.warmup_iterations = warmup_iterations
        self.model = None
        self.names: Dict[int, str] = {}
        self.is_loaded = False
        self.load_error: Optional[str] = None
        self.lock = threading.Lock()
        self.req_q: Optional[multiprocessing.Queue] = None
        self.res_q: Optional[multiprocessing.Queue] = None
        self.worker: Optional[multiprocessing.Process] = None
        self.shm: Optional[shared_memory.SharedMemory] = None
        self.shm_size: int = 0
        self.load(self.model_path)

    def _resolve_candidates(self, path_str: str) -> Optional[Path]:
        """Resolves target path or fallback model checkpoint."""
        from core.config import resolve_model_path, settings
        p = resolve_model_path(path_str)
        if p.exists():
            return p
        candidates = []
        if p.parent.exists():
            candidates = list(p.parent.glob("*.pt"))
        elif str(p.parent) in ("models", ".", ""):
            default_models = settings.storage.resolve_paths()["models"]
            if default_models.exists():
                candidates = list(default_models.glob("*.pt"))
        if candidates:
            by_name = {c.name.lower(): c for c in candidates}
            if "best.pt" in by_name:
                return by_name["best.pt"]
            if "model.pt" in by_name:
                return by_name["model.pt"]
            return max(candidates, key=lambda f: f.stat().st_mtime)
        return None

    def load(self, path_str: str) -> bool:
        """Initializes isolated inference worker process."""
        resolved = self._resolve_candidates(path_str)
        if resolved is None:
            self._stop_worker()
            with self.lock:
                self.model = None
                self.names = {}
                self.is_loaded = False
                self.load_error = f"No model weights found at '{path_str}'. Operating in stream-only mode."
            print(f"[INFO] {self.load_error}")
            return False

        self._stop_worker()
        self.req_q = multiprocessing.Queue()
        self.res_q = multiprocessing.Queue()
        self.worker = multiprocessing.Process(
            target=_detector_process_worker,
            args=(str(resolved), self.requested_device, self.req_q, self.res_q),
            daemon=True
        )
        self.worker.start()
        try:
            msg = self.res_q.get(timeout=45)
            if msg[0] == "init":
                _, success, dev, names, err, resolved_path = msg
                with self.lock:
                    self.is_loaded = success
                    self.device = dev
                    self.names = names
                    self.load_error = err
                    self.model_path = resolved_path
                    self.model = "PROCESS_WORKER" if success else None
                if success:
                    print(f"[INFO] Resolved active model: {resolved_path} on {dev}")
                else:
                    print(f"[WARN] Failed to load model '{path_str}': {err}")
                return success
        except Exception as e:
            with self.lock:
                self.is_loaded = False
                self.load_error = f"Worker process init timeout: {e}"
            print(f"[WARN] {self.load_error}")
            return False
        return False

    def swap_model(self, new_path: str) -> Dict[str, Any]:
        """Performs atomic model reload in isolated worker process."""
        with self.lock:
            if self.worker is None or not self.worker.is_alive() or self.req_q is None or self.res_q is None:
                return {"success": False, "error": "Worker process not alive"}
            try:
                self.req_q.put(("swap", new_path))
                tag, res = self.res_q.get(timeout=30.0)
                if tag == "swap_res" and res.get("success"):
                    self.model_path = new_path
                    self.names = res.get("names", self.names)
                    self.is_loaded = True
                    self.load_error = None
                return res
            except Exception as e:
                return {"success": False, "error": str(e)}

    def _ensure_shm(self, nbytes: int) -> shared_memory.SharedMemory:
        """Allocates or reuses shared memory buffer sized for frame transfer."""
        if self.shm is not None and self.shm_size >= nbytes:
            return self.shm
        self._release_shm()
        alloc_size = max(nbytes, 4 * 1024 * 1024)
        self.shm = shared_memory.SharedMemory(create=True, size=alloc_size)
        self.shm_size = alloc_size
        return self.shm

    def _release_shm(self):
        """Closes and unlinks shared memory segment if allocated."""
        if self.shm is not None:
            try:
                self.shm.close()
            except Exception:
                pass
            try:
                self.shm.unlink()
            except Exception:
                pass
            self.shm = None
            self.shm_size = 0

    def predict(self, frame: np.ndarray, conf_threshold: Optional[float] = None) -> List[Detection]:
        """Delegates inference request to isolated worker process via shared memory."""
        if frame is None or not self.is_loaded:
            return []
        threshold = conf_threshold if conf_threshold is not None else self.confidence_threshold
        with self.lock:
            if self.worker is None or not self.worker.is_alive() or self.req_q is None or self.res_q is None:
                return []
            try:
                shm = self._ensure_shm(frame.nbytes)
                shm_view = np.ndarray(frame.shape, dtype=frame.dtype, buffer=shm.buf)
                np.copyto(shm_view, frame)
                self.req_q.put(("predict_shm", shm.name, frame.shape, str(frame.dtype), threshold))
                tag, res = self.res_q.get(timeout=2.0)
                if tag == "predict_res":
                    return res
                return []
            except queue.Empty:
                return []
            except Exception:
                return []

    def _stop_worker(self):
        """Cleanly terminates existing worker process and releases shared memory."""
        if self.worker is not None:
            try:
                if self.req_q is not None:
                    self.req_q.put(None)
                self.worker.join(timeout=1.0)
                if self.worker.is_alive():
                    self.worker.terminate()
            except Exception:
                pass
            self.worker = None
            self.req_q = None
            self.res_q = None
        self._release_shm()

    def close(self):
        """Public shutdown method for resource cleanup."""
        self._stop_worker()

    def __del__(self):
        self.close()
