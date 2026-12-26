import unittest
from fastapi.testclient import TestClient
from web.server import create_app

class TestAPIModule(unittest.TestCase):
    def setUp(self):
        self.app = create_app()
        self.client = TestClient(self.app)

    def test_health_endpoint(self):
        """Verifies health endpoint returns 200 with structured status."""
        resp = self.client.get("/api/v1/health")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertIn("status", data)
        self.assertIn("cam1", data)
        self.assertIn("cam2", data)

    def test_controls_endpoints(self):
        """Verifies control toggle endpoints modify state properly."""
        pipe = getattr(self.app.state, "pipeline", None)
        if pipe:
            pipe.detector.is_loaded = True
            pipe.viewer_ai = False
            pipe.ai_enabled = False
            r_on = self.client.post("/api/v1/controls/ai")
            self.assertEqual(r_on.status_code, 200)
            self.assertTrue(r_on.json()["viewer_ai"])
            self.assertTrue(r_on.json()["ai_enabled"])
            self.assertEqual(r_on.json()["production_inference"], "active")

            pipe.detector.is_loaded = False
            pipe.viewer_ai = False
            pipe.ai_enabled = False
            r_err = self.client.post("/api/v1/controls/ai")
            self.assertEqual(r_err.status_code, 400)
            self.assertIn("No model weights found", r_err.json()["detail"])
            pipe.detector.is_loaded = True

        r2 = self.client.post("/api/v1/controls/undistort")
        self.assertEqual(r2.status_code, 200)
        self.assertIn("viewer_undistort", r2.json())
        self.assertIn("undistort_enabled", r2.json())
        self.assertEqual(r2.json()["production_undistort"], "active")

        r_roi = self.client.post("/api/v1/controls/roi")
        self.assertEqual(r_roi.status_code, 200)
        self.assertIn("roi_filter", r_roi.json())
        self.assertIn("roi_enabled", r_roi.json())

        r_roi_cfg = self.client.post("/api/v1/controls/roi", json={"enabled": True, "cam1": {"x_min": 150}})
        self.assertEqual(r_roi_cfg.status_code, 200)
        self.assertTrue(r_roi_cfg.json()["roi_filter"])
        self.assertEqual(r_roi_cfg.json()["cam1"]["x_min"], 150)

        r_prod = self.client.post("/api/v1/controls/production")
        self.assertEqual(r_prod.status_code, 200)
        self.assertIn("production_enabled", r_prod.json())
        self.assertIn("run_mode", r_prod.json())

        r3 = self.client.post("/api/v1/controls/rotate", json={"cam": "cam1", "rotation": 90})
        self.assertEqual(r3.status_code, 200)
        self.assertEqual(r3.json()["rotation"], 90)

    def test_dataset_batches_endpoint(self):
        """Verifies batch listing endpoint returns list of batches."""
        resp = self.client.get("/api/v1/dataset/batches")
        self.assertEqual(resp.status_code, 200)
        self.assertIsInstance(resp.json(), list)

    def test_additional_endpoints(self):
        """Verifies confidence update, SAP catalog lookup, and pair capture endpoints."""
        r_conf = self.client.post("/api/v1/controls/confidence", json={"threshold": 0.65})
        self.assertEqual(r_conf.status_code, 200)
        self.assertEqual(r_conf.json()["confidence_threshold"], 0.65)

        r_sap = self.client.get("/api/v1/sap/catalog")
        self.assertEqual(r_sap.status_code, 200)
        self.assertIsInstance(r_sap.json(), list)

        pipe = getattr(self.app.state, "pipeline", None)
        if pipe:
            import numpy as np
            pipe.frame_cam1 = np.zeros((100, 100, 3), dtype=np.uint8)
            pipe.frame_cam2 = np.zeros((100, 100, 3), dtype=np.uint8)
            r_cap = self.client.post("/api/v1/capture/pair")
            self.assertEqual(r_cap.status_code, 200)
            self.assertTrue(r_cap.json()["success"])
            self.assertEqual(len(r_cap.json()["files"]), 2)

if __name__ == "__main__":
    unittest.main()
