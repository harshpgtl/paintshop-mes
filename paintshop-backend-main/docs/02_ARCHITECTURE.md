
## Cross-Camera Fusion Architecture

```mermaid
graph TD
    subgraph Input Layer
        C1[Camera 1 Stream <br> ts1] -->|Frame 1| BI[Batched Inference <br> Single Model Instance]
        C2[Camera 2 Stream <br> ts2] -->|Frame 2| BI
    end

    subgraph Inference Layer
        BI -->|Synchronized Batch| D[Model Output]
        D -->|dets1, ts1| F[CrossCamDeduplicator]
        D -->|dets2, ts2| F
    end

    subgraph Cross-Camera Fusion Layer fusion.py
        F --> S[Split Shared vs Other]
        S --> TW{Time Sync <br> abs ts1 - ts2 <= threshold}
        
        TW -->|No| SC[Fallback: Single-Cam Keep]
        TW -->|Yes| CM[_compute_cost_matrix]
        
        subgraph Homography & Matching
            H[Homography Matrix H] -->|_project_cam2_uv| CM
            CM -->|Spatial, Scale, Color Gates| MX[Cost Matrix]
            MX -->|Optimal Bipartite Match| MP[match_pairs]
        end
        
        MP --> MPair[_merge_pair: Combine Confidence, Attributes]
        MP --> U1[Keep Cam1 Single]
        MP --> U2[Keep Cam2 Single]
    end

    subgraph Output Layer
        MPair --> Out[Final Fused, Deduplicated Detections]
        U1 --> Out
        U2 --> Out
        SC --> Out
    end
```
