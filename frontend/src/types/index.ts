export interface Page<T> {
  items: T[];
  total: number;
  offset: number;
  limit: number;
}
export interface Dataset {
  id: string;
  name: string;
  source: string;
  synthetic: boolean;
  seed: number | null;
  status: string;
  columns: string[];
  mapping: Record<string, string>;
  available_fields: string[];
  quality: Record<string, any>;
  profile: Record<string, any>;
  created_at: string;
  checksum: string;
}
export interface Product {
  product_id: string;
  product_name: string;
  category: string | null;
  frequency: number;
  revenue: number | null;
  unit_price: number | null;
}
export interface Rule {
  id: string;
  dataset_id: string;
  run_id: string;
  algorithm: string;
  antecedent: string[];
  consequent: string[];
  support: number;
  confidence: number;
  lift: number;
  leverage: number;
  conviction: number | null;
  conviction_infinite: boolean;
  transaction_count: number;
  antecedent_count: number;
  consequent_count: number;
  total_transactions: number;
  weka_metrics: Record<string, number | null>;
}
export interface Run {
  id: string;
  dataset_id: string;
  algorithm: string;
  status: string;
  progress: number;
  parameters: Record<string, any>;
  statistics: Record<string, any>;
  runtime_ms: number | null;
  weka_version: string | null;
  created_at: string;
  error: string | null;
  logs: string;
}
export type Row = Record<string, any>;
