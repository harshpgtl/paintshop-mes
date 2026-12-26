import json
from pathlib import Path
from typing import Dict, Tuple, Optional
from core.config import PROJECT_ROOT

class SAPMapper:
    def __init__(self, catalog_path: Optional[Path] = None):
        self.catalog_path = catalog_path or (PROJECT_ROOT / "config" / "sap_catalog.json")
        self.mapping: Dict[Tuple[str, str, str], str] = {}
        self.load()

    def load(self) -> bool:
        """Loads deterministic mapping table from catalog JSON file."""
        if not self.catalog_path.exists():
            return False
        with open(self.catalog_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        for item in data.get("mappings", []):
            key = (
                item["part_type"].strip().lower(),
                item["size_class"].strip().upper(),
                item["color"].strip().upper()
            )
            self.mapping[key] = item["sap_code"]
        return True

    def lookup(self, part_type: str, size_class: Optional[str], color: Optional[str]) -> Optional[str]:
        """Resolves component specifications to an exact ERP material SKU."""
        key = (
            (part_type or "").strip().lower(),
            (size_class or "1.5T").strip().upper(),
            (color or "PURE_WHITE").strip().upper()
        )
        return self.mapping.get(key)

    def get_all(self) -> list:
        """Returns the complete raw mapping catalog list."""
        if not self.catalog_path.exists():
            return []
        with open(self.catalog_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        return data.get("mappings", [])
