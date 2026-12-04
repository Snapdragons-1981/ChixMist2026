export type Role = "admin" | "operator" | "driver";

export interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
  role: Role;
  employee_id: string | null;
  contact_number: string | null;
  address: string | null;
  age: number | null;
  id_number: string | null;
  operator_id: string | null;
  created_at: string;
}

export interface Truck {
  id: string;
  code: string;
  plate_number: string | null;
  name: string | null;
  driver_id: string | null;
  zones: number;
  last_seen_at: string | null;
  created_at: string;
}
export const TRUCK_COLUMNS = "id, code, plate_number, name, driver_id, zones, last_seen_at, created_at";

export type TripStatus = "in_progress" | "completed" | "cancelled";

export interface Trip {
  id: string;
  truck_id: string;
  driver_id: string | null;
  start_time: string;
  end_time: string | null;
  departure_point: string | null;
  destination: string | null;
  num_chickens: number | null;
  departure_weight_kg: number | null;
  arrival_weight_kg: number | null;
  status: TripStatus;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export interface Reading {
  id: number;
  truck_id: string;
  trip_id: string | null;
  zone: number;
  temperature_c: number;
  humidity_pct: number;
  thi: number;
  thi_class: string | null;
  recorded_at: string;
}

/** Pump outputs on the main controller, in firmware order (MIST_OUTPUTS in config.h). */
export const OUTPUTS = [
  { name: "Pump 1", pump: true },
  { name: "Pump 2", pump: true },
] as const;

export interface DeviceStatus {
  truck_id: string;
  last_seen_at: string;
  outputs: number;
  manual: number;
  system_on: boolean;
  misting: boolean;
  signal: number | null;
}

export type CommandStatus = "pending" | "sent" | "done" | "failed" | "expired";

export interface Command {
  id: number;
  truck_id: string;
  output: number | null;
  action: "on" | "off" | "all_off";
  status: CommandStatus;
  result: string | null;
  created_at: string;
}

export interface EventRow {
  id: number;
  truck_id: string;
  trip_id: string | null;
  type: string;
  level: string | null;
  zones_count: number | null;
  payload: Record<string, unknown>;
  recorded_at: string;
  is_read: boolean;
}
