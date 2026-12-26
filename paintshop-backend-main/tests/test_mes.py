import unittest
from pathlib import Path
from core.types import Detection
from mes.sap_mapper import SAPMapper
from mes.storage import StorageRepository

class TestMESModule(unittest.TestCase):
    def test_sap_mapper_lookup(self):
        """Verifies deterministic resolution of part specs to SAP SKU."""
        mapper = SAPMapper()
        sku = mapper.lookup("front", "1.5T", "PURE_WHITE")
        self.assertEqual(sku, "SAP-41008291")

    def test_storage_repository_in_memory(self):
        """Verifies SQLite recording and summary retrieval."""
        import tempfile
        t_dir = Path(tempfile.mkdtemp())
        repo = StorageRepository(db_path=t_dir / "test.db")

        det = Detection(bbox=[10, 20, 100, 200], confidence=0.92, class_name="front", color="PURE_WHITE", size_class="1.5T")
        saved_ids = repo.record_detections([det], "cam1")
        self.assertEqual(len(saved_ids), 1)

        recent = repo.get_recent(limit=5)
        self.assertEqual(len(recent), 1)
        self.assertEqual(recent[0]["part_type"], "front")

        summary = repo.get_summary()
        self.assertEqual(summary["total_inspections"], 1)

if __name__ == "__main__":
    unittest.main()
