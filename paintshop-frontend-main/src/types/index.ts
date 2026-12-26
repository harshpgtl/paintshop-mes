export type Severity = "CRITICAL" | "WARNING" | "PASS" | "INFO";

export type DefectType = 
  | string;

export type PartName = 
  | string;

export interface DefectEvent {
  id: string;
  timestamp: string;
  camera: string;
  partName: string;
  sapMaterialCode: string;
  sapBatchNumber: string;
  defectType: string;
  severity: Severity;
  confidence: number;
  filmThicknessMicrons: number;
  imageUrl?: string;
  color?: string;
  sizeClass?: string;
  bbox?: { x: number; y: number; width: number; height: number };
  obb_corners?: number[][];
  status: "Pending" | "Reviewed" | "Flagged" | "VERIFIED";
}

export interface ProductionOrder {
  id: string;
  sapOrderCode: string;
  part: string;
  partLabel: string;
  paintCode: string;
  quantity: number;
  completedQuantity: number;
  loggedByRole: "Head of Paint Shop" | "Production Supervisor" | "Quality Lead" | "Plant Director";
  loggedByName: string;
  timestamp: string;
  dueDate: string;
  priority: "Urgent" | "High" | "Normal";
  status: "Queued" | "In Spray Booth" | "Bake Oven" | "Inspection Passed" | "Rework";
  notes?: string;
}

export interface SystemAlert {
  id: string;
  title: string;
  description: string;
  source: string;
  severity: Severity;
  timestamp: string;
  acknowledged: boolean;
  value?: string;
}

export interface TelemetryData {
  boothTemp: number;
  humidity: number;
  viscosity: number;
  airflow: number;
  curingOvenTemp: number;
  paintReservoirLevel: number;
}
