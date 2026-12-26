# Annotation Guide (YOLO11-OBB)

Flume uses **Oriented Bounding Boxes (OBB)** annotated in **X-AnyLabeling** (or LabelMe) JSON format and converted to YOLO OBB `.txt` via `python tools/dataset.py --sync`.

---

## 1. Active Classes (`config/classes.txt`)

| ID | Class Name | Notes |
| :---: | :--- | :--- |
| `0` | `front_20` | 20" ODU front panel |
| `1` | `sidel_20` | 20" ODU left side panel (shared across cam1 + cam2) |
| `2` | `valve_20` | 20" valve cover / side assembly (shared across cam1 + cam2) |
| `3` | `top_20` | 20" ODU top cover |
| `4` | `base_20` | 20" ODU base pan |
| `5` | `sider_20_small` | 20" ODU right side panel (small variant) |
| `6` | `sider_20_big` | 20" ODU right side panel (big variant) |
| `7` | `top_20_polar` | 20" Polar top cover |
| `8` | `base_20_polar` | 20" Polar base pan |
| `9` | `sider_20_polar` | 20" Polar right side panel |
| `10` | `base_w` | Window AC base (shared across cam1 + cam2) |
| `11` | `cabinet` | Window AC cabinet (shared across cam1 + cam2) |

*(Reserved tag: `negative` — see Section 3.)*

---

## 2. OBB Labeling Rules

1. **Use Rotated Boxes (`rotation` tool in X-AnyLabeling)**:
   - Align the 4-point rotated box tightly to the physical edges of the painted metal part.
   - Avoid oversized axis-aligned boxes when parts hang at an angle — tight OBB boxes keep CIELAB color sampling inside the painted surface and prevent background bleed.
2. **Occlusions & Frame Edges**:
   - Label a part only if enough geometry is visible to unambiguously identify its class (`top_20` vs `top_20_polar`, `sidel_20` vs `sider_20_small`).
   - Do not guess heavily clipped edge fragments.
3. **Orientation / Side Consistency**:
   - Keep `sidel_20`, `sider_20_small`, `sider_20_big`, and `sider_20_polar` strictly distinct based on panel cutouts/embossing.

---

## 3. Negative / Background Frames

- If a frame contains **no parts** (empty conveyor hooks, worker passing, glare/reflections that cause false positives), add a shape labeled **`negative`** in X-AnyLabeling.
- `tools/dataset.py --sync` recognizes `RESERVED_NEGATIVE_TAG = "negative"`:
  - It does **not** add `negative` to `config/classes.txt`.
  - It writes an **empty (0-byte) `.txt` label file** in `labels/`, so `--export-yolo` includes it as a true negative sample during training.

---

## 4. Post-Annotation Workflow

1. Save `.json` files alongside frames in `batches/<batch_name>/frames/` (or `labels/`).
2. Run `python tools/dataset.py --sync` to generate YOLO OBB `.txt` files.
3. Run `python tools/dataset.py --export-yolo --val-split 0.2` and `python tools/dataset.py --resize-dataset --imgsz 640` before training.
